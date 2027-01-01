import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ExecutionComplianceService } from './execution-compliance.service';
import {
  CreateMilestoneDto,
  CreateComplianceProtocolDto,
  ReviewComplianceProtocolDto,
  CreateProjectRiskDto,
} from './dto/institution.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { PolicyGuard } from '../auth/guards/policy.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/authorization-policy.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Project Execution & Research Compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PolicyGuard)
@Controller('api/v1')
export class ExecutionComplianceController {
  constructor(private readonly service: ExecutionComplianceService) {}

  @Get('milestones')
  @RequirePermission(Permission.WORKSPACE_READ)
  @ApiOperation({ summary: 'List project milestones and deliverables' })
  listMilestones(@Query('projectId') projectId: string | undefined, @CurrentUser() user: AuthenticatedUser) {
    return this.service.listMilestones(projectId, user);
  }

  @Post('milestones')
  @RequirePermission(Permission.WORKSPACE_CREATE)
  @ApiOperation({ summary: 'Create a trackable project milestone or deliverable' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createMilestone(@Body() dto: CreateMilestoneDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createMilestone(user, dto);
  }

  @Put('milestones/:id/complete')
  @RequirePermission(Permission.WORKSPACE_CREATE)
  @ApiOperation({ summary: 'Sign off milestone completion' })
  completeMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.completeMilestone(id, user);
  }

  @Get('risks')
  @RequirePermission(Permission.WORKSPACE_READ)
  @ApiOperation({ summary: 'List project risk register entries' })
  listRisks(@Query('projectId') projectId: string | undefined, @CurrentUser() user: AuthenticatedUser) {
    return this.service.listRisks(projectId, user);
  }

  @Post('risks')
  @RequirePermission(Permission.WORKSPACE_CREATE)
  @ApiOperation({ summary: 'Record a project risk and mitigation plan' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createRisk(@Body() dto: CreateProjectRiskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createRisk(user, dto);
  }

  @Get('compliance/protocols')
  @RequirePermission(Permission.INSTITUTION_SUBMIT_COMPLIANCE)
  @ApiOperation({ summary: 'List tenant-scoped IRB / IAEC / Biosafety / DMP / COI protocols' })
  listComplianceProtocols(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listComplianceProtocols(user);
  }

  @Post('compliance/protocols')
  @RequirePermission(Permission.INSTITUTION_SUBMIT_COMPLIANCE)
  @ApiOperation({ summary: 'Submit ethics or compliance protocol with supporting evidence' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  submitComplianceProtocol(
    @Body() dto: CreateComplianceProtocolDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.submitComplianceProtocol(user, dto);
  }

  @Put('compliance/protocols/:id/review')
  @RequirePermission(Permission.INSTITUTION_REVIEW_COMPLIANCE)
  @ApiOperation({ summary: 'Record authorized Compliance Officer review decision' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  reviewComplianceProtocol(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewComplianceProtocolDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.reviewComplianceProtocol(id, user, dto);
  }
}
