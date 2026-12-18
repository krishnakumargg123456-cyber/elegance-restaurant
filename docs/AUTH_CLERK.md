# SANJU Authentication & Clerk Integration Specification (Phase 0 & 1)

## Runtime Environment Alignment
- **Target Production Architecture**: Next.js 16 (`@clerk/nextjs` via `proxy.ts` with `await auth()`) + NestJS (`@clerk/backend` via `authenticateRequest` with `authorizedParties` and `verifyWebhook`) + PostgreSQL (`restaurant_members` + RLS).
- **Current AI Studio Container Runtime**: Node.js 22 + Express + Socket.IO + Vite + React 19 on port 3000 with embedded transactional SQLite (WAL + FK enforcement). Because `CLERK_SECRET_KEY`, `psql`, `redis-server`, and `docker` are not provisioned in the sandbox container, the live server implements the exact Clerk identity contract (`users`, `platform_roles`, `restaurants`, `restaurant_members`, TOTP MFA verification, scrypt credentials, rate-limited mobile OTP challenges, webhook signature verification + idempotency). When `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are supplied in production, the NestJS/Next.js layer delegates directly to Clerk.

## India SMS & OTP Phase 0 Spike Test Plan (Blueprint Section 5.10)
1. **Prerequisite**: Upgrade Clerk to Pro ($20/mo annual) and enable India (`+91`) in Clerk Dashboard -> SMS Settings -> Allowlist.
2. **Delivery Benchmark**: Execute 100 test OTP logins across Jio (30), Airtel (30), Vi (25), and BSNL (15) across peak hours (19:00–22:00 IST).
3. **Pass Threshold**: >= 95% delivery within 30 seconds; record per-SMS INR market rate.
4. **Plan B Trigger**: If delivery < 95% or latency > 30s due to TRAI DLT filtering:
   - Primary customer sign-in switches to Email OTP / Google OAuth, OR
   - Route SMS through an Indian DLT-registered provider (MSG91/Kaleyra) and issue a single-use Clerk Sign-In Token via `@clerk/backend`.

## Guard Chain Execution Order
1. `AuthGuard` — verifies short-lived token signature, expiry, and `authorizedParties`.
2. `UserSyncService` — lazily upserts `users` row on first sight (never relies solely on webhooks).
3. `TenantGuard` — resolves `restaurant_id` from server route/table session (never trusts client-supplied `restaurant_id`).
4. `RolesGuard` — loads `role` and `branch_ids` from `restaurant_members` in SQL; enforces MFA for `OWNER` and `SUPER_ADMIN`.
5. `EntitlementGuard` — checks `subscriptions` plan limits (`STARTER`, `GROWTH`, `ENTERPRISE`).
6. `Transaction + RLS` — executes inside DB transaction with tenant scoping.
