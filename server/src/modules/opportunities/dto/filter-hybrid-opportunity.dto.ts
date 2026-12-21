import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { OpportunityType } from '../entities/research-opportunity.entity';

export class FilterHybridOpportunityDto {
  @ApiPropertyOptional({ description: 'Free-text semantic & keyword query', default: '' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  q?: string = '';

  @ApiPropertyOptional({ description: 'Max ranked results (1-100)', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: OpportunityType })
  @IsOptional()
  @IsEnum(OpportunityType)
  type?: OpportunityType;

  @ApiPropertyOptional({ description: 'Filter by funder or organization name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  funder?: string;
}
