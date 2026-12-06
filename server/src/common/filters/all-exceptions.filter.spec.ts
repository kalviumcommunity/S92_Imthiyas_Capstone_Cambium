import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

function createMockHost(headers: Record<string, string> = {}) {
  const responseHeaders: Record<string, string> = {};
  const jsonMock = vi.fn();
  const statusMock = vi.fn().mockReturnValue({ json: jsonMock });

  const req = {
    headers,
    originalUrl: '/api/v1/opportunities/invalid-id',
    method: 'GET',
  };

  const res = {
    setHeader: vi.fn((k: string, v: string) => {
      responseHeaders[k] = v;
    }),
    status: statusMock,
  };

  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as any;

  return { host, responseHeaders, statusMock, jsonMock };
}

describe('AllExceptionsFilter (Day 09 Resilience)', () => {
  const filter = new AllExceptionsFilter();

  it('propagates incoming X-Request-Id and HttpException message cleanly', () => {
    const { host, responseHeaders, statusMock, jsonMock } = createMockHost({
      'x-request-id': 'req-day09-trace-123',
    });

    filter.catch(new BadRequestException('Invalid opportunity identifier'), host);

    expect(responseHeaders['X-Request-Id']).toBe('req-day09-trace-123');
    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        message: 'Invalid opportunity identifier',
        requestId: 'req-day09-trace-123',
      }),
    );
  });

  it('maps Postgres 23505 duplicate violations to 409 Conflict without leaking SQL details', () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const pgDuplicateErr = Object.assign(
      new Error('duplicate key value violates unique constraint "UQ_users_email" on SELECT * FROM users'),
      { code: '23505' },
    );

    filter.catch(pgDuplicateErr, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    const body = jsonMock.mock.calls[0][0];
    expect(body.message).toBe('A record with these unique details already exists.');
    expect(body.message).not.toContain('SELECT');
    expect(body.stack).toBeUndefined();
  });

  it('redacts internal 500 error details and stack traces while issuing requestId', () => {
    const { host, responseHeaders, statusMock, jsonMock } = createMockHost();
    const internalErr = new Error('ECONNREFUSED postgresql://secret:pass@db:5432/cambium');

    filter.catch(internalErr, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(responseHeaders['X-Request-Id']).toBeTruthy();
    expect(responseHeaders['X-Cambium-Incident-Code']).toBe('SRE-NET-002');
    const body = jsonMock.mock.calls[0][0];
    expect(body.message).toContain('unexpected internal error');
    expect(body.message).not.toContain('secret:pass');
    expect(body.stack).toBeUndefined();
  });
});
