import { ENV } from '@/config/env';
import { tokenStorage } from '@/services/api/tokenStorage';
import { NotificationWSEvent } from '../types';

type NotificationEventHandler = (payload: any) => void;

const MAX_RECONNECT_ATTEMPTS = 6;
const HEARTBEAT_INTERVAL_MS = 25_000;

function createNotificationWebSocketClient() {
  let socket: WebSocket | null = null;
  let activeToken: string | null = null;
  const listeners = new Map<string, Set<NotificationEventHandler>>();
  let reconnectAttempts = 0;
  let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let isExplicitlyClosed = false;

  function emitLocal(eventType: string, payload: any): void {
    const handlers = listeners.get(eventType);
    if (!handlers) return;
    handlers.forEach((handler) => {
      try {
        handler(payload);
      } catch (err) {
        if (__DEV__) {
          console.warn(`[NotificationWS] Listener error for "${eventType}":`, err);
        }
      }
    });
  }

  function clearTimers(): void {
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function startHeartbeat(): void {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // Ignore transient send error; onclose handles recovery.
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  function disconnect(): void {
    isExplicitlyClosed = true;
    activeToken = null;
    reconnectAttempts = 0;
    clearTimers();
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      try {
        socket.close();
      } catch {
        // Ignore already-closing sockets.
      }
      socket = null;
    }
  }

  async function scheduleReconnect(): Promise<void> {
    if (isExplicitlyClosed || reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      return;
    }

    const token = await tokenStorage.getSessionToken();
    if (!token) {
      disconnect();
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30_000);
    reconnectAttempts += 1;
    reconnectTimeout = setTimeout(() => {
      void connect();
    }, delay);
  }

  async function connect(): Promise<void> {
    const token = await tokenStorage.getSessionToken();
    if (!token) {
      disconnect();
      return;
    }

    if (
      socket &&
      activeToken === token &&
      (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    // Close any stale socket belonging to an older session before connecting cleanly.
    if (socket && activeToken !== token) {
      disconnect();
    }

    isExplicitlyClosed = false;
    activeToken = token;

    const wsBaseUrl = ENV.API_BASE_URL.replace(/^http/, 'ws');
    const wsUrl = `${wsBaseUrl}/notifications/ws?token=${encodeURIComponent(token)}`;

    try {
      const ws = new WebSocket(wsUrl);
      socket = ws;

      ws.onopen = () => {
        if (socket !== ws) return;
        reconnectAttempts = 0;
        startHeartbeat();
        emitLocal('connection:open', { connected: true });
      };

      ws.onmessage = (event) => {
        if (socket !== ws) return;
        try {
          const frame: NotificationWSEvent = JSON.parse(event.data);
          if (frame && typeof frame.type === 'string') {
            emitLocal(frame.type, frame.payload);
            emitLocal('*', frame);
          }
        } catch {
          if (__DEV__) {
            console.warn('[NotificationWS] Failed to parse frame');
          }
        }
      };

      ws.onerror = (err) => {
        if (socket !== ws) return;
        emitLocal('connection:error', err);
      };

      ws.onclose = (event) => {
        if (socket !== ws) return;
        socket = null;
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        emitLocal('connection:close', event);

        if (event.code === 4001 || event.code === 4003 || event.code === 1008) {
          disconnect();
          return;
        }

        if (!isExplicitlyClosed) {
          void scheduleReconnect();
        }
      };
    } catch (err) {
      if (__DEV__) {
        console.warn('[NotificationWS] Failed to open socket:', err);
      }
      void scheduleReconnect();
    }
  }

  function on(eventType: string, handler: NotificationEventHandler): () => void {
    if (!listeners.has(eventType)) {
      listeners.set(eventType, new Set());
    }
    listeners.get(eventType)!.add(handler);
    return () => {
      listeners.get(eventType)?.delete(handler);
    };
  }

  function send(type: string, payload?: any): boolean {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      socket.send(JSON.stringify({ type, payload }));
      return true;
    } catch {
      return false;
    }
  }

  function isConnected(): boolean {
    return socket !== null && socket.readyState === WebSocket.OPEN;
  }

  return {
    connect,
    disconnect,
    on,
    send,
    isConnected,
  };
}

export const notificationWebSocketService = createNotificationWebSocketClient();
export default notificationWebSocketService;
