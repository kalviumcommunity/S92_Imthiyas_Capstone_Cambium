import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  IsArray,
  Matches,
  ArrayMaxSize,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'researcher42' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Username may contain only letters, numbers, dots, underscores, and hyphens',
  })
  username: string;

  @ApiProperty({ example: 'Dr. Jane Smith' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'janesmith@mit.edu' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'StrongPass123!', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({ example: 'MIT Media Lab' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  institution?: string;

  @ApiPropertyOptional({ type: [String], example: ['Deep Learning', 'Quantum Computing'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  researchInterests?: string[];

  @ApiPropertyOptional({ description: 'Optional organization invitation token from /settings invite email' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  inviteToken?: string;
}

export class LoginDto {
  @ApiPropertyOptional({ example: 'researcher42' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  username?: string;

  @ApiPropertyOptional({ example: 'janesmith@mit.edu' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({ example: '482910', description: '6-digit RFC 6238 TOTP code (required when 2FA is enabled)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Authenticator code must be a 6-digit number' })
  totpCode?: string;
}

export class OrcidLoginDto {
  @ApiProperty({ example: '0000-0002-1825-0097' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, {
    message: 'ORCID iD must match XXXX-XXXX-XXXX-XXXX',
  })
  orcid: string;

  @ApiPropertyOptional({ description: 'OAuth 2.0 authorization code issued by ORCID (required in production)' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  code?: string;

  @ApiPropertyOptional({ description: 'OAuth 2.0 redirect_uri registered with ORCID' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  redirectUri?: string;

  @ApiPropertyOptional({ example: 'Dr. Josiah Carberry' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: 'Brown University' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  institution?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  researchInterests?: string[];
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'CurrentPass123!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty({ example: 'UpdatedStrongPass456!', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters long' })
  @MaxLength(128)
  newPassword: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'janesmith@mit.edu' })
  @IsEmail({}, { message: 'Please enter a valid email address' })
  @IsNotEmpty()
  @MaxLength(255)
  email: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: 'janesmith@mit.edu' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, { message: 'Verification code must be a 6-digit number' })
  otp: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Single-use password reset token returned by /auth/verify-otp' })
  @IsString()
  @IsNotEmpty()
  resetToken: string;

  @ApiProperty({ example: 'UpdatedStrongPass456!', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters long' })
  @MaxLength(128)
  newPassword: string;
}

export class GithubLoginDto {
  @ApiProperty({ description: 'GitHub OAuth authorization code' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiPropertyOptional({ description: 'Optional redirect URI used in OAuth authorize call' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  redirectUri?: string;
}
