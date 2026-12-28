import { Controller, Post, Get, Body, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Idempotent } from '../../common/decorators/idempotent.decorator';
import { BillingService } from './billing.service';
import { SubscribeDto } from './dto/subscribe.dto';

@ApiTags('Billing & Subscriptions')
@ApiBearerAuth()
@Controller(['billing', 'api/billing', 'api/v1/billing'])
@UseGuards(JwtAuthGuard)
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('subscribe')
  @Idempotent({ required: false, ttlSeconds: 86400 })
  @ApiOperation({ summary: 'Create or upgrade scholar subscription' })
  async subscribe(@Body() dto: SubscribeDto, @Req() req: any) {
    const userId = req.user?.id || req.user?.userId;
    return this.billingService.createOrUpdateSubscription(userId, dto);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'List billing invoices for the authenticated scholar' })
  async getInvoices(@Req() req: any) {
    const userId = req.user?.id || req.user?.userId;
    return this.billingService.getInvoices(userId);
  }

  @Get('subscription')
  @ApiOperation({ summary: 'Retrieve active subscription details for the authenticated scholar' })
  async getSubscription(@Req() req: any) {
    const userId = req.user?.id || req.user?.userId;
    return this.billingService.getSubscription(userId);
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Cancel the authenticated scholar subscription' })
  async cancelSubscription(@Req() req: any) {
    const userId = req.user?.id || req.user?.userId;
    return this.billingService.cancelSubscription(userId);
  }
}
