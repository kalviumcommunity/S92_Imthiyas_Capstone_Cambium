import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { ReportReason } from '../entities/community-report.entity';

export class CreateCommunityReportDto {
  @IsIn([
    'MISINFORMATION',
    'PLAGIARISM',
    'HARASSMENT',
    'SPAM',
    'FABRICATED_CITATION',
    'OTHER',
  ])
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;
}

export class ResolveCommunityReportDto {
  @IsIn(['QUARANTINE', 'DISMISS', 'RESTORE'])
  decision: 'QUARANTINE' | 'DISMISS' | 'RESTORE';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  resolutionNote?: string;
}
