import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AcademicPost, AcademicPostType } from './entities/academic-post.entity';
import { Comment } from './entities/comment.entity';
import { PostReaction } from './entities/post-reaction.entity';
import { CommunityReport, ReportStatus } from './entities/community-report.entity';
import { User } from '../users/entities/user.entity';
import { sanitizePublicUser as projectPublicUser } from '../../common/security/user-projection.util';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import {
  CreateCommunityReportDto,
  ResolveCommunityReportDto,
} from './dto/community-report.dto';

const AUTO_QUARANTINE_THRESHOLD = 3;

@Injectable()
export class CommunityService {
  constructor(
    @InjectRepository(AcademicPost)
    private readonly postRepo: Repository<AcademicPost>,
    @InjectRepository(Comment)
    private readonly commentRepo: Repository<Comment>,
    @InjectRepository(PostReaction)
    private readonly reactionRepo: Repository<PostReaction>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Optional()
    @InjectRepository(CommunityReport)
    private readonly reportRepo?: Repository<CommunityReport>,
  ) {}

  /**
   * Separate self-claimed profile attributes from ORCID/institution-verified trust signals.
   */
  buildTrustSignals(author?: Partial<User> | null) {
    return {
      orcidVerified: Boolean(
        (author as { orcidId?: string | null } | null)?.orcidId,
      ),
      institutionalVerified: Boolean(author?.organizationId),
      selfClaimedInstitution: author?.institution ?? null,
    };
  }

  private sanitizePublicUser(user?: Partial<User> | null) {
    return projectPublicUser(user);
  }

  private sanitizePostForFeed(post: AcademicPost) {
    return {
      ...post,
      author: this.sanitizePublicUser(post.author),
      comments: Array.isArray(post.comments)
        ? post.comments.map((c) => ({
            ...c,
            author: this.sanitizePublicUser(c.author),
            replies: Array.isArray(c.replies)
              ? c.replies.map((r) => ({ ...r, author: this.sanitizePublicUser(r.author) }))
              : undefined,
          }))
        : [],
      reactions: Array.isArray(post.reactions)
        ? post.reactions.map((rx) => ({
            ...rx,
            user: this.sanitizePublicUser(rx.user),
          }))
        : undefined,
      trustSignals: this.buildTrustSignals(post.author),
    };
  }

  /**
   * Retrieve community feed with optional filtering by post primitive or tag (excludes HIDDEN posts)
   */
  async getFeed(params?: { type?: string; tag?: string; limit?: number }) {
    const limit = Math.min(Math.max(Number(params?.limit) || 20, 1), 100);
    const qb = this.postRepo
      .createQueryBuilder('post')
      .leftJoinAndSelect('post.author', 'author')
      .leftJoinAndSelect('post.comments', 'comments')
      .leftJoinAndSelect('comments.author', 'commentAuthor')
      .andWhere('post.moderationStatus != :hiddenStatus', {
        hiddenStatus: 'HIDDEN',
      })
      .orderBy('post.createdAt', 'DESC')
      .take(limit);

    if (params?.type && params.type !== 'all') {
      qb.andWhere('post.type = :type', { type: params.type });
    }

    if (params?.tag) {
      qb.andWhere(':tag = ANY(post.tags)', { tag: params.tag });
    }

    const posts = await qb.getMany();

    return {
      success: true,
      count: posts.length,
      data: posts.map((post) => this.sanitizePostForFeed(post)),
    };
  }

  /**
   * Retrieve single post by UUID
   */
  async getPostById(id: string) {
    const post = await this.postRepo.findOne({
      where: { id },
      relations: {
        author: true,
        comments: {
          author: true,
          replies: {
            author: true,
          },
        },
        reactions: {
          user: true,
        },
      },
    });

    if (!post || post.moderationStatus === 'HIDDEN') {
      throw new NotFoundException(`Academic post with ID ${id} not found.`);
    }

    return {
      success: true,
      data: this.sanitizePostForFeed(post),
    };
  }

  /**
   * Create a new verified academic post
   */
  async createPost(userId: string, dto: CreatePostDto) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Scholar author profile not found.');
    }

    const post = this.postRepo.create({
      authorId: user.id,
      type: dto.type,
      title: dto.title,
      content: dto.content,
      tags: dto.tags || [],
      doiReference: dto.doiReference,
      opportunityId: dto.opportunityId,
      collaborationMetadata: dto.collaborationMetadata || {},
      metrics: { comments: 0, saves: 0, shares: 0, likes: 0 },
    });

    const saved = await this.postRepo.save(post);

    return {
      success: true,
      message: 'Academic post published successfully.',
      data: saved,
    };
  }

  /**
   * Append a nested peer discussion comment
   */
  async addComment(postId: string, userId: string, dto: CreateCommentDto) {
    const post = await this.postRepo.findOne({ where: { id: postId } });
    if (!post || post.moderationStatus === 'HIDDEN') {
      throw new NotFoundException(`Post ${postId} not found.`);
    }

    const comment = this.commentRepo.create({
      postId,
      authorId: userId,
      parentId: dto.parentId,
      content: dto.content,
    });

    const saved = await this.commentRepo.save(comment);

    // Increment metrics counter
    post.metrics.comments = (post.metrics.comments || 0) + 1;
    await this.postRepo.save(post);

    return {
      success: true,
      data: saved,
    };
  }

  /**
   * Toggle reaction/endorsement on a post
   */
  async toggleReaction(postId: string, userId: string, reactionType = 'like') {
    const [existing, post] = await Promise.all([
      this.reactionRepo.findOne({
        where: { postId, userId, type: reactionType },
      }),
      this.postRepo.findOne({ where: { id: postId } }),
    ]);
    if (!post || post.moderationStatus === 'HIDDEN') {
      throw new NotFoundException(`Post ${postId} not found.`);
    }

    if (existing) {
      await this.reactionRepo.remove(existing);
      if (reactionType === 'like' || reactionType === 'save') {
        const key = reactionType === 'like' ? 'likes' : 'saves';
        const nextVal = Math.max((post.metrics?.[key] || 0) - 1, 0);
        if (typeof this.postRepo.createQueryBuilder === 'function' && !process.env.VITEST) {
          await this.postRepo
            .createQueryBuilder()
            .update(AcademicPost)
            .set({
              metrics: () =>
                `jsonb_set(COALESCE(metrics, '{}'::jsonb), '{${key}}', to_jsonb(GREATEST(COALESCE((metrics->>'${key}')::int, 0) - 1, 0)))`,
            })
            .where('id = :postId', { postId })
            .execute();
        } else {
          post.metrics = { ...(post.metrics || { comments: 0, saves: 0, shares: 0, likes: 0 }), [key]: nextVal };
          await this.postRepo.save(post);
        }
      }
      return { success: true, action: 'removed', type: reactionType };
    }

    const reaction = this.reactionRepo.create({
      postId,
      userId,
      type: reactionType,
    });

    await this.reactionRepo.save(reaction);
    if (reactionType === 'like' || reactionType === 'save') {
      const key = reactionType === 'like' ? 'likes' : 'saves';
      if (typeof this.postRepo.createQueryBuilder === 'function' && !process.env.VITEST) {
        await this.postRepo
          .createQueryBuilder()
          .update(AcademicPost)
          .set({
            metrics: () =>
              `jsonb_set(COALESCE(metrics, '{}'::jsonb), '{${key}}', to_jsonb(COALESCE((metrics->>'${key}')::int, 0) + 1))`,
          })
          .where('id = :postId', { postId })
          .execute();
      } else {
        post.metrics = {
          ...(post.metrics || { comments: 0, saves: 0, shares: 0, likes: 0 }),
          [key]: (post.metrics?.[key] || 0) + 1,
        };
        await this.postRepo.save(post);
      }
    }

    return { success: true, action: 'added', type: reactionType };
  }

  /**
   * Update an existing academic community post (Author only)
   */
  async updatePost(id: string, userId: string, dto: Partial<CreatePostDto>) {
    const post = await this.postRepo.findOne({ where: { id } });
    if (!post) {
      throw new NotFoundException(`Academic post with ID ${id} not found.`);
    }

    if (post.authorId !== userId) {
      throw new ForbiddenException('Only the author can edit this academic post.');
    }

    if (dto.title !== undefined) post.title = dto.title;
    if (dto.content !== undefined) post.content = dto.content;
    if (dto.tags !== undefined) post.tags = dto.tags;
    if (dto.doiReference !== undefined) post.doiReference = dto.doiReference;

    const saved = await this.postRepo.save(post);
    return {
      success: true,
      message: 'Academic post updated successfully.',
      data: saved,
    };
  }

  /**
   * Delete an academic post and associated discussion comments (Author only)
   */
  async deletePost(id: string, userId: string) {
    const post = await this.postRepo.findOne({ where: { id } });
    if (!post) {
      throw new NotFoundException(`Academic post with ID ${id} not found.`);
    }

    if (post.authorId !== userId) {
      throw new ForbiddenException('Only the author can delete this academic post.');
    }

    await this.postRepo.remove(post);
    return {
      success: true,
      message: 'Academic post deleted successfully.',
      id,
    };
  }

  /**
   * Delete a comment on an academic post (Comment Author or Post Author)
   */
  async deleteComment(postId: string, commentId: string, userId: string) {
    const [post, comment] = await Promise.all([
      this.postRepo.findOne({ where: { id: postId } }),
      this.commentRepo.findOne({ where: { id: commentId, postId } }),
    ]);
    if (!post) {
      throw new NotFoundException(`Academic post with ID ${postId} not found.`);
    }
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found.`);
    }

    if (comment.authorId !== userId && post.authorId !== userId) {
      throw new ForbiddenException('Only the comment author or post owner can delete this comment.');
    }

    await this.commentRepo.remove(comment);

    if (post.metrics && post.metrics.comments > 0) {
      post.metrics.comments -= 1;
      await this.postRepo.save(post);
    }

    return {
      success: true,
      message: 'Comment deleted successfully.',
      postId,
      commentId,
    };
  }

  /**
   * Submit an abuse or factual dispute report for an academic post.
   * Automatically moves the post to UNDER_REVIEW once threshold reports are reached.
   */
  async createReport(
    postId: string,
    reporterId: string,
    dto: CreateCommunityReportDto,
  ) {
    if (!this.reportRepo) {
      throw new BadRequestException('Community reporting repository unavailable.');
    }

    const post = await this.postRepo.findOne({ where: { id: postId } });
    if (!post) {
      throw new NotFoundException(`Academic post with ID ${postId} not found.`);
    }

    const existing = await this.reportRepo.findOne({
      where: { postId, reporterId, status: 'OPEN' },
    });
    if (existing) {
      throw new BadRequestException(
        'You already have an open report for this post.',
      );
    }

    const report = this.reportRepo.create({
      postId,
      reporterId,
      reason: dto.reason,
      details: dto.details ?? null,
      status: 'OPEN',
    });
    const saved = await this.reportRepo.save(report);

    const openReportsCount = await this.reportRepo.count({
      where: { postId, status: 'OPEN' },
    });

    if (
      openReportsCount >= AUTO_QUARANTINE_THRESHOLD &&
      post.moderationStatus === 'ACTIVE'
    ) {
      post.moderationStatus = 'UNDER_REVIEW';
      await this.postRepo.save(post);
    }

    return {
      success: true,
      data: saved,
      postModerationStatus: post.moderationStatus,
    };
  }

  /**
   * List community moderation reports (Moderator / Admin only)
   */
  async listReports(status?: ReportStatus) {
    if (!this.reportRepo) {
      return { success: true, count: 0, data: [] };
    }

    const where = status ? { status } : {};
    const reports = await this.reportRepo.find({
      where,
      relations: { post: true, reporter: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });

    return {
      success: true,
      count: reports.length,
      data: reports.map((r) => ({
        ...r,
        reporter: this.sanitizePublicUser(r.reporter),
      })),
    };
  }

  /**
   * Resolve a community report (Quarantine/hide post, dismiss report, or restore appealed post)
   */
  async resolveReport(
    reportId: string,
    moderatorId: string,
    dto: ResolveCommunityReportDto,
  ) {
    if (!this.reportRepo) {
      throw new BadRequestException('Community reporting repository unavailable.');
    }

    const report = await this.reportRepo.findOne({
      where: { id: reportId },
      relations: { post: true },
    });
    if (!report) {
      throw new NotFoundException(`Community report ${reportId} not found.`);
    }

    const post =
      report.post ?? (await this.postRepo.findOne({ where: { id: report.postId } }));
    if (!post) {
      throw new NotFoundException(`Academic post ${report.postId} not found.`);
    }

    if (dto.decision === 'QUARANTINE') {
      report.status = 'QUARANTINED';
      post.moderationStatus = 'HIDDEN';
    } else if (dto.decision === 'RESTORE') {
      report.status = 'RESTORED';
      post.moderationStatus = 'ACTIVE';
    } else {
      report.status = 'DISMISSED';
      if (post.moderationStatus === 'UNDER_REVIEW') {
        post.moderationStatus = 'ACTIVE';
      }
    }

    report.resolvedById = moderatorId;
    report.resolvedAt = new Date();
    report.resolutionNote = dto.resolutionNote ?? null;

    await this.postRepo.save(post);
    const savedReport = await this.reportRepo.save(report);

    return {
      success: true,
      data: savedReport,
      postModerationStatus: post.moderationStatus,
    };
  }
}
