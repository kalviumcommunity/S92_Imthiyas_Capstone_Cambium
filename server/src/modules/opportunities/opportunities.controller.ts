import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  UseInterceptors,
  Inject,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { OpportunitiesService } from './opportunities.service';
import { HybridSearchService } from './hybrid-search.service';
import { FilterHybridOpportunityDto } from './dto/filter-hybrid-opportunity.dto';
import {
  CreateOpportunityDto,
  UpdateOpportunityDto,
  FilterOpportunityDto,
  RecommendationQueryDto,
  AssignTagsDto,
  BulkCreateOpportunityDto,
} from './dto/opportunity.dto';
import { OpportunityType } from './entities/research-opportunity.entity';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { EdgeCache } from '../../common/decorators/edge-cache.decorator';
import { EdgeCacheInterceptor } from '../../common/interceptors/edge-cache.interceptor';
import { CloudflarePurgeService } from '../../common/services/cloudflare-purge.service';

@ApiTags('Research Opportunities')
@Controller(['api/research-opportunities', 'api/v1/research-opportunities', 'api/opportunities', 'api/v1/opportunities'])
export class OpportunitiesController {
  constructor(
    @Inject(OpportunitiesService)
    private readonly oppService: OpportunitiesService,
    @Inject(HybridSearchService)
    private readonly hybridSearchService: HybridSearchService,
    @Inject(CloudflarePurgeService)
    private readonly cloudflarePurge: CloudflarePurgeService,
  ) {}

  @Get('hybrid')
  @ApiOperation({
    summary: 'Hybrid Search: Fuses pgvector 768-dim HNSW cosine similarity & GIN text search via Reciprocal Rank Fusion (k=60)',
  })
  @ApiResponse({ status: 200, description: 'Ranked list of opportunities scored by RRF' })
  async hybridSearch(@Query() query: FilterHybridOpportunityDto) {
    return this.hybridSearchService.search({
      query: query.q || '',
      limit: query.limit ?? 20,
      type: query.type,
      funder: query.funder,
    });
  }

  @Get()
  @UseInterceptors(EdgeCacheInterceptor)
  @EdgeCache({
    maxAge: 3600,
    sMaxAge: 86400,
    staleWhileRevalidate: 86400,
    tags: ['cambium-catalog', 'grants-list'],
    public: true,
  })
  @ApiOperation({ summary: 'Get all opportunities with Cloudflare Edge Caching (stale-while-revalidate=86400)' })
  @ApiResponse({ status: 200, description: 'List of research opportunities with Edge Cache-Control headers' })
  async getOpportunities(@Query() filters: FilterOpportunityDto) {
    return this.oppService.findAll(filters);
  }

  @Get('stats')
  @UseInterceptors(EdgeCacheInterceptor)
  @EdgeCache({
    maxAge: 1800,
    sMaxAge: 43200,
    staleWhileRevalidate: 86400,
    tags: ['cambium-catalog', 'grants-stats'],
    public: true,
  })
  @ApiOperation({ summary: 'Get aggregate opportunity statistics with edge caching' })
  @ApiResponse({ status: 200, description: 'Opportunity metrics and counts by type' })
  async getStats() {
    return this.oppService.getOpportunityStats();
  }

  @Get('upcoming-deadlines')
  @UseInterceptors(EdgeCacheInterceptor)
  @EdgeCache({
    maxAge: 1800,
    sMaxAge: 43200,
    staleWhileRevalidate: 86400,
    tags: ['cambium-catalog', 'grants-deadlines'],
    public: true,
  })
  @ApiOperation({ summary: 'Get opportunities with upcoming deadlines sorted chronologically' })
  @ApiResponse({ status: 200, description: 'Upcoming opportunities' })
  async getUpcomingDeadlines() {
    return this.oppService.getUpcomingDeadlines();
  }

  @Get(':id')
  @UseInterceptors(EdgeCacheInterceptor)
  @EdgeCache({
    maxAge: 3600,
    sMaxAge: 86400,
    staleWhileRevalidate: 86400,
    tags: ['cambium-catalog', 'grant-detail'],
    public: true,
  })
  @ApiOperation({ summary: 'Get a single research opportunity by ID with joined tags and creator' })
  @ApiParam({ name: 'id', description: 'Opportunity UUID' })
  @ApiResponse({ status: 200, description: 'Opportunity details with ETag validation' })
  @ApiResponse({ status: 404, description: 'Opportunity not found' })
  async getOpportunityById(@Param('id', ParseUUIDPipe) id: string) {
    return this.oppService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.RD_DIRECTOR,
    UserRole.DEPARTMENT_HEAD,
    UserRole.PI,
    UserRole.COMPLIANCE_OFFICER,
  )
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new research opportunity and purge edge cache' })
  @ApiResponse({ status: 201, description: 'Opportunity created successfully' })
  async createOpportunity(
    @Body() dto: CreateOpportunityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const created = await this.oppService.create(dto, user?.id, user?.organizationId ?? null);
    this.cloudflarePurge.purgeTags(['cambium-catalog', 'grants-list', 'grants-stats']).catch(() => {});
    return created;
  }

  @Post('bulk')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.UNIVERSITY_LEADERSHIP,
    UserRole.RD_DIRECTOR,
    UserRole.DEPARTMENT_HEAD,
    UserRole.PI,
    UserRole.COMPLIANCE_OFFICER,
  )
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Bulk create research opportunities with transactional integrity' })
  @ApiResponse({ status: 201, description: 'Bulk opportunities created' })
  async createMultipleOpportunities(
    @Body() body: BulkCreateOpportunityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.oppService.bulkCreate(
      body.opportunities,
      user?.id,
      user?.organizationId ?? null,
    );
    this.cloudflarePurge.purgeTags(['cambium-catalog', 'grants-list', 'grants-stats']).catch(() => {});
    return result;
  }

  @Post('recommendations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve personalized opportunity recommendations via pgvector or tags' })
  @ApiResponse({ status: 200, description: 'Recommended opportunities' })
  async getRecommendations(@Body() dto: RecommendationQueryDto) {
    return this.oppService.getRecommendations(dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing research opportunity and purge edge cache' })
  @ApiParam({ name: 'id', description: 'Opportunity UUID' })
  @ApiResponse({ status: 200, description: 'Opportunity updated successfully' })
  async updateOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpportunityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.oppService.update(id, dto, user);
    this.cloudflarePurge.purgeTags(['cambium-catalog', 'grants-list', 'grant-detail']).catch(() => {});
    return updated;
  }

  @Put(':id/tags')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add or update tags on a research opportunity' })
  @ApiParam({ name: 'id', description: 'Opportunity UUID' })
  async updateOpportunityTags(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignTagsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.oppService.updateTags(id, dto.tags, user);
    this.cloudflarePurge.purgeTags(['cambium-catalog', 'grants-list']).catch(() => {});
    return result;
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a research opportunity and purge edge cache' })
  @ApiParam({ name: 'id', description: 'Opportunity UUID' })
  @ApiResponse({ status: 200, description: 'Opportunity deleted successfully' })
  async deleteOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.oppService.remove(id, user);
    this.cloudflarePurge.purgeTags(['cambium-catalog', 'grants-list', 'grants-stats']).catch(() => {});
    return result;
  }
}
