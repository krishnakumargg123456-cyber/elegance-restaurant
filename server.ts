import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.ts';
import { initSocketServer } from './server/socket.ts';

async function startServer(): Promise<void> {
  const app = createApiApp();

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
