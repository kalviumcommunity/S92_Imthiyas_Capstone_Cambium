import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  UsePipes,
  ValidationPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProposalsService } from './proposals.service';
import {
  CreateProposalDto,
  UpdateProposalDto,
  CreateProposalReviewDto,
  SubmitProposalReviewStageDto,
} from './dto/institution.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { PolicyGuard } from '../auth/guards/policy.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/authorization-policy.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Research Proposals & Review Workflow')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PolicyGuard)
@Controller('api/v1/proposals')
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @Get()
  @RequirePermission(Permission.WORKSPACE_READ)
  @ApiOperation({ summary: 'List authorized research proposals' })
  listProposals(@CurrentUser() user: AuthenticatedUser) {
    return this.proposalsService.listProposals(user);
  }

  @Get(':id')
  @RequirePermission(Permission.WORKSPACE_READ)
  @ApiOperation({ summary: 'Retrieve proposal with revision history and peer reviews' })
  getProposal(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.proposalsService.getProposalDetails(id, user);
  }

  @Post()
  @RequirePermission(Permission.INSTITUTION_SUBMIT_PROPOSAL)
  @ApiOperation({ summary: 'Create a new persistent research proposal' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createProposal(@Body() dto: CreateProposalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.proposalsService.createProposal(user, dto);
  }

  @Put(':id')
  @RequirePermission(Permission.INSTITUTION_SUBMIT_PROPOSAL)
  @ApiOperation({ summary: 'Update proposal sections with optimistic locking and version snapshot' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  updateProposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProposalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.proposalsService.updateProposal(id, user, dto);
  }

  @Post(':id/submit-review')
  @RequirePermission(Permission.INSTITUTION_SUBMIT_PROPOSAL)
  @ApiOperation({ summary: 'Advance proposal into supervisor/internal/external review' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitProposalReviewStageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.proposalsService.submitForReview(id, user, dto.stage || 'SUPERVISOR_REVIEW');
  }

  @Post(':id/reviews')
  @RequirePermission(Permission.INSTITUTION_REVIEW_PROPOSAL)
  @ApiOperation({ summary: 'Record supervisor/internal/external review decision' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  recordReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateProposalReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.proposalsService.recordReviewDecision(id, user, dto);
  }
}
