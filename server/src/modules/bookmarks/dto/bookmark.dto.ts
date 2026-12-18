import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateBookmarkDto {
  @ApiProperty({ description: 'User UUID', example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', required: false })
  @IsUUID()
  @IsOptional()
  user?: string;

  @ApiProperty({ description: 'Research Opportunity UUID', example: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22' })
  @IsUUID()
  @IsNotEmpty()
  opportunity: string;
}

export class CreateSavedSearchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  query: string;

  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;

  @IsOptional()
  @IsIn(['NONE', 'DAILY', 'WEEKLY'])
  alertFrequency?: 'NONE' | 'DAILY' | 'WEEKLY';
}
