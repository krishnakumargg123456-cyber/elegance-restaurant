import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './server/db.ts';
import { initSocketServer, registerPublicEventsRoute } from './server/socket.ts';
import { registerAuthRoutes, requireOriginOnCookieMutation } from './server/authRoutes.ts';
import { registerGuestRoutes } from './server/guestRoutes.ts';
import { registerOpsRoutes } from './server/opsRoutes.ts';
import { registerAdminRoutes } from './server/adminRoutes.ts';
import { registerOwnerRoutes } from './server/ownerRoutes.ts';
import { registerManagerRoutes } from './server/managerRoutes.ts';
import { registerRestaurantRoutes } from './server/restaurantRoutes.ts';
import { registerEleganceAuthRoutes } from './server/eleganceAuthRoutes.ts';
import { registerEleganceDashboardRoutes } from './server/eleganceDashboardRoutes.ts';

async function startServer(): Promise<void> {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '2mb' }));
  app.use('/api', requireOriginOnCookieMutation);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sanju-api',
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

  const server = http.createServer(app);
  initSocketServer(server);

  app.get('/seoul-street', (_req, res) => {
    const prodFile = path.resolve(process.cwd(), 'dist', 'seoul-street.html');
    const pubFile = path.resolve(process.cwd(), 'public', 'seoul-street.html');
    res.sendFile(fs.existsSync(prodFile) ? prodFile : pubFile);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src', 'assets')));
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`[SANJU] Full-stack server + Socket.IO running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[SANJU] Fatal startup error:', err);
  process.exit(1);
});
