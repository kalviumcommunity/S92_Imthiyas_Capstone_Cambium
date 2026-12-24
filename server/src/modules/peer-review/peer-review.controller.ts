import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  UseGuards,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsIn,
  IsNumber,
  Min,
  Max,
  IsOptional,
  IsObject,
} from 'class-validator';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';

export class AssignReviewerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  manuscriptRef: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  abstract?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  reviewerId: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  blindAlias?: string;
}

export class SubmitPeerEvaluationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  manuscriptRef: string;

  @IsIn(['accept', 'minor', 'major', 'reject'])
  verdict: 'accept' | 'minor' | 'major' | 'reject';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  originalityScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  rigorScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  reproducibilityScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  thoroughnessScore?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  comments?: string;
}

export class SaveCreditMatrixDto {
  @IsObject()
  matrix: Record<string, 'lead' | 'supporting' | 'none'>;
}

@ApiTags('Blind Peer Review & CRediT Matrix')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/peer-review', 'api/v1/peer-review'])
export class PeerReviewController {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  private normalizeManuscriptRef(raw: string): string {
    const clean = (raw || '').trim();
    if (!/^[A-Za-z0-9._-]{3,120}$/.test(clean)) {
      throw new BadRequestException('Invalid manuscript reference format.');
    }
    return clean;
  }

  @Get('evaluations/:manuscriptRef')
  @ApiOperation({ summary: 'Retrieve authenticated referee evaluation for a blinded manuscript' })
  async getMyEvaluation(
    @Param('manuscriptRef') rawRef: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(rawRef);
    const rows = await this.dataSource.query(
      `SELECT id, manuscript_ref, verdict, originality_score, rigor_score,
              reproducibility_score, thoroughness_score, comments, updated_at
       FROM public.peer_review_evaluations
       WHERE manuscript_ref = $1 AND reviewer_id = $2
       LIMIT 1`,
      [manuscriptRef, user.id],
    );

    return {
      success: true,
      data: rows?.[0] || null,
    };
  }

  @Post('evaluations')
  @ApiOperation({ summary: 'Persist confidential double-blind referee evaluation to PostgreSQL' })
  async submitEvaluation(
    @Body() dto: SubmitPeerEvaluationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(dto.manuscriptRef);
    const rows = await this.dataSource.query(
      `INSERT INTO public.peer_review_evaluations (
         manuscript_ref, reviewer_id, verdict,
         originality_score, rigor_score, reproducibility_score, thoroughness_score,
         comments, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
       ON CONFLICT (manuscript_ref, reviewer_id) DO UPDATE
         SET verdict = EXCLUDED.verdict,
             originality_score = EXCLUDED.originality_score,
             rigor_score = EXCLUDED.rigor_score,
             reproducibility_score = EXCLUDED.reproducibility_score,
             thoroughness_score = EXCLUDED.thoroughness_score,
             comments = EXCLUDED.comments,
             updated_at = NOW()
       RETURNING id, manuscript_ref, verdict, originality_score, rigor_score,
                 reproducibility_score, thoroughness_score, comments, updated_at`,
      [
        manuscriptRef,
        user.id,
        dto.verdict,
        dto.originalityScore ?? 8.5,
        dto.rigorScore ?? 9.0,
        dto.reproducibilityScore ?? 9.5,
        dto.thoroughnessScore ?? 8.0,
        (dto.comments || '').trim(),
      ],
    );

    return {
      success: true,
      message: 'Confidential evaluation saved.',
      data: rows[0],
    };
  }

  @Get('credit-matrix/:manuscriptRef')
  @ApiOperation({ summary: 'Retrieve persisted 14-role CRediT author contribution matrix' })
  async getCreditMatrix(
    @Param('manuscriptRef') rawRef: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(rawRef);
    const rows = await this.dataSource.query(
      `SELECT id, manuscript_ref, matrix_json, updated_at
       FROM public.peer_review_credit_matrices
       WHERE manuscript_ref = $1 AND owner_id = $2
       LIMIT 1`,
      [manuscriptRef, user.id],
    );

    return {
      success: true,
      data: rows?.[0] || null,
    };
  }

  @Put('credit-matrix/:manuscriptRef')
  @ApiOperation({ summary: 'Persist 14-role CRediT author contribution matrix to PostgreSQL' })
  async saveCreditMatrix(
    @Param('manuscriptRef') rawRef: string,
    @Body() dto: SaveCreditMatrixDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(rawRef);
    const sanitized: Record<string, 'lead' | 'supporting' | 'none'> = {};
    for (const [k, v] of Object.entries(dto.matrix || {})) {
      if (/^\d{1,2}-\d{1,2}$/.test(k) && (v === 'lead' || v === 'supporting' || v === 'none')) {
        sanitized[k] = v;
      }
    }

    const rows = await this.dataSource.query(
      `INSERT INTO public.peer_review_credit_matrices (
         manuscript_ref, owner_id, matrix_json, updated_at
       )
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (manuscript_ref, owner_id) DO UPDATE
         SET matrix_json = EXCLUDED.matrix_json,
             updated_at = NOW()
       RETURNING id, manuscript_ref, matrix_json, updated_at`,
      [manuscriptRef, user.id, JSON.stringify(sanitized)],
    );

    return {
      success: true,
      message: 'CRediT matrix saved.',
      data: rows[0],
    };
  }

  @Get('assignments')
  @ApiOperation({ summary: 'List blinded manuscript assignments for the authenticated referee (author_id always redacted)' })
  async listAssignments(@CurrentUser() user: AuthenticatedUser) {
    const rows = await this.dataSource.query(
      `SELECT id, manuscript_ref, title, abstract, blind_alias, status, created_at, updated_at
       FROM public.peer_review_assignments
       WHERE reviewer_id = $1 AND status <> 'REVOKED'
       ORDER BY created_at DESC
       LIMIT 50`,
      [user.id],
    );
    return {
      success: true,
      count: rows.length,
      data: rows,
    };
  }

  @Post('assignments')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.RD_DIRECTOR, UserRole.UNIVERSITY_LEADERSHIP)
  @ApiOperation({ summary: 'Assign a double-blind referee to a manuscript (editorial roles only)' })
  async assignReviewer(
    @Body() dto: AssignReviewerDto,
    @CurrentUser() editor: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(dto.manuscriptRef);
    const rows = await this.dataSource.query(
      `INSERT INTO public.peer_review_assignments (
         manuscript_ref, title, abstract, reviewer_id, assigned_by, blind_alias, status, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'ASSIGNED', NOW(), NOW())
       RETURNING id, manuscript_ref, title, abstract, blind_alias, status, created_at`,
      [
        manuscriptRef,
        dto.title.trim(),
        (dto.abstract || '').trim(),
        dto.reviewerId.trim(),
        editor.id,
        (dto.blindAlias || 'Anonymous Reviewer').trim(),
      ],
    );
    return {
      success: true,
      message: 'Blind reviewer assigned.',
      data: rows[0],
    };
  }
}
