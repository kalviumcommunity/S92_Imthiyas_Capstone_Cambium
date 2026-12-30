import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { BillingService } from './billing.service';
import { AdjustCreditsDto, SubscribeDto } from './dto/subscribe.dto';

@ApiTags('Billing & Subscriptions')
@ApiBearerAuth()
@Controller(['billing', 'api/billing', 'api/v1/billing'])
@UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  private requireUserId(req: any, user?: AuthenticatedUser): string {
    const id = user?.id || req?.user?.id || req?.user?.userId;
    if (!id || typeof id !== 'string') {
      throw new UnauthorizedException('Authenticated user identity required.');
    }
    return id;
  }

  @Post('subscribe')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({ summary: 'Create or update scholar subscription (disabled in production until payment provider verified)' })
  async subscribe(
    @Body() dto: SubscribeDto,
    @Req() req: any,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.billingService.createOrUpdateSubscription(this.requireUserId(req, user), dto);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'List billing invoices for the authenticated scholar' })
  async getInvoices(@Req() req: any, @CurrentUser() user?: AuthenticatedUser) {
    return this.billingService.getInvoices(this.requireUserId(req, user));
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'Retrieve a single invoice strictly owned by the authenticated scholar' })
  async getInvoiceById(
    @Param('id', ParseUUIDPipe) invoiceId: string,
    @Req() req: any,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.billingService.getInvoiceById(this.requireUserId(req, user), invoiceId);
  }

  @Get('subscription')
  @ApiOperation({ summary: 'Retrieve authoritative effective subscription, entitlements, and credits' })
  async getSubscription(@Req() req: any, @CurrentUser() user?: AuthenticatedUser) {
    return this.billingService.getSubscription(this.requireUserId(req, user));
  }

  @Get('entitlements')
  @ApiOperation({ summary: 'Retrieve authoritative feature entitlements and credit usage for caller' })
  async getEntitlements(@Req() req: any, @CurrentUser() user?: AuthenticatedUser) {
    const sub = await this.billingService.getSubscription(this.requireUserId(req, user));
    return {
      tier: sub.tier,
      status: sub.status,
      isExpired: sub.isExpired,
      entitlements: sub.entitlements,
      creditsUsed: sub.creditsUsed,
      creditsRemaining: sub.creditsRemaining,
    };
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Cancel the authenticated scholar subscription' })
  async cancelSubscription(@Req() req: any, @CurrentUser() user?: AuthenticatedUser) {
    return this.billingService.cancelSubscription(this.requireUserId(req, user));
  }

  @Get('credits/transactions')
  @ApiOperation({ summary: 'List recent credit ledger transactions for the authenticated scholar' })
  async getCreditTransactions(@Req() req: any, @CurrentUser() user?: AuthenticatedUser) {
    return this.billingService.getCreditTransactions(this.requireUserId(req, user));
  }

  @Post('credits/adjust')
  @UseGuards(RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Adjust a user credit balance (SuperAdmin only, idempotent, audited)' })
  async adjustCredits(
    @Body() dto: AdjustCreditsDto,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    return this.billingService.adjustCredits(admin, dto);
  }
}
