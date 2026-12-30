import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  ResearchOpportunity,
  OpportunityType,
} from './entities/research-opportunity.entity';
import { Tag } from './entities/tag.entity';
import {
  CreateOpportunityDto,
  UpdateOpportunityDto,
  FilterOpportunityDto,
  RecommendationQueryDto,
} from './dto/opportunity.dto';
import { MultiTierCacheService } from '../performance/multi-tier-cache.service';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { UserRole } from '../users/entities/user.entity';

@Injectable()
export class OpportunitiesService {
  private readonly logger = new Logger(OpportunitiesService.name);

  constructor(
    @InjectRepository(ResearchOpportunity)
    private readonly oppRepo: Repository<ResearchOpportunity>,
    @InjectRepository(Tag)
    private readonly tagRepo: Repository<Tag>,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly cacheService?: MultiTierCacheService,
  ) {}

  /**
   * Projects only safe public creator attributes (S1-SEC-09).
   * Prevents leaking email, orcidId, organizationId, departmentId, status, or tokenVersion.
   */
  private sanitizeCreator<T extends { createdBy?: any }>(opp: T): T {
    if (!opp || !opp.createdBy) return opp;
    opp.createdBy = {
      id: opp.createdBy.id,
      fullName: opp.createdBy.fullName,
      institution: opp.createdBy.institution ?? null,
    };
    return opp;
  }

  /**
   * Find all opportunities with TypeORM QueryBuilder, bounded pagination, and L1/L2 caching.
   */
  async findAll(filters: FilterOpportunityDto) {
    const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), 100);
    const offset = Math.max(Number(filters.offset) || 0, 0);

    const fetchPage = async () => {
      const qb = this.oppRepo
        .createQueryBuilder('opp')
        .leftJoinAndSelect('opp.tags', 'tag')
        .leftJoin('opp.createdBy', 'creator')
        .addSelect(['creator.id', 'creator.fullName', 'creator.institution'])
        .orderBy('opp.createdAt', 'DESC')
        .take(limit)
        .skip(offset);

      if (filters.type) {
        qb.andWhere('opp.type = :type', { type: filters.type });
      }

      if (filters.tag) {
        qb.andWhere('tag.name ILIKE :tag', { tag: `%${filters.tag}%` });
      }

      if (filters.category) {
        qb.andWhere('(tag.name ILIKE :category OR opp.title ILIKE :category)', {
          category: `%${filters.category}%`,
        });
      }

      if (filters.search) {
        qb.andWhere(
          '(opp.title ILIKE :search OR opp.organization ILIKE :search OR opp.description ILIKE :search)',
          { search: `%${filters.search}%` },
        );
      }

      const [data, count] = await qb.getManyAndCount();
      return {
        success: true,
        count,
        limit,
        offset,
        data: data.map((opp) => this.sanitizeCreator(opp)),
      };
    };

    if (this.cacheService) {
      const cacheKey = `opp:list:${filters.type || 'all'}:${filters.tag || ''}:${filters.search || ''}:${filters.category || ''}:${limit}:${offset}`;
      return this.cacheService.wrap(cacheKey, fetchPage, 60, ['opportunities']);
    }

    return fetchPage();
  }

  /**
   * Find single opportunity with relational eager loading.
   */
  async findOne(id: string) {
    const opp = await this.oppRepo.findOne({
      where: { id },
      relations: { tags: true, createdBy: true },
    });

    if (!opp) {
      throw new NotFoundException(`Research opportunity not found`);
    }

    return {
      success: true,
      data: this.sanitizeCreator(opp),
    };
  }

  /**
   * Aggregate opportunity statistics using a single relational query (L1/L2 Cached).
   */
  async getOpportunityStats() {
    const fetchStats = async () => {
      const statsResult = await this.oppRepo
        .createQueryBuilder('opp')
        .select('COUNT(*)::int', 'total')
        .addSelect(`COUNT(*) FILTER (WHERE opp.type = 'Grant')::int`, 'grants')
        .addSelect(`COUNT(*) FILTER (WHERE opp.type = 'CFP')::int`, 'cfps')
        .addSelect(`COUNT(*) FILTER (WHERE opp.type = 'Journal')::int`, 'journals')
        .addSelect(`COUNT(*) FILTER (WHERE opp.type = 'Paper')::int`, 'papers')
        .getRawOne();

      return {
        success: true,
        stats: {
          total: Number(statsResult?.total || 0),
          grants: Number(statsResult?.grants || 0),
          cfps: Number(statsResult?.cfps || 0),
          journals: Number(statsResult?.journals || 0),
          papers: Number(statsResult?.papers || 0),
        },
      };
    };

    if (this.cacheService) {
      return this.cacheService.wrap('opp:stats:global', fetchStats, 120, ['opportunities']);
    }

    return fetchStats();
  }

  /**
   * Get upcoming deadlines using SQL timestamptz predicate (bounded and L1/L2 cached).
   */
  async getUpcomingDeadlines(limit = 50) {
    const cappedLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const fetchDeadlines = async () => {
      const opportunities = await this.oppRepo
        .createQueryBuilder('opp')
        .leftJoinAndSelect('opp.tags', 'tag')
        .where('opp.deadline >= CURRENT_TIMESTAMP')
        .orderBy('opp.deadline', 'ASC')
        .take(cappedLimit)
        .getMany();

      return {
        success: true,
        count: opportunities.length,
        data: opportunities,
      };
    };

    if (this.cacheService) {
      return this.cacheService.wrap(
        `opp:deadlines:upcoming:${cappedLimit}`,
        fetchDeadlines,
        120,
        ['opportunities'],
      );
    }

    return fetchDeadlines();
  }

  /**
   * AI-powered Recommendation Engine using pgvector Cosine Distance (<=>)
   * with fallback to relational tag intersection.
   */
  async getRecommendations(dto: RecommendationQueryDto) {
    const limit = Math.max(1, Math.min(Number(dto.limit) || 10, 50));
    const buildBaseQb = () => {
      const base = this.oppRepo
        .createQueryBuilder('opp')
        .leftJoinAndSelect('opp.tags', 'tag');
      if (dto.type) {
        base.andWhere('opp.type = :type', { type: dto.type });
      }
      return base;
    };

    const hasValidVector =
      dto.userEmbedding &&
      Array.isArray(dto.userEmbedding) &&
      dto.userEmbedding.length === 768 &&
      dto.userEmbedding.every((v) => typeof v === 'number' && Number.isFinite(v));

    let data: ResearchOpportunity[] = [];

    if (hasValidVector) {
      try {
        const vectorLiteral = `[${dto.userEmbedding!.join(',')}]`;
        const vectorQb = buildBaseQb()
          .andWhere('opp.embedding IS NOT NULL')
          .addSelect('opp.embedding <=> :vectorLiteral::vector', 'cosine_distance')
          .setParameter('vectorLiteral', vectorLiteral)
          .orderBy('cosine_distance', 'ASC')
          .take(limit);
        data = await vectorQb.getMany();
      } catch (err: any) {
        this.logger.warn(`pgvector recommendation query unavailable (${err.message}); falling back to tag/recent matching.`);
      }
    }

    if (data.length === 0) {
      const fallbackQb = buildBaseQb();
      if (dto.interests && Array.isArray(dto.interests) && dto.interests.length > 0) {
        fallbackQb
          .andWhere('tag.name IN (:...interests)', { interests: dto.interests })
          .orderBy('opp.createdAt', 'DESC');
      } else {
        fallbackQb.orderBy('opp.createdAt', 'DESC');
      }
      fallbackQb.take(limit);
      data = await fallbackQb.getMany();
    }

    return {
      success: true,
      count: data.length,
      data,
    };
  }

  /**
   * Creates an opportunity with normalized taxonomy tags.
   */
  async create(
    dto: CreateOpportunityDto,
    creatorId?: string,
    organizationId?: string | null,
  ) {
    const tags = await this.resolveTags(dto.tags);

    const opp = this.oppRepo.create({
      title: dto.title,
      type: dto.type,
      organization: dto.organization,
      deadline: dto.deadline ? new Date(dto.deadline) : undefined,
      description: dto.description,
      link: dto.link,
      createdById: creatorId,
      organizationId: organizationId ?? null,
      tags,
    });

    const saved = await this.oppRepo.save(opp);
    await this.invalidateOpportunityCaches();
    return {
      success: true,
      message: 'Research opportunity created successfully',
      data: saved,
    };
  }

  /**
   * Bulk creates opportunities using TypeORM QueryRunner inside an atomic transaction.
   */
  async bulkCreate(
    opportunitiesList: CreateOpportunityDto[],
    creatorId?: string,
    organizationId?: string | null,
  ) {
    if (!Array.isArray(opportunitiesList) || opportunitiesList.length === 0) {
      throw new BadRequestException('Please provide an array of opportunities to insert');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const createdEntities: ResearchOpportunity[] = [];

      for (const item of opportunitiesList) {
        const tags = await this.resolveTags(item.tags);
        const opp = queryRunner.manager.create(ResearchOpportunity, {
          title: item.title,
          type: item.type,
          organization: item.organization,
          deadline: item.deadline ? new Date(item.deadline) : undefined,
          description: item.description,
          link: item.link,
          createdById: creatorId,
          organizationId: organizationId ?? null,
          tags,
        });

        const saved = await queryRunner.manager.save(opp);
        createdEntities.push(saved);
      }

      await queryRunner.commitTransaction();
      await this.invalidateOpportunityCaches();
      return {
        success: true,
        count: createdEntities.length,
        message: `${createdEntities.length} research opportunities created successfully`,
        data: createdEntities,
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  private assertOpportunityOwnerOrAdmin(opp: ResearchOpportunity, caller?: AuthenticatedUser): void {
    if (!caller?.id) {
      throw new ForbiddenException('Authenticated identity required to modify this opportunity.');
    }
    if (caller.role === UserRole.SUPER_ADMIN) return;
    if (caller.role === UserRole.RD_DIRECTOR) {
      if (caller.organizationId && opp.organizationId && caller.organizationId === opp.organizationId) {
        return;
      }
      if (opp.createdById && opp.createdById === caller.id && !opp.organizationId) {
        return;
      }
      throw new ForbiddenException(
        'Access denied: R&D Directors may only modify opportunities belonging to their own institution.',
      );
    }
    if (!opp.createdById || opp.createdById !== caller.id) {
      throw new ForbiddenException(
        'Access denied: only the opportunity creator or platform administrator can modify this record.',
      );
    }
    if (opp.organizationId && caller.organizationId !== opp.organizationId) {
      throw new ForbiddenException(
        'Access denied: opportunity belongs to a different institution.',
      );
    }
  }

  /**
   * Updates an opportunity and synchronizes relational tags.
   */
  async update(id: string, dto: UpdateOpportunityDto, caller?: AuthenticatedUser) {
    const opp = await this.oppRepo.findOne({
      where: { id },
      relations: { tags: true },
    });

    if (!opp) {
      throw new NotFoundException('Research opportunity not found');
    }

    this.assertOpportunityOwnerOrAdmin(opp, caller);

    if (dto.title !== undefined) opp.title = dto.title;
    if (dto.type !== undefined) opp.type = dto.type;
    if (dto.organization !== undefined) opp.organization = dto.organization;
    if (dto.deadline !== undefined) opp.deadline = dto.deadline ? new Date(dto.deadline) : undefined;
    if (dto.description !== undefined) opp.description = dto.description;
    if (dto.link !== undefined) opp.link = dto.link;

    if (dto.tags !== undefined) {
      opp.tags = await this.resolveTags(dto.tags);
    }

    const updated = await this.oppRepo.save(opp);
    await this.invalidateOpportunityCaches();
    return {
      success: true,
      message: 'Research opportunity updated successfully',
      data: updated,
    };
  }

  /**
   * Adds or replaces tags on an existing opportunity.
   */
  async updateTags(id: string, newTags: string[], caller?: AuthenticatedUser) {
    const opp = await this.oppRepo.findOne({
      where: { id },
      relations: { tags: true },
    });

    if (!opp) {
      throw new NotFoundException('Research opportunity not found');
    }

    this.assertOpportunityOwnerOrAdmin(opp, caller);

    const resolved = await this.resolveTags(newTags);
    const existingNames = new Set(opp.tags.map((t) => t.name.toLowerCase()));
    for (const tag of resolved) {
      if (!existingNames.has(tag.name.toLowerCase())) {
        opp.tags.push(tag);
      }
    }

    const saved = await this.oppRepo.save(opp);
    await this.invalidateOpportunityCaches();
    return {
      success: true,
      message: 'Opportunity tags updated successfully',
      data: saved,
    };
  }

  /**
   * Deletes an opportunity; dependent bookmarks and tags are handled via cascade and junction rules.
   */
  async remove(id: string, caller?: AuthenticatedUser) {
    const opp = await this.oppRepo.findOne({ where: { id } });
    if (!opp) {
      throw new NotFoundException('Research opportunity not found');
    }

    this.assertOpportunityOwnerOrAdmin(opp, caller);

    await this.oppRepo.remove(opp);
    await this.invalidateOpportunityCaches();
    return {
      success: true,
      message: 'Research opportunity deleted successfully',
      data: {},
    };
  }

  /**
   * Invalidates cached stats, paginated opportunity lists, and deadline queries on write mutations.
   */
  private async invalidateOpportunityCaches(): Promise<void> {
    if (!this.cacheService) return;
    await Promise.all([
      this.cacheService.invalidate('opp:stats:global'),
      this.cacheService.invalidateByPrefix('opp:list:'),
      this.cacheService.invalidateByPrefix('opp:deadlines:'),
    ]);
  }

  /**
   * Helper: Batch-resolves, normalizes, and deduplicates taxonomy tags without N+1 queries.
   */
  private async resolveTags(rawTags?: string[]): Promise<Tag[]> {
    if (!rawTags || !Array.isArray(rawTags) || rawTags.length === 0) {
      return [];
    }

    const uniqueNames = Array.from(
      new Set(rawTags.map((raw) => raw.trim()).filter(Boolean)),
    );
    if (uniqueNames.length === 0) {
      return [];
    }

    const existingTags: Tag[] =
      typeof this.tagRepo.find === 'function'
        ? await this.tagRepo.find({
            where: uniqueNames.map((name) => ({ name })),
          })
        : (
            await Promise.all(
              uniqueNames.map((name) => this.tagRepo.findOne({ where: { name } })),
            )
          ).filter((t): t is Tag => Boolean(t));

    const existingByName = new Map(existingTags.map((t) => [t.name, t]));
    const resolved: Tag[] = [];

    for (const name of uniqueNames) {
      let tag = existingByName.get(name);
      if (!tag) {
        tag = this.tagRepo.create({ name });
        tag = await this.tagRepo.save(tag);
        existingByName.set(name, tag);
      }
      resolved.push(tag);
    }

    return resolved;
  }
}
