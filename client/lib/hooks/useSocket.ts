"use client";

import { useEffect, useRef, useCallback, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { usePresenceStore } from '@/lib/store/usePresenceStore';
import { SESSION_EXPIRED_EVENT, TOKEN_REFRESHED_EVENT } from '@/lib/auth-redirect';

export type SocketConnectionState = 'CONNECTED' | 'CONNECTING' | 'RECONNECTING' | 'OFFLINE';

interface UseSocketOptions {
  namespace?: string;
  autoConnect?: boolean;
}

interface UseSocketReturn {
  socket: Socket | null;
  isConnected: boolean;
  connectionState: SocketConnectionState;
  reconnectCount: number;
  latencyMs: number | null;
  pingGateway: () => Promise<number | null>;
  joinRoom: (room: string, user: { id: string; name: string; avatar?: string }) => void;
  leaveRoom: (room: string, userId?: string) => void;
  sendMessage: (room: string, message: string, sender: { id: string; name: string; avatar?: string }) => void;
  sendTyping: (room: string, userId: string, userName: string, isTyping: boolean) => void;
  lockSection: (room: string, sectionId: string) => void;
  unlockSection: (room: string, sectionId: string) => void;
  emitEvent: (event: string, data: any) => void;
  onEvent: (event: string, handler: (...args: any[]) => void) => () => void;
}

const socketsByNamespace = new Map<string, Socket>();
const joinedRoomsRegistry = new Map<string, { id: string; name: string; avatar?: string }>();
const seenEventIds = new Set<string>();

function getActiveAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('cambium_token') || localStorage.getItem('cambium_access_token');
}

export function disconnectGlobalSocket(): void {
  for (const sock of socketsByNamespace.values()) {
    try {
      sock.disconnect();
    } catch {
      // ignore disconnect errors during teardown
    }
  }
  socketsByNamespace.clear();
  joinedRoomsRegistry.clear();
  seenEventIds.clear();
  usePresenceStore.getState().resetAll();
}

if (typeof window !== 'undefined' && !(window as unknown as Record<string, boolean>).__cambiumSocketSynced) {
  (window as unknown as Record<string, boolean>).__cambiumSocketSynced = true;

  window.addEventListener(TOKEN_REFRESHED_EVENT, (evt: Event) => {
    const detail = (evt as CustomEvent<{ token?: string }>).detail;
    const nextToken = detail?.token || getActiveAccessToken();
    if (!nextToken) return;
    for (const sock of socketsByNamespace.values()) {
      // Keep the dynamic auth(cb) function intact so every reconnect reads the latest token
      if (!sock.connected) {
        sock.connect();
      }
    }
  });

  window.addEventListener(SESSION_EXPIRED_EVENT, () => {
    disconnectGlobalSocket();
  });
}

function trackSeenEvent(eventId?: string): boolean {
  if (!eventId) return false;
  if (seenEventIds.has(eventId)) return true;
  seenEventIds.add(eventId);
  if (seenEventIds.size > 500) {
    const first = seenEventIds.values().next().value;
    if (first) seenEventIds.delete(first);
  }
  return false;
}

export function useSocket(options: UseSocketOptions = {}): UseSocketReturn {
  const { namespace = '/chat', autoConnect = true } = options;
  const [isConnected, setIsConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<SocketConnectionState>('CONNECTING');
  const [reconnectCount, setReconnectCount] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    if (!autoConnect) return;

    const isBrowser = typeof window !== 'undefined';
    const isLocal =
      isBrowser &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const defaultHost = isLocal ? 'http://localhost:5000' : 'https://cambium-api-ufj3.onrender.com';
    const rawUrl = process.env.NEXT_PUBLIC_WS_URL || process.env.NEXT_PUBLIC_API_URL || defaultHost;
    const wsUrl = rawUrl.replace(/\/api(?:\/v1)?\/?$/, '');
    const token = getActiveAccessToken();

    if (!token) {
      setConnectionState('OFFLINE');
      setIsConnected(false);
      return;
    }

    let nsSocket = socketsByNamespace.get(namespace) || null;
    if (!nsSocket || (!nsSocket.connected && !nsSocket.active)) {
      nsSocket = io(`${wsUrl}${namespace}`, {
        auth: (cb) => {
          cb({ token: getActiveAccessToken() || '' });
        },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
        randomizationFactor: 0.5,
        reconnectionAttempts: 12,
        timeout: 10000,
        withCredentials: true,
      });
      socketsByNamespace.set(namespace, nsSocket);
    }

    socketRef.current = nsSocket;

    const handleConnect = () => {
      setIsConnected(true);
      setConnectionState('CONNECTED');

      // Rejoin any active workspace rooms after connection recovery
      for (const [room, user] of joinedRoomsRegistry.entries()) {
        nsSocket?.emit('join_room', { room, user });
      }

      if (hasConnectedOnceRef.current) {
        setReconnectCount((c) => c + 1);
      }
      hasConnectedOnceRef.current = true;
    };

    const handleDisconnect = (reason: string) => {
      setIsConnected(false);
      setConnectionState(reason === 'io server disconnect' ? 'OFFLINE' : 'RECONNECTING');
    };

    const handleReconnectAttempt = () => {
      setConnectionState('RECONNECTING');
    };

    const handleReconnectFailed = () => {
      setConnectionState('OFFLINE');
    };

    const handleAuthError = () => {
      setIsConnected(false);
      setConnectionState('OFFLINE');
    };

    const handleOnline = () => {
      if (!nsSocket?.connected && getActiveAccessToken()) {
        setConnectionState('CONNECTING');
        nsSocket?.connect();
      }
    };

    const handleOffline = () => {
      setConnectionState('OFFLINE');
      setIsConnected(false);
    };

    const handlePresenceUpdate = (data: { room: string; members: any[] }) => {
      if (data?.room && Array.isArray(data.members)) {
        usePresenceStore.getState().clearRoom(data.room);
        data.members.forEach((m) => {
          usePresenceStore.getState().addUserToRoom(data.room, {
            id: m.id || m.userId,
            name: m.name || m.fullName || 'Scholar',
            avatar: m.avatar,
            joinedAt: m.joinedAt || new Date().toISOString(),
            roomId: data.room,
          });
        });
      }
    };

    nsSocket.on('connect', handleConnect);
    nsSocket.on('disconnect', handleDisconnect);
    nsSocket.on('reconnect_attempt', handleReconnectAttempt);
    nsSocket.on('reconnect_failed', handleReconnectFailed);
    nsSocket.on('auth_error', handleAuthError);
    nsSocket.on('presence_update', handlePresenceUpdate);

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    if (nsSocket.connected) {
      hasConnectedOnceRef.current = true;
      setIsConnected(true);
      setConnectionState('CONNECTED');
    }

    return () => {
      nsSocket?.off('connect', handleConnect);
      nsSocket?.off('disconnect', handleDisconnect);
      nsSocket?.off('reconnect_attempt', handleReconnectAttempt);
      nsSocket?.off('reconnect_failed', handleReconnectFailed);
      nsSocket?.off('auth_error', handleAuthError);
      nsSocket?.off('presence_update', handlePresenceUpdate);

      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, [namespace, autoConnect]);

  const pingGateway = useCallback(async (): Promise<number | null> => {
    const start = Date.now();
    try {
      const isBrowser = typeof window !== 'undefined';
      const isLocal =
        isBrowser &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const fallbackBase = isLocal
        ? 'http://localhost:5000/api/v1'
        : 'https://cambium-api-ufj3.onrender.com/api/v1';
      const rawApi = (process.env.NEXT_PUBLIC_API_URL || fallbackBase).replace(/\/$/, '');
      const base = rawApi.endsWith('/v1') ? rawApi : `${rawApi.replace(/\/api$/, '')}/api/v1`;
      const res = await fetch(`${base}/network/ping`, { cache: 'no-store' });
      if (res.ok) {
        const roundtrip = Date.now() - start;
        setLatencyMs(roundtrip);
        return roundtrip;
      }
    } catch {
      // Non-blocking ping failure
    }
    return null;
  }, []);

  useEffect(() => {
    if (!isConnected) return;
    pingGateway();
    const intervalId = setInterval(pingGateway, 45000);
    return () => clearInterval(intervalId);
  }, [isConnected, pingGateway]);

  const joinRoom = useCallback((room: string, user: { id: string; name: string; avatar?: string }) => {
    joinedRoomsRegistry.set(room, user);
    socketRef.current?.emit('join_room', { room, user });
  }, []);

  const leaveRoom = useCallback((room: string) => {
    joinedRoomsRegistry.delete(room);
    socketRef.current?.emit('leave_room', { room });
  }, []);

  const sendMessage = useCallback(
    (room: string, message: string, _sender: { id: string; name: string; avatar?: string }) => {
      socketRef.current?.emit('send_message', { room, message });
    },
    [],
  );

  const sendTyping = useCallback(
    (room: string, _userId: string, _userName: string, isTyping: boolean) => {
      socketRef.current?.emit('typing', { room, isTyping });
    },
    [],
  );

  const lockSection = useCallback((room: string, sectionId: string) => {
    socketRef.current?.emit('lock_section', { room, sectionId });
  }, []);

  const unlockSection = useCallback((room: string, sectionId: string) => {
    socketRef.current?.emit('unlock_section', { room, sectionId });
  }, []);

  const emitEvent = useCallback((event: string, data: any) => {
    socketRef.current?.emit(event, data);
  }, []);

  const onEvent = useCallback((event: string, handler: (...args: any[]) => void) => {
    const wrapped = (data: any, ...rest: any[]) => {
      if (data && typeof data === 'object' && data.eventId && trackSeenEvent(data.eventId)) {
        return;
      }
      handler(data, ...rest);
    };
    socketRef.current?.on(event, wrapped);
    return () => {
      socketRef.current?.off(event, wrapped);
    };
  }, []);

  return {
    socket: socketRef.current,
    isConnected,
    connectionState,
    reconnectCount,
    latencyMs,
    pingGateway,
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    lockSection,
    unlockSection,
    emitEvent,
    onEvent,
  };
}
