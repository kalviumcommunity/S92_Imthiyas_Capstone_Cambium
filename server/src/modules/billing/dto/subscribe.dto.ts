import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotEquals,
} from 'class-validator';
import { SubscriptionTier } from '../entities/subscription.entity';

export class SubscribeDto {
  @ApiProperty({ enum: SubscriptionTier, example: SubscriptionTier.PRO })
  @IsEnum(SubscriptionTier)
  tier: SubscriptionTier;

  @ApiProperty({ enum: ['monthly', 'annual'], example: 'monthly' })
  @IsIn(['monthly', 'annual'])
  cycle: 'monthly' | 'annual';

  @ApiPropertyOptional({ enum: ['USD', 'INR'], example: 'USD' })
  @IsOptional()
  @IsIn(['USD', 'INR'])
  currency?: 'USD' | 'INR';

  @ApiPropertyOptional({
    description: 'Non-sensitive preview channel identifier only (never raw card/UPI credentials).',
    example: 'preview_card',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  paymentMethodId?: string;
}

export class AdjustCreditsDto {
  @ApiProperty({ description: 'Target user UUID' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Non-zero integer credit delta (negative deducts, positive grants).' })
  @IsInt()
  @NotEquals(0)
  @Min(-1000000)
  @Max(1000000)
  delta: number;

  @ApiProperty({ enum: ['ADMIN_ADJUSTMENT', 'REFUND', 'PLAN_ALLOCATION', 'EXPIRY_RESET'] })
  @IsIn(['ADMIN_ADJUSTMENT', 'REFUND', 'PLAN_ALLOCATION', 'EXPIRY_RESET'])
  reason: 'ADMIN_ADJUSTMENT' | 'REFUND' | 'PLAN_ALLOCATION' | 'EXPIRY_RESET';

  @ApiProperty({ description: 'Unique client-generated key preventing duplicate adjustments.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotencyKey: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}
