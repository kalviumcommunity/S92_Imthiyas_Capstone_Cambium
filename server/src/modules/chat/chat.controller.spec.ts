import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { ChatController } from './chat.controller';

describe('ChatController (Direct Messaging PostgreSQL Persistence & AuthZ)', () => {
  let controller: ChatController;
  let messageRepo: any;
  let projectRepo: any;
  let memberRepo: any;

  const caller = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'elena@stanford.edu',
    fullName: 'Dr. Elena Vance',
    role: 'Researcher',
  } as any;

  beforeEach(() => {
    messageRepo = {
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn((d) => ({ id: 'msg-1', createdAt: new Date(), ...d })),
      save: vi.fn(async (d) => d),
      createQueryBuilder: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        addSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        groupBy: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        getRawMany: vi.fn().mockResolvedValue([]),
      })),
    };
    projectRepo = {
      findOne: vi.fn(),
    };
    memberRepo = {
      findOne: vi.fn(),
    };
    controller = new ChatController(messageRepo, projectRepo, memberRepo);
  });

  it('persists a DM message using authenticated sender identity', async () => {
    const roomId = `dm:${caller.id}__scholar-2`;
    const res = await controller.createMessage(
      roomId,
      { content: 'Hello collaborator!', attachments: ['/opportunities'] },
      caller,
    );
    expect(res.success).toBe(true);
    expect(res.data.senderId).toBe(caller.id);
    expect(res.data.senderName).toBe('Dr. Elena Vance');
    expect(messageRepo.save).toHaveBeenCalledTimes(1);
  });

  it('blocks non-participants from reading or posting in another DM thread (IDOR)', async () => {
    const foreignRoom = 'dm:22222222-2222-4222-8222-222222222222__33333333-3333-4333-8333-333333333333';
    await expect(controller.getRoomMessages(foreignRoom, undefined, caller)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      controller.createMessage(foreignRoom, { content: 'intrude' }, caller),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces project membership on project:* rooms', async () => {
    const projId = '44444444-4444-4444-8444-444444444444';
    projectRepo.findOne.mockResolvedValueOnce({ id: projId, ownerId: 'other-owner' });
    memberRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      controller.getRoomMessages(`project:${projId}`, '20', caller),
    ).rejects.toThrow(ForbiddenException);

    projectRepo.findOne.mockResolvedValueOnce({ id: projId, ownerId: 'other-owner' });
    memberRepo.findOne.mockResolvedValueOnce({ projectId: projId, userId: caller.id });
    messageRepo.find.mockResolvedValueOnce([
      { id: 'm-1', content: 'hi', roomId: `project:${projId}`, senderId: caller.id },
    ]);
    const res = await controller.getRoomMessages(`project:${projId}`, '20', caller);
    expect(res.success).toBe(true);
    expect(res.count).toBe(1);
  });

  it('rejects malformed room identifiers with BadRequestException', async () => {
    await expect(
      controller.getRoomMessages('invalid room <script>', undefined, caller),
    ).rejects.toThrow(BadRequestException);
  });
});
