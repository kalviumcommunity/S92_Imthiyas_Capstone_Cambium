import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import {
  CreateNotificationDto,
  UpdateNotificationPreferencesDto,
} from './dto/notification.dto';
import { EventsService } from '../events/events.service';
import { ChatGateway } from '../chat/chat.gateway';

export interface NotificationQueryOptions {
  limit?: number;
  offset?: number;
  unreadOnly?: boolean;
  type?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
    @Optional() private readonly eventsService?: EventsService,
    @Optional() private readonly chatGateway?: ChatGateway,
    @Optional()
    @InjectRepository(NotificationPreference)
    private readonly prefRepo?: Repository<NotificationPreference>,
  ) {}

  async getPreferences(userId: string) {
    if (!this.prefRepo) {
      return {
        success: true,
        data: { userId, inApp: true, emailDigest: true, mentions: true },
      };
    }

    const existing = await this.prefRepo.findOne({ where: { userId } });
    return {
      success: true,
      data: existing ?? {
        userId,
        inApp: true,
        emailDigest: true,
        mentions: true,
      },
    };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    if (!this.prefRepo) {
      return {
        success: true,
        data: {
          userId,
          inApp: dto.inApp ?? true,
          emailDigest: dto.emailDigest ?? true,
          mentions: dto.mentions ?? true,
        },
      };
    }

    let pref = await this.prefRepo.findOne({ where: { userId } });
    if (!pref) {
      pref = this.prefRepo.create({
        userId,
        inApp: dto.inApp ?? true,
        emailDigest: dto.emailDigest ?? true,
        mentions: dto.mentions ?? true,
      });
    } else {
      if (dto.inApp !== undefined) pref.inApp = dto.inApp;
      if (dto.emailDigest !== undefined) pref.emailDigest = dto.emailDigest;
      if (dto.mentions !== undefined) pref.mentions = dto.mentions;
    }

    const saved = await this.prefRepo.save(pref);
    return {
      success: true,
      data: saved,
    };
  }

  async findByUserId(userId: string, options: NotificationQueryOptions = {}) {
    const limit = Math.min(Math.max(Number(options.limit) || 25, 1), 100);
    const offset = Math.max(Number(options.offset) || 0, 0);

    const where: Record<string, any> = { userId };
    if (options.unreadOnly) {
      where.isRead = false;
    }
    if (options.type) {
      where.type = options.type;
    }

    const shouldReuseUnreadTotal = Boolean(options.unreadOnly && !options.type);
    const [[notifications, total], separateUnreadCount] = await Promise.all([
      this.notifRepo.findAndCount({
        where,
        relations: { opportunity: true },
        order: { createdAt: 'DESC' },
        take: limit,
        skip: offset,
      }),
      shouldReuseUnreadTotal
        ? Promise.resolve<number | null>(null)
        : this.notifRepo.count({
            where: { userId, isRead: false },
          }),
    ]);
    const unreadCount = separateUnreadCount ?? total;

    return {
      success: true,
      count: notifications.length,
      total,
      unreadCount,
      data: notifications,
    };
  }

  async getUnreadCount(userId: string) {
    const count = await this.notifRepo.count({
      where: { userId, isRead: false },
    });
    return {
      success: true,
      count,
    };
  }

  async create(dto: CreateNotificationDto) {
    return this.createWithManager(dto);
  }

  /**
   * Transactional notification helper honoring user notification_preferences and dedupKey.
   * Pass `skipRealtimeDispatch: true` when called inside an open transaction, then call
   * `dispatchCreatedNotification(userId, saved)` after commit.
   */
  async createWithManager(
    dto: CreateNotificationDto,
    manager?: EntityManager,
    options: { skipRealtimeDispatch?: boolean } = {},
  ) {
    const notifRepo = manager
      ? manager.getRepository(Notification)
      : this.notifRepo;
    const prefRepo = manager
      ? (() => {
          try {
            return manager.getRepository(NotificationPreference);
          } catch {
            return this.prefRepo;
          }
        })()
      : this.prefRepo;

    if (prefRepo) {
      const prefs = await prefRepo.findOne({ where: { userId: dto.user } });
      if (prefs) {
        if ((dto.type || 'SYSTEM').toUpperCase() === 'MENTION' && !prefs.mentions) {
          return {
            success: true,
            suppressed: true,
            reason: 'mentions_disabled',
          };
        }
        if (!prefs.inApp) {
          return {
            success: true,
            suppressed: true,
            reason: 'in_app_disabled',
          };
        }
      }
    }

    if (dto.dedupKey) {
      const existing = await notifRepo.findOne({
        where: { dedupKey: dto.dedupKey },
      });
      if (existing) {
        return {
          success: true,
          deduplicated: true,
          message: 'Existing notification returned via dedupKey',
          data: existing,
        };
      }
    }

    const notif = notifRepo.create({
      userId: dto.user,
      opportunityId: dto.opportunity,
      projectId: dto.projectId,
      type: dto.type || 'SYSTEM',
      title: dto.title || 'Cambium Notification',
      link: dto.link,
      dedupKey: dto.dedupKey || null,
      message: dto.message,
    });

    const saved = await notifRepo.save(notif);

    if (!options.skipRealtimeDispatch) {
      this.dispatchCreatedNotification(dto.user, saved);
    }

    return {
      success: true,
      message: 'Notification created successfully',
      data: saved,
    };
  }

  dispatchCreatedNotification(userId: string, notification: Notification) {
    this.eventsService?.dispatchNotification(userId, notification);
    this.chatGateway?.broadcastUserNotification?.(userId, notification);
  }

  async markAsRead(id: string, requesterId?: string) {
    const notif = await this.notifRepo.findOne({ where: { id } });
    if (!notif) {
      throw new NotFoundException('Notification not found');
    }

    if (requesterId && notif.userId !== requesterId) {
      throw new ForbiddenException("You cannot modify another researcher's notification.");
    }

    notif.isRead = true;
    notif.readAt = new Date();
    const updated = await this.notifRepo.save(notif);

    return {
      success: true,
      message: 'Notification marked as read',
      data: updated,
    };
  }

  async markAllAsRead(userId: string) {
    const now = new Date();
    const updateResult = await this.notifRepo
      .createQueryBuilder()
      .update(Notification)
      .set({ isRead: true, readAt: now })
      .where('user_id = :userId AND is_read = false', { userId })
      .execute();

    return {
      success: true,
      message: `${updateResult.affected || 0} notifications marked as read`,
      affected: updateResult.affected || 0,
    };
  }

  async remove(id: string, requesterId?: string) {
    const notif = await this.notifRepo.findOne({ where: { id } });
    if (!notif) {
      throw new NotFoundException('Notification not found');
    }

    if (requesterId && notif.userId !== requesterId) {
      throw new ForbiddenException("You cannot delete another researcher's notification.");
    }

    await this.notifRepo.remove(notif);
    return {
      success: true,
      message: 'Notification dismissed successfully',
      id,
    };
  }

  async clearUserNotifications(userId: string) {
    const deleteResult = await this.notifRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where('user_id = :userId', { userId })
      .execute();

    return {
      success: true,
      message: `Cleared ${deleteResult.affected || 0} notifications.`,
      count: deleteResult.affected || 0,
    };
  }
}
