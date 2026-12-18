import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getAuthToken, getGuestSessionId, getKitchenDeviceToken } from './api';

export type SocketConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export function useSanjuSocket(opts: {
  enabled: boolean;
  restaurantId?: string;
  onEvent?: (eventName: string, payload: unknown) => void;
}) {
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<SocketConnectionStatus>('offline');
  const socketRef = useRef<Socket | null>(null);
  const onEventRef = useRef(opts.onEvent);
  onEventRef.current = opts.onEvent;

  useEffect(() => {
    if (!opts.enabled) {
      setConnected(false);
      setStatus('offline');
      return;
    }

    const token = getAuthToken();
    const guestSessionId = getGuestSessionId();
    const kitchenDeviceToken = getKitchenDeviceToken();

    if (!token && !guestSessionId && !kitchenDeviceToken) {
      setConnected(false);
      setStatus('offline');
      return;
    }

    setStatus('reconnecting');
    const socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: {
        token: token || undefined,
        guestSessionId: guestSessionId || undefined,
        kitchenDeviceToken: kitchenDeviceToken || undefined,
      },
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1200,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setStatus('connected');
      if (opts.restaurantId) {
        socket.emit('events:replay', { restaurantId: opts.restaurantId });
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
      setStatus('reconnecting');
    });

    socket.io.on('reconnect_attempt', () => {
      setStatus('reconnecting');
    });

    socket.io.on('reconnect_failed', () => {
      setStatus('offline');
    });

    socket.on('connect_error', () => {
      setConnected(false);
      setStatus('reconnecting');
    });

    const watchedEvents = [
      'order.created',
      'order.accepted',
      'order.preparing',
      'order.ready',
      'order.served',
      'order.completed',
      'order.cancelled',
      'order.updated',
      'order.priority.changed',
      'online_order.created',
      'online_order.updated',
      'delivery.updated',
      'waiter.called',
      'water.requested',
      'service_request.updated',
      'payment.completed',
      'table.status.changed',
      'reservation.created',
      'reservation.updated',
      'inventory.updated',
      'menu.updated',
      'review.updated',
      'customer_request.updated',
      'notification.created',
      'task.updated',
      'team.message',
      'announcement.created',
      'staff.updated',
      'permissions.updated',
      'kitchen.updated',
      'auth:revoked',
      'admin.notification',
      'admin.restaurant.created',
      'admin.restaurant.status',
      'admin.subscription.updated',
      'admin.ticket.created',
    ];

    for (const ev of watchedEvents) {
      socket.on(ev, (payload: unknown) => {
        onEventRef.current?.(ev, payload);
      });
    }

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setStatus('offline');
    };
  }, [opts.enabled, opts.restaurantId]);

  return { connected, status };
}
