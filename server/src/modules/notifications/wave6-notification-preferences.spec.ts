import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationsService } from './notifications.service';

describe('Wave 6 — Notification Preferences', () => {
  let service: NotificationsService;
  let mockNotifRepo: any;
  let mockPrefRepo: any;
  let mockEventsService: any;

  beforeEach(() => {
    mockNotifRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data) => ({ id: 'notif-1', ...data })),
      save: vi.fn((data) => Promise.resolve(data)),
    };
    mockPrefRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((data) => ({ ...data })),
      save: vi.fn((data) => Promise.resolve(data)),
    };
    mockEventsService = {
      dispatchNotification: vi.fn(),
    };

    service = new NotificationsService(
      mockNotifRepo,
      mockEventsService,
      undefined,
      mockPrefRepo,
    );
  });

  it('returns default preferences when user has not customized settings', async () => {
    const res = await service.getPreferences('user-1');

    expect(res.success).toBe(true);
    expect(res.data).toEqual({
      userId: 'user-1',
      inApp: true,
      emailDigest: true,
      mentions: true,
    });
  });

  it('persists updated notification preferences', async () => {
    const res = await service.updatePreferences('user-1', {
      mentions: false,
      emailDigest: false,
    });

    expect(res.success).toBe(true);
    expect(mockPrefRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        inApp: true,
        emailDigest: false,
        mentions: false,
      }),
    );
  });

  it('suppresses MENTION notifications when mentions preference is false', async () => {
    mockPrefRepo.findOne.mockResolvedValueOnce({
      userId: 'user-1',
      inApp: true,
      emailDigest: true,
      mentions: false,
    });

    const res = await service.create({
      user: 'user-1',
      type: 'MENTION',
      message: '@user-1 check this citation',
    });

    expect(res).toEqual({
      success: true,
      suppressed: true,
      reason: 'mentions_disabled',
    });
    expect(mockNotifRepo.save).not.toHaveBeenCalled();
    expect(mockEventsService.dispatchNotification).not.toHaveBeenCalled();
  });

  it('suppresses in-app notification persistence when inApp preference is false', async () => {
    mockPrefRepo.findOne.mockResolvedValueOnce({
      userId: 'user-1',
      inApp: false,
      emailDigest: true,
      mentions: true,
    });

    const res = await service.create({
      user: 'user-1',
      type: 'SYSTEM',
      message: 'Workspace updated',
    });

    expect(res).toEqual({
      success: true,
      suppressed: true,
      reason: 'in_app_disabled',
    });
    expect(mockNotifRepo.save).not.toHaveBeenCalled();
  });

  it('S1-BE-08: createWithManager honors preferences, dedupKey, and skipRealtimeDispatch inside a transaction', async () => {
    const txNotifRepo = {
      findOne: vi.fn().mockResolvedValue(null),
      create: vi.fn((d) => ({ id: 'tx-notif-1', ...d })),
      save: vi.fn(async (d) => d),
    };
    const txPrefRepo = {
      findOne: vi.fn().mockResolvedValueOnce({
        userId: 'user-pref-off',
        inApp: true,
        emailDigest: true,
        mentions: false,
      }),
    };
    const manager = {
      getRepository: vi.fn((entity: any) =>
        entity?.name === 'NotificationPreference' ? txPrefRepo : txNotifRepo,
      ),
    } as any;

    const suppressed = await service.createWithManager(
      { user: 'user-pref-off', type: 'MENTION', message: '@user-pref-off ping' },
      manager,
      { skipRealtimeDispatch: true },
    );
    expect(suppressed).toEqual({
      success: true,
      suppressed: true,
      reason: 'mentions_disabled',
    });
    expect(txNotifRepo.save).not.toHaveBeenCalled();

    txPrefRepo.findOne.mockResolvedValueOnce({
      userId: 'user-ok',
      inApp: true,
      emailDigest: true,
      mentions: true,
    });
    const created = await service.createWithManager(
      { user: 'user-ok', type: 'MENTION', message: '@user-ok ping', dedupKey: 'k-1' },
      manager,
      { skipRealtimeDispatch: true },
    );
    expect(created.success).toBe(true);
    expect(txNotifRepo.save).toHaveBeenCalledTimes(1);
    expect(mockEventsService.dispatchNotification).not.toHaveBeenCalled();
  });
});
