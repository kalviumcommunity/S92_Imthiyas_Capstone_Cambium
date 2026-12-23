import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { AuthVerificationOtp } from './entities/auth-verification-otp.entity';
import { EmailModule } from '../email/email.module';
import { ResearchInterest } from '../users/entities/research-interest.entity';
import { InstitutionMembership } from '../institution/entities/institution-membership.entity';
import { GroupProject } from '../projects/entities/group-project.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { Subscription } from '../billing/entities/subscription.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { SettingsSecurityController } from './settings-security.controller';
import { AuthorizationPolicyService } from './authorization-policy.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PolicyGuard } from './guards/policy.guard';
import { SubscriptionGuard } from './guards/subscription.guard';

import { SamlModule } from './saml/saml.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      AuthVerificationOtp,
      ResearchInterest,
      InstitutionMembership,
      GroupProject,
      ProjectMember,
      Subscription,
    ]),
    EmailModule,
    SamlModule,
  ],
  controllers: [AuthController, SettingsSecurityController],
  providers: [
    AuthService,
    AuthorizationPolicyService,
    JwtAuthGuard,
    RolesGuard,
    PolicyGuard,
    SubscriptionGuard,
  ],
  exports: [
    AuthService,
    AuthorizationPolicyService,
    JwtAuthGuard,
    RolesGuard,
    PolicyGuard,
    SubscriptionGuard,
    SamlModule,
  ],
})
export class AuthModule {}
