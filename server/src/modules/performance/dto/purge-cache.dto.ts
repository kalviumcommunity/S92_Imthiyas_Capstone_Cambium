import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PurgeCacheDto {
  @ApiPropertyOptional({ description: 'Optional cache key prefix to invalidate' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  prefix?: string;
}
