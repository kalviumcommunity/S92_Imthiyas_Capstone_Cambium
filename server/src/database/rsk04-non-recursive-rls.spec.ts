import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AnalyticsController } from '../modules/analytics/analytics.controller';
import { AlertEvaluatorService } from '../modules/analytics/alert-evaluator.service';
import { StructuredLoggerService } from '../common/logging/structured-logger.service';
import { UserRole } from '../modules/users/entities/user.entity';

describe('RSK-04 — Non-Recursive RLS Helpers & backup_runs RLS Context', () => {
  const migPath = path.resolve(
    __dirname,
    'migrations/029_rsk04_non_recursive_rls.sql',
  );
  const sql = fs.readFileSync(migPath, 'utf8');

  it('defines locked-down SECURITY DEFINER helpers with search_path and no arbitrary userId parameter', () => {
    for (const fn of [
      'public.cambium_is_project_owner(p_project_id uuid)',
      'public.cambium_is_active_project_member(p_project_id uuid)',
      'public.cambium_can_read_project(p_project_id uuid)',
    ]) {
      expect(sql).toContain(fn);
    }
    expect(sql.match(/SECURITY DEFINER/g)?.length).toBeGreaterThanOrEqual(3);
    expect(sql.match(/SET search_path = public, pg_temp/g)?.length).toBeGreaterThanOrEqual(3);
    const executableSql = sql
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith('--'))
      .join('\n');
    expect(executableSql).not.toMatch(/p_user_id/i);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.cambium_is_project_owner(uuid) FROM PUBLIC');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.cambium_is_active_project_member(uuid) FROM PUBLIC');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.cambium_can_read_project(uuid) FROM PUBLIC');
  });

  it('relaxes FORCE RLS on group_projects & project_members while keeping ENABLE RLS active and removes direct policy subqueries', () => {
    expect(sql).toContain('ALTER TABLE public.group_projects ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE public.group_projects NO FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('ALTER TABLE public.project_members NO FORCE ROW LEVEL SECURITY');

    // Policy blocks (after section 2) must call helpers instead of subquerying project_members/group_projects directly
    const policiesSection = sql.slice(sql.indexOf('-- 2. Rewrite group_projects policy'));
    expect(policiesSection).not.toMatch(/FROM\s+public\.project_members/i);
    expect(policiesSection).not.toMatch(/FROM\s+public\.group_projects/i);
    expect(policiesSection).toContain('public.cambium_is_active_project_member(');
    expect(policiesSection).toContain('public.cambium_is_project_owner(');
    expect(policiesSection).toContain('public.cambium_can_read_project(');
  });

  it('AnalyticsController queries backup_runs inside withRlsContext as SuperAdmin', async () => {
    const txQueries: Array<{ sql: string; params?: any[] }> = [];
    const manager = {
      query: vi.fn(async (q: string, params?: any[]) => {
        txQueries.push({ sql: q, params });
        if (q.includes('FROM backup_runs')) {
          return [{ verified_at: new Date(Date.now() - 2 * 3_600_000).toISOString() }];
        }
        return [];
      }),
    };
    const dataSource: any = {
      isInitialized: true,
      query: vi.fn(async (q: string) => {
        if (q.includes('pg_stat_activity')) return [{ active: 1, idle: 1, locks: 0, slow: 0 }];
        if (q.includes("to_regclass('public.backup_runs')")) return [{ oid: 42 }];
        if (q.includes("to_regclass('public.background_jobs')")) return [{ oid: null }];
        return [];
      }),
      transaction: vi.fn(async (fn: any) => fn(manager)),
    };

    const ctrl = new AnalyticsController(
      { getRecentClientErrors: vi.fn().mockResolvedValue([]) } as any,
      { getSummary: vi.fn().mockResolvedValue({ totalCalls: 0, outcomes: { fallbackRatePct: 0, failureRatePct: 0 } }) } as any,
      new AlertEvaluatorService(),
      undefined,
      undefined,
      undefined,
      dataSource,
      undefined,
      undefined,
      undefined,
      undefined,
      new StructuredLoggerService(),
    );

    const dash = await ctrl.getEngineeringDashboard();
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(txQueries.some((q) => q.sql.includes("set_config('app.current_user_role'") && q.params?.[0] === UserRole.SUPER_ADMIN)).toBe(true);
    expect(dash.alerts.map((a) => a.id)).not.toContain('BACKUP_STALE_OR_MISSING');
  });
});
