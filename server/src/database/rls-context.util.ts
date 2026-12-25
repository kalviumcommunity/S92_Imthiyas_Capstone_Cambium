import { AsyncLocalStorage } from 'async_hooks';
import { DataSource, EntityManager } from 'typeorm';

export interface RlsActorContext {
  userId: string;
  organizationId?: string | null;
  role?: string | null;
}

const rlsStorage = new AsyncLocalStorage<EntityManager>();

/**
 * Returns the active request/transaction-scoped RLS EntityManager when executing
 * inside `withRlsContext()`, or `undefined` outside an RLS scope.
 */
export function getActiveRlsManager(): EntityManager | undefined {
  return rlsStorage.getStore();
}

/**
 * Executes a callback inside a PostgreSQL transaction with transaction-local
 * RLS session GUCs populated (`app.current_user_id`, `app.current_org_id`,
 * `app.current_user_role`) so row-level policies enforce actor boundaries
 * even when connecting via a pooled backend role.
 */
export async function withRlsContext<T>(
  dataSource: DataSource,
  actor: RlsActorContext,
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  return dataSource.transaction(async (manager) => {
    await manager.query(`SELECT set_config('app.current_user_id', $1, true)`, [actor.userId]);
    await manager.query(`SELECT set_config('app.current_org_id', $1, true)`, [
      actor.organizationId || '',
    ]);
    await manager.query(`SELECT set_config('app.current_user_role', $1, true)`, [
      actor.role || '',
    ]);
    return rlsStorage.run(manager, () => work(manager));
  });
}
