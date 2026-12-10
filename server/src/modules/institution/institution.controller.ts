import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { InstitutionService } from './institution.service';
import { CreateDepartmentDto } from './dto/institution.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { PolicyGuard } from '../auth/guards/policy.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/authorization-policy.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Institutional Command Centre')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PolicyGuard)
@Controller('api/v1/institution')
export class InstitutionController {
  constructor(private readonly institutionService: InstitutionService) {}

  @Get('overview')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'Executive Research Command Centre KPI overview (tenant-scoped)' })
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
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  createDepartment(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.institutionService.createDepartment(user, dto);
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
