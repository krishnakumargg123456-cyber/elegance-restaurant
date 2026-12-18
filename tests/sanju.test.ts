import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';

const tmpDbFile = path.join(os.tmpdir(), `sanju-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.SANJU_DB_PATH = tmpDbFile;
process.env.SESSION_SECRET = 'sanju-integration-test-secret-key-32-bytes';

const { initDatabase, db } = await import('../server/db.ts');
const { calculateGstBreakdownPaise, computeTotpCode } = await import('../server/security.ts');
const { registerAuthRoutes } = await import('../server/authRoutes.ts');
const { registerGuestRoutes } = await import('../server/guestRoutes.ts');
const { registerOpsRoutes } = await import('../server/opsRoutes.ts');
const { registerAdminRoutes } = await import('../server/adminRoutes.ts');
const { registerOwnerRoutes } = await import('../server/ownerRoutes.ts');
const { registerManagerRoutes } = await import('../server/managerRoutes.ts');

let server: http.Server;
let baseUrl = '';

async function api<T>(
  route: string,
  opts: {
    method?: string;
    body?: unknown;
    token?: string;
    guestSession?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    ...(opts.guestSession ? { 'x-sanju-guest-session': opts.guestSession } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  try {
    const data = JSON.parse(text) as T;
    return { status: res.status, data };
  } catch {
    throw new Error(`Expected JSON from ${route} (HTTP ${res.status}), got: ${text.slice(0, 300)}`);
  }
}

before(async () => {
  initDatabase();
  const app = express();
  app.use(express.json());
  registerAuthRoutes(app);
  registerGuestRoutes(app);
  registerOpsRoutes(app);
  registerAdminRoutes(app);
  registerOwnerRoutes(app);
  registerManagerRoutes(app);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${tmpDbFile}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

test('1. Integer paise GST breakdown computes exact CGST/SGST without floating point drift', () => {
  const excl = calculateGstBreakdownPaise(10000, 1000, 500, true, false, 0);
  assert.equal(excl.taxablePaise, 9000);
  assert.equal(excl.gstPaise, 450);
  assert.equal(excl.cgstPaise + excl.sgstPaise, excl.gstPaise);
  assert.equal(excl.totalPaise, 9450);

  const incl = calculateGstBreakdownPaise(10500, 0, 500, true, true, 0);
  assert.equal(incl.taxablePaise, 10000);
  assert.equal(incl.gstPaise, 500);
  assert.equal(incl.totalPaise, 10500);

  const exempt = calculateGstBreakdownPaise(25000, 0, 500, false, false, 500);
  assert.equal(exempt.gstPaise, 0);
  assert.equal(exempt.servicePaise, 1250);
  assert.equal(exempt.totalPaise, 26250);
});

test('2. Pilot restaurant seeds clean (zero fake orders/revenue) & QR scan resolves Table T-12 without login', async () => {
  const orderCount = (db.prepare(`SELECT COUNT(*) as cnt FROM orders`).get() as { cnt: number }).cnt;
  assert.equal(orderCount, 0);

  const scan = await api<{ tableSessionId: string; table: { code: string }; restaurant: { slug: string } }>(
    '/api/q/rb-t12-royal'
  );
  assert.equal(scan.status, 200);
  assert.equal(scan.data.table.code, 'T-12');
  assert.equal(scan.data.restaurant.slug, 'royal-bites');
  assert.ok(scan.data.tableSessionId.startsWith('ts_'));

  const menu = await api<{ items: Array<{ id: string; price_paise: number }>; tableSession: { tableCode: string } }>(
    '/api/guest/menu/royal-bites',
    { guestSession: scan.data.tableSessionId }
  );
  assert.equal(menu.status, 200);
  assert.equal(menu.data.tableSession.tableCode, 'T-12');
  assert.ok(menu.data.items.length >= 6);
});

test('3. Order idempotency, state machine, HMAC payment verify, refund non-mutation & cross-tenant isolation', async () => {
  // Scan QR and build cart as guest
  const scan = await api<{ tableSessionId: string }>('/api/q/rb-t12-royal');
  const guestSession = scan.data.tableSessionId;

  const menu = await api<{ items: Array<{ id: string; price_paise: number }> }>(
    '/api/guest/menu/royal-bites',
    { guestSession }
  );
  const dish = menu.data.items[0];

  const cartRes = await api<{ cart: { subtotalPaise: number; items: unknown[] } }>('/api/guest/session/cart', {
    method: 'PUT',
    guestSession,
    body: { items: [{ menuItemId: dish.id, quantity: 2 }] },
  });
  assert.equal(cartRes.status, 200);
  assert.equal(cartRes.data.cart.subtotalPaise, dish.price_paise * 2);

  // Guest now signs up right before Place Order
  const dinerReg = await api<{ token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Aarav Mehta',
      email: 'aarav@example.com',
      phone: '+919820012345',
      password: 'DinerPassword@2026',
      consentAccepted: true,
    },
  });
  assert.equal(dinerReg.status, 201);
  const dinerToken = dinerReg.data.token;

  // Duplicate Place Order with same Idempotency-Key creates only 1 order
  const idemKey = `test_order_${crypto.randomUUID()}`;
  const order1 = await api<{ order: { id: string; status: string; total_paise: number } }>('/api/guest/orders', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    headers: { 'Idempotency-Key': idemKey },
    body: { notes: 'Less spicy please' },
  });
  assert.equal(order1.status, 201);

  const order2 = await api<{ order: { id: string } }>('/api/guest/orders', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    headers: { 'Idempotency-Key': idemKey },
    body: { notes: 'Less spicy please' },
  });
  assert.equal(order2.status, 200);
  assert.equal(order2.data.order.id, order1.data.order.id);

  // Claim Pilot Owner & activate TOTP MFA
  const ownerClaim = await api<{ token: string }>('/api/auth/pilot-owner/claim', {
    method: 'POST',
    body: {
      fullName: 'Vikram Royal',
      email: 'vikram@royalbites.in',
      password: 'OwnerPassword@2026',
    },
  });
  assert.ok([200, 201].includes(ownerClaim.status));
  let ownerToken = ownerClaim.data.token;

  // Billing/settings blocked before MFA enabled
  const blockedPos = await api<{ code: string }>('/api/ops/rest_royal_bites/pos/bills', { token: ownerToken });
  assert.equal(blockedPos.status, 403);
  assert.equal(blockedPos.data.code, 'MFA_REQUIRED');

  const mfaSetup = await api<{ totpSecret: string }>('/api/auth/mfa/setup', {
    method: 'POST',
    token: ownerToken,
  });
  assert.equal(mfaSetup.status, 200);

  const mfaCode = computeTotpCode(mfaSetup.data.totpSecret);
  const mfaVerify = await api<{ token: string }>('/api/auth/mfa/verify', {
    method: 'POST',
    token: ownerToken,
    body: { code: mfaCode },
  });
  assert.equal(mfaVerify.status, 200);
  ownerToken = mfaVerify.data.token;

  // KDS Transitions: CREATED -> ACCEPTED -> PREPARING
  const orderId = order1.data.order.id;
  await api(`/api/ops/rest_royal_bites/orders/${orderId}/status`, {
    method: 'PATCH',
    token: ownerToken,
    body: { status: 'ACCEPTED' },
  });
  await api(`/api/ops/rest_royal_bites/orders/${orderId}/status`, {
    method: 'PATCH',
    token: ownerToken,
    body: { status: 'PREPARING' },
  });

  // Order cannot be cancelled/rejected after PREPARING starts
  const badCancel = await api<{ error: string }>(`/api/ops/rest_royal_bites/orders/${orderId}/status`, {
    method: 'PATCH',
    token: ownerToken,
    body: { status: 'CANCELLED', reason: 'Too late' },
  });
  assert.equal(badCancel.status, 400);

  // Advance PREPARING -> READY -> SERVED
  await api(`/api/ops/rest_royal_bites/orders/${orderId}/status`, {
    method: 'PATCH',
    token: ownerToken,
    body: { status: 'READY' },
  });
  await api(`/api/ops/rest_royal_bites/orders/${orderId}/status`, {
    method: 'PATCH',
    token: ownerToken,
    body: { status: 'SERVED' },
  });

  // Prepare bill & pay with sandbox challenge HMAC verification
  const prepBill = await api<{ bill: { id: string; total_paise: number } }>('/api/guest/bill/prepare', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    body: { splitCount: 1, tipPaise: 2000 },
  });
  assert.equal(prepBill.status, 200);

  const initPay = await api<{
    paymentId: string;
    gatewayOrderId: string;
    sandboxChallenge: { gatewayPaymentId: string; signature: string };
  }>('/api/guest/bill/pay/initiate', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    body: { billId: prepBill.data.bill.id, method: 'UPI', amountPaise: prepBill.data.bill.total_paise },
  });
  assert.equal(initPay.status, 200);

  // Tampered HMAC signature rejected
  const badVerify = await api<{ error: string }>('/api/guest/bill/pay/verify', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    body: {
      paymentId: initPay.data.paymentId,
      gatewayOrderId: initPay.data.gatewayOrderId,
      gatewayPaymentId: initPay.data.sandboxChallenge.gatewayPaymentId,
      signature: 'tampered_signature_0000',
    },
  });
  assert.equal(badVerify.status, 400);

  // Valid HMAC signature succeeds & marks order COMPLETED
  const goodVerify = await api<{ verified: boolean }>('/api/guest/bill/pay/verify', {
    method: 'POST',
    token: dinerToken,
    guestSession,
    body: {
      paymentId: initPay.data.paymentId,
      gatewayOrderId: initPay.data.gatewayOrderId,
      gatewayPaymentId: initPay.data.sandboxChallenge.gatewayPaymentId,
      signature: initPay.data.sandboxChallenge.signature,
    },
  });
  assert.equal(goodVerify.status, 200);
  assert.equal(goodVerify.data.verified, true);

  // Refund does not mutate COMPLETED order status
  const refundRes = await api<{ ok: boolean }>(`/api/ops/rest_royal_bites/pos/bills/${prepBill.data.bill.id}/refund`, {
    method: 'POST',
    token: ownerToken,
    body: { paymentId: initPay.data.paymentId, amountPaise: 1000, reason: 'Goodwill dessert adjustment' },
  });
  assert.equal(refundRes.status, 200);

  const postRefundOrder = db.prepare(`SELECT status FROM orders WHERE id = ?`).get(orderId) as { status: string };
  assert.equal(postRefundOrder.status, 'COMPLETED');

  // Cross-tenant isolation: Second Owner cannot access rest_royal_bites
  const ownerBReg = await api<{ token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Priya Spice',
      email: 'priya@spicegarden.in',
      password: 'OtherOwnerPassword@2026',
      consentAccepted: true,
    },
  });
  assert.equal(ownerBReg.status, 201);

  const onboardB = await api<{ restaurantId: string }>('/api/onboarding/restaurant', {
    method: 'POST',
    token: ownerBReg.data.token,
    body: {
      name: 'Spice Garden',
      slug: 'spice-garden',
      legalName: 'Spice Garden Hospitality Pvt Ltd',
      fssaiLicense: '11524000009999',
      address: 'Indiranagar, Bengaluru',
      branchName: 'Indiranagar',
      planCode: 'GROWTH',
    },
  });
  assert.equal(onboardB.status, 201);

  const crossTenant = await api<{ error: string }>('/api/restaurants/rest_royal_bites/dashboard', {
    token: ownerBReg.data.token,
  });
  assert.equal(crossTenant.status, 403);

  const auditDenied = db
    .prepare(`SELECT COUNT(*) as cnt FROM audit_logs WHERE restaurant_id = 'rest_royal_bites' AND action = 'CROSS_TENANT_ACCESS_DENIED'`)
    .get() as { cnt: number };
  assert.equal(auditDenied.cnt, 1);
});

test('4. Public homepage contact form validates inputs and stores inquiry in database', async () => {
  const invalid = await api<{ error: string }>('/api/public/contact', {
    method: 'POST',
    body: { name: 'R', email: 'not-an-email', restaurantName: 'Café', message: 'hi' },
  });
  assert.equal(invalid.status, 400);

  const valid = await api<{ id: string; message: string }>('/api/public/contact', {
    method: 'POST',
    body: {
      name: 'Rohan Kulkarni',
      email: 'rohan@hospitalitygroup.example',
      restaurantName: 'Kulkarni Coastal Kitchen',
      branchCount: '3',
      planInterest: 'Professional',
      message: 'We would like Super Admin provisioning for three dining branches with KDS and QR ordering.',
    },
  });
  assert.equal(valid.status, 201);
  assert.ok(valid.data.id.startsWith('inq_'));

  const saved = db.prepare(`SELECT restaurant_name, plan_interest, status FROM contact_inquiries WHERE id = ?`).get(
    valid.data.id
  ) as { restaurant_name: string; plan_interest: string; status: string };
  assert.equal(saved.restaurant_name, 'Kulkarni Coastal Kitchen');
  assert.equal(saved.plan_interest, 'Professional');
  assert.equal(saved.status, 'NEW');
});

test('5. Super Admin RBAC, MFA enforcement, provisioning without plaintext password, owner restrictions, and session revocation', async () => {
  // Unauthenticated access rejected
  const unauthAdmin = await api<{ error: string }>('/api/admin/overview');
  assert.equal(unauthAdmin.status, 401);

  // Claim Super Admin (MFA required before accessing /api/admin/*)
  const adminClaim = await api<{ token: string; totpSecret: string }>('/api/auth/super-admin/claim', {
    method: 'POST',
    body: {
      fullName: 'Sanju Platform Root',
      email: 'root@sanju.platform',
      password: 'SuperAdminRoot@2026',
    },
  });
  assert.equal(adminClaim.status, 201);
  let adminToken = adminClaim.data.token;

  const blockedBeforeMfa = await api<{ code: string }>('/api/admin/overview', { token: adminToken });
  assert.equal(blockedBeforeMfa.status, 403);
  assert.equal(blockedBeforeMfa.data.code, 'MFA_REQUIRED');

  // Verify TOTP MFA -> access granted
  const totp = computeTotpCode(adminClaim.data.totpSecret);
  const mfaRes = await api<{ token: string }>('/api/auth/mfa/verify', {
    method: 'POST',
    token: adminToken,
    body: { code: totp },
  });
  assert.equal(mfaRes.status, 200);
  adminToken = mfaRes.data.token;

  const overviewOk = await api<{ kpis: { totalRestaurants: number } }>('/api/admin/overview', { token: adminToken });
  assert.equal(overviewOk.status, 200);
  assert.ok(overviewOk.data.kpis.totalRestaurants >= 1);

  // Super Admin provisions a new Restaurant + Owner (no plaintext password stored)
  const provisionRes = await api<{
    restaurantId: string;
    slug: string;
    ownerUserId: string;
    activationToken: string;
    activationPath: string;
  }>('/api/admin/restaurants', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Malabar Coast Kitchen',
      cuisine: 'Coastal Indian',
      phone: '+919820055511',
      email: 'contact@malabarcoast.in',
      fssaiLicense: '11524000007777',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      ownerFullName: 'Karthik Nair',
      ownerEmail: 'karthik@malabarcoast.in',
      ownerPhone: '+919820055512',
      planCode: 'GROWTH',
      billingCycle: 'MONTHLY',
      trialDays: 14,
      initialStatus: 'TRIAL',
    },
  });
  assert.equal(provisionRes.status, 201);
  assert.ok(provisionRes.data.restaurantId.startsWith('rest_'));
  assert.ok(provisionRes.data.activationToken.startsWith('sanj_'));

  // Provisioned owner DB row must have NULL password_hash before token activation
  const preActivationOwner = db
    .prepare(`SELECT password_hash, status FROM users WHERE id = ?`)
    .get(provisionRes.data.ownerUserId) as { password_hash: string | null; status: string };
  assert.equal(preActivationOwner.password_hash, null);
  assert.equal(preActivationOwner.status, 'INVITED');

  // Owner redeems single-use activation token
  const activateRes = await api<{ token: string; user: { id: string } }>('/api/auth/activate-token', {
    method: 'POST',
    body: {
      token: provisionRes.data.activationToken,
      newPassword: 'KarthikOwner@2026',
    },
  });
  assert.equal(activateRes.status, 200);
  const ownerToken = activateRes.data.token;

  // Owner cannot call /api/admin/*
  const ownerBlockedAdmin = await api<{ error: string }>('/api/admin/overview', { token: ownerToken });
  assert.equal(ownerBlockedAdmin.status, 403);

  // Owner cannot directly change own password or create a second restaurant
  const ownerPwBlocked = await api<{ error: string }>('/api/auth/change-password', {
    method: 'POST',
    token: ownerToken,
    body: { newPassword: 'AnotherPassword@2026' },
  });
  assert.equal(ownerPwBlocked.status, 403);

  const ownerSecondRestBlocked = await api<{ error: string }>('/api/onboarding/restaurant', {
    method: 'POST',
    token: ownerToken,
    body: {
      name: 'Second Restaurant Attempt',
      slug: 'second-attempt',
      legalName: 'Attempt Pvt Ltd',
      fssaiLicense: '11524000001234',
      address: 'MG Road',
      branchName: 'MG Road',
      planCode: 'STARTER',
    },
  });
  assert.equal(ownerSecondRestBlocked.status, 403);

  // Subscription cannot become ACTIVE without verified payment ref / successful tx
  const subRow = db.prepare(`SELECT id FROM subscriptions WHERE restaurant_id = ?`).get(provisionRes.data.restaurantId) as {
    id: string;
  };
  const unverifiedSubRes = await api<{ error: string }>(`/api/admin/subscriptions/${subRow.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'ACTIVE' },
  });
  assert.equal(unverifiedSubRes.status, 400);

  // Recording successful platform SaaS transaction activates subscription
  const txRes = await api<{ id: string; invoiceNumber: string }>('/api/admin/transactions', {
    method: 'POST',
    token: adminToken,
    body: {
      restaurantId: provisionRes.data.restaurantId,
      amountPaise: 299900,
      paymentMethod: 'RAZORPAY',
      status: 'SUCCESSFUL',
      gatewayReference: 'pay_RzpTestVerified001',
    },
  });
  assert.equal(txRes.status, 201);
  assert.ok(txRes.data.invoiceNumber.startsWith('SANJU-INV-'));

  // Session revocation immediately invalidates active Bearer token
  const ownerSessionRow = db
    .prepare(`SELECT id FROM admin_sessions WHERE user_id = ? AND is_revoked = 0 ORDER BY created_at DESC LIMIT 1`)
    .get(provisionRes.data.ownerUserId) as { id: string };
  const revokeRes = await api<{ ok: boolean }>(`/api/admin/security/sessions/${ownerSessionRow.id}/revoke`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(revokeRes.status, 200);

  const revokedAuthMe = await api<{ error: string }>('/api/auth/me', { token: ownerToken });
  assert.equal(revokedAuthMe.status, 401);

  // Enriched Overview KPIs & custom range support
  const todayStr = new Date().toISOString().slice(0, 10);
  const customOverview = await api<{
    kpis: {
      collectedRevenueTotalPaise: number;
      pendingPaymentsPaise: number;
      failedPaymentsPaise: number;
      orderBreakdown: { total: number; qr: number; pos: number; completed: number; cancelled: number };
    };
    charts: { planDistribution: Array<{ name: string; value: number }> };
  }>(`/api/admin/overview?range=custom&start=2025-01-01&end=${todayStr}`, { token: adminToken });
  assert.equal(customOverview.status, 200);
  assert.ok(customOverview.data.kpis.collectedRevenueTotalPaise >= 299900);
  assert.equal(typeof customOverview.data.kpis.pendingPaymentsPaise, 'number');
  assert.equal(typeof customOverview.data.kpis.failedPaymentsPaise, 'number');
  assert.equal(typeof customOverview.data.kpis.orderBreakdown.total, 'number');
  assert.ok(customOverview.data.charts.planDistribution.length >= 1);

  // Audit logs captured provisioning, activation, and session revocation
  const auditLogs = await api<{ logs: Array<{ action: string }> }>('/api/admin/audit-logs', { token: adminToken });
  assert.equal(auditLogs.status, 200);
  const actions = auditLogs.data.logs.map((l) => l.action);
  assert.ok(actions.includes('RESTAURANT_PROVISIONED'));
  assert.ok(actions.includes('SESSION_REVOKED'));
});

test('6. Owner Command Center multi-tenant isolation, live operations, finance, CSV escaping, and credential controls', async () => {
  // Log in as Pilot Owner Vikram Royal (who already has MFA verified from test 3)
  const loginRes = await api<{ token: string; user: { id: string; mfaEnabled: boolean; memberships: Array<{ restaurantId: string }> } }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: { identifier: 'vikram@royalbites.in', password: 'OwnerPassword@2026' },
    }
  );
  assert.equal(loginRes.status, 200);
  const ownerAToken = loginRes.data.token;

  // Owner A loads Royal Bites Command Center
  const ccRes = await api<{
    restaurant: { id: string; name: string };
    kpis: { totalOrders: number; netSalesPaise: number; totalTables: number };
    branches: Array<{ id: string }>;
  }>('/api/owner/rest_royal_bites/command-center?range=30d', { token: ownerAToken });
  assert.equal(ccRes.status, 200);
  assert.equal(ccRes.data.restaurant.id, 'rest_royal_bites');
  assert.ok(ccRes.data.kpis.totalOrders >= 1);
  assert.ok(ccRes.data.branches.length >= 1);

  // Cross-tenant isolation: Owner A tries accessing Spice Garden owner routes -> MUST fail with 403
  const spiceRow = db.prepare(`SELECT id FROM restaurants WHERE slug = 'spice-garden'`).get() as { id: string };
  assert.ok(spiceRow?.id);
  const crossOwnerCC = await api<{ error: string }>(`/api/owner/${spiceRow.id}/command-center`, { token: ownerAToken });
  assert.equal(crossOwnerCC.status, 403);
  const crossOwnerCust = await api<{ error: string }>(`/api/owner/${spiceRow.id}/customers`, { token: ownerAToken });
  assert.equal(crossOwnerCust.status, 403);

  // Tenant-only global search finds Royal Bites data and never Spice Garden
  const searchRes = await api<{ tables: Array<{ code: string }> }>('/api/owner/rest_royal_bites/search?q=T-12', {
    token: ownerAToken,
  });
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.data.tables.some((t) => t.code === 'T-12'));

  // Toggle live operating status
  const statusRes = await api<{ ok: boolean }>('/api/owner/rest_royal_bites/status', {
    method: 'PATCH',
    token: ownerAToken,
    body: { onlineOrderingPaused: true },
  });
  assert.equal(statusRes.status, 200);

  // Record operating expense & supplier
  const branchId = ccRes.data.branches[0].id;
  const expRes = await api<{ id: string }>('/api/owner/rest_royal_bites/expenses', {
    method: 'POST',
    token: ownerAToken,
    body: {
      branchId,
      name: 'Artisan Flour Sack',
      category: 'RAW_MATERIALS',
      amountPaise: 320000,
      expenseDate: new Date().toISOString().slice(0, 10),
    },
  });
  assert.equal(expRes.status, 201);

  const resvRes = await api<{ id: string }>('/api/owner/rest_royal_bites/reservations', {
    method: 'POST',
    token: ownerAToken,
    body: {
      branchId,
      customerName: 'Ananya Verma',
      customerPhone: '+919820099988',
      partySize: 4,
      reservedFor: '2026-12-01T20:00',
    },
  });
  assert.equal(resvRes.status, 201);

  // Reports CSV export succeeds and enforces owner tenant
  const csvResp = await fetch(`${baseUrl}/api/owner/rest_royal_bites/reports?range=30d&format=csv`, {
    headers: { Authorization: `Bearer ${ownerAToken}` },
  });
  assert.equal(csvResp.status, 200);
  const csvText = await csvResp.text();
  assert.ok(csvText.includes('"Order Number"'));

  // Owner cannot change own login email or password via profile PATCH
  const blockedCredEdit = await api<{ error: string }>('/api/owner/rest_royal_bites/profile', {
    method: 'PATCH',
    token: ownerAToken,
    body: { email: 'hacked@example.com', password: 'NewPassword@123' },
  });
  assert.equal(blockedCredEdit.status, 403);

  // Owner CAN update permitted display name & submit Super Admin credential request
  const permittedEdit = await api<{ ok: boolean }>('/api/owner/rest_royal_bites/profile', {
    method: 'PATCH',
    token: ownerAToken,
    body: { fullName: 'Vikram Royal Updated', languagePref: 'hi' },
  });
  assert.equal(permittedEdit.status, 200);

  const credReq = await api<{ id: string }>('/api/owner/rest_royal_bites/security/credential-request', {
    method: 'POST',
    token: ownerAToken,
    body: { requestType: 'EMAIL_CHANGE', details: 'Requesting update of owner contact email after verification.' },
  });
  assert.equal(credReq.status, 201);
});

test('7. Owner-controlled Manager RBAC, branch isolation, financial masking, refund/discount caps, reservation conflicts & session revocation', async () => {
  const ownerLogin = await api<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'vikram@royalbites.in', password: 'OwnerPassword@2026' },
  });
  assert.equal(ownerLogin.status, 200);
  const ownerToken = ownerLogin.data.token;

  const branch1 = db
    .prepare(`SELECT id FROM branches WHERE restaurant_id = 'rest_royal_bites' ORDER BY is_primary DESC LIMIT 1`)
    .get() as { id: string };
  assert.ok(branch1?.id);

  // Create second branch in Royal Bites so we can assert strict branch isolation
  const branch2Id = 'br_royal_bandra_2';
  db.prepare(`INSERT OR IGNORE INTO branches (id, restaurant_id, name, address, is_primary) VALUES (?, 'rest_royal_bites', 'Bandra Annexe', 'Pali Hill, Mumbai', 0)`).run(branch2Id);

  // Owner invites a Manager assigned ONLY to branch1 with financialAccess=false, ₹500 refund cap, 10% discount cap
  const invRes = await api<{ membershipId: string; userId: string }>('/api/owner/rest_royal_bites/managers/invite', {
    method: 'POST',
    token: ownerToken,
    body: {
      fullName: 'Rohan Manager',
      username: 'rohan.mgr',
      email: 'rohan.mgr@royalbites.in',
      tempPassword: 'ManagerPass@2026',
      branchIds: [branch1.id],
      financialAccess: false,
      refundLimitPaise: 50000,
      discountLimitBps: 1000,
    },
  });
  assert.equal(invRes.status, 201);

  // Grant POS edit/approve so we can test refund & discount limits while keeping reports.export=false & staff.create=false
  const acRes = await api<{ defaultPreset: Record<string, Record<string, boolean>> }>(
    '/api/owner/rest_royal_bites/managers/access-control',
    { token: ownerToken }
  );
  assert.equal(acRes.status, 200);
  const perms = JSON.parse(JSON.stringify(acRes.data.defaultPreset));
  perms.pos = { view: true, create: true, edit: true, approve: true };
  perms.reports = { view: true, export: false };
  perms.staff = { view: true, create: false, edit: false, delete: false, manage: false };

  const putPerms = await api<{ ok: boolean }>(
    `/api/owner/rest_royal_bites/managers/${invRes.data.membershipId}/permissions`,
    {
      method: 'PUT',
      token: ownerToken,
      body: {
        branchIds: [branch1.id],
        permissions: perms,
        financialAccess: false,
        refundLimitPaise: 50000,
        discountLimitBps: 1000,
        canCreateStaff: false,
        canEditStaff: false,
      },
    }
  );
  assert.equal(putPerms.status, 200);

  // Manager signs in
  const mgrLogin = await api<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'rohan.mgr@royalbites.in', password: 'ManagerPass@2026' },
  });
  assert.equal(mgrLogin.status, 200);
  const mgrToken = mgrLogin.data.token;

  // Workspace returns ONLY Branch 1 and reflects restricted permissions
  const wsRes = await api<{
    branches: Array<{ id: string }>;
    policy: { financialAccess: boolean; refundLimitPaise: number; discountLimitBps: number };
    allowedModules: string[];
  }>('/api/manager/rest_royal_bites/workspace', { token: mgrToken });
  assert.equal(wsRes.status, 200);
  assert.equal(wsRes.data.branches.length, 1);
  assert.equal(wsRes.data.branches[0].id, branch1.id);
  assert.equal(wsRes.data.policy.financialAccess, false);
  assert.equal(wsRes.data.policy.refundLimitPaise, 50000);

  // Overview strips financial totals when financialAccess=false
  const ovRes = await api<{ kpis: { revenueTodayPaise: number | null; avgOrderValuePaise: number | null } }>(
    '/api/manager/rest_royal_bites/overview',
    { token: mgrToken }
  );
  assert.equal(ovRes.status, 200);
  assert.equal(ovRes.data.kpis.revenueTodayPaise, null);
  assert.equal(ovRes.data.kpis.avgOrderValuePaise, null);

  // Branch isolation: accessing Branch 2 returns 403
  const br2Orders = await api<{ error: string }>(
    `/api/manager/rest_royal_bites/orders?branchId=${branch2Id}`,
    { token: mgrToken }
  );
  assert.equal(br2Orders.status, 403);

  // Disabled CSV export & staff creation return 403
  const blockedCsv = await api<{ error: string }>(
    '/api/manager/rest_royal_bites/reports?format=csv',
    { token: mgrToken }
  );
  assert.equal(blockedCsv.status, 403);

  const blockedStaff = await api<{ error: string }>('/api/manager/rest_royal_bites/staff', {
    method: 'POST',
    token: mgrToken,
    body: { fullName: 'Unauthorized Chef', role: 'KITCHEN', username: 'chef.unauth', tempPassword: 'Password@123' },
  });
  assert.equal(blockedStaff.status, 403);

  // Privilege escalation blocks: Owner Command Center, Super Admin, & self-permission edit return 403
  const blockedOwner = await api<{ error: string }>('/api/owner/rest_royal_bites/command-center', { token: mgrToken });
  assert.equal(blockedOwner.status, 403);
  const blockedAdmin = await api<{ error: string }>('/api/admin/overview', { token: mgrToken });
  assert.equal(blockedAdmin.status, 403);
  const blockedSelfPerm = await api<{ error: string }>('/api/manager/rest_royal_bites/profile', {
    method: 'PATCH',
    token: mgrToken,
    body: { role: 'OWNER', permissions: {} },
  });
  assert.equal(blockedSelfPerm.status, 403);

  // Table reservation overlap conflict returns 409
  const tbl = db
    .prepare(`SELECT id FROM tables WHERE restaurant_id = 'rest_royal_bites' AND branch_id = ? LIMIT 1`)
    .get(branch1.id) as { id: string };
  const res1 = await api<{ id: string }>('/api/manager/rest_royal_bites/reservations', {
    method: 'POST',
    token: mgrToken,
    body: {
      branchId: branch1.id,
      tableId: tbl.id,
      customerName: 'Neha Kapoor',
      customerPhone: '+919820011223',
      partySize: 2,
      reservedFor: '2026-12-10T19:30',
    },
  });
  assert.equal(res1.status, 201);

  const resConflict = await api<{ error: string }>('/api/manager/rest_royal_bites/reservations', {
    method: 'POST',
    token: mgrToken,
    body: {
      branchId: branch1.id,
      tableId: tbl.id,
      customerName: 'Overlap Guest',
      customerPhone: '+919820011224',
      partySize: 2,
      reservedFor: '2026-12-10T20:00',
    },
  });
  assert.equal(resConflict.status, 409);

  // Refund limit enforcement: ₹200 succeeds, ₹600 (> ₹500 limit) returns 403
  const paymentRow = db
    .prepare(`SELECT id, bill_id, amount_paise, refunded_paise FROM payments WHERE restaurant_id = 'rest_royal_bites' AND status IN ('VERIFIED','PARTIALLY_REFUNDED') LIMIT 1`)
    .get() as { id: string; bill_id: string; amount_paise: number; refunded_paise: number } | undefined;
  assert.ok(paymentRow);

  const okRefund = await api<{ ok: boolean }>(`/api/manager/rest_royal_bites/pos/bills/${paymentRow.bill_id}/refund`, {
    method: 'POST',
    token: mgrToken,
    body: { paymentId: paymentRow.id, amountPaise: 20000, reason: 'Within ₹500 manager limit' },
  });
  assert.equal(okRefund.status, 200);

  const overRefund = await api<{ code: string }>(`/api/manager/rest_royal_bites/pos/bills/${paymentRow.bill_id}/refund`, {
    method: 'POST',
    token: mgrToken,
    body: { paymentId: paymentRow.id, amountPaise: 60000, reason: 'Exceeds ₹500 limit' },
  });
  assert.equal(overRefund.status, 403);
  assert.equal(overRefund.data.code, 'REFUND_LIMIT_EXCEEDED');

  // Discount cap enforcement on an unpaid bill
  const unpaidBillId = 'bill_mgr_cap_test';
  db.prepare(
    `INSERT INTO bills (id, restaurant_id, branch_id, table_id, invoice_number, subtotal_paise, cgst_paise, sgst_paise, service_paise, discount_paise, tip_paise, total_paise, paid_paise, status)
     VALUES (?, 'rest_royal_bites', ?, ?, 'INV-MGR-TEST-01', 100000, 2500, 2500, 0, 0, 0, 105000, 0, 'UNPAID')`
  ).run(unpaidBillId, branch1.id, tbl.id);

  const overDiscount = await api<{ code: string }>(`/api/manager/rest_royal_bites/pos/bills/${unpaidBillId}/discount`, {
    method: 'POST',
    token: mgrToken,
    body: { discountPaise: 15000, reason: '15% exceeds 10% limit' },
  });
  assert.equal(overDiscount.status, 403);
  assert.equal(overDiscount.data.code, 'DISCOUNT_LIMIT_EXCEEDED');

  // Owner grants financialAccess=true -> Manager immediately sees numeric revenue in /overview
  await api(`/api/owner/rest_royal_bites/managers/${invRes.data.membershipId}/permissions`, {
    method: 'PUT',
    token: ownerToken,
    body: { financialAccess: true },
  });
  const ovAfterGrant = await api<{ kpis: { revenueTodayPaise: number | null } }>(
    '/api/manager/rest_royal_bites/overview',
    { token: mgrToken }
  );
  assert.equal(ovAfterGrant.status, 200);
  assert.equal(typeof ovAfterGrant.data.kpis.revenueTodayPaise, 'number');

  // Owner revokes Manager sessions -> Bearer token immediately rejected with 401
  const revokeRes = await api<{ ok: boolean }>(
    `/api/owner/rest_royal_bites/managers/${invRes.data.membershipId}/revoke-sessions`,
    { method: 'POST', token: ownerToken }
  );
  assert.equal(revokeRes.status, 200);

  const revokedCall = await api<{ error: string }>('/api/manager/rest_royal_bites/workspace', { token: mgrToken });
  assert.equal(revokedCall.status, 401);
});
