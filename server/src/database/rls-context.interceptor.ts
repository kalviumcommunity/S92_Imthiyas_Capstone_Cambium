import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Inject,
  Optional,
  Logger,
} from '@nestjs/common';
import { Observable, from, lastValueFrom } from 'rxjs';
import { DataSource } from 'typeorm';
import { withRlsContext } from './rls-context.util';

/**
 * Request-scoped interceptor that establishes PostgreSQL transaction-local RLS
 * session GUCs (`app.current_user_id`, `app.current_org_id`, `app.current_user_role`)
 * via `withRlsContext()` whenever an authenticated request (`req.user.id`) is active
 * and the DataSource is initialized.
 *
 * Opt-in via `ENABLE_RLS_INTERCEPTOR=true` while repositories are migrated to
 * consume `request.rlsManager` / `getActiveRlsManager()`. Leaving it off by default
 * prevents holding pooled PostgreSQL connections idle-in-transaction during slow
 * external API calls when standard `this.repo.*` calls execute on separate connections.
 *
 * Wired globally in `server/src/app.module.ts`:
 *   { provide: APP_INTERCEPTOR, useClass: RlsContextInterceptor }
 */
@Injectable()
export class RlsContextInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RlsContextInterceptor.name);

  constructor(@Optional() @Inject(DataSource) private readonly dataSource?: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http' || process.env.ENABLE_RLS_INTERCEPTOR !== 'true') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    if (
      !user?.id ||
      typeof user.id !== 'string' ||
      !this.dataSource ||
      !this.dataSource.isInitialized
    ) {
      return next.handle();
    }

    const actor = {
      userId: user.id,
      organizationId: user.organizationId ?? null,
      role: user.role ?? null,
    };

    return from(
      withRlsContext(this.dataSource, actor, async (manager) => {
        request.rlsManager = manager;
        try {
          return await lastValueFrom(next.handle());
        } catch (err) {
          this.logger.debug(`RLS transaction aborted for user ${actor.userId}`);
          throw err;
        }
      }),
    );
  }
}
