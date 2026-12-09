import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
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
