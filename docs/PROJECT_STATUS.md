# SANJU Project Status & Architecture Notes

## Completed Live Full-Stack Platform (Port 3000)
- **Live Server (`server.ts` + `server/`)**: Express REST API, Socket.IO real-time room gateway, SQLite relational storage (`sanju.db` in WAL mode with foreign keys), integer paise pricing, GST/CGST/SGST sequential invoicing, HMAC webhook verification, idempotency keys, scrypt auth, TOTP MFA, and server-side rate limits.
- **Blueprint Deliverables**:
  - `packages/database/prisma/schema.prisma` (PostgreSQL multi-tenant schema)
  - `packages/database/prisma/migrations/0001_init_rls/migration.sql` (ENABLE + FORCE ROW LEVEL SECURITY)
  - `infrastructure/docker/docker-compose.yml` (PostgreSQL 16 + Redis 7)
  - `apps/web/proxy.ts` (Next.js 16 `clerkMiddleware` blueprint)
  - `docs/AUTH_CLERK.md` (Clerk SDK & India SMS DLT spike test plan)

## Seven Functional Interfaces
1. **Super Admin Dashboard** (`/super-admin`) — MFA-gated platform overview, restaurant verification, trial/active/suspended controls, plans, tickets, audit logs, global config.
2. **Restaurant Owner Dashboard** (`/owner`) — Revenue analytics, live orders, floor map, menu CRUD, QR PNG generator & revocation, kitchen monitor, staff & shifts, inventory & recipe costing, loyalty & coupons, branch/branding/domain/tax/gateway settings, subscriptions.
3. **Manager Dashboard** (`/manager`) — Live floor map, table assignment, service requests, shift management, billing supervision, operational reports.
4. **Kitchen Display System (KDS)** (`/kitchen`) — Real-time New / Preparing / Ready / Served columns, live timers, delayed alerts, priority orders, reject with reason, KOT thermal print, device pairing.
5. **Waiter / Staff Dashboard** (`/staff`) — Mobile-first ergonomic urgent waiter calls, water requests, ready-to-serve tasks, assigned tables, shift & performance tracking.
6. **Customer QR Ordering App** (`/q/:token` & `/menu/:slug`) — Zero-popup guest browsing, server-persisted cart, Place Order Clerk-style OTP/Google sheet with DPDP consent, live tracking, one-tap Call Waiter / Water, Split Bill, Tip, Payment, Feedback, Loyalty, Mini-Game, Guest Wi-Fi, Offline banner.
7. **POS / Billing Interface** (`/pos`) — Manual order creation, table billing, CGST/SGST GST invoices, FSSAI/GSTIN printouts, discounts, split payments (UPI/Cash/Card), refunds with audit trail, cash reconciliation.
