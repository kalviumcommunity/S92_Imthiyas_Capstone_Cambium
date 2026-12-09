import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class TriggerIngestionDto {
  @ApiPropertyOptional({ enum: ['grants_gov', 'openalex', 'arxiv', 'crossref', 'doaj', 'all'] })
  @IsOptional()
  @IsIn(['grants_gov', 'openalex', 'arxiv', 'crossref', 'doaj', 'all'])
  source?: 'grants_gov' | 'openalex' | 'arxiv' | 'crossref' | 'doaj' | 'all';

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  async?: boolean;
}
