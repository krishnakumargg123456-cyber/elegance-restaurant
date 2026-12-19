import type { Express, Request, Response } from 'express';
import type { Server as HttpServer } from 'node:http';
import crypto from 'node:crypto';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { db } from './db.ts';
import { hashValue, parseCookies, verifySessionToken } from './security.ts';

let ioInstance: SocketIOServer | null = null;
const userSocketMap = new Map<string, Set<string>>();
const publicSseClients = new Set<Response>();
const PUBLIC_STOREFRONT_EVENTS = new Set([
  'menu.updated',
  'offers.updated',
  'gallery.updated',
  'review.updated',
  'website.updated',
]);

export function emitPublicStorefrontEvent(eventName: string, payload: Record<string, unknown> = {}): void {
  if (publicSseClients.size === 0) return;
  const line = `event: storefront\ndata: ${JSON.stringify({ eventName, at: new Date().toISOString(), ...payload })}\n\n`;
  for (const res of publicSseClients) {
    try {
      res.write(line);
    } catch {
      publicSseClients.delete(res);
    }
  }
}

export function registerPublicEventsRoute(app: Express): void {
  app.get('/api/public/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (publicSseClients.size >= 250) {
      const oldest = publicSseClients.values().next().value;
      if (oldest) {
        try {
          oldest.end();
        } catch {
          // ignore
        }
        publicSseClients.delete(oldest);
      }
    }

    publicSseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        publicSseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      publicSseClients.delete(res);
    });
  });
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: true,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const cookies = parseCookies(socket.handshake.headers.cookie);
    const authToken =
      (socket.handshake.auth?.token as string | undefined) || cookies.sanju_session || '';
    const guestSessionId =
      (socket.handshake.auth?.guestSessionId as string | undefined) ||
      cookies.sanju_guest_session ||
      '';
    const kitchenDeviceCode = (socket.handshake.auth?.kitchenDeviceToken as string | undefined) || '';

    // 1. Staff / Owner / SuperAdmin Bearer Token
    if (authToken) {
      const payload = verifySessionToken(authToken);
      if (!payload) {
        return next(new Error('Invalid or expired authentication token'));
      }
      if (payload.sessionId) {
        const sess = db
          .prepare(`SELECT is_revoked, datetime(expires_at) <= datetime('now') as is_expired FROM admin_sessions WHERE token_jti = ?`)
          .get(payload.sessionId) as { is_revoked: number; is_expired: number } | undefined;
        if (sess && (sess.is_revoked || sess.is_expired)) {
          return next(new Error('Session revoked or expired'));
        }
      }
      const user = db.prepare(`SELECT id, status, anonymized_at FROM users WHERE id = ?`).get(payload.sub) as
        | { id: string; status?: string; anonymized_at: string | null }
        | undefined;
      if (!user || user.anonymized_at || user.status === 'SUSPENDED') {
        return next(new Error('User account unavailable'));
      }
      socket.data.userId = user.id;
      socket.data.authKind = 'USER';
      return next();
    }

    // 2. Kitchen Paired Device Token (independent of Clerk/staff session)
    if (kitchenDeviceCode) {
      const tokenHash = hashValue(kitchenDeviceCode);
      const device = db
        .prepare(`SELECT id, restaurant_id, branch_id FROM kitchen_devices WHERE token_hash = ? AND is_active = 1`)
        .get(tokenHash) as { id: string; restaurant_id: string; branch_id: string } | undefined;
      if (!device) {
        return next(new Error('Invalid or revoked kitchen device token'));
      }
      socket.data.authKind = 'KITCHEN_DEVICE';
      socket.data.restaurantId = device.restaurant_id;
      socket.data.branchId = device.branch_id;
      return next();
    }

    // 3. Guest Table Session Token
    if (guestSessionId) {
      const session = db
        .prepare(`SELECT id, restaurant_id, status FROM table_sessions WHERE id = ? AND status = 'ACTIVE'`)
        .get(guestSessionId) as { id: string; restaurant_id: string; status: string } | undefined;
      if (!session) {
        return next(new Error('Invalid or expired guest table session'));
      }
      socket.data.authKind = 'GUEST';
      socket.data.guestSessionId = session.id;
      socket.data.restaurantId = session.restaurant_id;
      return next();
    }

    return next(new Error('Authentication required for real-time connection'));
  });

  io.on('connection', (socket: Socket) => {
    const authKind = socket.data.authKind as string;

    if (authKind === 'USER') {
      const userId = socket.data.userId as string;
      const set = userSocketMap.get(userId) ?? new Set<string>();
      set.add(socket.id);
      userSocketMap.set(userId, set);

      // Derive authorized rooms strictly from database memberships
      const memberships = db
        .prepare(`SELECT restaurant_id, role, branch_ids_json FROM restaurant_members WHERE user_id = ? AND status = 'ACTIVE'`)
        .all(userId) as Array<{ restaurant_id: string; role: string; branch_ids_json: string }>;

      for (const m of memberships) {
        socket.join(`rest:${m.restaurant_id}:all`);
        if (m.role === 'KITCHEN' || m.role === 'OWNER' || m.role === 'ADMIN' || m.role === 'MANAGER') {
          socket.join(`rest:${m.restaurant_id}:kitchen`);
        }
        if (m.role === 'WAITER' || m.role === 'OWNER' || m.role === 'ADMIN' || m.role === 'MANAGER') {
          socket.join(`rest:${m.restaurant_id}:waiter`);
        }
        if (m.role === 'POS' || m.role === 'OWNER' || m.role === 'ADMIN' || m.role === 'MANAGER') {
          socket.join(`rest:${m.restaurant_id}:pos`);
        }
        socket.join(`rest:${m.restaurant_id}:floor`);

        let branchIds: string[] = [];
        try {
          branchIds = JSON.parse(m.branch_ids_json || '[]') as string[];
        } catch {
          branchIds = [];
        }
        if (m.role === 'OWNER' && branchIds.length === 0) {
          const allBranches = db.prepare(`SELECT id FROM branches WHERE restaurant_id = ?`).all(m.restaurant_id) as Array<{ id: string }>;
          branchIds = allBranches.map((b) => b.id);
        }
        for (const bid of branchIds) {
          socket.join(`rest:${m.restaurant_id}:branch:${bid}`);
        }
      }

      const platformRole = db.prepare(`SELECT role FROM platform_roles WHERE user_id = ?`).get(userId) as
        | { role: string }
        | undefined;
      if (platformRole) {
        socket.join('platform:admin');
      }

      // Also join guest session room if customer has active table session passed in query
      const activeGuestSession = socket.handshake.auth?.guestSessionId as string | undefined;
      if (activeGuestSession) {
        socket.join(`session:${activeGuestSession}`);
      }
    } else if (authKind === 'KITCHEN_DEVICE') {
      const restId = socket.data.restaurantId as string;
      socket.join(`rest:${restId}:kitchen`);
      socket.join(`rest:${restId}:all`);
      if (socket.data.branchId) {
        socket.join(`rest:${restId}:branch:${String(socket.data.branchId)}`);
      }
    } else if (authKind === 'GUEST') {
      const sessionId = socket.data.guestSessionId as string;
      socket.join(`session:${sessionId}`);
    }

    // Reconnection missed-event replay
    socket.on('events:replay', (req: { sinceId?: string; restaurantId?: string }) => {
      if (!req?.restaurantId) return;
      // Only allow replay if socket belongs to that restaurant room
      if (!socket.rooms.has(`rest:${req.restaurantId}:all`)) return;
      const events = db
        .prepare(
          `SELECT id, event_name, payload_json, created_at FROM realtime_events WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 25`
        )
        .all(req.restaurantId) as Array<{ id: string; event_name: string; payload_json: string; created_at: string }>;
      socket.emit('events:replayed', events.reverse());
    });

    socket.on('disconnect', () => {
      const userId = socket.data.userId as string | undefined;
      if (userId) {
        const set = userSocketMap.get(userId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) userSocketMap.delete(userId);
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

export function emitRealtimeEvent(restaurantId: string, room: string, eventName: string, payload: unknown): void {
  const eventId = `evt_${crypto.randomBytes(8).toString('hex')}`;
  try {
    db.prepare(`INSERT INTO realtime_events (id, restaurant_id, room, event_name, payload_json) VALUES (?, ?, ?, ?, ?)`).run(
      eventId,
      restaurantId,
      room,
      eventName,
      JSON.stringify(payload)
    );
  } catch {
    // non-fatal event log error
  }
  if (ioInstance) {
    ioInstance.to(room).emit(eventName, { eventId, ...((payload as Record<string, unknown>) || {}) });
  }
  if (PUBLIC_STOREFRONT_EVENTS.has(eventName)) {
    emitPublicStorefrontEvent(eventName);
  }
}

export function emitToUser(userId: string, eventName: string, payload: unknown): void {
  if (!ioInstance) return;
  const socketIds = userSocketMap.get(userId);
  if (!socketIds) return;
  for (const sid of socketIds) {
    const s = ioInstance.sockets.sockets.get(sid);
    if (s) {
      s.emit(eventName, payload);
    }
  }
}

export function disconnectUserSockets(userId: string): void {
  if (!ioInstance) return;
  const socketIds = userSocketMap.get(userId);
  if (!socketIds) return;
  for (const sid of socketIds) {
    const s = ioInstance.sockets.sockets.get(sid);
    if (s) {
      s.emit('auth:revoked', { reason: 'Membership or session revoked' });
      s.disconnect(true);
    }
  }
  userSocketMap.delete(userId);
}

export function emitAdminEvent(eventName: string, payload: unknown): void {
  if (ioInstance) {
    ioInstance.to('platform:admin').emit(eventName, payload);
  }
}

export function getActiveSocketCount(): number {
  return ioInstance ? ioInstance.sockets.sockets.size : 0;
}

