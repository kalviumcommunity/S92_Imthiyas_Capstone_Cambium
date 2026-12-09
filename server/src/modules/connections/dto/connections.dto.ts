import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class RequestConnectionDto {
  @ApiProperty({ description: 'Target researcher UUID' })
  @IsUUID()
  addresseeId: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  academicContext?: string;
}

export class RespondConnectionDto {
  @ApiProperty()
  @IsBoolean()
  accept: boolean;
}
