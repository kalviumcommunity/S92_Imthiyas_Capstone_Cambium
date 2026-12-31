import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  INestApplication,
  Module,
  ValidationPipe,
  ConflictException,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { RedisService } from '../common/redis/redis.service';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../modules/auth/guards/roles.guard';
import { getJwtSecret } from '../modules/auth/jwt.config';
import { UserRole } from '../modules/users/entities/user.entity';
import { OpportunitiesController } from '../modules/opportunities/opportunities.controller';
import { OpportunitiesService } from '../modules/opportunities/opportunities.service';
import { HybridSearchService } from '../modules/opportunities/hybrid-search.service';
import { CloudflarePurgeService } from '../common/services/cloudflare-purge.service';
import {
  UpdateOpportunityDto,
  AssignTagsDto,
} from '../modules/opportunities/dto/opportunity.dto';
import { OpportunitiesService as RealOppService } from '../modules/opportunities/opportunities.service';
import { IngestionController } from '../modules/ingestion/ingestion.controller';
import { IngestionService } from '../modules/ingestion/ingestion.service';
import { TriggerIngestionDto } from '../modules/ingestion/dto/trigger-ingestion.dto';
import { PerformanceController } from '../modules/performance/performance.controller';
import { MultiTierCacheService } from '../modules/performance/multi-tier-cache.service';
import { PurgeCacheDto } from '../modules/performance/dto/purge-cache.dto';
import { TelemetryController } from '../common/telemetry/telemetry.controller';
import { TelemetryService } from '../common/telemetry/telemetry.service';
import { ExecutionComplianceController } from '../modules/institution/execution-compliance.controller';
import { ExecutionComplianceService } from '../modules/institution/execution-compliance.service';
import { CreateProjectRiskDto } from '../modules/institution/dto/institution.dto';

function ensureMetadata(target: any, paramTypes: any[], methodKey?: string) {
  if (methodKey) {
    if (!Reflect.getMetadata('design:paramtypes', target, methodKey)) {
      Reflect.defineMetadata('design:paramtypes', paramTypes, target, methodKey);
    }
  } else if (!Reflect.getMetadata('design:paramtypes', target)) {
    Reflect.defineMetadata('design:paramtypes', paramTypes, target);
  }
}

describe('Day 3 — Backend API Contracts, DTO Validation, ParseUUIDPipe & Ownership Semantics', () => {
  let app: INestApplication;
  let baseUrl = '';

  const creatorId = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa';
  const attackerId = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbbb';
  const adminId = 'cccccccc-3333-4ccc-8ccc-cccccccccccc';
  const validOppId = 'dddddddd-4444-4ddd-8ddd-dddddddddddd';
  const missingOppId = 'eeeeeeee-5555-4eee-8eee-eeeeeeeeeeee';
  const validProjectId = 'ffffffff-6666-4fff-8fff-ffffffffffff';

  const signToken = (id: string, role: UserRole = UserRole.RESEARCHER) =>
    jwt.sign(
      { id, sub: id, email: `${id}@test.cambium.invalid`, role, jti: `jti-${id}`, type: 'access' },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: '15m' },
    );

  // Real service with mocked repositories so ownership & 403/404 guards run end-to-end
  const storedOpportunities = new Map<string, any>([
    [
      validOppId,
      {
        id: validOppId,
        title: 'NSF Quantum Bio Grant',
        organization: 'NSF',
        type: 'Grant',
        createdById: creatorId,
        tags: [],
      },
    ],
  ]);

  const realOppService = new RealOppService(
    {
      findOne: vi.fn(async ({ where }: any) => storedOpportunities.get(where.id) || null),
      save: vi.fn(async (entity: any) => {
        storedOpportunities.set(entity.id, entity);
        return entity;
      }),
      remove: vi.fn(async (entity: any) => {
        if (entity.title === 'FORCE_CONFLICT') {
          throw new ConflictException('Referenced by active submissions');
        }
        storedOpportunities.delete(entity.id);
        return entity;
      }),
      createQueryBuilder: vi.fn(),
    } as any,
    {
      find: vi.fn(async () => []),
      create: vi.fn((d: any) => d),
      save: vi.fn(async (d: any) => d),
    } as any,
    { createQueryRunner: vi.fn() } as any,
  );

  const mockIngestionService = {
    crawlAndIngest: vi.fn(async (source: string, limit: number) => ({
      success: true,
      source,
      limit,
    })),
    triggerAsyncCrawl: vi.fn(async (source: string, limit: number) => ({
      id: 'job-1',
      source,
      limit,
    })),
    getStatus: vi.fn(async () => ({ queueDepth: 0 })),
  };

  const mockExecComplianceService = {
    listMilestones: vi.fn(async () => ({ success: true, count: 0, data: [] })),
    createMilestone: vi.fn(),
    completeMilestone: vi.fn(),
    listRisks: vi.fn(async (projectId: string | undefined, user: any) => ({
      success: true,
      projectId,
      callerId: user?.id,
      data: [],
    })),
    createRisk: vi.fn(async (user: any, dto: CreateProjectRiskDto) => ({
      success: true,
      data: { id: 'risk-1', ownerId: user.id, ...dto },
    })),
    listComplianceProtocols: vi.fn(async () => ({ success: true, data: [] })),
    submitComplianceProtocol: vi.fn(),
    reviewComplianceProtocol: vi.fn(),
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'cambium-day3-contract-secret-32chars!';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET || 'cambium-day3-refresh-secret-32chars!';

    ensureMetadata(OpportunitiesController, [
      OpportunitiesService,
      HybridSearchService,
      CloudflarePurgeService,
    ]);
    ensureMetadata(
      OpportunitiesController.prototype,
      [String],
      'getOpportunityById',
    );
    ensureMetadata(
      OpportunitiesController.prototype,
      [String, UpdateOpportunityDto, Object],
      'updateOpportunity',
    );
    ensureMetadata(
      OpportunitiesController.prototype,
      [String, AssignTagsDto, Object],
      'updateOpportunityTags',
    );
    ensureMetadata(OpportunitiesController.prototype, [String, Object], 'deleteOpportunity');
    ensureMetadata(IngestionController, [IngestionService]);
    ensureMetadata(IngestionController.prototype, [TriggerIngestionDto], 'triggerCrawl');
    ensureMetadata(PerformanceController, [MultiTierCacheService]);
    ensureMetadata(PerformanceController.prototype, [PurgeCacheDto], 'purgeCache');
    ensureMetadata(TelemetryController, [TelemetryService]);
    ensureMetadata(ExecutionComplianceController, [ExecutionComplianceService]);
    ensureMetadata(ExecutionComplianceController.prototype, [String, Object], 'listRisks');
    ensureMetadata(
      ExecutionComplianceController.prototype,
      [CreateProjectRiskDto, Object],
      'createRisk',
    );
    ensureMetadata(JwtAuthGuard, [RedisService]);
    ensureMetadata(RolesGuard, [Reflector]);

    class Day3ContractsModule {}
    Module({
      controllers: [
        OpportunitiesController,
        IngestionController,
        PerformanceController,
        TelemetryController,
        ExecutionComplianceController,
      ],
      providers: [
        Reflector,
        JwtAuthGuard,
        RolesGuard,
        MultiTierCacheService,
        TelemetryService,
        { provide: RedisService, useValue: { isBlacklisted: vi.fn(async () => false) } },
        { provide: OpportunitiesService, useValue: realOppService },
        { provide: HybridSearchService, useValue: { search: vi.fn() } },
        { provide: CloudflarePurgeService, useValue: { purgeTags: vi.fn(async () => {}) } },
        { provide: IngestionService, useValue: mockIngestionService },
        { provide: ExecutionComplianceService, useValue: mockExecComplianceService },
      ],
    })(Day3ContractsModule);

    app = await NestFactory.create(Day3ContractsModule, { logger: false });
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects malformed UUID path parameters with 400 Bad Request via ParseUUIDPipe', async () => {
    const res = await fetch(`${baseUrl}/api/v1/opportunities/not-a-valid-uuid`);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.statusCode).toBe(400);
  }, 15000);

  it('enforces 401/403/404/200 ownership boundaries on opportunity updates and deletions', async () => {
    // 401 unauthenticated
    const unauth = await fetch(`${baseUrl}/api/v1/opportunities/${validOppId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized Edit' }),
    });
    expect(unauth.status).toBe(401);

    // 403 non-creator researcher
    const attackerRes = await fetch(`${baseUrl}/api/v1/opportunities/${validOppId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${signToken(attackerId, UserRole.RESEARCHER)}`,
      },
      body: JSON.stringify({ title: 'Hijacked Grant Title' }),
    });
    expect(attackerRes.status).toBe(403);

    // 403 on DELETE by non-creator
    const attackerDel = await fetch(`${baseUrl}/api/v1/opportunities/${validOppId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${signToken(attackerId, UserRole.RESEARCHER)}` },
    });
    expect(attackerDel.status).toBe(403);

    // 404 on missing opportunity
    const missingRes = await fetch(`${baseUrl}/api/v1/opportunities/${missingOppId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${signToken(creatorId, UserRole.RESEARCHER)}`,
      },
      body: JSON.stringify({ title: 'Missing' }),
    });
    expect(missingRes.status).toBe(404);

    // 200 OK by creator
    const ownerRes = await fetch(`${baseUrl}/api/v1/opportunities/${validOppId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${signToken(creatorId, UserRole.RESEARCHER)}`,
      },
      body: JSON.stringify({ title: 'NSF Quantum Bio Grant (Updated)' }),
    });
    expect(ownerRes.status).toBe(200);
    const updatedJson = await ownerRes.json();
    expect(updatedJson.data.title).toBe('NSF Quantum Bio Grant (Updated)');
  });

  it('validates class-validator DTOs under forbidNonWhitelisted without rejecting legitimate payloads', async () => {
    const adminToken = signToken(adminId, UserRole.SUPER_ADMIN);

    // Valid TriggerIngestionDto
    const validIngest = await fetch(`${baseUrl}/api/v1/ingestion/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ source: 'openalex', limit: 15, async: false }),
    });
    expect(validIngest.status).toBe(200);

    // Invalid limit (> 50) + unknown property rejected cleanly with 400
    const badIngest = await fetch(`${baseUrl}/api/v1/ingestion/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ source: 'openalex', limit: 999, injected: true }),
    });
    expect(badIngest.status).toBe(400);

    // Valid PurgeCacheDto
    const validPurge = await fetch(`${baseUrl}/api/v1/performance/cache/purge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ prefix: 'opp:list:' }),
    });
    expect(validPurge.status).toBe(200);

    // Valid CreateProjectRiskDto + caller forwarded to listRisks
    const scholarToken = signToken(creatorId, UserRole.RESEARCHER);
    const riskPost = await fetch(`${baseUrl}/api/v1/risks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${scholarToken}`,
      },
      body: JSON.stringify({
        projectId: validProjectId,
        title: 'Cryostat delivery delay',
        severity: 'HIGH',
      }),
    });
    expect(riskPost.status).toBe(201);

    const riskList = await fetch(`${baseUrl}/api/v1/risks?projectId=${validProjectId}`, {
      headers: { Authorization: `Bearer ${scholarToken}` },
    });
    expect(riskList.status).toBe(200);
    const riskJson = await riskList.json();
    expect(riskJson.callerId).toBe(creatorId);
  });

  it('supports /api/v1/telemetry alias and enforces SuperAdmin RBAC (403 for non-SuperAdmin roles)', async () => {
    const researcherRes = await fetch(`${baseUrl}/api/v1/telemetry/metrics`, {
      headers: { Authorization: `Bearer ${signToken(attackerId, UserRole.RESEARCHER)}` },
    });
    expect(researcherRes.status).toBe(403);

    const officerRes = await fetch(`${baseUrl}/api/v1/telemetry/traces?limit=10`, {
      headers: { Authorization: `Bearer ${signToken(adminId, UserRole.COMPLIANCE_OFFICER)}` },
    });
    expect(officerRes.status).toBe(403);

    const superAdminRes = await fetch(`${baseUrl}/api/v1/telemetry/traces?limit=10`, {
      headers: { Authorization: `Bearer ${signToken(adminId, UserRole.SUPER_ADMIN)}` },
    });
    expect(superAdminRes.status).toBe(200);
  });
});
