// Next.js 16 Middleware Entry Point (proxy.ts) — SANJU Blueprint v2.0 Section 5.12
// In production Next.js 16 deployment, middleware.ts is named proxy.ts and exports clerkMiddleware().
// Public routes: marketing, /menu/[slug], /q/[token], /api/webhooks/*, /api/health.
// Note: Route protection here is UX convenience only; the backend enforces true TenantGuard + RolesGuard + RLS.

/*
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/auth(.*)',
  '/menu/(.*)',
  '/q/(.*)',
  '/legal/(.*)',
  '/api/webhooks/(.*)',
  '/api/health',
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
*/

export const SANJU_PROXY_SPEC = {
  nextJsVersion: '16.x',
  clerkNextJsPin: '^6.x',
  clerkBackendPin: '^2.x',
  publicRoutes: ['/', '/auth(.*)', '/menu/(.*)', '/q/(.*)', '/legal/(.*)', '/api/webhooks/(.*)', '/api/health'],
};
