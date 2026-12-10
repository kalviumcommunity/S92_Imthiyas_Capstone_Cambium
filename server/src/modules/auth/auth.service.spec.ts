import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthService } from './auth.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { FilterOpportunityDto } from '../opportunities/dto/opportunity.dto';

describe('AuthService', () => {
  let authService: AuthService;
  let mockUserRepo: any;
  let mockInterestRepo: any;
  let mockRedisService: any;

  beforeEach(() => {
    mockUserRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        orWhere: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      }),
      create: vi.fn().mockImplementation((val) => ({ id: 'mock-user-uuid-1234', ...val })),
      save: vi.fn().mockImplementation(async (val) => val),
      findOne: vi.fn().mockResolvedValue({
        id: 'mock-user-uuid-1234',
        username: 'test_user',
        email: 'test@cambridge.ac.uk',
        fullName: 'Dr. Test User',
        institution: 'Cambridge',
        researchInterests: [],
      }),
    };

    mockInterestRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation((val) => ({ id: 'mock-interest-id', ...val })),
      save: vi.fn().mockImplementation(async (val) => val),
    };

    mockRedisService = {
      isBlacklisted: vi.fn().mockResolvedValue(false),
      blacklistJti: vi.fn().mockResolvedValue(undefined),
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      isLoginLocked: vi.fn().mockResolvedValue({ locked: false, remaining: 5 }),
      recordFailedLogin: vi.fn().mockResolvedValue({ locked: false, remaining: 4 }),
      resetFailedLogins: vi.fn().mockResolvedValue(undefined),
    };

    authService = new AuthService(
      mockUserRepo as any,
      mockInterestRepo as any,
      mockRedisService as any,
    );
  });

  it('should register a new user and return a rotating JWT token pair', async () => {
    const registerDto = {
      username: 'new_researcher',
      fullName: 'Dr. Test Researcher',
      email: 'test@cambridge.ac.uk',
      password: 'SecurePassword123!',
      institution: 'Cambridge University',
      researchInterests: ['Quantum Computing', 'AI'],
    };

    const result = await authService.register(registerDto);
    expect(result.success).toBe(true);
    expect(result.token).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(typeof result.token).toBe('string');
    expect(typeof result.refreshToken).toBe('string');
    expect(result.user.username).toBe('new_researcher');
    expect(mockUserRepo.save).toHaveBeenCalled();
  });

  it('should throw BadRequestException if user already exists', async () => {
    mockUserRepo.createQueryBuilder = vi.fn().mockReturnValue({
      where: vi.fn().mockReturnThis(),
      orWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({ username: 'existing_user', email: 'exist@example.com' }),
    });

    const registerDto = {
      username: 'existing_user',
      fullName: 'Existing',
      email: 'exist@example.com',
      password: 'Password123!',
    };

    await expect(authService.register(registerDto)).rejects.toThrow(BadRequestException);
  });

  it('should rotate refresh token and blacklist old jti', async () => {
    const { refreshToken } = authService.generateTokenPair('mock-user-uuid-1234');

    const result = await authService.refreshSession(refreshToken);
    expect(result.success).toBe(true);
    expect(result.token).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(mockRedisService.blacklistJti).toHaveBeenCalled();
  });

  it('should reject refresh token if its jti is blacklisted in Redis', async () => {
    mockRedisService.isBlacklisted.mockResolvedValue(true);
    const { refreshToken } = authService.generateTokenPair('mock-user-uuid-1234');

    await expect(authService.refreshSession(refreshToken)).rejects.toThrow(UnauthorizedException);
  });

  it('should authenticate user and return token pair on valid login', async () => {
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.hash('CorrectPassword123!', 10);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      username: 'valid_scholar',
      email: 'scholar@mit.edu',
      passwordHash: hash,
      role: 'Researcher',
      fullName: 'Dr. Valid Scholar',
      institution: 'MIT',
      researchInterests: [],
    });

    const result = await authService.login({
      username: 'valid_scholar',
      password: 'CorrectPassword123!',
    });

    expect(result.success).toBe(true);
    expect(result.token).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(result.user.username).toBe('valid_scholar');
  });

  it('should reject login if password does not match', async () => {
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.hash('CorrectPassword123!', 10);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      username: 'valid_scholar',
      email: 'scholar@mit.edu',
      passwordHash: hash,
      role: 'Researcher',
    });

    await expect(
      authService.login({
        username: 'valid_scholar',
        password: 'WrongPassword!',
      }),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockRedisService.recordFailedLogin).toHaveBeenCalledTimes(1);
  });

  it('should NOT increment failed login counter on successful password verification', async () => {
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.hash('CorrectPassword123!', 10);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      username: 'valid_scholar',
      email: 'scholar@mit.edu',
      passwordHash: hash,
      role: 'Researcher',
    });

    await authService.login({
      username: 'valid_scholar',
      password: 'CorrectPassword123!',
    });

    expect(mockRedisService.isLoginLocked).toHaveBeenCalledTimes(1);
    expect(mockRedisService.recordFailedLogin).not.toHaveBeenCalled();
    expect(mockRedisService.resetFailedLogins).toHaveBeenCalledWith('valid_scholar');
  });

  it('should issue real JWT token pair for valid ORCID iD sign-in', async () => {
    mockUserRepo.findOne = vi.fn().mockResolvedValue(null);
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        name: { 'given-names': { value: 'Josiah' }, 'family-name': { value: 'Carberry' } },
      }),
    }) as any;

    try {
      const result = await authService.orcidLogin({
        orcid: '0000-0002-1825-0097',
        institution: 'Brown University',
        researchInterests: ['Psychoceramics'],
      });
      expect(result.success).toBe(true);
      expect(result.token).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user.fullName).toBe('Josiah Carberry');
      expect(result.user.orcid).toBe('0000-0002-1825-0097');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('should accept category query param in FilterOpportunityDto without whitelist rejection', async () => {
    const dto = plainToInstance(FilterOpportunityDto, { category: 'for-you', search: '' });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors).toHaveLength(0);
  });

  it('should update passwordHash cleanly when currentPassword matches and newPassword differs', async () => {
    const bcrypt = await import('bcryptjs');
    const oldHash = await bcrypt.hash('OldPassword123!', 4);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      passwordHash: oldHash,
    });
    mockUserRepo.save = vi.fn().mockImplementation(async (val) => val);

    const res = await authService.changePassword('mock-user-uuid-1234', {
      currentPassword: 'OldPassword123!',
      newPassword: 'UpdatedPassword456!',
    });

    expect(res.success).toBe(true);
    expect(mockUserRepo.save).toHaveBeenCalledTimes(1);
    const savedUser = mockUserRepo.save.mock.calls[0][0];
    expect(savedUser.passwordHash).not.toBe(oldHash);
    expect(await bcrypt.compare('UpdatedPassword456!', savedUser.passwordHash)).toBe(true);
  });

  it('should reject changePassword with UnauthorizedException when currentPassword is incorrect', async () => {
    const bcrypt = await import('bcryptjs');
    const oldHash = await bcrypt.hash('OldPassword123!', 4);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      passwordHash: oldHash,
    });

    await expect(
      authService.changePassword('mock-user-uuid-1234', {
        currentPassword: 'WrongPassword!',
        newPassword: 'UpdatedPassword456!',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should reject changePassword with BadRequestException when newPassword equals currentPassword or account has no local password', async () => {
    const bcrypt = await import('bcryptjs');
    const oldHash = await bcrypt.hash('SamePassword123!', 4);
    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'mock-user-uuid-1234',
      passwordHash: oldHash,
    });

    await expect(
      authService.changePassword('mock-user-uuid-1234', {
        currentPassword: 'SamePassword123!',
        newPassword: 'SamePassword123!',
      }),
    ).rejects.toThrow(BadRequestException);

    mockUserRepo.findOne = vi.fn().mockResolvedValue({
      id: 'oauth-user',
      passwordHash: null,
    });

    await expect(
      authService.changePassword('oauth-user', {
        currentPassword: 'AnyPassword123!',
        newPassword: 'NewPassword456!',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
