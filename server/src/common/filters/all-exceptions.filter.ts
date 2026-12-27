import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { SreErrorClassifier } from '../resilience/sre-error-classifier';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();

    const incomingReqId = req?.headers?.['x-request-id'];
    const requestId =
      req?.requestId ||
      (typeof incomingReqId === 'string' && incomingReqId.trim().length > 0
        ? incomingReqId.trim().slice(0, 64)
        : randomUUID());

    const path = req?.originalUrl?.split('?')[0] || req?.url?.split('?')[0] || '/';
    const method = req?.method || 'GET';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] =
      'Something went wrong on our end. Please try again, and share the reference ID if you contact support.';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (exceptionResponse && typeof exceptionResponse === 'object') {
        const body = exceptionResponse as Record<string, unknown>;
        if (typeof body.message === 'string' || Array.isArray(body.message)) {
          message = body.message;
        } else if (typeof body.error === 'string') {
          message = body.error;
        } else {
          message = exception.message;
        }
      } else {
        message = exception.message;
      }
    } else {
      // Map well-known Express parser, Multer, and Postgres / TypeORM driver codes safely without leaking SQL or schema info
      const errAny = exception as any;
      const pgCode = errAny?.code || errAny?.driverError?.code;
      if (errAny?.name === 'OptimisticLockVersionMismatchError') {
        statusCode = HttpStatus.CONFLICT;
        message = 'The record was modified concurrently. Refresh and retry your update.';
      } else if (pgCode === '23505') {
        statusCode = HttpStatus.CONFLICT;
        message = 'A record with these unique details already exists.';
      } else if (pgCode === '23503' || pgCode === '22P02' || pgCode === '23502') {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Invalid reference or malformed identifier supplied.';
      } else if (
        errAny?.code === 'LIMIT_FILE_SIZE' ||
        errAny?.type === 'entity.too.large' ||
        errAny?.status === HttpStatus.PAYLOAD_TOO_LARGE ||
        errAny?.statusCode === HttpStatus.PAYLOAD_TOO_LARGE
      ) {
        statusCode = HttpStatus.PAYLOAD_TOO_LARGE;
        message = 'Request payload exceeds the maximum allowed size limit.';
      } else if (
        exception instanceof SyntaxError ||
        errAny?.type === 'entity.parse.failed' ||
        errAny?.status === HttpStatus.BAD_REQUEST ||
        errAny?.statusCode === HttpStatus.BAD_REQUEST
      ) {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Malformed request body or syntax.';
      }
    }

    const classification = SreErrorClassifier.classify(exception);

    if (res && typeof res.setHeader === 'function') {
      res.setHeader('X-Request-Id', requestId);
      res.setHeader('X-Cambium-Incident-Code', classification.incidentCode);
      res.setHeader('X-Cambium-Error-Category', classification.category);
      res.setHeader('X-Cambium-Retriable', String(classification.isRetriable));
    }

    if (statusCode >= 500) {
      const rawDetail =
        exception instanceof Error ? exception.message : String(exception);
      const safeDetail = this.redactLogCredentials(rawDetail).slice(0, 240);
      this.logger.error(
        JSON.stringify({
          level: 'error',
          requestId,
          method,
          path,
          statusCode,
          incidentCode: classification.incidentCode,
          category: classification.category,
          detail: safeDetail,
        }),
      );
    }

    const payload = {
      success: false,
      statusCode,
      message,
      requestId,
      incidentCode: classification.incidentCode,
      errorCategory: classification.category,
      retriable: classification.isRetriable,
      timestamp: new Date().toISOString(),
      path,
    };

    if (typeof res?.status === 'function') {
      res.status(statusCode).json(payload);
    }
  }

  private redactLogCredentials(text: string): string {
    return text
      .replace(
        /\b(postgres(?:ql)?|mysql|redis|rediss|amqps?|mongodb(?:\+srv)?):\/\/([^:@\s]+):([^@\s]+)@/gi,
        '$1://[REDACTED]:[REDACTED]@',
      )
      .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
      .replace(/\bAIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_API_KEY]')
      .replace(/\b(password|passwd|secret|token|api[_-]?key)=([^\s&"';]+)/gi, '$1=[REDACTED]');
  }
}
