import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class ToggleReactionDto {
  @ApiPropertyOptional({ enum: ['like', 'endorse', 'save', 'bookmark', 'cite'] })
  @IsOptional()
  @IsIn(['like', 'endorse', 'save', 'bookmark', 'cite'])
  type?: string;
}
