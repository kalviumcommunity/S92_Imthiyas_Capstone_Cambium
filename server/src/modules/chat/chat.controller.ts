import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  ForbiddenException,
  BadRequestException,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { IsString, IsNotEmpty, MaxLength, IsOptional, IsArray } from 'class-validator';
import { ChatMessage } from './entities/chat-message.entity';
import { GroupProject } from '../projects/entities/group-project.entity';
import { ProjectMember } from '../projects/entities/project-member.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { ChatGateway } from './chat.gateway';
import { JwtAuthGuard, AuthenticatedUser } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  activeMembershipWhere,
  isMembershipActive,
} from '../../common/authz/active-membership.util';
import {
  CHAT_UUID_REGEX,
  parseDmRoom,
  sanitizeChatAttachments,
} from './chat-validation.util';

const UUID_REGEX = CHAT_UUID_REGEX;

export class CreateChatMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}

@ApiTags('Direct Messaging & Persistent Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(['api/chat', 'api/v1/chat'])
export class ChatController {
  constructor(
    @InjectRepository(ChatMessage)
    private readonly messageRepo: Repository<ChatMessage>,
    @Optional()
    @InjectRepository(GroupProject)
    private readonly projectRepo?: Repository<GroupProject>,
    @Optional()
    @InjectRepository(ProjectMember)
    private readonly memberRepo?: Repository<ProjectMember>,
    @Optional()
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService?: NotificationsService,
    @Optional()
    @Inject(forwardRef(() => ChatGateway))
    private readonly chatGateway?: ChatGateway,
  ) {}

  private normalizeRoomId(raw: string): string {
    const room = (raw || '').trim();
    if (!room || room.length > 200 || /[\s<>]/.test(room)) {
      throw new BadRequestException('Invalid chat room identifier.');
    }
    return room;
  }

  private async assertRoomAccess(roomId: string, user: AuthenticatedUser): Promise<void> {
    if (roomId.startsWith('dm:')) {
      const dm = parseDmRoom(roomId, user.id);
      if (!dm.allowed) {
        throw new ForbiddenException('You are not a participant in this direct message thread.');
      }
      return;
    }

    if (roomId.startsWith('project:')) {
      const projectId = roomId.slice(8);
      if (!UUID_REGEX.test(projectId)) {
        throw new BadRequestException('Invalid project room identifier.');
      }
      if (!this.projectRepo) return;
      const project = await this.projectRepo.findOne({ where: { id: projectId } });
      if (!project) {
        throw new ForbiddenException('Project room not found or inaccessible.');
      }
      if (project.ownerId === user.id) return;
      const membership = this.memberRepo
        ? await this.memberRepo.findOne({
            where: activeMembershipWhere({ projectId, userId: user.id }),
          })
        : null;
      if (!membership || !isMembershipActive(membership)) {
        throw new ForbiddenException('You are not an active member of this project workspace chat.');
      }
      return;
    }

    // Personal/scholar inbox threads must contain the caller's ID
    if (!roomId.startsWith(`scholar:${user.id}:`) && roomId !== `inbox:${user.id}`) {
      throw new ForbiddenException('Access denied for requested chat room.');
    }
  }

  @Get('conversations')
  @ApiOperation({ summary: 'List recent direct message conversations for the authenticated scholar' })
  async listConversations(@CurrentUser() user: AuthenticatedUser) {
    const rows = await this.messageRepo
      .createQueryBuilder('msg')
      .select('msg.room_id', 'roomId')
      .addSelect('MAX(msg.created_at)', 'lastMessageAt')
      .addSelect('COUNT(msg.id)::int', 'messageCount')
      .where('msg.deleted_at IS NULL')
      .andWhere('(msg.room_id LIKE :dmLeft OR msg.room_id LIKE :dmRight OR msg.room_id LIKE :scholarPrefix)', {
        dmLeft: `dm:${user.id}__%`,
        dmRight: `dm:%__${user.id}`,
        scholarPrefix: `scholar:${user.id}:%`,
      })
      .groupBy('msg.room_id')
      .orderBy('MAX(msg.created_at)', 'DESC')
      .limit(50)
      .getRawMany();

    return {
      success: true,
      count: rows.length,
      data: rows,
    };
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Retrieve persisted message history for an authorized chat room' })
  async getRoomMessages(
    @Param('roomId') rawRoomId: string,
    @Query('limit') limitRaw: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Query('before') beforeRaw?: string,
  ) {
    const roomId = this.normalizeRoomId(decodeURIComponent(rawRoomId));
    await this.assertRoomAccess(roomId, user);

    const parsedLimit = limitRaw ? parseInt(limitRaw, 10) : 50;
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;

    let beforeDate: Date | undefined;
    if (beforeRaw && beforeRaw.trim()) {
      const candidate = beforeRaw.trim();
      if (UUID_REGEX.test(candidate)) {
        const refMsg = await this.messageRepo.findOne({ where: { id: candidate, roomId } });
        if (refMsg?.createdAt) {
          beforeDate =
            refMsg.createdAt instanceof Date ? refMsg.createdAt : new Date(refMsg.createdAt);
        }
      } else {
        const parsedDate = new Date(candidate);
        if (Number.isNaN(parsedDate.getTime())) {
          throw new BadRequestException('Invalid "before" cursor timestamp.');
        }
        beforeDate = parsedDate;
      }
    }

    const where: Record<string, any> = { roomId };
    if (beforeDate) {
      where.createdAt = LessThan(beforeDate);
    }

    const messages = await this.messageRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
    });

    const ordered = messages.reverse();
    const oldest = ordered[0]?.createdAt;
    const nextCursor =
      ordered.length === limit && oldest
        ? (oldest instanceof Date ? oldest.toISOString() : new Date(oldest).toISOString())
        : null;

    return {
      success: true,
      roomId,
      count: ordered.length,
      nextCursor,
      data: ordered,
    };
  }

  @Post('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Persist a direct message or project chat message to PostgreSQL' })
  async createMessage(
    @Param('roomId') rawRoomId: string,
    @Body() dto: CreateChatMessageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const roomId = this.normalizeRoomId(decodeURIComponent(rawRoomId));
    await this.assertRoomAccess(roomId, user);

    const { safe: safeAttachments, rejected } = sanitizeChatAttachments(dto.attachments, 5);
    if (rejected.length > 0) {
      throw new BadRequestException(
        'Invalid attachment URL: only https:// and /api/ paths are permitted.',
      );
    }

    const userMeta = user as AuthenticatedUser & { fullName?: string; username?: string };
    const entity = this.messageRepo.create({
      roomId,
      senderId: user.id,
      senderName: userMeta.fullName || userMeta.username || user.email || 'Scholar',
      content: dto.content.trim(),
      attachments: safeAttachments,
    });
    const saved = await this.messageRepo.save(entity);

    // Keep live WebSocket room subscribers synchronized with REST-persisted messages
    this.chatGateway?.broadcastRoomMessage?.(roomId, {
      id: saved.id,
      room: roomId,
      message: saved.content,
      sender: {
        id: saved.senderId,
        name: saved.senderName,
      },
      attachments: saved.attachments || [],
      createdAt:
        saved.createdAt instanceof Date
          ? saved.createdAt.toISOString()
          : saved.createdAt || new Date().toISOString(),
    });

    // Emit permission-aware notification to the other DM participant (only for valid UUID recipients)
    if (this.notificationsService && roomId.startsWith('dm:')) {
      const dm = parseDmRoom(roomId, user.id);
      const recipientId =
        dm.recipientId && UUID_REGEX.test(dm.recipientId) ? dm.recipientId : undefined;
      if (recipientId) {
        await this.notificationsService
          .create({
            user: recipientId,
            type: 'DIRECT_MESSAGE',
            title: 'New Direct Message',
            message: `${entity.senderName}: ${entity.content.slice(0, 120)}`,
            link: `/messages`,
            dedupKey: `dm:${saved.id}:${recipientId}`,
          } as any)
          .catch(() => {});
      }
    }

    return {
      success: true,
      data: saved,
    };
  }
}
