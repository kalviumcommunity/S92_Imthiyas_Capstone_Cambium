import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersService } from '../users/users.service';
import { ContributionsController } from '../contributions/contributions.controller';
import { InstitutionService } from '../institution/institution.service';
import { UserRole } from '../users/entities/user.entity';

describe('Per-User Isolation, Avatar Persistence & Auth Parity', () => {
  let mockUserRepo: any;
  let mockInterestRepo: any;
  let mockRedis: any;

  beforeEach(() => {
    mockUserRepo = {
      findOne: vi.fn(),
      create: vi.fn((v) => ({ id: 'user-123', ...v })),
      save: vi.fn(async (v) => v),
      createQueryBuilder: vi.fn().mockReturnValue({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orWhere: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      }),
    };
    mockInterestRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((v) => ({ id: 'int-1', ...v })),
      save: vi.fn(async (v) => v),
    };
    mockRedis = {
      isBlacklisted: vi.fn().mockResolvedValue(false),
      blacklistJti: vi.fn().mockResolvedValue(undefined),
      setIfNotExists: vi.fn().mockResolvedValue(true),
      resetFailedLogins: vi.fn().mockResolvedValue(undefined),
      isLoginLocked: vi.fn().mockResolvedValue({ locked: false, remaining: 5 }),
      recordFailedLogin: vi.fn().mockResolvedValue({ locked: false, remaining: 4 }),
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('UsersService persists and returns avatarUrl, photo alias, and extended profile fields', async () => {
    const existing = {
      id: 'u-avatar-1',
      username: 'ada',
      email: 'ada@example.edu',
      fullName: 'Ada Lovelace',
      role: UserRole.RESEARCHER,
      researchInterests: [],
    };
    mockUserRepo.findOne.mockResolvedValue(existing);
    const usersService = new UsersService(mockUserRepo, mockInterestRepo);

    const updated = await usersService.update('u-avatar-1', {
      avatarUrl: 'https://cdn.example.edu/ada.png',
      headline: 'Computational Mathematician',
      bio: 'Analytical engine notes.',
      city: 'London',
      country: 'UK',
      skills: ['Symbolic Algebra'],
      researchGoals: ['Publish notes'],
      links: { ORCID: '0000-0001-2345-6789', Bad: 'javascript:alert(1)' },
    });

    expect(updated.data.avatarUrl).toBe('https://cdn.example.edu/ada.png');
    expect(updated.data.photo).toBe('https://cdn.example.edu/ada.png');
    expect(updated.data.headline).toBe('Computational Mathematician');
    expect(updated.data.links).toEqual({ ORCID: '0000-0001-2345-6789' });

    await expect(
      usersService.update('u-avatar-1', { avatarUrl: 'javascript:alert(1)' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('AuthService.refreshSession retains persisted photo, avatarUrl, orcid, and profile fields', async () => {
    const persistedUser = {
      id: 'u-refresh-1',
      username: 'grace',
      email: 'grace@example.edu',
      fullName: 'Grace Hopper',
      role: UserRole.RESEARCHER,
      institution: 'Yale University',
      avatarUrl: 'https://lh3.googleusercontent.com/grace.jpg',
      orcidId: '0000-0002-1825-0097',
      headline: 'Compiler Architect',
      tokenVersion: 1,
      researchInterests: [],
    };
    mockUserRepo.findOne.mockResolvedValue(persistedUser);

    const authService = new AuthService(mockUserRepo, mockInterestRepo, mockRedis);
    const { refreshToken } = authService.generateTokenPair(
      persistedUser.id,
      persistedUser.email,
      persistedUser.username,
      persistedUser.role,
    );

    const result = await authService.refreshSession(refreshToken);
    expect(result.user.photo).toBe('https://lh3.googleusercontent.com/grace.jpg');
    expect(result.user.avatarUrl).toBe('https://lh3.googleusercontent.com/grace.jpg');
    expect(result.user.orcid).toBe('0000-0002-1825-0097');
    expect(result.user.headline).toBe('Compiler Architect');
  });

  it('AuthService.googleLogin saves picture on new users and does not overwrite an existing custom avatarUrl', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch' as any).mockResolvedValue({
      ok: true,
      json: async () => ({
        email: 'custom@example.edu',
        email_verified: true,
        name: 'Custom Scholar',
        picture: 'https://lh3.googleusercontent.com/google-pic.jpg',
      }),
    });

    try {
      const existingWithCustomAvatar = {
        id: 'u-custom-1',
        username: 'custom',
        email: 'custom@example.edu',
        fullName: 'Custom Scholar',
        role: UserRole.RESEARCHER,
        avatarUrl: 'https://my-custom-host.example/avatar.png',
        tokenVersion: 1,
        researchInterests: [],
      };
      mockUserRepo.createQueryBuilder.mockReturnValue({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(existingWithCustomAvatar),
      });

      const authService = new AuthService(mockUserRepo, mockInterestRepo, mockRedis);
      const res = await authService.googleLogin({ access_token: 'opaque-google-access-token' });

      expect(existingWithCustomAvatar.avatarUrl).toBe('https://my-custom-host.example/avatar.png');
      expect(res.user.photo).toBe('https://my-custom-host.example/avatar.png');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('AuthController.logout reads and passes cambium_access_token HttpOnly cookie when Bearer header is omitted', async () => {
    const mockAuthService: any = {
      logout: vi.fn().mockResolvedValue({ success: true }),
    };
    const controller = new AuthController(mockAuthService);
    const req: any = {
      headers: {},
      cookies: {
        cambium_refresh_token: 'refresh-cookie-token',
        cambium_access_token: 'access-cookie-token',
      },
    };
    const res: any = { clearCookie: vi.fn() };

    await controller.logout(req, res);

    expect(res.clearCookie).toHaveBeenCalled();
    expect(mockAuthService.logout).toHaveBeenCalledWith(
      'refresh-cookie-token',
      'access-cookie-token',
    );
  });

  it('ContributionsController rejects missing actorId/user identity instead of falling back to creator UUID', async () => {
    const mockService: any = {
      getContributions: vi.fn().mockResolvedValue([]),
      getSummary: vi.fn().mockResolvedValue({ metrics: { totalContributions: 0 } }),
    };
    const controller = new ContributionsController(mockService);

    await expect(controller.getContributions({}, { user: undefined })).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(controller.getSummary({}, { user: undefined })).rejects.toThrow(
      UnauthorizedException,
    );

    await controller.getContributions({}, { user: { id: 'real-user-uuid' } });
    expect(mockService.getContributions).toHaveBeenCalledWith(
      'real-user-uuid',
      {},
      'real-user-uuid',
    );
  });

  it('InstitutionService.createDepartment rejects missing organizationId instead of auto-creating AMET University', async () => {
    const instService = new InstitutionService(
      { findOne: vi.fn(), save: vi.fn(), create: vi.fn() } as any,
      { save: vi.fn(), create: vi.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      instService.createDepartment(
        { id: 'admin-1', role: UserRole.SUPER_ADMIN, organizationId: null },
        { name: 'Physics', code: 'PHYS' } as any,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('AuthService.githubLogin persists avatar_url for new users and preserves existing custom avatarUrl', async () => {
    const prevId = process.env.GITHUB_CLIENT_ID;
    const prevSecret = process.env.GITHUB_CLIENT_SECRET;
    process.env.GITHUB_CLIENT_ID = 'gh-test-id';
    process.env.GITHUB_CLIENT_SECRET = 'gh-test-secret';

    const fetchSpy = vi.spyOn(global, 'fetch' as any).mockImplementation(async (url: string) => {
      if (url.includes('login/oauth/access_token')) {
        return { ok: true, json: async () => ({ access_token: 'gh-tok' }) };
      }
      if (url.endsWith('/user')) {
        return {
          ok: true,
          json: async () => ({
            login: 'linus',
            name: 'Linus Torvalds',
            company: 'Linux Foundation',
            email: 'linus@example.org',
            avatar_url: 'https://avatars.githubusercontent.com/u/1024025?v=4',
          }),
        };
      }
      return { ok: true, json: async () => [] };
    });

    try {
      mockUserRepo.createQueryBuilder.mockReturnValue({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      });

      const authService = new AuthService(mockUserRepo, mockInterestRepo, mockRedis);
      const resNew = await authService.githubLogin('code-123');
      expect(resNew.user.avatarUrl).toBe('https://avatars.githubusercontent.com/u/1024025?v=4');
      expect(resNew.user.photo).toBe('https://avatars.githubusercontent.com/u/1024025?v=4');

      const existing = {
        id: 'gh-existing',
        username: 'linus',
        email: 'linus@example.org',
        fullName: 'Linus Torvalds',
        role: UserRole.RESEARCHER,
        status: 'ACTIVE',
        avatarUrl: 'https://custom.example.org/linus.png',
        tokenVersion: 1,
        researchInterests: [],
      };
      mockUserRepo.createQueryBuilder.mockReturnValue({
        leftJoinAndSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(existing),
      });

      const resExisting = await authService.githubLogin('code-456');
      expect(existing.avatarUrl).toBe('https://custom.example.org/linus.png');
      expect(resExisting.user.photo).toBe('https://custom.example.org/linus.png');
    } finally {
      fetchSpy.mockRestore();
      process.env.GITHUB_CLIENT_ID = prevId;
      process.env.GITHUB_CLIENT_SECRET = prevSecret;
    }
  });

  it('AuthService.getMe normalizes researchInterests relation objects to string[]', async () => {
    mockUserRepo.findOne.mockResolvedValue({
      id: 'u-me-1',
      username: 'marie',
      email: 'marie@example.edu',
      fullName: 'Marie Curie',
      role: UserRole.RESEARCHER,
      avatarUrl: 'https://cdn.example.edu/marie.png',
      orcidId: '0000-0001-5555-6666',
      researchInterests: [{ id: 'i1', name: 'Radiochemistry', slug: 'radiochemistry' }],
    });

    const authService = new AuthService(mockUserRepo, mockInterestRepo, mockRedis);
    const res = await authService.getMe('u-me-1');
    expect(res.user.photo).toBe('https://cdn.example.edu/marie.png');
    expect(res.user.researchInterests).toEqual(['Radiochemistry']);
  });
});
