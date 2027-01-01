import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  UsePipes,
  ValidationPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { FundingService } from './funding.service';
import {
  CreateFundingAccountDto,
  CreateExpenseRequestDto,
  TransitionAccountStateDto,
  RejectExpenseDto,
} from './dto/institution.dto';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { PolicyGuard } from '../auth/guards/policy.guard';
import { RequirePermission } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/authorization-policy.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Research Funding & Financial Governance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PolicyGuard)
@Controller('api/v1/funding')
export class FundingController {
  constructor(private readonly fundingService: FundingService) {}

  @Get('accounts')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'List department/project-scoped funding accounts and line-item budgets' })
  listAccounts(@CurrentUser() user: AuthenticatedUser) {
    return this.fundingService.listAccounts(user);
  }

  @Post('accounts')
  @RequirePermission(Permission.INSTITUTION_MANAGE_FUNDING)
  @ApiOperation({ summary: 'Register a sanctioned funding account with category line allocations' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createAccount(@Body() dto: CreateFundingAccountDto, @CurrentUser() user: AuthenticatedUser) {
    return this.fundingService.createAccount(user, dto);
  }

  @Patch('accounts/:id/state')
  @RequirePermission(Permission.INSTITUTION_MANAGE_FUNDING)
  @ApiOperation({ summary: 'Transition grant financial state (REQUESTED/APPROVED/SANCTIONED/RECEIVED/CLOSED)' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  updateState(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionAccountStateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fundingService.updateFinancialState(id, user, dto.financialState);
  }

  @Get('expenses')
  @RequirePermission(Permission.INSTITUTION_READ_OVERVIEW)
  @ApiOperation({ summary: 'List purchase & expense requests within tenant scope' })
  listExpenses(@CurrentUser() user: AuthenticatedUser) {
    return this.fundingService.listExpenses(user);
  }

  @Post('expenses')
  @RequirePermission(Permission.INSTITUTION_SUBMIT_PROPOSAL)
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({ summary: 'Submit purchase request committing available grant funds atomically' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  createExpense(@Body() dto: CreateExpenseRequestDto, @CurrentUser() user: AuthenticatedUser) {
    return this.fundingService.createExpenseRequest(user, dto);
  }

  @Post('expenses/:id/approve')
  @RequirePermission(Permission.INSTITUTION_APPROVE_EXPENSE)
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({ summary: 'Approve committed expense request (Finance Officer / R&D Director)' })
  approveExpense(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.fundingService.settleExpense(id, user, true);
  }

  @Post('expenses/:id/reject')
  @RequirePermission(Permission.INSTITUTION_APPROVE_EXPENSE)
  @ApiOperation({ summary: 'Reject committed expense request and release funds back to available pool' })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  rejectExpense(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectExpenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fundingService.settleExpense(id, user, false, dto.reason);
  }
}
