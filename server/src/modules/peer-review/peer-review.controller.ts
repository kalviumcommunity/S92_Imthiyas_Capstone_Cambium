import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  Inject,
  ParseUUIDPipe,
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
  IsUUID,
  IsISO8601,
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

  @IsUUID()
  reviewerId: string;

  @IsUUID()
  authorId: string;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  blindAlias?: string;
}

export class EditorialDecisionDto {
  @IsIn(['accept', 'minor', 'major', 'reject'])
  decision: 'accept' | 'minor' | 'major' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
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

  private extractReturningRows(res: any): any[] {
    if (Array.isArray(res) && Array.isArray(res[0])) return res[0];
    return Array.isArray(res) ? res : [];
  }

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
    const runSubmit = async (query: (sql: string, params?: any[]) => Promise<any>) => {
      const assignmentRows = await query(
        `SELECT id, author_id, status, expires_at
         FROM public.peer_review_assignments
         WHERE manuscript_ref = $1
           AND reviewer_id = $2
           AND status <> 'REVOKED'
           AND (expires_at IS NULL OR expires_at > NOW())
         LIMIT 1
         FOR UPDATE`,
        [manuscriptRef, user.id],
      );
      const assignment = assignmentRows?.[0];
      if (!assignment) {
        throw new ForbiddenException(
          'Access denied: no active peer review assignment found for this manuscript.',
        );
      }
      if (assignment.expires_at && new Date(assignment.expires_at).getTime() <= Date.now()) {
        throw new ForbiddenException(
          'Access denied: peer review assignment has expired.',
        );
      }
      if (assignment.status === 'DECIDED') {
        throw new ForbiddenException(
          'This peer review assignment has already received a final editorial decision.',
        );
      }
      if (assignment.author_id && assignment.author_id === user.id) {
        throw new ForbiddenException(
          'Conflict of interest: manuscript authors cannot submit a peer evaluation for their own work.',
        );
      }

      const rows = await query(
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

      const marked = await query(
        `UPDATE public.peer_review_assignments
         SET status = 'SUBMITTED', updated_at = NOW()
         WHERE id = $1
           AND status IN ('ASSIGNED', 'SUBMITTED')
           AND (expires_at IS NULL OR expires_at > NOW())
         RETURNING id`,
        [assignment.id],
      );
      if (marked !== undefined && this.extractReturningRows(marked).length === 0) {
        throw new ConflictException(
          'Peer review assignment state changed or expired; evaluation was not saved.',
        );
      }

      return rows[0];
    };

    const saved =
      typeof (this.dataSource as any).transaction === 'function'
        ? await this.dataSource.transaction((manager) =>
            runSubmit((sql, params) => manager.query(sql, params)),
          )
        : await runSubmit((sql, params) => this.dataSource.query(sql, params));

    return {
      success: true,
      message: 'Confidential evaluation saved.',
      data: saved,
    };
  }

  @Get('credit-matrix/:manuscriptRef')
  @ApiOperation({ summary: 'Retrieve persisted 14-role CRediT author contribution matrix' })
  async getCreditMatrix(
    @Param('manuscriptRef') rawRef: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(rawRef);
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const isOrgEditorial =
      user.role === UserRole.RD_DIRECTOR ||
      user.role === UserRole.UNIVERSITY_LEADERSHIP ||
      user.role === UserRole.COMPLIANCE_OFFICER;

    let rows: any[];
    if (isSuperAdmin) {
      rows = await this.dataSource.query(
        `SELECT id, manuscript_ref, owner_id, organization_id, matrix_json, updated_at
         FROM public.peer_review_credit_matrices
         WHERE manuscript_ref = $1
         ORDER BY updated_at DESC
         LIMIT 1`,
        [manuscriptRef],
      );
    } else if (isOrgEditorial) {
      if (!user.organizationId) {
        return { success: true, data: null };
      }
      rows = await this.dataSource.query(
        `SELECT id, manuscript_ref, owner_id, organization_id, matrix_json, updated_at
         FROM public.peer_review_credit_matrices
         WHERE manuscript_ref = $1
           AND organization_id IS NOT NULL
           AND organization_id = $2
         ORDER BY updated_at DESC
         LIMIT 1`,
        [manuscriptRef, user.organizationId],
      );
    } else {
      rows = await this.dataSource.query(
        `SELECT id, manuscript_ref, matrix_json, updated_at
         FROM public.peer_review_credit_matrices
         WHERE manuscript_ref = $1 AND owner_id = $2
         LIMIT 1`,
        [manuscriptRef, user.id],
      );
    }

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
         manuscript_ref, owner_id, organization_id, matrix_json, updated_at
       )
       VALUES ($1, $2, $3, $4::jsonb, NOW())
       ON CONFLICT (manuscript_ref, owner_id) DO UPDATE
         SET matrix_json = EXCLUDED.matrix_json,
             updated_at = NOW()
       RETURNING id, manuscript_ref, matrix_json, updated_at`,
      [manuscriptRef, user.id, user.organizationId || null, JSON.stringify(sanitized)],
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
      `SELECT id, manuscript_ref, title, abstract, blind_alias, status, expires_at, created_at, updated_at
       FROM public.peer_review_assignments
       WHERE reviewer_id = $1
         AND status <> 'REVOKED'
         AND (expires_at IS NULL OR expires_at > NOW())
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
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.RD_DIRECTOR,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.DEPARTMENT_HEAD,
  )
  @ApiOperation({ summary: 'Assign a double-blind referee to a manuscript (editorial roles only)' })
  async assignReviewer(
    @Body() dto: AssignReviewerDto,
    @CurrentUser() editor: AuthenticatedUser,
  ) {
    const manuscriptRef = this.normalizeManuscriptRef(dto.manuscriptRef);
    const reviewerId = dto.reviewerId.trim();
    const authorId = (dto.authorId || '').trim();

    if (!authorId) {
      throw new BadRequestException('authorId is required to assign a blind reviewer.');
    }
    if (authorId === reviewerId) {
      throw new BadRequestException(
        'Conflict of interest: a manuscript author cannot be assigned as their own blind reviewer.',
      );
    }
    if (editor.id === authorId && editor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Conflict of interest: editors cannot assign reviewers to their own manuscript.',
      );
    }

    const isSuperAdmin = editor.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !editor.organizationId) {
      throw new ForbiddenException(
        'Institutional affiliation is required to assign a peer reviewer.',
      );
    }

    let expiresAtIso: string | null = null;
    if (dto.expiresAt) {
      const parsed = new Date(dto.expiresAt);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        throw new BadRequestException('expiresAt must be a valid future timestamp.');
      }
      expiresAtIso = parsed.toISOString();
    }

    const participantRows = await this.dataSource.query(
      `SELECT id, organization_id FROM public.users WHERE id = ANY($1::uuid[])`,
      [[authorId, reviewerId]],
    );
    const authorRow = participantRows?.find((r: any) => r.id === authorId);
    const reviewerRow = participantRows?.find((r: any) => r.id === reviewerId);
    if (!authorRow) {
      throw new NotFoundException('Manuscript author not found.');
    }
    if (!reviewerRow) {
      throw new NotFoundException('Assigned reviewer not found.');
    }
    if (!isSuperAdmin && authorRow.organization_id !== editor.organizationId) {
      throw new ForbiddenException(
        'Access denied: editors can only assign reviewers for manuscripts authored within their institution.',
      );
    }

    const orgId = isSuperAdmin
      ? authorRow.organization_id || editor.organizationId || null
      : editor.organizationId!;

    let rows: any[];
    try {
      rows = await this.dataSource.query(
        `INSERT INTO public.peer_review_assignments (
           manuscript_ref, title, abstract, author_id, reviewer_id, assigned_by,
           organization_id, expires_at, blind_alias, status, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ASSIGNED', NOW(), NOW())
         RETURNING id, manuscript_ref, title, abstract, blind_alias, status, expires_at, created_at`,
        [
          manuscriptRef,
          dto.title.trim(),
          (dto.abstract || '').trim(),
          authorId,
          reviewerId,
          editor.id,
          orgId,
          expiresAtIso,
          (dto.blindAlias || 'Anonymous Reviewer').trim(),
        ],
      );
    } catch (err: any) {
      if (err?.code === '23505' || err?.driverError?.code === '23505') {
        throw new ConflictException(
          'An active peer review assignment already exists for this manuscript and reviewer.',
        );
      }
      throw err;
    }
    return {
      success: true,
      message: 'Blind reviewer assigned.',
      data: rows[0],
    };
  }

  @Post('assignments/:id/decision')
  @UseGuards(RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.RD_DIRECTOR,
    UserRole.DEPARTMENT_HEAD,
  )
  @ApiOperation({ summary: 'Record an editorial decision on a submitted peer review assignment' })
  async recordDecision(
    @Param('id', ParseUUIDPipe) assignmentId: string,
    @Body() dto: EditorialDecisionDto,
    @CurrentUser() editor: AuthenticatedUser,
  ) {
    const existing = await this.dataSource.query(
      `SELECT id, status, author_id, reviewer_id, assigned_by, organization_id
       FROM public.peer_review_assignments
       WHERE id = $1
       LIMIT 1`,
      [assignmentId],
    );
    const assignment = existing?.[0];
    if (!assignment) {
      throw new NotFoundException('Peer review assignment not found.');
    }
    if (assignment.author_id && assignment.author_id === editor.id) {
      throw new ForbiddenException(
        'Conflict of interest: manuscript authors cannot record editorial decisions on their own submission.',
      );
    }
    if (
      assignment.reviewer_id &&
      assignment.reviewer_id === editor.id &&
      editor.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Conflict of interest: assigned reviewers cannot record the final editorial decision on their own review.',
      );
    }

    const isSuperAdmin = editor.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin) {
      const isEditorialRole =
        editor.role === UserRole.UNIVERSITY_LEADERSHIP ||
        editor.role === UserRole.RD_DIRECTOR ||
        editor.role === UserRole.DEPARTMENT_HEAD;
      const isAssigner = Boolean(assignment.assigned_by && assignment.assigned_by === editor.id);

      if (assignment.organization_id) {
        if (!editor.organizationId || editor.organizationId !== assignment.organization_id) {
          throw new ForbiddenException(
            'Access denied: editorial decisions require membership in the assignment institution.',
          );
        }
        if (!isEditorialRole && !isAssigner) {
          throw new ForbiddenException('Insufficient authority to record an editorial decision.');
        }
      } else if (!isAssigner) {
        throw new ForbiddenException(
          'Access denied: only the assigning editor or a platform administrator can decide unassigned-org reviews.',
        );
      }
    }

    if (assignment.status !== 'SUBMITTED') {
      throw new ConflictException(
        `Editorial decision requires status 'SUBMITTED' (current status: '${assignment.status}').`,
      );
    }

    const updated = await this.dataSource.query(
      `UPDATE public.peer_review_assignments
       SET status = 'DECIDED',
           decision = $2,
           decision_notes = $3,
           decided_by = $4,
           decided_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND status = 'SUBMITTED'
       RETURNING id, manuscript_ref, title, blind_alias, status, decision, decision_notes, decided_at, updated_at`,
      [assignmentId, dto.decision, (dto.notes || '').trim(), editor.id],
    );

    const updatedRows = this.extractReturningRows(updated);
    if (!updatedRows[0]) {
      throw new ConflictException('Assignment state changed concurrently; decision was not recorded.');
    }

    return {
      success: true,
      message: 'Editorial decision recorded.',
      data: updatedRows[0],
    };
  }
}
