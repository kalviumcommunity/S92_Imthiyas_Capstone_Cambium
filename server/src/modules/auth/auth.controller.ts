import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  RegisterDto,
  LoginDto,
  OrcidLoginDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  VerifyOtpDto,
  ResetPasswordDto,
  GithubLoginDto,
} from './dto/auth.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { JwtAuthGuard, AuthenticatedUser } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { RateLimit } from '../network/network-rate-limiter.guard';

const ACCESS_COOKIE_NAME = 'cambium_access_token';
const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_COOKIE_NAME = 'cambium_refresh_token';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

@ApiTags('Authentication')
@Controller(['api/auth', 'api/v1/auth'])
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private buildCookieOptions(maxAge?: number) {
    const isProduction = process.env.NODE_ENV === 'production';
    const base = {
      httpOnly: true,
      secure: isProduction || process.env.COOKIE_SAME_SITE === 'none',
      sameSite: (process.env.COOKIE_SAME_SITE as any) || (isProduction ? 'none' : 'lax'),
      path: '/',
    };
    return typeof maxAge === 'number' ? { ...base, maxAge } : base;
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, this.buildCookieOptions(REFRESH_COOKIE_MAX_AGE_MS));
    if (accessToken) {
      res.cookie(ACCESS_COOKIE_NAME, accessToken, this.buildCookieOptions(ACCESS_COOKIE_MAX_AGE_MS));
    }
  }

  private clearAuthCookies(res: Response) {
    const opts = this.buildCookieOptions();
    res.clearCookie(REFRESH_COOKIE_NAME, opts);
    res.clearCookie(ACCESS_COOKIE_NAME, opts);
    res.clearCookie(REFRESH_COOKIE_NAME, { ...opts, path: '/api' });
    res.clearCookie(ACCESS_COOKIE_NAME, { ...opts, path: '/api' });
  }

  private sanitizeAuthResponse<T extends { refreshToken?: string }>(result: T): Omit<T, 'refreshToken'> {
    const safe = { ...result };
    delete safe.refreshToken;
    return safe;
  }

  @Post('register')
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user account with rotating refresh cookie' })
  @ApiResponse({ status: 201, description: 'User registered with JWT and HttpOnly refresh cookie' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.register(dto, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('login')
  @RateLimit(15, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with username/email, sets HttpOnly refresh cookie' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully with rotating token pair' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.login(dto, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with Google Auth, sets HttpOnly refresh cookie' })
  @ApiResponse({ status: 200, description: 'Google authenticated successfully' })
  async googleLogin(
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.googleLogin(dto, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('orcid')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify ORCID iD record and issue signed Cambium JWT pair' })
  @ApiResponse({ status: 200, description: 'ORCID authenticated successfully' })
  async orcidLogin(
    @Body() dto: OrcidLoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.orcidLogin(dto, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('github')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange GitHub OAuth code and issue signed Cambium JWT pair' })
  @ApiResponse({ status: 200, description: 'GitHub authenticated successfully' })
  async githubLogin(
    @Body() dto: GithubLoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.githubLogin(dto, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('forgot-password')
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a 6-digit password reset OTP via email' })
  @ApiResponse({ status: 200, description: 'Generic confirmation returned to prevent enumeration' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('verify-otp')
  @RateLimit(10, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 6-digit password reset OTP and issue single-use resetToken' })
  @ApiResponse({ status: 200, description: 'OTP verified and resetToken issued' })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Post('reset-password')
  @RateLimit(5, 60)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete password reset using resetToken and revoke old sessions' })
  @ApiResponse({ status: 200, description: 'Password updated and old sessions revoked' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate and refresh JWT access token using HttpOnly cookie or body token' })
  @ApiBody({ required: false, schema: { properties: { refreshToken: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Refreshed access token and rotated refresh cookie' })
  async refreshSession(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body('refreshToken') bodyRefreshToken?: string,
  ) {
    const cookieToken = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : undefined;
    const token = cookieToken || bodyRefreshToken;

    const result = await this.authService.refreshSession(token);
    this.setAuthCookies(res, result.token, result.refreshToken);
    return this.sanitizeAuthResponse(result);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout user, blacklist refresh token in Redis, and clear cookies' })
  @ApiResponse({ status: 200, description: 'Tokens revoked in Redis and cookies cleared' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body('refreshToken') bodyRefreshToken?: string,
  ) {
    const cookieToken = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : undefined;
    const refreshToken = cookieToken || bodyRefreshToken;
    const authHeader = req.headers['authorization'];
    const bearerAccessToken = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : undefined;
    const cookieAccessToken = req.cookies ? req.cookies[ACCESS_COOKIE_NAME] : undefined;
    const accessToken = bearerAccessToken || cookieAccessToken;

    this.clearAuthCookies(res);
    return this.authService.logout(refreshToken, accessToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Authenticated user profile' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password for currently authenticated user' })
  @ApiResponse({ status: 200, description: 'Password updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid password or OAuth-only account' })
  @ApiResponse({ status: 401, description: 'Unauthorized or current password incorrect' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  @Post('revoke-sessions')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all other active sessions by incrementing tokenVersion' })
  @ApiResponse({ status: 200, description: 'Other sessions revoked and current session refreshed' })
  async revokeSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.revokeAllSessions(user.id, {
      userAgent: req?.headers?.['user-agent'] as string | undefined,
      ip: req?.ip || req?.socket?.remoteAddress,
    });
    this.setAuthCookies(res, result.token, result.refreshToken);
    return {
      success: result.success,
      message: result.message,
      tokenVersion: result.tokenVersion,
      token: result.token,
    };
  }
}
