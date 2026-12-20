import { describe, it, expect, vi, afterEach } from 'vitest';
import * as jwt from 'jsonwebtoken';
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '../modules/auth/auth.service';
import { CommunityService } from '../modules/community/community.service';
import { ConnectionsService } from '../modules/connections/connections.service';
import { ConnectionStatus } from '../modules/connections/entities/scholar-connection.entity';
import { SamlService } from '../modules/auth/saml/saml.service';
import { PrivacyService } from '../modules/privacy/privacy.service';
import { withRlsContext } from '../database/rls-context.util';

describe('WS1 — Security, Identity & Trust Regressions (EW-101..EW-107)', () => {
  const prevRefreshSecret = process.env.JWT_REFRESH_SECRET;

  afterEach(() => {
    if (prevRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = prevRefreshSecret;
  });

  it('EW-101: PrivacyService queries scholar_connections & research_contributions (not legacy names)', async () => {
    const queries: string[] = [];
    const dataSource = {
      isInitialized: true,
      query: vi.fn(async (sql: string) => {
        queries.push(sql);
        return [];
      }),
      transaction: vi.fn(async (fn: any) =>
        fn({
          query: vi.fn(async (sql: string) => {
            queries.push(sql);
            return [{ reg: 'public.scholar_connections' }];
          }),
          getRepository: () => ({
            delete: vi.fn().mockResolvedValue({}),
            findOne: vi.fn().mockResolvedValue(null),
          }),
        }),
      ),
    } as any;

    const svc = new PrivacyService(
      { findOne: vi.fn().mockResolvedValue(null) } as any,
      { save: vi.fn(), create: vi.fn((d) => d) } as any,
      { save: vi.fn(async (d) => ({ id: 'req-1', ...d })), create: vi.fn((d) => d) } as any,
      { findOne: vi.fn().mockResolvedValue({ id: 'u1', email: 'a@b.edu' }) } as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      dataSource,
    );

    await svc.executeAccountErasure('u1', 'DELETE');
    expect(queries.some((q) => q.includes('DELETE FROM scholar_connections'))).toBe(true);
    expect(queries.some((q) => q.includes('DELETE FROM research_contributions WHERE actor_id'))).toBe(true);
    expect(queries.some((q) => q.includes('DELETE FROM connections '))).toBe(false);
    expect(queries.some((q) => q.includes('DELETE FROM contributions '))).toBe(false);
  });

  it('EW-102: AuthService.refreshSession rejects refresh token with stale tokenVersion', async () => {
    const secret = 'ws1-refresh-secret-test-32-chars!!!!';
    process.env.JWT_REFRESH_SECRET = secret;
    const staleRefresh = jwt.sign(
      { id: 'u1', email: 'u@mit.edu', type: 'refresh', jti: 'jti-1', tokenVersion: 1 },
      secret,
      { algorithm: 'HS256', expiresIn: '7d' },
    );

    const svc = new AuthService(
      {
        findOne: vi.fn().mockResolvedValue({
          id: 'u1',
          email: 'u@mit.edu',
          status: 'ACTIVE',
          tokenVersion: 2,
        }),
      } as any,
      {} as any,
      {
        isBlacklisted: vi.fn().mockResolvedValue(false),
        blacklistJti: vi.fn().mockResolvedValue(undefined),
      } as any,
    );

    await expect(svc.refreshSession(staleRefresh)).rejects.toThrow(UnauthorizedException);
  });

  it('EW-103: CommunityService strips private user PII from getFeed and blocks reactions on HIDDEN posts', async () => {
    const qb = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([
        {
          id: 'p1',
          title: 'Public Study',
          moderationStatus: 'ACTIVE',
          author: {
            id: 'u1',
            username: 'dr_ada',
            fullName: 'Dr. Ada',
            role: 'Researcher',
            institution: 'MIT',
            email: 'secret@mit.edu',
            organizationId: 'org-secret',
            status: 'ACTIVE',
            tokenVersion: 7,
          },
          comments: [],
        },
      ]),
    };
    const svc = new CommunityService(
      {
        createQueryBuilder: () => qb,
        findOne: vi.fn().mockResolvedValue({ id: 'p-hidden', moderationStatus: 'HIDDEN' }),
      } as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue(null) } as any,
      {} as any,
    );

    const feed = await svc.getFeed({});
    expect(feed.data[0].author).toEqual({
      id: 'u1',
      username: 'dr_ada',
      fullName: 'Dr. Ada',
      role: 'Researcher',
      institution: 'MIT',
    });
    expect((feed.data[0].author as any).email).toBeUndefined();
    expect((feed.data[0].author as any).tokenVersion).toBeUndefined();

    await expect(svc.toggleReaction('p-hidden', 'u2', 'like')).rejects.toThrow(NotFoundException);
  });

  it('EW-104: SamlService rejects multiple <Assertion> elements (XSW) and replayed assertion IDs', () => {
    const saml = new SamlService();
    const xswXml = `<samlp:Response>
      <saml:Assertion ID="_a1"><saml:NameID>alice@mit.edu</saml:NameID></saml:Assertion>
      <saml:Assertion ID="_a2"><saml:NameID>admin@mit.edu</saml:NameID></saml:Assertion>
    </samlp:Response>`;
    expect(() => saml.parseSamlAssertion(xswXml)).toThrow(UnauthorizedException);

    const singleXml = `<saml:Assertion ID="_replay_1"><saml:NameID>alice@mit.edu</saml:NameID></saml:Assertion>`;
    expect(saml.parseSamlAssertion(singleXml).email).toBe('alice@mit.edu');
    expect(() => saml.parseSamlAssertion(singleXml)).toThrow(UnauthorizedException);
  });

  it('EW-106: ConnectionsService rejects already-resolved connections and missing follow targets', async () => {
    const svc = new ConnectionsService(
      {
        findOne: vi.fn().mockResolvedValue({
          id: 'c1',
          status: ConnectionStatus.DECLINED,
          requester: { fullName: 'Bob' },
        }),
      } as any,
      {} as any,
      { findOne: vi.fn().mockResolvedValue(null) } as any,
    );

    await expect(svc.respondToConnection('c1', 'u1', true)).rejects.toThrow(BadRequestException);
    await expect(svc.toggleFollow('u1', 'missing-user')).rejects.toThrow(NotFoundException);
  });

  it('EW-107: withRlsContext sets app.current_user_id, app.current_org_id, and app.current_user_role', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const ds = {
      transaction: vi.fn(async (fn: any) =>
        fn({
          query: vi.fn(async (sql: string, params: any[]) => {
            calls.push({ sql, params });
          }),
        }),
      ),
    } as any;

    const out = await withRlsContext(
      ds,
      { userId: 'u-1', organizationId: 'org-1', role: 'Researcher' },
      async () => 'ok',
    );
    expect(out).toBe('ok');
    expect(calls).toHaveLength(3);
    expect(calls[0].params).toEqual(['u-1']);
    expect(calls[1].params).toEqual(['org-1']);
    expect(calls[2].params).toEqual(['Researcher']);
  });
});
