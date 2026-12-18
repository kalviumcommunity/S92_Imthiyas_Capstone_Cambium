import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CRediTRole } from '../entities/project-member.entity';

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: CRediTRole })
  @IsEnum(CRediTRole)
  creditRole: CRediTRole;
}

export class LinkDoiDto {
  @ApiProperty({ example: '10.1038/s41586-024-00001-x' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  doi: string;
}

export class CreateWorkspaceDocumentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @IsIn(['MANUSCRIPT', 'PROPOSAL', 'NOTES', 'PROTOCOL'])
  docType?: 'MANUSCRIPT' | 'PROPOSAL' | 'NOTES' | 'PROTOCOL';

  @IsOptional()
  @IsString()
  @MaxLength(200000)
  content?: string;
}

export class UpdateWorkspaceDocumentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title?: string;

  @IsString()
  @MaxLength(200000)
  content: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  changeSummary?: string;
}

export class TransferOwnershipDto {
  @IsUUID()
  newOwnerId: string;
}
