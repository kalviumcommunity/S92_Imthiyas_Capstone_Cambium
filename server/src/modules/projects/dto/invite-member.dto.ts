import { IsEmail, IsOptional, IsString, IsEnum } from 'class-validator';
import { CRediTRole } from '../entities/project-member.entity';

export class InviteMemberDto {
  @IsString()
  @IsOptional()
  userId?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsEnum(CRediTRole)
  @IsOptional()
  creditRole?: CRediTRole;
}
