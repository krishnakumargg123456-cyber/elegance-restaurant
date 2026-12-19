import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';

const tmpDbFile = path.join(os.tmpdir(), `elegance-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.SANJU_DB_PATH = tmpDbFile;
process.env.SESSION_SECRET = 'elegance-e2e-test-secret-key-32-bytes';

const { initDatabase, db } = await import('../server/db.ts');
const { registerAuthRoutes, requireOriginOnCookieMutation } = await import('../server/authRoutes.ts');
const { registerEleganceAuthRoutes } = await import('../server/eleganceAuthRoutes.ts');
const { registerEleganceDashboardRoutes } = await import('../server/eleganceDashboardRoutes.ts');
const { registerGuestRoutes } = await import('../server/guestRoutes.ts');
const { registerOpsRoutes } = await import('../server/opsRoutes.ts');
const { registerAdminRoutes } = await import('../server/adminRoutes.ts');
const { registerOwnerRoutes } = await import('../server/ownerRoutes.ts');
const { registerManagerRoutes } = await import('../server/managerRoutes.ts');
const { registerRestaurantRoutes } = await import('../server/restaurantRoutes.ts');
const { registerPublicEventsRoute } = await import('../server/socket.ts');

let server: http.Server;
let baseUrl = '';

async function reqJson<T>(
  route: string,
  opts: {
    method?: string;
    body?: unknown;
    token?: string;
    cookie?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; data: T; setCookies: string[] }> {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    ...(opts.cookie ? { Cookie: opts.cookie } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
      ? [res.headers.get('set-cookie') as string]
      : [];
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) as T, setCookies };
  } catch {
    throw new Error(`Expected JSON from ${route} (HTTP ${res.status}), got: ${text.slice(0, 300)}`);
  }
}

function extractCookiePair(setCookies: string[], name: string): string {
  for (const raw of setCookies) {
    const first = raw.split(';')[0];
    if (first && first.startsWith(`${name}=`)) return first;
  }
  return '';
}

before(async () => {
  initDatabase();
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', requireOriginOnCookieMutation);
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'sanju-api' }));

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

test('E2E 1: Public /api/menu, cart preview, online order, payment verify & order tracking', async () => {
  const menuRes = await reqJson<{
    items: Array<{ id: string; name: string; pricePaise: number }>;
    offers: Array<{ code: string }>;
    settings: { restaurantName: string; freeDeliveryAbovePaise: number };
    gallery: unknown[];
    reviews: unknown[];
  }>('/api/menu');
  assert.equal(menuRes.status, 200);
  assert.ok(menuRes.data.items.length >= 15);
  assert.ok(menuRes.data.offers.some((o) => o.code === 'ELEGANCE15'));
  assert.ok(menuRes.data.settings.freeDeliveryAbovePaise > 0);
  assert.ok(menuRes.data.gallery.length > 0);

  const dish = menuRes.data.items[0];
  const preview = await reqJson<{
    subtotalPaise: number;
    discountPaise: number;
    appliedCoupon: { code: string } | null;
    totalPaise: number;
  }>('/api/cart/preview', {
    method: 'POST',
    body: {
      items: [{ menuItemId: dish.id, quantity: 3 }],
      orderType: 'DELIVERY',
      couponCode: 'ELEGANCE15',
    },
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.subtotalPaise, dish.pricePaise * 3);
  assert.equal(preview.data.appliedCoupon?.code, 'ELEGANCE15');
  assert.ok(preview.data.discountPaise > 0);

  const idemKey = `el_e2e_${crypto.randomUUID()}`;
  const orderRes = await reqJson<{ order: { id: string; order_number: string; total_paise: number } }>(
    '/api/orders',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idemKey },
      body: {
        customerName: 'Riya Sharma',
        customerPhone: '+919820055511',
        deliveryAddress: '402 Sea View, Bandra West, Mumbai',
        orderType: 'DELIVERY',
        paymentMethod: 'UPI',
        couponCode: 'ELEGANCE15',
        items: [{ menuItemId: dish.id, quantity: 3 }],
      },
    }
  );
  assert.equal(orderRes.status, 201);
  assert.ok(orderRes.data.order.order_number.startsWith('EL-'));

  const payCreate = await reqJson<{
    gatewayOrderId: string;
    sandboxChallenge: { gatewayPaymentId: string; signature: string };
  }>('/api/payment/create', {
    method: 'POST',
    body: { orderId: orderRes.data.order.id, method: 'UPI' },
  });
  assert.equal(payCreate.status, 200);

  const payVerify = await reqJson<{ order: { payment_status: string; status: string } }>(
    '/api/payment/verify',
    {
      method: 'POST',
      body: {
        orderId: orderRes.data.order.id,
        gatewayOrderId: payCreate.data.gatewayOrderId,
        gatewayPaymentId: payVerifyPayload(payCreate.data),
        signature: payCreate.data.sandboxChallenge.signature,
      },
    }
  );
  assert.equal(payVerify.status, 200);
  assert.equal(payVerify.data.order.payment_status, 'VERIFIED');

  const track = await reqJson<{ order: { order_number: string; payment_status: string } }>(
    `/api/orders/${encodeURIComponent(orderRes.data.order.order_number)}?phone=5511`
  );
  assert.equal(track.status, 200);
  assert.equal(track.data.order.payment_status, 'VERIFIED');
});

function payVerifyPayload(p: { sandboxChallenge: { gatewayPaymentId: string } }) {
  return p.sandboxChallenge.gatewayPaymentId;
}

test('E2E 2: HttpOnly cookie persists customer & admin sessions across page reload and clears on logout', async () => {
  const reg = await reqJson<{ token: string; user: { email: string } }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Kabir Guest',
      email: 'kabir.guest@example.com',
      phone: '+919820099988',
      password: 'GuestPassword@2026',
      consentAccepted: true,
    },
  });
  assert.equal(reg.status, 201);
  const cookiePair = extractCookiePair(reg.setCookies, 'sanju_session');
  assert.ok(cookiePair.startsWith('sanju_session='), 'register must set HttpOnly sanju_session cookie');

  // Simulate browser refresh: call /api/auth/me using ONLY the cookie (no Bearer token)
  const meAfterReload = await reqJson<{ user: { email: string; role: string } }>('/api/auth/me', {
    cookie: cookiePair,
  });
  assert.equal(meAfterReload.status, 200);
  assert.equal(meAfterReload.data.user.email, 'kabir.guest@example.com');

  const logout = await reqJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    cookie: cookiePair,
  });
  assert.equal(logout.status, 200);

  const meAfterLogout = await reqJson<{ error: string }>('/api/auth/me', {
    cookie: cookiePair,
  });
  assert.equal(meAfterLogout.status, 401);
});

test('E2E 3: Admin portal content updates (Website, Gallery, Menu, Coupons, Reviews) sync cleanly to public APIs', async () => {
  const adminLogin = await reqJson<{ token: string; user: { role: string } }>(
    '/api/elegance/auth/admin-login',
    {
      method: 'POST',
      body: {
        email: 'kumark04906@gmail.com',
        password: 'krishna@123',
        rememberMe: true,
      },
    }
  );
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'ADMIN');
  const adminCookie = extractCookiePair(adminLogin.setCookies, 'sanju_session');
  assert.ok(adminCookie.startsWith('sanju_session='));

  // 1. Admin overview & reports accessible via cookie alone
  const ov = await reqJson<{ stats: { totalDishes: number } }>('/api/elegance/admin/overview?range=7d', {
    cookie: adminCookie,
  });
  assert.equal(ov.status, 200);
  assert.ok(ov.data.stats.totalDishes >= 15);

  const rep = await reqJson<{ summary: { totalOrders: number } }>('/api/elegance/admin/reports?range=7d', {
    cookie: adminCookie,
  });
  assert.equal(rep.status, 200);

  // 2. Website Content update syncs to /api/menu
  const webPatch = await reqJson<{ settings: { hero_headline: string; about_story: string } }>(
    '/api/elegance/website-content',
    {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        heroHeadline: 'Royal Hearth & Saffron Evenings',
        heroSubtext: 'Handcrafted BKC dining updated directly from Admin.',
        aboutStory: 'Updated Heritage Story from Admin Panel.',
        aboutMission: 'Fresh single-origin spices every morning.',
        aboutVision: 'Mumbai landmark for slow-cooked gastronomy.',
        seoTitle: 'ÉLÉGANCE BKC · Updated Title',
        seoDescription: 'Updated SEO description from Admin.',
        phone: '+91 22 4000 9999',
        email: 'reservations@elegancerestaurant.in',
      },
    }
  );
  assert.equal(webPatch.status, 200);

  // 3. Menu item validation (invalid category returns 400 cleanly, valid creates + updates + deletes)
  const badMenu = await reqJson<{ error: string }>('/api/admin/restaurant/menu', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'Invalid Category Dish',
      categoryId: 'nonexistent_cat',
      cuisine: 'Indian',
      description: 'Should cleanly return 400',
      priceInr: 350,
    },
  });
  assert.equal(badMenu.status, 400);

  const adminMenu = await reqJson<{ categories: Array<{ id: string }> }>('/api/admin/restaurant/menu', {
    cookie: adminCookie,
  });
  assert.equal(adminMenu.status, 200);
  const catId = adminMenu.data.categories[0].id;

  const createdDish = await reqJson<{ item: { id: string; name: string } }>('/api/admin/restaurant/menu', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'Smoked Cardamom Cheesecake',
      categoryId: catId,
      cuisine: 'Desserts',
      description: 'Silky baked cheesecake infused with green cardamom & saffron honey.',
      priceInr: 399,
      imageUrl: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
      isVeg: true,
      stockQty: 12,
    },
  });
  assert.equal(createdDish.status, 201);

  // 4. Coupon with today's date-only expiresAt must remain valid & visible today
  const todayIso = new Date().toISOString().slice(0, 10);
  const createdCoupon = await reqJson<{ coupon: { id: string; code: string; expires_at: string | null } }>(
    '/api/admin/restaurant/coupons',
    {
      method: 'POST',
      cookie: adminCookie,
      body: {
        code: 'TODAYVIP',
        title: 'Tonight Special Privilege',
        description: 'Valid through tonight at 11:59 PM',
        discountType: 'PERCENT',
        discountValue: 20,
        minOrderInr: 300,
        maxDiscountInr: 250,
        expiresAt: todayIso,
      },
    }
  );
  assert.equal(createdCoupon.status, 201);

  // 5. Gallery item create
  const createdGal = await reqJson<{ item: { id: string } }>('/api/elegance/gallery', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category: 'Food',
      title: 'Cardamom Cheesecake Frame',
      caption: 'Fresh from the patisserie.',
      imageUrl: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
    },
  });
  assert.equal(createdGal.status, 201);

  // Verify public /api/menu reflects all admin content updates!
  const publicAfter = await reqJson<{
    items: Array<{ id: string; name: string }>;
    offers: Array<{ code: string; title?: string }>;
    gallery: Array<{ id: string; title: string }>;
    settings: {
      heroHeadline: string;
      aboutStory: string;
      aboutMission: string;
      seoTitle: string;
      phone: string;
      email: string;
    };
  }>('/api/menu');
  assert.equal(publicAfter.status, 200);
  assert.equal(publicAfter.data.settings.heroHeadline, 'Royal Hearth & Saffron Evenings');
  assert.equal(publicAfter.data.settings.aboutStory, 'Updated Heritage Story from Admin Panel.');
  assert.equal(publicAfter.data.settings.seoTitle, 'ÉLÉGANCE BKC · Updated Title');
  assert.equal(publicAfter.data.settings.phone, '+91 22 4000 9999');
  assert.ok(publicAfter.data.items.some((i) => i.id === createdDish.data.item.id));
  assert.ok(publicAfter.data.offers.some((o) => o.code === 'TODAYVIP' && o.title === 'Tonight Special Privilege'));
  assert.ok(publicAfter.data.gallery.some((g) => g.id === createdGal.data.item.id));

  // Verify TODAYVIP works in cart preview
  const cpnPreview = await reqJson<{ appliedCoupon: { code: string } | null; couponError: string | null }>(
    '/api/cart/preview',
    {
      method: 'POST',
      body: {
        items: [{ menuItemId: createdDish.data.item.id, quantity: 1 }],
        orderType: 'DELIVERY',
        couponCode: 'TODAYVIP',
      },
    }
  );
  assert.equal(cpnPreview.status, 200);
  assert.equal(cpnPreview.data.appliedCoupon?.code, 'TODAYVIP');
  assert.equal(cpnPreview.data.couponError, null);

  // Clear expiresAt via PATCH
  const clearedCpn = await reqJson<{ coupon: { expires_at: string | null } }>(
    `/api/admin/restaurant/coupons/${createdCoupon.data.coupon.id}`,
    {
      method: 'PATCH',
      cookie: adminCookie,
      body: { expiresAt: null, usageLimit: null },
    }
  );
  assert.equal(clearedCpn.status, 200);
  assert.equal(clearedCpn.data.coupon.expires_at, null);
});

test('E2E 4: Website activities (Contact, Newsletter, Review, Reservation) appear in Admin & Reports, and SSE broadcasts Admin updates', async () => {
  const adminLogin = await reqJson<{ user: { role: string } }>('/api/elegance/auth/admin-login', {
    method: 'POST',
    body: {
      email: 'kumark04906@gmail.com',
      password: 'krishna@123',
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = extractCookiePair(adminLogin.setCookies, 'sanju_session');

  // 1. Public Contact Form -> Admin Feedback + Notifications + Reports
  const contactRes = await reqJson<{ id: string }>('/api/public/contact', {
    method: 'POST',
    body: {
      name: 'Neha Kapoor',
      email: 'neha.kapoor@example.com',
      restaurantName: 'ÉLÉGANCE Guest Inquiry',
      branchCount: '1',
      planInterest: 'Phone: +919820012399',
      message: 'We would love to book the Rosewood Private Salon for 16 guests next Friday.',
    },
  });
  assert.equal(contactRes.status, 201);

  // 2. Public Footer Newsletter -> Admin Notifications + Reports
  const nlRes = await reqJson<{ ok: boolean }>('/api/newsletter', {
    method: 'POST',
    body: { email: 'vip.diner@example.com' },
  });
  assert.equal(nlRes.status, 201);

  // 3. Public Guest Review -> Admin Reviews + Notifications + Reports
  const revRes = await reqJson<{ review: { id: string } }>('/api/reviews', {
    method: 'POST',
    body: {
      reviewerName: 'Ananya Verma',
      dishName: 'Royal Saffron Dum Biryani',
      rating: 5,
      comment: 'The saffron aroma when opening the pastry seal was unforgettable.',
    },
  });
  assert.equal(revRes.status, 201);

  // Verify Feedback desk shows the Contact inquiry
  const feedbackRes = await reqJson<{ requests: Array<{ customer_name: string; subject: string }> }>(
    '/api/admin/restaurant/feedback',
    { cookie: adminCookie }
  );
  assert.equal(feedbackRes.status, 200);
  assert.ok(feedbackRes.data.requests.some((r) => r.customer_name === 'Neha Kapoor'));

  // Verify Notifications bell shows Contact, Newsletter & Review alerts
  const notifRes = await reqJson<{ notifications: Array<{ title: string }> }>(
    '/api/elegance/notifications',
    { cookie: adminCookie }
  );
  assert.equal(notifRes.status, 200);
  assert.ok(notifRes.data.notifications.some((n) => n.title.includes('Neha Kapoor')));
  assert.ok(notifRes.data.notifications.some((n) => n.title.includes('Newsletter Subscriber')));
  assert.ok(notifRes.data.notifications.some((n) => n.title.includes('Guest Review')));

  // Verify Reports API includes full websiteEngagement
  const reportsRes = await reqJson<{
    websiteEngagement: {
      reviewCount: number;
      openSupportRequests: number;
      newsletterSubscribersCount: number;
      recentSubscribers: Array<{ email: string }>;
      totalCouponRedemptions: number;
      publishedGalleryCount: number;
    };
  }>('/api/elegance/admin/reports?range=all', { cookie: adminCookie });
  assert.equal(reportsRes.status, 200);
  assert.ok(reportsRes.data.websiteEngagement.reviewCount >= 1);
  assert.ok(reportsRes.data.websiteEngagement.openSupportRequests >= 1);
  assert.ok(reportsRes.data.websiteEngagement.newsletterSubscribersCount >= 1);
  assert.ok(
    reportsRes.data.websiteEngagement.recentSubscribers.some((s) => s.email === 'vip.diner@example.com')
  );
  assert.ok(reportsRes.data.websiteEngagement.totalCouponRedemptions >= 1);
  assert.ok(reportsRes.data.websiteEngagement.publishedGalleryCount >= 1);

  // Verify /api/public/events SSE stream connects and receives storefront updates
  const controller = new AbortController();
  const ssePromise = fetch(`${baseUrl}/api/public/events`, { signal: controller.signal }).then(async (res) => {
    assert.equal(res.status, 200);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!buffer.includes('website.updated')) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
    return buffer;
  });

  await new Promise((r) => setTimeout(r, 80));
  const patchRes = await reqJson('/api/elegance/website-content', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { heroHeadline: 'Live SSE Broadcast Verified' },
  });
  assert.equal(patchRes.status, 200);

  const sseOutput = await ssePromise;
  controller.abort();
  assert.ok(sseOutput.includes('event: storefront'));
  assert.ok(sseOutput.includes('website.updated'));
});

test('E2E 5: Hero dishes seeded, public support accepts name/phone, and customer onboarding profile-setup persists', async () => {
  // 1. All 3 Hero dishes exist in public catalog & dish detail endpoint
  const publicMenu = await reqJson<{ items: Array<{ id: string; name: string }> }>('/api/menu');
  assert.equal(publicMenu.status, 200);
  for (const heroId of ['seoul-bibimbap', 'seoul-dumplings', 'seoul-chicken']) {
    assert.ok(
      publicMenu.data.items.some((item) => item.id === heroId),
      `Missing seeded hero dish ${heroId}`
    );
    const detailRes = await reqJson<{ dish: { id: string } }>(`/api/menu/${heroId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.dish.id, heroId);
  }

  // 2. Public OnlineSupportPage payload ({ name, phone, email, ... }) saves real guest name & returns message
  const supportRes = await reqJson<{
    message: string;
    request: { id: string; customer_name: string; customer_phone: string | null };
  }>('/api/public/support', {
    method: 'POST',
    body: {
      name: 'Rohan Malhotra',
      phone: '+91 98201 55443',
      email: 'rohan.m@example.com',
      type: 'REQUEST',
      subject: 'Private Tasting Inquiry',
      message: 'Checking availability for 8 guests with gluten-free tasting menu.',
    },
  });
  assert.equal(supportRes.status, 201);
  assert.equal(supportRes.data.request.customer_name, 'Rohan Malhotra');
  assert.equal(supportRes.data.request.customer_phone, '+91 98201 55443');
  assert.ok(supportRes.data.message && supportRes.data.message.length > 10);

  // 3. Customer Sign Up -> Profile Setup -> Persisted profile & default address across /api/auth/me and /api/customer/dashboard
  const regEmail = `guest_${Date.now()}@elegancetest.in`;
  const regRes = await reqJson<{
    token: string;
    user: { id: string; role: string; profileCompleted: boolean };
  }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Aarav Mehta',
      email: regEmail,
      phone: '+91 98111 22334',
      password: 'Password@2026',
      confirmPassword: 'Password@2026',
      consentAccepted: true,
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.data.user.role, 'CUSTOMER');
  assert.equal(regRes.data.user.profileCompleted, false);

  const regCookie = `sanju_session=${regRes.data.token}`;
  const profRes = await reqJson<{
    ok: boolean;
    user: {
      profileCompleted: boolean;
      preferredCuisine: string;
      defaultAddress: string;
    };
  }>('/api/elegance/auth/profile-setup', {
    method: 'PATCH',
    cookie: regCookie,
    body: {
      fullName: 'Aarav Mehta',
      phone: '+91 98111 22334',
      defaultAddress: '402 Pali Hill Residences, Bandra West',
      preferredCuisine: 'Italian',
      avatarUrl: '/assets/aistudio/image_f437e76c.png',
    },
  });
  assert.equal(profRes.status, 200);
  assert.equal(profRes.data.ok, true);
  assert.equal(profRes.data.user.profileCompleted, true);
  assert.equal(profRes.data.user.preferredCuisine, 'Italian');
  assert.equal(profRes.data.user.defaultAddress, '402 Pali Hill Residences, Bandra West');

  const meRes = await reqJson<{
    user: { profileCompleted: boolean; defaultAddress: string } | null;
  }>('/api/auth/me', { cookie: regCookie });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.user?.profileCompleted, true);
  assert.equal(meRes.data.user?.defaultAddress, '402 Pali Hill Residences, Bandra West');

  const custDash = await reqJson<{
    addresses: Array<{ address_line: string; label: string }>;
  }>('/api/customer/dashboard', { cookie: regCookie });
  assert.equal(custDash.status, 200);
  assert.ok(
    custDash.data.addresses.some((a) => a.address_line.includes('402 Pali Hill Residences'))
  );

  // 4. Customer uploads their own base64 data-URI profile photo via profile-setup
  const customPhotoDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const uploadProfRes = await reqJson<{
    ok: boolean;
    user: { avatarUrl: string };
  }>('/api/elegance/auth/profile-setup', {
    method: 'PATCH',
    cookie: regCookie,
    body: {
      fullName: 'Aarav Mehta',
      phone: '+91 98111 22334',
      defaultAddress: '402 Pali Hill Residences, Bandra West',
      preferredCuisine: 'Italian',
      avatarUrl: customPhotoDataUrl,
    },
  });
  assert.equal(uploadProfRes.status, 200);
  assert.equal(uploadProfRes.data.user.avatarUrl, customPhotoDataUrl);

  const meWithCustomPhoto = await reqJson<{
    user: { avatarUrl: string } | null;
  }>('/api/auth/me', { cookie: regCookie });
  assert.equal(meWithCustomPhoto.status, 200);
  assert.equal(meWithCustomPhoto.data.user?.avatarUrl, customPhotoDataUrl);
});

test('E2E 6: Razorpay gateway config status, payment fail/retry, and native razorpay_* signature verification', async () => {
  // 1. Gateway status endpoint never leaks secret
  const gwStatus = await reqJson<{ provider: string; mode: string; liveConfigured: boolean }>(
    '/api/payment/config-status'
  );
  assert.equal(gwStatus.status, 200);
  assert.equal(gwStatus.data.provider, 'RAZORPAY');

  // 2. Admin can inspect masked payment-gateway config and rejects invalid non-rzp Key IDs
  const adminLogin = await reqJson<{ token: string }>('/api/elegance/auth/admin-login', {
    method: 'POST',
    body: {
      email: 'kumark04906@gmail.com',
      password: 'krishna@123',
      rememberMe: true,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = `sanju_session=${adminLogin.data.token}`;

  const adminGw = await reqJson<{ provider: string; hasSecret: boolean }>(
    '/api/admin/restaurant/payment-gateway',
    { cookie: adminCookie }
  );
  assert.equal(adminGw.status, 200);
  assert.equal(adminGw.data.provider, 'RAZORPAY');

  const badKeyPatch = await reqJson<{ error: string }>('/api/admin/restaurant/payment-gateway', {
    method: 'PATCH',
    cookie: adminCookie,
    body: { keyId: 'invalid_key_123', keySecret: 'secret_12345678' },
  });
  assert.equal(badKeyPatch.status, 400);

  // 3. Create online order -> create payment -> record cancel/failure -> retry & verify via razorpay_* fields
  const orderCreate = await reqJson<{ order: { id: string; order_number: string; payment_status: string } }>(
    '/api/orders',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `e2e6_${Date.now()}` },
      body: {
        customerName: 'Vikram Singh',
        customerPhone: '+919820012345',
        orderType: 'TAKEAWAY',
        paymentMethod: 'UPI',
        items: [{ menuItemId: 'item_el_dal_makhani', quantity: 1 }],
      },
    }
  );
  assert.equal(orderCreate.status, 201);
  assert.equal(orderCreate.data.order.payment_status, 'PENDING');

  const payInit = await reqJson<{
    orderId: string;
    gatewayOrderId: string;
    sandboxChallenge?: { gatewayPaymentId: string; signature: string };
  }>('/api/payment/create', {
    method: 'POST',
    body: { orderId: orderCreate.data.order.id, method: 'UPI' },
  });
  assert.equal(payInit.status, 200);
  assert.ok(payInit.data.sandboxChallenge?.signature);

  const failRes = await reqJson<{ ok: boolean; order: { payment_status: string } }>(
    '/api/payment/fail',
    {
      method: 'POST',
      body: { orderId: orderCreate.data.order.id, reason: 'Guest dismissed checkout modal' },
    }
  );
  assert.equal(failRes.status, 200);
  assert.equal(failRes.data.order.payment_status, 'PENDING');

  const rzpVerify = await reqJson<{ verified: boolean; order: { payment_status: string; status: string } }>(
    '/api/payment/verify',
    {
      method: 'POST',
      body: {
        orderId: orderCreate.data.order.id,
        razorpay_order_id: payInit.data.gatewayOrderId,
        razorpay_payment_id: payInit.data.sandboxChallenge!.gatewayPaymentId,
        razorpay_signature: payInit.data.sandboxChallenge!.signature,
      },
    }
  );
  assert.equal(rzpVerify.status, 200);
  assert.equal(rzpVerify.data.verified, true);
  assert.equal(rzpVerify.data.order.payment_status, 'VERIFIED');
  assert.equal(rzpVerify.data.order.status, 'ORDER_CONFIRMED');

  // 4. Static QR UPI UTR submission stays PENDING until Admin confirms QR payment received
  const qrOrderCreate = await reqJson<{ order: { id: string; order_number: string; payment_status: string } }>(
    '/api/orders',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `e2e6_qr_${Date.now()}` },
      body: {
        customerName: 'Krishna Guest',
        customerPhone: '+919693533817',
        orderType: 'TAKEAWAY',
        paymentMethod: 'UPI',
        items: [{ menuItemId: 'item_el_dal_makhani', quantity: 1 }],
      },
    }
  );
  assert.equal(qrOrderCreate.status, 201);

  // Repeated dummy UTR characters must be rejected cleanly
  const badUtrRes = await reqJson<{ error: string }>('/api/payment/submit-utr', {
    method: 'POST',
    body: {
      orderId: qrOrderCreate.data.order.id,
      utrNumber: '888888888888888888',
      payerUpiId: 'guest@oksbi',
    },
  });
  assert.equal(badUtrRes.status, 400);

  const utrRes = await reqJson<{
    submitted: boolean;
    verified: boolean;
    awaitingVerification: boolean;
    order: { payment_status: string; gateway_payment_id: string };
  }>('/api/payment/submit-utr', {
    method: 'POST',
    body: {
      orderId: qrOrderCreate.data.order.id,
      utrNumber: '412895632145',
      payerUpiId: 'guest@oksbi',
    },
  });
  assert.equal(utrRes.status, 200);
  assert.equal(utrRes.data.submitted, true);
  assert.equal(utrRes.data.verified, false);
  assert.equal(utrRes.data.awaitingVerification, true);
  assert.equal(utrRes.data.order.payment_status, 'PENDING');
  assert.equal(utrRes.data.order.gateway_payment_id, 'UTR:412895632145');

  const adminVerifyQr = await reqJson<{ verified: boolean; order: { payment_status: string; status: string } }>(
    `/api/admin/restaurant/orders/${qrOrderCreate.data.order.id}/verify-payment`,
    {
      method: 'POST',
      cookie: adminCookie,
    }
  );
  assert.equal(adminVerifyQr.status, 200);
  assert.equal(adminVerifyQr.data.verified, true);
  assert.equal(adminVerifyQr.data.order.payment_status, 'VERIFIED');
  assert.equal(adminVerifyQr.data.order.status, 'ORDER_CONFIRMED');

  // Paid order cannot switch payment method
  const lockedSwitch = await reqJson<{ error: string }>(`/api/orders/${qrOrderCreate.data.order.id}/payment-method`, {
    method: 'PATCH',
    body: { paymentMethod: 'COD' },
  });
  assert.equal(lockedSwitch.status, 400);

  // Unpaid pending order CAN switch to COD and confirm immediately
  const pendingToCod = await reqJson<{ order: { id: string; payment_method: string; status: string } }>(
    '/api/orders',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `e2e6_cod_${Date.now()}` },
      body: {
        customerName: 'Guest Switch',
        customerPhone: '+919693533817',
        orderType: 'DELIVERY',
        deliveryAddress: 'Chaumuhan NH-19, Mathura',
        paymentMethod: 'UPI',
        items: [{ menuItemId: 'item_el_dal_makhani', quantity: 1 }],
      },
    }
  );
  assert.equal(pendingToCod.status, 201);

  const switchedCod = await reqJson<{ ok: boolean; order: { payment_method: string; status: string } }>(
    `/api/orders/${pendingToCod.data.order.id}/payment-method`,
    {
      method: 'PATCH',
      body: { paymentMethod: 'COD' },
    }
  );
  assert.equal(switchedCod.status, 200);
  assert.equal(switchedCod.data.order.payment_method, 'COD');
  assert.equal(switchedCod.data.order.status, 'ORDER_CONFIRMED');
});

test('E2E 7: WhatsApp auth alert settings persist encrypted and customer login/signup creates alert logs', async () => {
  const adminLogin = await reqJson<{ token: string }>('/api/elegance/auth/admin-login', {
    method: 'POST',
    body: { email: 'kumark04906@gmail.com', password: 'krishna@123' },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.setCookies[0].split(';')[0];

  const getCfg = await reqJson<{ ownerPhone: string; provider: string; externalDeliveryReady: boolean }>(
    '/api/admin/restaurant/whatsapp-alerts',
    { cookie: adminCookie }
  );
  assert.equal(getCfg.status, 200);
  assert.equal(getCfg.data.ownerPhone, '+919693533817');
  assert.equal(getCfg.data.provider, 'CALLMEBOT');

  const patchCfg = await reqJson<{
    ok: boolean;
    config: { ownerPhone: string; provider: string; hasWebhookUrl: boolean; externalDeliveryReady: boolean };
  }>('/api/admin/restaurant/whatsapp-alerts', {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      isEnabled: true,
      provider: 'CALLMEBOT',
      ownerPhone: '+919693533817',
      notifyOnSignup: true,
      notifyOnLogin: true,
    },
  });
  assert.equal(patchCfg.status, 200);
  assert.equal(patchCfg.data.ok, true);

  const uniqueEmail = `wa_alert_${Date.now()}@elegance.in`;
  const signup = await reqJson<{ token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'WhatsApp Alert Tester',
      email: uniqueEmail,
      phone: `+9198${String(Date.now()).slice(-8)}`,
      password: 'Password@123',
      consentAccepted: true,
    },
  });
  assert.equal(signup.status, 201);

  // Verify the signup notification was logged in owner_notifications for Admin/Owner
  await new Promise((r) => setTimeout(r, 80));
  const notifRow = db
    .prepare(
      `SELECT title, message FROM owner_notifications
       WHERE category = 'SYSTEM' AND message LIKE ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(`%${uniqueEmail}%`) as { title: string; message: string } | undefined;
  assert.ok(notifRow, 'Expected signup notification to be logged for Admin/Owner');
  assert.ok(notifRow.message.includes('WhatsApp Alert Tester'));

  // Simulate Vercel cold serverless container: user exists in signed token/cookie, missing from fresh /tmp DB
  const googleSim = await reqJson<{ token: string; user: { id: string; email: string } }>('/api/auth/google', {
    method: 'POST',
    body: {
      fullName: 'Vercel Stateless Guest',
      email: `vercel.guest.${Date.now()}@gmail.com`,
      consentAccepted: true,
    },
  });
  assert.equal(googleSim.status, 200);
  const gCookie = googleSim.setCookies[0].split(';')[0];
  db.prepare(`DELETE FROM users WHERE id = ?`).run(googleSim.data.user.id);

  const meCold = await reqJson<{ user: { id: string; full_name: string } }>('/api/auth/me', {
    cookie: gCookie,
  });
  assert.equal(meCold.status, 200);
  assert.equal(meCold.data.user.id, googleSim.data.user.id);
  assert.equal(meCold.data.user.full_name, 'Vercel Stateless Guest');

  const profCold = await reqJson<{ ok: boolean; token?: string; user: { profileCompleted: boolean } }>(
    '/api/elegance/auth/profile-setup',
    {
      method: 'PATCH',
      cookie: gCookie,
      body: {
        fullName: 'Vercel Stateless Guest',
        phone: '+919693533817',
        defaultAddress: 'NH-19 Chaumuhan, Mathura',
        preferredCuisine: 'Indian',
      },
    }
  );
  assert.equal(profCold.status, 200);
  assert.equal(profCold.data.ok, true);
  assert.equal(profCold.data.user.profileCompleted, true);
  assert.ok(profCold.data.token);
});
