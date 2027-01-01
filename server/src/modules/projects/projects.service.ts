import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Optional,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { GroupProject } from './entities/group-project.entity';
import { ProjectMember, CRediTRole, ProjectMemberStatus } from './entities/project-member.entity';
import { ProjectActivityLog } from './entities/project-activity-log.entity';
import { WorkspaceComment } from './entities/workspace-comment.entity';
import { WorkspaceDocument } from './entities/workspace-document.entity';
import { WorkspaceDocumentRevision } from './entities/workspace-document-revision.entity';
import { User } from '../users/entities/user.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import {
  CreateWorkspaceDocumentDto,
  UpdateWorkspaceDocumentDto,
} from './dto/projects-actions.dto';
import { OutboxService } from '../../common/outbox/outbox.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EventsService } from '../events/events.service';
import { ChatGateway } from '../chat/chat.gateway';
import { SharingService } from '../sharing/sharing.service';
import { sanitizePublicUser } from '../../common/security/user-projection.util';
import {
  activeMembershipWhere,
  isMembershipActive,
} from '../../common/authz/active-membership.util';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    @InjectRepository(GroupProject)
    private readonly projectRepo: Repository<GroupProject>,
    @InjectRepository(ProjectMember)
    private readonly memberRepo: Repository<ProjectMember>,
    @InjectRepository(ProjectActivityLog)
    private readonly logRepo: Repository<ProjectActivityLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Optional()
    @InjectRepository(WorkspaceComment)
    private readonly commentRepo?: Repository<WorkspaceComment>,
    @Optional()
    private readonly outboxService?: OutboxService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    private readonly eventsService?: EventsService,
    @Optional()
    private readonly chatGateway?: ChatGateway,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    @InjectRepository(WorkspaceDocument)
    private readonly docRepo?: Repository<WorkspaceDocument>,
    @Optional()
    @InjectRepository(WorkspaceDocumentRevision)
    private readonly revisionRepo?: Repository<WorkspaceDocumentRevision>,
    @Optional()
    private readonly sharingService?: SharingService,
  ) {}

  private async runInTransaction<T>(
    work: (ctx: {
      manager?: EntityManager;
      projectRepo: Repository<GroupProject>;
      memberRepo: Repository<ProjectMember>;
      logRepo: Repository<ProjectActivityLog>;
      commentRepo?: Repository<WorkspaceComment>;
      notifRepo?: Repository<Notification>;
      emitOutbox: (aggType: string, aggId: string, eventType: string, payload: Record<string, any>) => Promise<any>;
      pendingNotifications: Array<{ userId: string; notification: Notification }>;
    }) => Promise<T>,
  ): Promise<T> {
    const pendingNotifications: Array<{ userId: string; notification: Notification }> = [];
    const dispatchPending = () => {
      for (const item of pendingNotifications) {
        this.notificationsService?.dispatchCreatedNotification?.(item.userId, item.notification);
      }
    };

    if (this.dataSource) {
      const result = await this.dataSource.transaction(async (manager: EntityManager) => {
        return work({
          manager,
          projectRepo: manager.getRepository(GroupProject),
          memberRepo: manager.getRepository(ProjectMember),
          logRepo: manager.getRepository(ProjectActivityLog),
          commentRepo: manager.getRepository(WorkspaceComment),
          notifRepo: manager.getRepository(Notification),
          pendingNotifications,
          emitOutbox: (aggType, aggId, eventType, payload) =>
            this.outboxService
              ? this.outboxService.emitWithinTransaction(manager, aggType, aggId, eventType, payload)
              : Promise.resolve(null),
        });
      });
      dispatchPending();
      return result;
    }

    const result = await work({
      projectRepo: this.projectRepo,
      memberRepo: this.memberRepo,
      logRepo: this.logRepo,
      commentRepo: this.commentRepo,
      pendingNotifications,
      emitOutbox: (aggType, aggId, eventType, payload) =>
        this.outboxService
          ? this.outboxService.emit(aggType, aggId, eventType, payload)
          : Promise.resolve(null),
    });
    dispatchPending();
    return result;
  }

  private async createProjectNotification(
    ctx: {
      manager?: EntityManager;
      notifRepo?: Repository<Notification>;
      pendingNotifications: Array<{ userId: string; notification: Notification }>;
    },
    dto: {
      user: string;
      message: string;
      type?: string;
      title?: string;
      projectId?: string;
      link?: string;
      dedupKey?: string;
    },
  ): Promise<void> {
    if (this.notificationsService && typeof this.notificationsService.createWithManager === 'function') {
      const res: any = await this.notificationsService.createWithManager(
        dto as any,
        ctx.manager,
        { skipRealtimeDispatch: Boolean(ctx.manager) },
      );
      if (ctx.manager && res?.data && !res?.deduplicated && !res?.suppressed) {
        ctx.pendingNotifications.push({ userId: dto.user, notification: res.data });
      }
      return;
    }
    if (ctx.notifRepo) {
      await ctx.notifRepo.save(
        ctx.notifRepo.create({
          userId: dto.user,
          message: dto.message,
          type: dto.type || 'SYSTEM',
          title: dto.title || 'Cambium Notification',
          projectId: dto.projectId,
          link: dto.link,
          dedupKey: dto.dedupKey || null,
        } as any),
      );
    } else if (this.notificationsService) {
      await this.notificationsService.create(dto as any);
    }
  }

  /**
   * Create a new collaborative research workspace within an atomic transaction.
   * Emits WORKSPACE_CREATED domain event to transactional outbox and logs activity.
   */
  async createProject(ownerId: string, dto: CreateProjectDto) {
    const owner = await this.userRepo.findOne({ where: { id: ownerId } });
    if (!owner) {
      throw new NotFoundException('Project owner profile not found.');
    }

    if (dto.targetGrantId) {
      await this.assertAccessibleTargetGrant(dto.targetGrantId, owner);
    }

    const savedProject = await this.runInTransaction(async (ctx) => {
      const project = ctx.projectRepo.create({
        ownerId,
        title: dto.title,
        description: dto.description || '',
        visibility: dto.visibility || 'PUBLIC',
        status: 'ACTIVE',
        targetGrantId: dto.targetGrantId,
        linkedDois: dto.linkedDois || [],
      });

      const created = await ctx.projectRepo.save(project);

      const leadMember = ctx.memberRepo.create({
        projectId: created.id,
        userId: ownerId,
        creditRole: CRediTRole.LEAD_PI,
        status: 'ACCEPTED',
      });
      await ctx.memberRepo.save(leadMember);

      const logEntry = ctx.logRepo.create({
        projectId: created.id,
        actorId: ownerId,
        action: 'PROJECT_CREATED',
        details: `Workspace initialized by ${owner.fullName || 'Lead PI'}.`,
      });
      await ctx.logRepo.save(logEntry);

      await ctx.emitOutbox('group_projects', created.id, 'WORKSPACE_CREATED', {
        projectId: created.id,
        room: `workspace:${created.id}`,
        ownerId,
        userId: ownerId,
        title: created.title,
        visibility: created.visibility,
        timestamp: new Date().toISOString(),
      });

      return created;
    });

    this.eventsService?.emit({
      type: 'notification',
      userId: ownerId,
      data: {
        title: 'Workspace Initialized',
        message: `Research workspace "${savedProject.title}" is live.`,
        projectId: savedProject.id,
      },
    });

    return {
      success: true,
      message: 'Research workspace initialized successfully.',
      data: savedProject,
    };
  }

  private async assertAccessibleTargetGrant(
    targetGrantId: string,
    caller: { id: string; role?: string; organizationId?: string | null },
  ): Promise<void> {
    if (!this.dataSource?.isInitialized) return;
    const rows = await this.dataSource.query(
      `SELECT id, organization_id, created_by_id FROM public.research_opportunities WHERE id = $1 LIMIT 1`,
      [targetGrantId],
    );
    const opp = rows?.[0];
    if (!opp) {
      throw new NotFoundException('Target grant opportunity not found.');
    }
    if (
      caller.role !== 'SuperAdmin' &&
      opp.organization_id &&
      opp.organization_id !== caller.organizationId &&
      opp.created_by_id !== caller.id
    ) {
      throw new ForbiddenException('Access denied: target grant belongs to another institution.');
    }
  }

  /**
   * Retrieve all projects where the scholar is an accepted member plus pending invitations
   */
  async getUserProjects(userId: string) {
    const memberRecords = await this.memberRepo.find({
      where: [
        { userId, status: 'ACCEPTED' },
        { userId, status: 'INVITED' },
      ],
      relations: {
        project: {
          owner: true,
          members: {
            user: true,
          },
        },
      },
      order: {
        joinedAt: 'DESC',
      },
    });

    const projects = memberRecords.map((m) => ({
      ...m.project,
      owner: sanitizePublicUser(m.project?.owner) as any,
      members: Array.isArray(m.project?.members)
        ? m.project.members.map((mem) => ({
            ...mem,
            user: sanitizePublicUser(mem.user) as any,
          }))
        : m.project?.members,
      myRole: m.creditRole,
      myMembershipStatus: m.status,
    }));

    return {
      success: true,
      count: projects.length,
      data: projects,
    };
  }

  /**
   * Retrieve single project details with CRediT member roster and activity changelog.
   * Enforces tenant and member access boundaries for PRIVATE and LAB_ONLY research workspaces.
   */
  async getProjectDetails(projectId: string, requesterId?: string) {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: {
        owner: true,
        members: {
          user: true,
        },
        activityLogs: {
          actor: true,
        },
        comments: {
          author: true,
        },
      },
      order: {
        activityLogs: {
          createdAt: 'DESC',
        },
        comments: {
          createdAt: 'ASC',
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    if (project.visibility === 'PRIVATE' || project.visibility === 'LAB_ONLY') {
      if (!requesterId) {
        throw new ForbiddenException('Authentication required to access restricted research workspace.');
      }

      const isOwner = project.ownerId === requesterId;
      const nowMs = Date.now();
      const isAcceptedMember = project.members?.some(
        (m) => m.userId === requesterId && isMembershipActive(m, nowMs),
      );
      const isShared =
        !isOwner && !isAcceptedMember && this.sharingService
          ? await this.sharingService.canAccessResource(
              { id: requesterId, role: 'Researcher' } as AuthenticatedUser,
              'project',
              projectId,
            )
          : false;

      if (!isOwner && !isAcceptedMember && !isShared) {
        throw new ForbiddenException(
          'Access to restricted research workspace denied. You are not an authorized member.',
        );
      }
    }

    return {
      success: true,
      data: {
        ...project,
        owner: sanitizePublicUser(project.owner) as any,
        members: Array.isArray(project.members)
          ? project.members.map((mem) => ({
              ...mem,
              user: sanitizePublicUser(mem.user) as any,
            }))
          : project.members,
        activityLogs: Array.isArray(project.activityLogs)
          ? project.activityLogs.map((log) => ({
              ...log,
              actor: sanitizePublicUser(log.actor) as any,
            }))
          : project.activityLogs,
        comments: Array.isArray(project.comments)
          ? project.comments.map((comment) => ({
              ...comment,
              author: sanitizePublicUser(comment.author) as any,
            }))
          : project.comments,
      },
    };
  }

  async canUserAccessWorkspace(projectId: string, userId: string): Promise<boolean> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true },
    });
    if (!project) return false;
    if (project.ownerId === userId) return true;
    if (project.visibility === 'PUBLIC') return true;
    const now = Date.now();
    const isActiveMember = Boolean(
      project.members?.some((m) => m.userId === userId && isMembershipActive(m, now)),
    );
    if (isActiveMember) return true;
    if (this.sharingService) {
      return this.sharingService.canAccessResource(
        { id: userId, role: 'Researcher' } as AuthenticatedUser,
        'project',
        projectId,
      );
    }
    return false;
  }

  /**
   * Check if a scholar is an active accepted member or owner of the workspace
   */
  async assertMemberOrOwner(projectId: string, userId: string): Promise<GroupProject> {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    const isOwner = project.ownerId === userId;
    const now = Date.now();
    const isMember = project.members?.some(
      (m) => m.userId === userId && isMembershipActive(m, now),
    );

    if (!isOwner && !isMember) {
      throw new ForbiddenException(
        `User ${userId} does not have access permissions for workspace ${projectId}.`,
      );
    }

    return project;
  }

  /**
   * Invite collaborator to project with specific CRediT authorship role inside an atomic transaction.
   */
  async inviteMember(projectId: string, requesterId: string, dto: InviteMemberDto) {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true, owner: true },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    const nowMs = Date.now();
    const isAcceptedMember = project.members.some(
      (m) => m.userId === requesterId && isMembershipActive(m, nowMs),
    );
    if (!isAcceptedMember && project.ownerId !== requesterId) {
      throw new ForbiddenException('Only active project members can invite new collaborators.');
    }

    const assignedRole = dto.creditRole || CRediTRole.CO_AUTHOR;
    if (assignedRole === CRediTRole.LEAD_PI) {
      const requesterIsLead =
        project.ownerId === requesterId ||
        project.members.some(
          (m) =>
            m.userId === requesterId &&
            isMembershipActive(m, nowMs) &&
            m.creditRole === CRediTRole.LEAD_PI,
        );
      if (!requesterIsLead) {
        throw new ForbiddenException('Only the workspace owner or Lead PI can invite a Lead PI.');
      }
    }

    if (!dto.userId && !dto.email) {
      throw new BadRequestException('Either userId or email is required to invite a collaborator.');
    }

    const invitee = dto.userId
      ? await this.userRepo.findOne({ where: { id: dto.userId } })
      : await this.userRepo.findOne({ where: { email: dto.email!.trim().toLowerCase() } });
    if (!invitee) {
      throw new NotFoundException('Invited researcher not found.');
    }

    const inviteeId = invitee.id;
    const existingMember = await this.memberRepo.findOne({
      where: { projectId, userId: inviteeId },
    });

    if (existingMember && existingMember.status !== ProjectMemberStatus.DECLINED) {
      throw new ConflictException('Scholar is already a member or has a pending invite.');
    }

    const newMember = await this.runInTransaction(async (ctx) => {
      let savedMember: ProjectMember;
      if (existingMember && existingMember.status === ProjectMemberStatus.DECLINED) {
        existingMember.status = ProjectMemberStatus.INVITED;
        existingMember.creditRole = assignedRole;
        existingMember.revokedAt = null;
        savedMember = await ctx.memberRepo.save(existingMember);
      } else {
        const created = ctx.memberRepo.create({
          projectId,
          userId: inviteeId,
          creditRole: assignedRole,
          status: ProjectMemberStatus.INVITED,
        });
        savedMember = await ctx.memberRepo.save(created);
      }

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: requesterId,
          action: 'INVITED_COLLABORATOR',
          details: `Invited ${invitee.fullName || 'Scholar'} as ${savedMember.creditRole}.`,
        }),
      );

      await this.createProjectNotification(ctx, {
        user: inviteeId,
        message: `You were invited to collaborate on "${project.title}" as ${savedMember.creditRole}.`,
        type: 'WORKSPACE_INVITE',
        title: 'Collaboration Invitation',
        projectId,
        link: `/workspace?projectId=${projectId}`,
        dedupKey: `workspace_invite:${projectId}:${inviteeId}:${savedMember.id}`,
      });

      await ctx.emitOutbox('project_members', savedMember.id, 'MEMBER_INVITED', {
        projectId,
        room: `workspace:${projectId}`,
        userId: inviteeId,
        creditRole: savedMember.creditRole,
        requesterId,
        timestamp: new Date().toISOString(),
      });

      return savedMember;
    });

    this.eventsService?.dispatchNotification(inviteeId, {
      title: 'Collaboration Invitation',
      message: `You were invited to "${project.title}" as ${newMember.creditRole}.`,
      projectId,
    });

    this.chatGateway?.broadcastMemberInvited?.(projectId, {
      id: newMember.id,
      userId: inviteeId,
      userName: invitee.fullName,
      creditRole: newMember.creditRole,
      status: 'INVITED',
    });

    return {
      success: true,
      message: `Invitation dispatched to ${invitee.fullName}.`,
      data: newMember,
    };
  }

  /**
   * Accept or decline a pending collaboration invitation
   */
  async respondToInvitation(projectId: string, userId: string, accept: boolean) {
    const member = await this.memberRepo.findOne({
      where: { projectId, userId },
      relations: { project: true, user: true },
    });

    if (!member) {
      throw new NotFoundException('Workspace invitation not found.');
    }
    if (member.status === ProjectMemberStatus.ACCEPTED && accept && isMembershipActive(member)) {
      return { success: true, message: 'Invitation already accepted.', data: member };
    }
    if (member.revokedAt) {
      throw new ForbiddenException('This workspace invitation has been revoked.');
    }
    if (member.status !== ProjectMemberStatus.INVITED) {
      throw new ConflictException(
        `Invitation cannot be ${accept ? 'accepted' : 'declined'} from status "${member.status}".`,
      );
    }
    if (member.expiresAt && new Date(member.expiresAt).getTime() <= Date.now()) {
      throw new ForbiddenException('This workspace invitation has expired.');
    }

    const nextStatus = accept ? ProjectMemberStatus.ACCEPTED : ProjectMemberStatus.DECLINED;
    const actionName = accept ? 'ACCEPTED_INVITE' : 'DECLINED_INVITE';
    const eventType = accept ? 'USER_JOINED_WORKSPACE' : 'MEMBER_DECLINED_INVITE';

    const updated = await this.runInTransaction(async (ctx) => {
      member.status = nextStatus;
      const saved = await ctx.memberRepo.save(member);

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: userId,
          action: actionName,
          details: `${member.user?.fullName || 'Collaborator'} ${accept ? 'accepted' : 'declined'} workspace invitation as ${member.creditRole}.`,
        }),
      );

      if (member.project?.ownerId && member.project.ownerId !== userId) {
        await this.createProjectNotification(ctx, {
          user: member.project.ownerId,
          message: `${member.user?.fullName || 'A collaborator'} ${accept ? 'joined' : 'declined'} "${member.project.title}".`,
          type: 'SYSTEM',
          title: accept ? 'Collaboration Accepted' : 'Invitation Declined',
          projectId,
          link: `/workspace?projectId=${projectId}`,
          dedupKey: `invite_response:${saved.id}:${nextStatus}`,
        });
      }

      await ctx.emitOutbox('project_members', saved.id, eventType, {
        projectId,
        room: `workspace:${projectId}`,
        userId: member.project?.ownerId || userId,
        actorId: userId,
        status: nextStatus,
        creditRole: member.creditRole,
        timestamp: new Date().toISOString(),
      });

      return saved;
    });

    this.chatGateway?.broadcastWorkspaceUpdated?.(projectId, {
      projectId,
      event: eventType,
      userId,
      status: nextStatus,
    });

    return {
      success: true,
      message: accept ? 'Workspace invitation accepted.' : 'Workspace invitation declined.',
      data: updated,
    };
  }

  /**
   * Update collaborator CRediT role (Workspace Owner or Lead PI only)
   */
  async updateMemberRole(
    projectId: string,
    requesterId: string,
    memberUserId: string,
    creditRole: CRediTRole,
  ) {
    if (!Object.values(CRediTRole).includes(creditRole)) {
      throw new BadRequestException('Invalid CRediT authorship role.');
    }

    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true },
    });
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    const nowMs = Date.now();
    const isOwner = project.ownerId === requesterId;
    const requesterIsLead =
      isOwner ||
      project.members?.some(
        (m) =>
          m.userId === requesterId &&
          isMembershipActive(m, nowMs) &&
          m.creditRole === CRediTRole.LEAD_PI,
      );
    if (!requesterIsLead) {
      throw new ForbiddenException('Only workspace owner or Lead PI can modify collaborator roles.');
    }

    if (memberUserId === project.ownerId && !isOwner) {
      throw new ForbiddenException('Only the workspace owner can modify the owner role.');
    }
    if (creditRole === CRediTRole.LEAD_PI && !isOwner) {
      throw new ForbiddenException('Only the workspace owner can assign the Lead PI role.');
    }

    const target = await this.memberRepo.findOne({ where: { projectId, userId: memberUserId } });
    if (!target) {
      throw new NotFoundException('Collaborator not found in workspace roster.');
    }
    if (!isMembershipActive(target, nowMs)) {
      throw new BadRequestException('Roles can only be updated for active accepted collaborators.');
    }

    const saved = await this.runInTransaction(async (ctx) => {
      const previousRole = target.creditRole;
      target.creditRole = creditRole;
      const updatedMember = await ctx.memberRepo.save(target);

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: requesterId,
          action: 'MEMBER_ROLE_CHANGED',
          details: `Updated collaborator ${memberUserId} role from ${previousRole} to ${creditRole}.`,
        }),
      );

      await ctx.emitOutbox('project_members', updatedMember.id, 'MEMBER_ROLE_CHANGED', {
        projectId,
        room: `workspace:${projectId}`,
        userId: memberUserId,
        requesterId,
        previousRole,
        creditRole,
        timestamp: new Date().toISOString(),
      });

      return updatedMember;
    });

    return {
      success: true,
      message: `Collaborator role updated to ${creditRole}.`,
      data: saved,
    };
  }

  /**
   * Retrieve paginated activity timeline for workspace
   */
  async getProjectActivity(
    projectId: string,
    requesterId: string,
    pagination?: { limit?: number; offset?: number },
  ) {
    await this.assertMemberOrOwner(projectId, requesterId);
    const limit = Math.min(Math.max(pagination?.limit || 50, 1), 100);
    const offset = Math.max(pagination?.offset || 0, 0);

    const [logs, total] = await this.logRepo.findAndCount({
      where: { projectId },
      relations: { actor: true },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });

    return {
      success: true,
      count: logs.length,
      total,
      data: logs,
    };
  }

  /**
   * Link an OpenAlex or PubMed DOI to the project's literature vault
   */
  async linkDoi(projectId: string, actorId: string, doi: string) {
    const project = await this.assertMemberOrOwner(projectId, actorId);

    if (!project.linkedDois) {
      project.linkedDois = [];
    }

    if (!project.linkedDois.includes(doi)) {
      await this.runInTransaction(async (ctx) => {
        project.linkedDois = [...project.linkedDois, doi];
        await ctx.projectRepo.save(project);

        await ctx.logRepo.save(
          ctx.logRepo.create({
            projectId,
            actorId,
            action: 'LINKED_LITERATURE',
            details: `Linked DOI reference: ${doi}.`,
          }),
        );

        await ctx.emitOutbox('group_projects', projectId, 'PUBLICATION_ADDED', {
          projectId,
          room: `workspace:${projectId}`,
          doi,
          actorId,
          timestamp: new Date().toISOString(),
        });
      });
    }

    return {
      success: true,
      data: project.linkedDois,
    };
  }

  /**
   * Update an existing research workspace with Optimistic Concurrency Control inside an atomic transaction.
   */
  async updateProject(projectId: string, requesterId: string, dto: UpdateProjectDto) {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    const isOwner = project.ownerId === requesterId;
    const nowMs = Date.now();
    const isAcceptedMember = project.members?.some(
      (m) => m.userId === requesterId && isMembershipActive(m, nowMs),
    );

    if (!isOwner && !isAcceptedMember) {
      throw new ForbiddenException('Only project owners or active members can update this workspace.');
    }

    const prevVisibility = project.visibility;
    const visibilityChanging = dto.visibility !== undefined && dto.visibility !== project.visibility;
    const statusChanging = dto.status !== undefined && dto.status !== project.status;
    const grantChanging = dto.targetGrantId !== undefined && dto.targetGrantId !== project.targetGrantId;

    if ((visibilityChanging || statusChanging || grantChanging) && !isOwner) {
      throw new ForbiddenException(
        'Only the workspace owner can change visibility, status, or target grant.',
      );
    }

    if (dto.version !== undefined && project.version !== undefined && project.version !== dto.version) {
      throw new ConflictException(
        'This workspace was updated by another collaborator. Refresh the page to load the latest changes before saving.',
      );
    }

    if (grantChanging && dto.targetGrantId) {
      const requester = await this.userRepo.findOne({ where: { id: requesterId } });
      await this.assertAccessibleTargetGrant(dto.targetGrantId, requester || { id: requesterId });
    }

    if (dto.title !== undefined) project.title = dto.title;
    if (dto.description !== undefined) project.description = dto.description;
    if (dto.visibility !== undefined) project.visibility = dto.visibility as any;
    if (dto.status !== undefined) project.status = dto.status;
    if (dto.targetGrantId !== undefined) project.targetGrantId = dto.targetGrantId;
    if (dto.linkedDois !== undefined) project.linkedDois = dto.linkedDois;

    const saved = await this.runInTransaction(async (ctx) => {
      const updated = await ctx.projectRepo.save(project);

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: requesterId,
          action: 'UPDATED_WORKSPACE',
          details: `Workspace metadata updated (v${updated.version}).`,
        }),
      );

      if (visibilityChanging) {
        await ctx.logRepo.save(
          ctx.logRepo.create({
            projectId,
            actorId: requesterId,
            action: 'CHANGED_VISIBILITY',
            details: `Visibility changed from ${prevVisibility} to ${updated.visibility} (v${updated.version}).`,
          }),
        );
      }

      await ctx.emitOutbox('group_projects', projectId, 'WORKSPACE_UPDATED', {
        projectId,
        room: `workspace:${projectId}`,
        title: updated.title,
        version: updated.version,
        requesterId,
        timestamp: new Date().toISOString(),
      });

      return updated;
    });

    this.chatGateway?.broadcastWorkspaceUpdated?.(projectId, {
      projectId,
      title: saved.title,
      version: saved.version,
      updatedAt: saved.updatedAt,
    });

    return {
      success: true,
      message: 'Research workspace updated successfully.',
      data: saved,
    };
  }

  /**
   * Add a threaded comment or peer-review critique to a workspace section inside an atomic transaction
   */
  async addComment(projectId: string, authorId: string, dto: CreateCommentDto) {
    const project = await this.assertMemberOrOwner(projectId, authorId);
    const author = await this.userRepo.findOne({ where: { id: authorId } });

    if (!this.commentRepo) {
      throw new NotFoundException('Comment repository is not initialized.');
    }

    if (dto.parentId) {
      const parentComment = await this.commentRepo.findOne({
        where: { id: dto.parentId, projectId },
      });
      if (!parentComment) {
        throw new BadRequestException('Parent comment does not exist in this workspace.');
      }
    }

    const savedComment = await this.runInTransaction(async (ctx) => {
      const repo = ctx.commentRepo || this.commentRepo!;
      const created = repo.create({
        projectId,
        authorId,
        content: dto.content,
        sectionId: dto.sectionId,
        parentId: dto.parentId,
        isResolved: false,
      });

      const saved = await repo.save(created);

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: authorId,
          action: 'COMMENT_CREATED',
          details: `Comment added to ${dto.sectionId || 'general discussion'} by ${author?.fullName || 'Scholar'}.`,
        }),
      );

      if (project.ownerId !== authorId) {
        await this.createProjectNotification(ctx, {
          user: project.ownerId,
          message: `${author?.fullName || 'A collaborator'} commented on "${project.title}": "${dto.content.slice(0, 80)}..."`,
          type: 'COMMENT',
          title: 'New Workspace Comment',
          projectId,
          link: `/workspace?projectId=${projectId}`,
          dedupKey: `comment:${saved.id}:${project.ownerId}`,
        });
      }

      // Resolve @username mentions strictly among active, unexpired, non-revoked workspace collaborators
      const mentionMatches = Array.from(
        new Set(
          Array.from((dto.content || '').matchAll(/@([a-zA-Z0-9._-]{2,64})/g)).map((m) =>
            m[1].toLowerCase(),
          ),
        ),
      );
      if (mentionMatches.length > 0) {
        const members = await ctx.memberRepo.find({
          where: activeMembershipWhere({ projectId }),
          relations: { user: true },
        });
        const nowMs = Date.now();
        for (const m of members) {
          if (!isMembershipActive(m, nowMs)) continue;
          const uname = m.user?.username?.toLowerCase();
          if (
            uname &&
            mentionMatches.includes(uname) &&
            m.userId !== authorId &&
            m.userId !== project.ownerId
          ) {
            await this.createProjectNotification(ctx, {
              user: m.userId,
              message: `${author?.fullName || 'A collaborator'} mentioned you in "${project.title}"`,
              type: 'MENTION',
              title: 'Workspace Mention',
              projectId,
              link: `/workspace?projectId=${projectId}`,
              dedupKey: `mention:${saved.id}:${m.userId}`,
            });
          }
        }
      }

      await ctx.emitOutbox('workspace_comments', saved.id, 'COMMENT_CREATED', {
        projectId,
        room: `workspace:${projectId}`,
        commentId: saved.id,
        authorId,
        userId: project.ownerId !== authorId ? project.ownerId : undefined,
        sectionId: dto.sectionId,
        content: dto.content,
        timestamp: new Date().toISOString(),
      });

      return saved;
    });

    if (project.ownerId !== authorId) {
      this.eventsService?.dispatchNotification(project.ownerId, {
        title: 'New Workspace Comment',
        message: `${author?.fullName || 'Scholar'} commented on ${dto.sectionId || 'workspace'}.`,
        projectId,
      });
    }

    const payload = {
      ...savedComment,
      author: {
        id: author?.id,
        fullName: author?.fullName,
        role: author?.role,
      },
    };

    this.chatGateway?.broadcastComment?.(projectId, payload);

    return {
      success: true,
      message: 'Comment posted successfully.',
      data: payload,
    };
  }

  /**
   * Resolve an existing comment or peer review thread
   */
  async resolveComment(projectId: string, commentId: string, resolverId: string) {
    await this.assertMemberOrOwner(projectId, resolverId);

    if (!this.commentRepo) {
      throw new NotFoundException('Comment repository is not initialized.');
    }

    const comment = await this.commentRepo.findOne({
      where: { id: commentId, projectId },
    });

    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found in workspace.`);
    }

    const updated = await this.runInTransaction(async (ctx) => {
      const repo = ctx.commentRepo || this.commentRepo!;
      comment.isResolved = true;
      comment.resolvedById = resolverId;
      comment.resolvedAt = new Date();
      const saved = await repo.save(comment);

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: resolverId,
          action: 'COMMENT_RESOLVED',
          details: `Comment ${commentId} marked as resolved.`,
        }),
      );

      await ctx.emitOutbox('workspace_comments', commentId, 'COMMENT_RESOLVED', {
        projectId,
        room: `workspace:${projectId}`,
        commentId,
        resolverId,
        timestamp: new Date().toISOString(),
      });

      return saved;
    });

    this.chatGateway?.broadcastCommentResolved?.(projectId, commentId);

    return {
      success: true,
      message: 'Comment resolved successfully.',
      data: updated,
    };
  }

  /**
   * Retrieve all comments for a workspace (authorized members/owners only)
   */
  async getProjectComments(projectId: string, requesterId?: string) {
    if (requesterId) {
      await this.assertMemberOrOwner(projectId, requesterId);
    }

    if (!this.commentRepo) {
      return { success: true, count: 0, data: [] };
    }

    const comments = await this.commentRepo.find({
      where: { projectId },
      relations: { author: true },
      order: { createdAt: 'ASC' },
    });

    return {
      success: true,
      count: comments.length,
      data: comments.map((comment) => ({
        ...comment,
        author: sanitizePublicUser(comment.author) as any,
      })),
    };
  }

  /**
   * Delete or archive a research workspace (Owner only)
   */
  async deleteProject(projectId: string, requesterId: string) {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true, activityLogs: true },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    if (project.ownerId !== requesterId) {
      throw new ForbiddenException('Only the designated workspace Owner can delete this project.');
    }

    const memberIds = Array.from(
      new Set([
        project.ownerId,
        ...(project.members || []).map((m) => m.userId),
      ]),
    );

    await this.runInTransaction(async (ctx) => {
      if (this.sharingService) {
        await this.sharingService.revokeAllWorkspaceShares(projectId, ctx.manager);
      }

      await ctx.emitOutbox('group_projects', projectId, 'WORKSPACE_DELETED', {
        projectId,
        room: `workspace:${projectId}`,
        ownerId: project.ownerId,
        requesterId,
        timestamp: new Date().toISOString(),
      });

      await ctx.projectRepo.remove(project);
    });

    await Promise.allSettled(
      memberIds.map((memberId) =>
        this.chatGateway?.revokeWorkspaceAccess?.(projectId, memberId),
      ),
    );

    return {
      success: true,
      message: 'Research workspace and associated collaboration roster deleted successfully.',
      projectId,
    };
  }

  /**
   * Remove a collaborator from a research project workspace
   */
  async removeMember(projectId: string, requesterId: string, memberUserId: string) {
    const project = await this.projectRepo.findOne({
      where: { id: projectId },
      relations: { members: true },
    });

    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }

    if (memberUserId === project.ownerId) {
      throw new BadRequestException('Workspace owner cannot remove themselves from membership.');
    }

    const isOwner = project.ownerId === requesterId;
    const isSelf = requesterId === memberUserId;

    if (!isOwner && !isSelf) {
      throw new ForbiddenException('Only the workspace owner can remove collaborators.');
    }

    const member = await this.memberRepo.findOne({
      where: { projectId, userId: memberUserId },
    });

    if (!member) {
      throw new NotFoundException('Collaborator not found in workspace roster.');
    }

    await this.runInTransaction(async (ctx) => {
      await ctx.memberRepo.remove(member);

      if (this.sharingService) {
        await this.sharingService.revokeWorkspaceUserShares(projectId, memberUserId, ctx.manager);
      }

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: requesterId,
          action: 'REMOVED_COLLABORATOR',
          details: `Removed collaborator ${memberUserId} from workspace roster.`,
        }),
      );

      await ctx.emitOutbox('project_members', member.id, 'MEMBER_REMOVED', {
        projectId,
        room: `workspace:${projectId}`,
        userId: memberUserId,
        requesterId,
        timestamp: new Date().toISOString(),
      });
    });

    await this.chatGateway?.revokeWorkspaceAccess?.(projectId, memberUserId);

    return {
      success: true,
      message: 'Collaborator removed from workspace successfully.',
      projectId,
      userId: memberUserId,
    };
  }

  /**
   * Append an immutable entry to the project activity changelog
   */
  async logActivity(projectId: string, actorId: string, action: string, details: string) {
    const entry = this.logRepo.create({
      projectId,
      actorId,
      action,
      details,
    });
    return this.logRepo.save(entry);
  }

  // ---------------------------------------------------------------------------
  // Wave 4: Collaborative Workspace Documents, Revisions & Ownership Transfer
  // ---------------------------------------------------------------------------

  async listWorkspaceDocuments(projectId: string, userId: string) {
    await this.assertMemberOrOwner(projectId, userId);
    if (!this.docRepo) {
      return { success: true, count: 0, data: [] };
    }
    const docs = await this.docRepo.find({
      where: { projectId },
      select: {
        id: true,
        projectId: true,
        title: true,
        docType: true,
        version: true,
        lastEditedBy: true,
        createdAt: true,
        updatedAt: true,
      },
      order: { updatedAt: 'DESC' },
    });
    return { success: true, count: docs.length, data: docs };
  }

  async createWorkspaceDocument(
    projectId: string,
    userId: string,
    dto: CreateWorkspaceDocumentDto,
  ) {
    await this.assertMemberOrOwner(projectId, userId);
    if (!this.docRepo) {
      throw new NotFoundException('Workspace document storage is not initialized.');
    }

    const doc = this.docRepo.create({
      projectId,
      title: dto.title.trim(),
      docType: dto.docType || 'MANUSCRIPT',
      content: dto.content || '',
      version: 1,
      lastEditedBy: userId,
    });
    const saved = await this.docRepo.save(doc);

    if (this.revisionRepo) {
      await this.revisionRepo.save(
        this.revisionRepo.create({
          documentId: saved.id,
          projectId,
          version: 1,
          title: saved.title,
          content: saved.content,
          editedBy: userId,
          changeSummary: 'Initial document created',
        }),
      );
    }

    await this.logActivity(
      projectId,
      userId,
      'DOCUMENT_CREATED',
      `Created workspace document "${saved.title}" (v1).`,
    );

    return { success: true, data: saved };
  }

  async updateWorkspaceDocument(
    projectId: string,
    docId: string,
    userId: string,
    dto: UpdateWorkspaceDocumentDto,
  ) {
    await this.assertMemberOrOwner(projectId, userId);
    if (!this.docRepo) {
      throw new NotFoundException('Workspace document storage is not initialized.');
    }

    let saved: WorkspaceDocument;
    if (this.dataSource) {
      saved = await this.dataSource.transaction(async (manager: EntityManager) => {
        const nextTitle = dto.title ? dto.title.trim() : null;
        const updatedRows = await manager.query(
          `UPDATE public.workspace_documents
           SET title = COALESCE($4, title),
               content = $5,
               version = version + 1,
               last_edited_by = $6,
               updated_at = NOW()
           WHERE id = $1 AND project_id = $2 AND version = $3
           RETURNING *`,
          [docId, projectId, dto.expectedVersion, nextTitle, dto.content, userId],
        );

        const row = Array.isArray(updatedRows) ? updatedRows[0] : undefined;
        if (!row) {
          const existingRows = await manager.query(
            `SELECT id, title, content, version
             FROM public.workspace_documents
             WHERE id = $1 AND project_id = $2
             LIMIT 1`,
            [docId, projectId],
          );
          const current = Array.isArray(existingRows) ? existingRows[0] : undefined;
          if (!current) {
            throw new NotFoundException(`Workspace document ${docId} not found.`);
          }
          throw new ConflictException({
            statusCode: 409,
            code: 'VERSION_CONFLICT',
            message: `Document has been updated to version ${current.version} by another collaborator.`,
            currentVersion: Number(current.version),
            serverTitle: current.title,
            serverContent: current.content,
          });
        }

        const mapped: WorkspaceDocument = {
          id: row.id,
          projectId: row.project_id ?? row.projectId ?? projectId,
          title: row.title,
          docType: row.doc_type ?? row.docType,
          content: row.content,
          version: Number(row.version),
          lastEditedBy: row.last_edited_by ?? row.lastEditedBy ?? userId,
          createdAt: row.created_at ?? row.createdAt,
          updatedAt: row.updated_at ?? row.updatedAt,
        };

        const txRevRepo = this.revisionRepo ? manager.getRepository(WorkspaceDocumentRevision) : undefined;
        if (txRevRepo) {
          await txRevRepo.save(
            txRevRepo.create({
              documentId: mapped.id,
              projectId,
              version: mapped.version,
              title: mapped.title,
              content: mapped.content,
              editedBy: userId,
              changeSummary: dto.changeSummary?.trim() || `Updated to v${mapped.version}`,
            }),
          );
        }

        const txLogRepo = manager.getRepository(ProjectActivityLog);
        await txLogRepo.save(
          txLogRepo.create({
            projectId,
            actorId: userId,
            action: 'DOCUMENT_UPDATED',
            details: `Updated "${mapped.title}" to v${mapped.version}.`,
          }),
        );

        return mapped;
      });
    } else {
      const doc = await this.docRepo.findOne({ where: { id: docId, projectId } });
      if (!doc) {
        throw new NotFoundException(`Workspace document ${docId} not found.`);
      }

      if (dto.expectedVersion !== doc.version) {
        throw new ConflictException({
          statusCode: 409,
          code: 'VERSION_CONFLICT',
          message: `Document has been updated to version ${doc.version} by another collaborator.`,
          currentVersion: doc.version,
          serverTitle: doc.title,
          serverContent: doc.content,
        });
      }

      const nextVersion = doc.version + 1;
      doc.title = dto.title ? dto.title.trim() : doc.title;
      doc.content = dto.content;
      doc.version = nextVersion;
      doc.lastEditedBy = userId;

      saved = await this.docRepo.save(doc);

      if (this.revisionRepo) {
        await this.revisionRepo.save(
          this.revisionRepo.create({
            documentId: saved.id,
            projectId,
            version: nextVersion,
            title: saved.title,
            content: saved.content,
            editedBy: userId,
            changeSummary: dto.changeSummary?.trim() || `Updated to v${nextVersion}`,
          }),
        );
      }

      await this.logActivity(
        projectId,
        userId,
        'DOCUMENT_UPDATED',
        `Updated "${saved.title}" to v${nextVersion}.`,
      );
    }

    this.chatGateway?.broadcastWorkspaceUpdated?.(projectId, {
      projectId,
      documentId: saved.id,
      title: saved.title,
      version: saved.version,
      updatedBy: userId,
    });

    return { success: true, data: saved };
  }

  async getWorkspaceDocumentRevisions(projectId: string, docId: string, userId: string) {
    await this.assertMemberOrOwner(projectId, userId);
    if (!this.revisionRepo) {
      return { success: true, count: 0, data: [] };
    }
    const revisions = await this.revisionRepo.find({
      where: { documentId: docId, projectId },
      order: { version: 'DESC' },
      take: 50,
    });
    return { success: true, count: revisions.length, data: revisions };
  }

  async transferOwnership(projectId: string, currentOwnerId: string, newOwnerId: string) {
    if (currentOwnerId === newOwnerId) {
      throw new BadRequestException('New owner must be a different workspace collaborator.');
    }

    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found.`);
    }
    if (project.ownerId !== currentOwnerId) {
      throw new ForbiddenException('Only the current workspace owner may transfer ownership.');
    }

    const targetMembership = await this.memberRepo.findOne({
      where: activeMembershipWhere({ projectId, userId: newOwnerId }),
    });
    if (!targetMembership || !isMembershipActive(targetMembership)) {
      throw new BadRequestException(
        'Ownership can only be transferred to an active, unexpired accepted workspace collaborator.',
      );
    }

    await this.runInTransaction(async (ctx) => {
      project.ownerId = newOwnerId;
      await ctx.projectRepo.save(project);

      targetMembership.creditRole = CRediTRole.LEAD_PI;
      await ctx.memberRepo.save(targetMembership);

      const previousOwnerMembership = await ctx.memberRepo.findOne({
        where: { projectId, userId: currentOwnerId },
      });
      if (
        previousOwnerMembership &&
        previousOwnerMembership.userId === currentOwnerId &&
        previousOwnerMembership.id !== targetMembership.id &&
        previousOwnerMembership.creditRole === CRediTRole.LEAD_PI
      ) {
        previousOwnerMembership.creditRole = CRediTRole.CO_PI;
        await ctx.memberRepo.save(previousOwnerMembership);
      }

      await ctx.logRepo.save(
        ctx.logRepo.create({
          projectId,
          actorId: currentOwnerId,
          action: 'OWNERSHIP_TRANSFERRED',
          details: `Transferred workspace ownership from ${currentOwnerId} to ${newOwnerId}.`,
        }),
      );

      await this.createProjectNotification(ctx, {
        user: newOwnerId,
        message: `You are now the owner of workspace "${project.title}".`,
        type: 'OWNERSHIP_TRANSFER',
        title: 'Workspace Ownership Transferred',
        projectId,
        link: `/workspace?projectId=${projectId}`,
        dedupKey: `ownership_transfer:${projectId}:${newOwnerId}`,
      });

      await ctx.emitOutbox('group_projects', projectId, 'OWNERSHIP_TRANSFERRED', {
        projectId,
        previousOwnerId: currentOwnerId,
        newOwnerId,
        timestamp: new Date().toISOString(),
      });
    });

    return {
      success: true,
      projectId,
      previousOwnerId: currentOwnerId,
      newOwnerId,
    };
  }
}
