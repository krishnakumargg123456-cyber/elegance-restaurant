import type { IncomingMessage, ServerResponse } from 'node:http';
import { getServerlessApp } from '../server/app.ts';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const app = getServerlessApp();
  app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
