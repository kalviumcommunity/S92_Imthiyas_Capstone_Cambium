import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as jwt from 'jsonwebtoken';
import { ChatGateway } from './chat.gateway';
import { getJwtSecret } from '../auth/jwt.config';

describe('ChatGateway (Authenticated & Room-Authorized)', () => {
  let gateway: ChatGateway;
  let mockServer: any;
  let mockSocket: any;
  let mockProjectRepo: any;
  let mockMemberRepo: any;

  const projectUuid = '11111111-1111-4111-8111-111111111111';
  const ownerToken = jwt.sign(
    { id: 'user-owner', username: 'Dr. Jane', role: 'PI', type: 'access' },
    getJwtSecret(),
    { expiresIn: '15m' },
  );
  const outsiderToken = jwt.sign(
    { id: 'user-outsider', username: 'Outsider', role: 'Researcher', type: 'access' },
    getJwtSecret(),
    { expiresIn: '15m' },
  );

  function createMockSocket(token?: string, socketId = 'socket-test-123') {
    return {
      id: socketId,
      data: {},
      handshake: {
        auth: token ? { token } : {},
        headers: {},
      },
      join: vi.fn(),
      leave: vi.fn(),
      emit: vi.fn(),
      disconnect: vi.fn(),
      to: vi.fn().mockReturnValue({
        emit: vi.fn(),
      }),
    };
  }

  beforeEach(() => {
    mockProjectRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: projectUuid,
        ownerId: 'user-owner',
        visibility: 'PRIVATE',
      }),
    };
    mockMemberRepo = {
      findOne: vi.fn().mockResolvedValue(null),
    };

    gateway = new ChatGateway(undefined, mockProjectRepo, mockMemberRepo);
    mockServer = {
      to: vi.fn().mockReturnValue({
        emit: vi.fn(),
      }),
    };
    gateway.server = mockServer;
    mockSocket = createMockSocket(ownerToken);
  });

  it('should reject unauthenticated WebSocket connections immediately', async () => {
    const anonSocket = createMockSocket(undefined, 'anon-sock');
    await gateway.handleConnection(anonSocket as any);

    expect(anonSocket.emit).toHaveBeenCalledWith(
      'auth_error',
      expect.objectContaining({ code: 'AUTH_REQUIRED' }),
    );
    expect(anonSocket.disconnect).toHaveBeenCalledWith(true);
  });

  it('should authenticate valid JWT and auto-join personal notification room', async () => {
    await gateway.handleConnection(mockSocket);

    expect(mockSocket.disconnect).not.toHaveBeenCalled();
    expect(mockSocket.data.user.id).toBe('user-owner');
    expect(mockSocket.join).toHaveBeenCalledWith('user:user-owner');
  });

  it('should allow owner to join private workspace room and track presence', async () => {
    await gateway.handleConnection(mockSocket);
    const result = await gateway.handleJoinRoom(mockSocket, {
      room: `workspace:${projectUuid}`,
      user: { name: 'Dr. Jane' },
    });

    expect(result).toEqual({
      success: true,
      room: `workspace:${projectUuid}`,
      message: `Joined room workspace:${projectUuid}`,
    });
    expect(mockSocket.join).toHaveBeenCalledWith(`workspace:${projectUuid}`);
    expect(gateway.getDiagnosticsSummary().trackedPresenceMembers).toBe(1);
  });

  it('should reject unauthorized outsider trying to join a private workspace room (CWE-306)', async () => {
    const outsiderSocket = createMockSocket(outsiderToken, 'outsider-sock');
    await gateway.handleConnection(outsiderSocket as any);

    const result = await gateway.handleJoinRoom(outsiderSocket as any, {
      room: `workspace:${projectUuid}`,
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('FORBIDDEN');
    expect(outsiderSocket.join).not.toHaveBeenCalledWith(`workspace:${projectUuid}`);
  });

  it('should prevent joining another user personal room', async () => {
    await gateway.handleConnection(mockSocket);
    const result = await gateway.handleJoinRoom(mockSocket, {
      room: 'user:someone-else',
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('FORBIDDEN');
  });

  it('should broadcast messages with server-verified sender identity', async () => {
    await gateway.handleConnection(mockSocket);
    await gateway.handleJoinRoom(mockSocket, { room: `workspace:${projectUuid}` });

    const result = await gateway.handleSendMessage(mockSocket, {
      room: `workspace:${projectUuid}`,
      message: 'Methodology draft ready for review.',
    });

    expect(result.success).toBe(true);
    expect(result.messageId).toBeDefined();
    expect(mockServer.to).toHaveBeenCalledWith(`workspace:${projectUuid}`);
  });

  it('should enforce section soft-lock ownership and release locks on disconnect', async () => {
    const memberToken = jwt.sign(
      { id: 'user-collab', username: 'Dr. Collab', role: 'Researcher', type: 'access' },
      getJwtSecret(),
      { expiresIn: '15m' },
    );
    mockMemberRepo.findOne.mockResolvedValue({
      projectId: projectUuid,
      userId: 'user-collab',
      status: 'ACCEPTED',
    });

    const collabSocket = createMockSocket(memberToken, 'collab-sock');
    await gateway.handleConnection(mockSocket);
    await gateway.handleConnection(collabSocket as any);

    const room = `workspace:${projectUuid}`;
    await gateway.handleJoinRoom(mockSocket, { room });
    await gateway.handleJoinRoom(collabSocket as any, { room });

    const lockRes = await gateway.handleLockSection(mockSocket, { room, sectionId: 'methodology' });
    expect(lockRes.success).toBe(true);

    // Collab user cannot steal or unlock another user's lock
    const hijackRes = await gateway.handleLockSection(collabSocket as any, { room, sectionId: 'methodology' });
    expect(hijackRes.success).toBe(false);
    expect(hijackRes.error).toBe('SECTION_LOCKED');

    const stealUnlockRes = await gateway.handleUnlockSection(collabSocket as any, { room, sectionId: 'methodology' });
    expect(stealUnlockRes?.success).toBe(false);
    expect(stealUnlockRes?.error).toBe('FORBIDDEN');

    // Disconnecting owner automatically unlocks the section
    gateway.handleDisconnect(mockSocket);
    expect(gateway.getDiagnosticsSummary().activeSectionLocks).toBe(0);
  });

  it('CAN-05: allows dm:/inbox:/scholar: rooms for matching participants only and rejects outsiders', async () => {
    const peerUuid = '22222222-2222-4222-8222-222222222222';
    const ownerUuid = '33333333-3333-4333-8333-333333333333';
    const participantToken = jwt.sign(
      { id: ownerUuid, username: 'Dr. Alice', role: 'Researcher', type: 'access' },
      getJwtSecret(),
      { expiresIn: '15m' },
    );
    const aliceSocket = createMockSocket(participantToken, 'alice-sock');
    const outsiderSocket = createMockSocket(outsiderToken, 'out-sock');
    const mockNotifications = { create: vi.fn().mockResolvedValue({ success: true }) } as any;
    const mockMsgRepo = {
      create: vi.fn((d) => d),
      save: vi.fn(async (d) => d),
    } as any;
    const gw = new ChatGateway(mockMsgRepo, mockProjectRepo, mockMemberRepo, undefined, undefined, mockNotifications);
    gw.server = mockServer;

    await gw.handleConnection(aliceSocket as any);
    await gw.handleConnection(outsiderSocket as any);

    const dmRoom = `dm:${ownerUuid}__${peerUuid}`;
    expect((await gw.handleJoinRoom(aliceSocket as any, { room: dmRoom })).success).toBe(true);
    expect((await gw.handleJoinRoom(outsiderSocket as any, { room: dmRoom })).error).toBe('FORBIDDEN');
    expect((await gw.handleJoinRoom(aliceSocket as any, { room: `inbox:${ownerUuid}` })).success).toBe(true);
    expect((await gw.handleJoinRoom(outsiderSocket as any, { room: `inbox:${ownerUuid}` })).error).toBe('FORBIDDEN');
    expect((await gw.handleJoinRoom(aliceSocket as any, { room: `scholar:${ownerUuid}:thread1` })).success).toBe(true);
    expect((await gw.handleJoinRoom(outsiderSocket as any, { room: `scholar:${ownerUuid}:thread1` })).error).toBe('FORBIDDEN');

    const sent = await gw.handleSendMessage(aliceSocket as any, { room: dmRoom, message: 'Hi peer!' });
    expect(sent.success).toBe(true);
    expect(mockNotifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ user: peerUuid, type: 'DIRECT_MESSAGE' }),
    );
  });

  it('CAN-05: aborts broadcast and returns PERSIST_FAILED when DB save fails, and blocks unsafe attachments', async () => {
    const emitSpy = vi.fn();
    mockServer.to = vi.fn().mockReturnValue({ emit: emitSpy });
    const failingMsgRepo = {
      create: vi.fn((d) => d),
      save: vi.fn().mockRejectedValueOnce(new Error('DB connection lost')),
    } as any;
    const gw = new ChatGateway(failingMsgRepo, mockProjectRepo, mockMemberRepo);
    gw.server = mockServer;

    await gw.handleConnection(mockSocket);
    const room = `workspace:${projectUuid}`;
    await gw.handleJoinRoom(mockSocket, { room });

    const badAttach = await gw.handleSendMessage(mockSocket, {
      room,
      message: 'Check link',
      attachments: ['javascript:alert(1)'],
    });
    expect(badAttach.success).toBe(false);
    expect(badAttach.error).toBe('INVALID_ATTACHMENT');

    emitSpy.mockClear();
    const res = await gw.handleSendMessage(mockSocket, { room, message: 'Should not broadcast' });
    expect(res.success).toBe(false);
    expect(res.error).toBe('PERSIST_FAILED');
    expect(emitSpy).not.toHaveBeenCalledWith('new_message', expect.anything());
  });

  it('CAN-05: allows non-member read join on PUBLIC project room but blocks send_message and lock_section', async () => {
    mockProjectRepo.findOne.mockResolvedValue({
      id: projectUuid,
      ownerId: 'user-owner',
      visibility: 'PUBLIC',
    });
    mockMemberRepo.findOne.mockResolvedValue(null);

    const outsiderSocket = createMockSocket(outsiderToken, 'out-pub-sock');
    await gateway.handleConnection(outsiderSocket as any);
    const room = `project:${projectUuid}`;

    expect((await gateway.handleJoinRoom(outsiderSocket as any, { room })).success).toBe(true);
    expect((await gateway.handleSendMessage(outsiderSocket as any, { room, message: 'hijack' })).error).toBe('FORBIDDEN');
    expect((await gateway.handleLockSection(outsiderSocket as any, { room, sectionId: 'intro' })).error).toBe('FORBIDDEN');
  });
});
