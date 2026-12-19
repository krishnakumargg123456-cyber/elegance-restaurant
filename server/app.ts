import 'dotenv/config';
import express, { type Express } from 'express';
import { initDatabase } from './db.ts';
import { registerPublicEventsRoute } from './socket.ts';
import { registerAuthRoutes, requireOriginOnCookieMutation } from './authRoutes.ts';
import { registerGuestRoutes } from './guestRoutes.ts';
import { registerOpsRoutes } from './opsRoutes.ts';
import { registerAdminRoutes } from './adminRoutes.ts';
import { registerOwnerRoutes } from './ownerRoutes.ts';
import { registerManagerRoutes } from './managerRoutes.ts';
import { registerRestaurantRoutes } from './restaurantRoutes.ts';
import { registerEleganceAuthRoutes } from './eleganceAuthRoutes.ts';
import { registerEleganceDashboardRoutes } from './eleganceDashboardRoutes.ts';

let cachedApp: Express | null = null;
let dbInitialized = false;

export function createApiApp(): Express {
  if (!dbInitialized) {
    initDatabase();
    dbInitialized = true;
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use('/api', requireOriginOnCookieMutation);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sanju-api',
      vercel: process.env.VERCEL === '1',
      timestamp: new Date().toISOString(),
    });
  });

  registerAuthRoutes(app);
  registerEleganceAuthRoutes(app);
  registerEleganceDashboardRoutes(app);
  registerGuestRoutes(app);
  registerOpsRoutes(app);
  registerAdminRoutes(app);
  registerOwnerRoutes(app);
  registerManagerRoutes(app);
  registerRestaurantRoutes(app);
  registerPublicEventsRoute(app);

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}

export function getServerlessApp(): Express {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}
