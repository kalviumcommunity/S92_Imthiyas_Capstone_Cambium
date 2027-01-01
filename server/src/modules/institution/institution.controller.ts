import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Optional,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InstitutionService } from './institution.service';
import { CreateDepartmentDto, OffboardMemberDto } from './dto/institution.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { PolicyGuard } from '../auth/guards/policy.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/authorization-policy.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { FeatureFlagService } from '../../common/config/feature-flags.service';

@ApiTags('Institutional Command Center')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PolicyGuard)
@Controller('api/v1/institution')
export class InstitutionController {
  constructor(
    private readonly institutionService: InstitutionService,
    @Optional() private readonly featureFlags?: FeatureFlagService,
  ) {}

  @Get('overview')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'Executive Research Command Center KPI overview (tenant-scoped)' })
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.institutionService.getCommandCentreOverview(user);
  }

  @Get('departments')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'List institutional research departments' })
  listDepartments(@CurrentUser() user: AuthenticatedUser) {
    return this.institutionService.listDepartments(user);
  }

  @Post('departments')
  @RequirePermission(Permission.INSTITUTION_MANAGE_DEPARTMENTS)
  @ApiOperation({ summary: 'Create institutional research department (Leadership / R&D Director)' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createDepartment(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.institutionService.createDepartment(user, dto);
  }

  @Post('members/offboard')
  @RequirePermission(Permission.INSTITUTION_MANAGE_MEMBERS)
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({
    summary: 'Offboard an institutional member, revoke active JWTs & workspaces, and disconnect WebSockets',
  })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  offboardMember(
    @Body() dto: OffboardMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.institutionService.offboardMember(user, dto);
  }

  @Get('flags')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'List tenant-aware platform feature flags' })
  getFeatureFlags(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      organizationId: user.organizationId || null,
      flags: this.featureFlags ? this.featureFlags.listFlags(user.organizationId) : {},
    };
  }

  @Get('export')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'Export structured institutional KPI & financial governance report' })
  async exportReport(@CurrentUser() user: AuthenticatedUser) {
    const overview = await this.institutionService.getCommandCentreOverview(user);
    return {
      reportType: 'CAMBIUM_INSTITUTIONAL_GOVERNANCE_SNAPSHOT',
      exportedAt: new Date().toISOString(),
      ...overview,
    };
  }
}
