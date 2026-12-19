import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import { decryptSecret, encryptSecret, hashPassword } from './security.ts';

const DB_PATH = process.env.SANJU_DB_PATH
  ? path.resolve(process.env.SANJU_DB_PATH)
  : process.env.VERCEL === '1'
    ? path.resolve('/tmp', 'sanju.db')
    : path.resolve(process.cwd(), 'sanju.db');
export const db = new Database(DB_PATH);

try {
  db.pragma('journal_mode = WAL');
} catch {
  // Some ephemeral serverless filesystems do not support WAL
}
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      clerk_user_id TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      username TEXT UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret TEXT,
      backup_codes_json TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      anonymized_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN', 'SUPPORT')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, role)
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      clerk_org_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      cuisine TEXT DEFAULT 'Contemporary Indian & Continental',
      logo_url TEXT,
      cover_url TEXT,
      custom_domain TEXT UNIQUE,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK(status IN ('PENDING_VERIFICATION', 'TRIAL', 'ACTIVE', 'SUSPENDED')),
      is_pilot INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS restaurant_legal_details (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT UNIQUE NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      gstin TEXT,
      fssai_license TEXT NOT NULL,
      legal_name TEXT NOT NULL,
      address TEXT NOT NULL,
      state_code TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS restaurant_settings (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT UNIQUE NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      tax_inclusive INTEGER NOT NULL DEFAULT 0,
      gst_rate_bps INTEGER NOT NULL DEFAULT 500,
      charges_gst INTEGER NOT NULL DEFAULT 1,
      service_charge_bps INTEGER NOT NULL DEFAULT 0,
      require_first_order_confirm INTEGER NOT NULL DEFAULT 1,
      require_table_code INTEGER NOT NULL DEFAULT 0,
      primary_color_hex TEXT NOT NULL DEFAULT '#7C3AED',
      accent_color_hex TEXT NOT NULL DEFAULT '#FF7A1A',
      guest_wifi_ssid TEXT,
      guest_wifi_password_enc TEXT
    );

    CREATE TABLE IF NOT EXISTS restaurant_members (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('OWNER', 'MANAGER', 'KITCHEN', 'WAITER', 'POS')),
      branch_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT,
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS floors (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tables (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      floor_id TEXT NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 4,
      table_pin TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING')),
      assigned_waiter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      pos_x INTEGER NOT NULL DEFAULT 0,
      pos_y INTEGER NOT NULL DEFAULT 0,
      UNIQUE(branch_id, code)
    );

    CREATE TABLE IF NOT EXISTS qr_codes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      scan_count INTEGER NOT NULL DEFAULT 0,
      last_scanned_at TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phone TEXT UNIQUE,
      name TEXT NOT NULL,
      anonymized_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS table_sessions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      qr_token TEXT NOT NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      cart_json TEXT NOT NULL DEFAULT '[]',
      applied_coupon_code TEXT,
      ip_hash TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'CLOSED', 'EXPIRED')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS menu_categories (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_hi TEXT,
      name_mr TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_hi TEXT,
      name_mr TEXT,
      description TEXT NOT NULL,
      price_paise INTEGER NOT NULL,
      image_url TEXT,
      is_veg INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_popular INTEGER NOT NULL DEFAULT 0,
      prep_minutes INTEGER NOT NULL DEFAULT 15,
      spice_levels_json TEXT NOT NULL DEFAULT '["Mild","Medium","Hot"]',
      addons_json TEXT NOT NULL DEFAULT '[]',
      variants_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      table_session_id TEXT REFERENCES table_sessions(id) ON DELETE SET NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      order_number TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'QR' CHECK(source IN ('QR', 'POS')),
      status TEXT NOT NULL DEFAULT 'CREATED' CHECK(status IN ('CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED')),
      is_priority INTEGER NOT NULL DEFAULT 0,
      requires_staff_confirm INTEGER NOT NULL DEFAULT 0,
      rejection_reason TEXT,
      notes TEXT,
      subtotal_paise INTEGER NOT NULL,
      gst_paise INTEGER NOT NULL,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      total_paise INTEGER NOT NULL,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_paise INTEGER NOT NULL,
      addons_price_paise INTEGER NOT NULL DEFAULT 0,
      line_total_paise INTEGER NOT NULL,
      variant TEXT,
      spice_level TEXT,
      addons_json TEXT NOT NULL DEFAULT '[]',
      instructions TEXT
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_user_id TEXT,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      table_session_id TEXT REFERENCES table_sessions(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK(type IN ('WAITER_CALL', 'WATER_REQUEST', 'BILL_REQUEST', 'ASSISTANCE')),
      note TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
      assigned_waiter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS invoice_sequences (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      financial_year TEXT NOT NULL,
      last_number INTEGER NOT NULL DEFAULT 0,
      UNIQUE(restaurant_id, financial_year)
    );

    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      table_session_id TEXT REFERENCES table_sessions(id) ON DELETE SET NULL,
      invoice_number TEXT NOT NULL,
      subtotal_paise INTEGER NOT NULL,
      cgst_paise INTEGER NOT NULL,
      sgst_paise INTEGER NOT NULL,
      service_paise INTEGER NOT NULL DEFAULT 0,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      tip_paise INTEGER NOT NULL DEFAULT 0,
      total_paise INTEGER NOT NULL,
      paid_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED', 'PARTIALLY_REFUNDED')),
      splits_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, invoice_number)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('UPI', 'CARD', 'ONLINE_GATEWAY', 'CASH')),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'VERIFIED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED')),
      amount_paise INTEGER NOT NULL,
      tip_paise INTEGER NOT NULL DEFAULT 0,
      refunded_paise INTEGER NOT NULL DEFAULT 0,
      gateway_order_id TEXT,
      gateway_payment_id TEXT,
      idempotency_key TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
      amount_paise INTEGER NOT NULL,
      reason TEXT NOT NULL,
      actor_user_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS restaurant_payment_accounts (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK(provider IN ('RAZORPAY', 'CASHFREE')),
      merchant_id TEXT NOT NULL,
      credentials_enc TEXT NOT NULL,
      webhook_secret_enc TEXT NOT NULL,
      is_sandbox INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, provider)
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      stock_qty REAL NOT NULL DEFAULT 0,
      reorder_level REAL NOT NULL DEFAULT 5,
      unit_cost_paise INTEGER NOT NULL DEFAULT 0,
      linked_menu_item_id TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      delta_qty REAL NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENT', 'FLAT_PAISE')),
      discount_value INTEGER NOT NULL,
      min_order_paise INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      UNIQUE(restaurant_id, code)
    );

    CREATE TABLE IF NOT EXISTS loyalty_accounts (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      points_balance INTEGER NOT NULL DEFAULT 0,
      lifetime_points INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'BRONZE',
      UNIQUE(restaurant_id, customer_id)
    );

    CREATE TABLE IF NOT EXISTS loyalty_transactions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      loyalty_account_id TEXT NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
      delta_points INTEGER NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      food_rating INTEGER,
      service_rating INTEGER,
      comment TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS game_sessions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      table_session_id TEXT NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
      game_name TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      badge_earned TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_shifts (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      shift_name TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'ENDED'))
    );

    CREATE TABLE IF NOT EXISTS kitchen_devices (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      device_name TEXT NOT NULL,
      pairing_code TEXT UNIQUE NOT NULL,
      token_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      code TEXT PRIMARY KEY CHECK(code IN ('STARTER', 'GROWTH', 'ENTERPRISE')),
      name TEXT NOT NULL,
      monthly_price_paise INTEGER NOT NULL,
      max_branches INTEGER NOT NULL,
      max_staff INTEGER NOT NULL,
      features_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT UNIQUE NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      plan_code TEXT NOT NULL REFERENCES subscription_plans(code),
      status TEXT NOT NULL DEFAULT 'TRIAL' CHECK(status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED')),
      trial_ends_at TEXT,
      renews_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(priority IN ('LOW', 'MEDIUM', 'HIGH')),
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT,
      actor_user_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_id TEXT UNIQUE NOT NULL,
      event_type TEXT NOT NULL,
      received_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT,
      key TEXT UNIQUE NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      version TEXT NOT NULL,
      ip_hash TEXT NOT NULL,
      consented_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS realtime_events (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      room TEXT NOT NULL,
      event_name TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      branch_count TEXT NOT NULL DEFAULT '1',
      plan_interest TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW', 'CONTACTED', 'ARCHIVED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_jti TEXT UNIQUE NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      device_label TEXT,
      is_revoked INTEGER NOT NULL DEFAULT 0,
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      email TEXT,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'INFO' CHECK(severity IN ('INFO', 'WARNING', 'CRITICAL')),
      ip_address TEXT,
      user_agent TEXT,
      details_json TEXT,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_transactions (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
      owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      amount_paise INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      payment_method TEXT NOT NULL CHECK(payment_method IN ('RAZORPAY', 'CASHFREE', 'UPI', 'CARD', 'BANK_TRANSFER')),
      payment_provider TEXT NOT NULL DEFAULT 'RAZORPAY',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('SUCCESSFUL', 'PENDING', 'FAILED', 'REFUNDED', 'CANCELLED')),
      invoice_number TEXT UNIQUE NOT NULL,
      gateway_reference TEXT,
      verified_by_webhook INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      is_internal_note INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_notifications (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL CHECK(category IN ('RESTAURANT', 'OWNER', 'SUBSCRIPTION', 'PAYMENT', 'SECURITY', 'SYSTEM', 'SUPPORT')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      restaurant_id TEXT,
      severity TEXT NOT NULL DEFAULT 'INFO' CHECK(severity IN ('INFO', 'WARNING', 'CRITICAL')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS owner_activation_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      restaurant_id TEXT REFERENCES restaurants(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('ACTIVATION', 'PASSWORD_RESET', 'EMAIL_CHANGE')),
      new_email TEXT,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_by_admin_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_incidents (
      id TEXT PRIMARY KEY,
      service_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED')),
      summary TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS kitchen_stations (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, code)
    );

    CREATE TABLE IF NOT EXISTS staff_attendance (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      shift_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PRESENT' CHECK(status IN ('PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'WORKING')),
      check_in_at TEXT,
      check_out_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      contact_name TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      categories_json TEXT NOT NULL DEFAULT '[]',
      outstanding_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'INACTIVE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
      vendor_name TEXT NOT NULL,
      items_json TEXT NOT NULL DEFAULT '[]',
      total_paise INTEGER NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
      received_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(received_status IN ('PENDING', 'PARTIAL', 'RECEIVED')),
      purchase_date TEXT NOT NULL,
      notes TEXT,
      created_by_user_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT REFERENCES branches(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('RENT', 'SALARIES', 'UTILITIES', 'RAW_MATERIALS', 'MAINTENANCE', 'MARKETING', 'DELIVERY', 'OTHER')),
      amount_paise INTEGER NOT NULL,
      expense_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
      vendor TEXT,
      notes TEXT,
      created_by_user_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS table_reservations (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      table_id TEXT REFERENCES tables(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      party_size INTEGER NOT NULL DEFAULT 2,
      reserved_for TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK(status IN ('CONFIRMED', 'WAITLIST', 'SEATED', 'CANCELLED', 'COMPLETED')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS owner_notifications (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('ORDER', 'PAYMENT', 'REVIEW', 'INVENTORY', 'STAFF', 'SUBSCRIPTION', 'SYSTEM')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      reference_id TEXT,
      severity TEXT NOT NULL DEFAULT 'INFO' CHECK(severity IN ('INFO', 'WARNING', 'CRITICAL')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS restaurant_announcements (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'ALL' CHECK(audience IN ('ALL', 'STAFF', 'CUSTOMERS')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by_user_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_mappings (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      qty_per_serving REAL NOT NULL,
      unit TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(restaurant_id, menu_item_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS manager_permissions (
      id TEXT PRIMARY KEY,
      membership_id TEXT UNIQUE NOT NULL REFERENCES restaurant_members(id) ON DELETE CASCADE,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permissions_json TEXT NOT NULL DEFAULT '{}',
      financial_access INTEGER NOT NULL DEFAULT 0,
      refund_limit_paise INTEGER NOT NULL DEFAULT 0,
      discount_limit_bps INTEGER NOT NULL DEFAULT 0,
      max_po_limit_paise INTEGER NOT NULL DEFAULT 0,
      work_hours_start TEXT,
      work_hours_end TEXT,
      allowed_days_json TEXT NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI","SAT","SUN"]',
      can_create_staff INTEGER NOT NULL DEFAULT 0,
      can_edit_staff INTEGER NOT NULL DEFAULT 0,
      can_create_announcements INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      updated_by_user_id TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_tasks (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      assigned_to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED')),
      due_at TEXT,
      completion_note TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS team_messages (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      branch_id TEXT,
      sender_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'ALL' CHECK(channel IN ('ALL', 'FLOOR', 'KITCHEN', 'MANAGERS')),
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS online_orders (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      order_number TEXT UNIQUE NOT NULL,
      customer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT,
      delivery_address TEXT,
      landmark TEXT,
      instructions TEXT,
      order_type TEXT NOT NULL DEFAULT 'DELIVERY' CHECK(order_type IN ('DELIVERY', 'TAKEAWAY', 'DINE_IN')),
      items_json TEXT NOT NULL,
      coupon_code TEXT,
      subtotal_paise INTEGER NOT NULL,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      gst_paise INTEGER NOT NULL DEFAULT 0,
      delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
      total_paise INTEGER NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'COD')),
      payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PENDING', 'VERIFIED', 'FAILED', 'REFUNDED')),
      gateway_order_id TEXT,
      gateway_payment_id TEXT,
      status TEXT NOT NULL DEFAULT 'ORDER_PLACED' CHECK(status IN ('ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
      rejection_reason TEXT,
      estimated_minutes INTEGER NOT NULL DEFAULT 32,
      timeline_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      landmark TEXT,
      city TEXT NOT NULL DEFAULT 'Mathura',
      postal_code TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_wishlist (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, menu_item_id)
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'UNSUBSCRIBED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_settings (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT UNIQUE NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      restaurant_name TEXT NOT NULL DEFAULT 'ÉLÉGANCE RESTAURANT',
      tagline TEXT NOT NULL DEFAULT 'Where Every Flavour Tells a Story.',
      address TEXT NOT NULL DEFAULT '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
      phone TEXT NOT NULL DEFAULT '+91 96935 33817',
      email TEXT NOT NULL DEFAULT 'kumark04906@gmail.com',
      whatsapp TEXT NOT NULL DEFAULT '+919693533817',
      opening_hours_json TEXT NOT NULL DEFAULT '{"monThu":"12:00 PM - 11:00 PM","friSun":"12:00 PM - 12:00 AM"}',
      delivery_fee_paise INTEGER NOT NULL DEFAULT 4900,
      free_delivery_above_paise INTEGER NOT NULL DEFAULT 79900,
      gst_rate_bps INTEGER NOT NULL DEFAULT 500,
      max_guests_per_slot INTEGER NOT NULL DEFAULT 48,
      hero_headline TEXT NOT NULL DEFAULT 'Where Every Flavour Tells a Story.',
      hero_subtext TEXT NOT NULL DEFAULT 'Discover an extraordinary dining experience with handcrafted dishes, exceptional ingredients and flavours from around the world.',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_invitations (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'MANAGER')),
      permissions_json TEXT NOT NULL DEFAULT '[]',
      token_hash TEXT UNIQUE NOT NULL,
      invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'ACCEPTED', 'REVOKED')),
      expires_at TEXT NOT NULL,
      accepted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_requests (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      customer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      type TEXT NOT NULL DEFAULT 'REQUEST' CHECK(type IN ('REQUEST', 'COMPLAINT')),
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      order_number TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
      resolution_note TEXT,
      handled_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS elegance_gallery (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'Food',
      title TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'GENERAL',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_alert_config (
      restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      provider TEXT NOT NULL DEFAULT 'TELEGRAM' CHECK(provider IN ('CALLMEBOT', 'TEXTMEBOT', 'TELEGRAM', 'WEBHOOK', 'META_CLOUD')),
      owner_phone TEXT NOT NULL DEFAULT '+919693533817',
      callmebot_apikey_enc TEXT,
      webhook_url_enc TEXT,
      meta_token_enc TEXT,
      meta_phone_id TEXT,
      telegram_chat_id TEXT,
      notify_on_signup INTEGER NOT NULL DEFAULT 1,
      notify_on_login INTEGER NOT NULL DEFAULT 1,
      notify_on_order INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_rest_status ON orders(restaurant_id, status);
    CREATE INDEX IF NOT EXISTS idx_qr_token ON qr_codes(token);
    CREATE INDEX IF NOT EXISTS idx_members_rest ON restaurant_members(restaurant_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_rt_events_rest ON realtime_events(restaurant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON admin_sessions(user_id, is_revoked);
    CREATE INDEX IF NOT EXISTS idx_sec_events_created ON security_events(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_owner_notif_rest ON owner_notifications(restaurant_id, is_read, created_at);
    CREATE INDEX IF NOT EXISTS idx_expenses_rest ON expenses(restaurant_id, expense_date);
    CREATE INDEX IF NOT EXISTS idx_attendance_rest ON staff_attendance(restaurant_id, shift_date);
    CREATE INDEX IF NOT EXISTS idx_mgr_perm_rest ON manager_permissions(restaurant_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_staff_tasks_rest ON staff_tasks(restaurant_id, branch_id, status);
    CREATE INDEX IF NOT EXISTS idx_team_messages_rest ON team_messages(restaurant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_online_orders_num ON online_orders(order_number, customer_phone);
    CREATE INDEX IF NOT EXISTS idx_online_orders_user ON online_orders(customer_user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_staff_invites_email ON staff_invitations(email, status);
    CREATE INDEX IF NOT EXISTS idx_cust_requests_rest ON customer_requests(restaurant_id, status);
    CREATE INDEX IF NOT EXISTS idx_user_notif ON user_notifications(user_id, is_read);
  `);

  runSafeMigrations();
  seedPlatformDefaults();
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function runSafeMigrations(): void {
  ensureColumn('users', 'status', `TEXT NOT NULL DEFAULT 'ACTIVE'`);
  ensureColumn('users', 'last_login_at', `TEXT`);
  ensureColumn('users', 'failed_login_attempts', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('users', 'locked_until', `TEXT`);
  ensureColumn('users', 'avatar_url', `TEXT`);
  ensureColumn('users', 'language_pref', `TEXT NOT NULL DEFAULT 'en'`);
  ensureColumn('users', 'timezone_pref', `TEXT NOT NULL DEFAULT 'Asia/Kolkata'`);
  ensureColumn('users', 'notification_prefs_json', `TEXT NOT NULL DEFAULT '{}'`);

  ensureColumn('platform_roles', 'department', `TEXT NOT NULL DEFAULT 'PLATFORM'`);
  ensureColumn('platform_roles', 'permissions_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('platform_roles', 'status', `TEXT NOT NULL DEFAULT 'ACTIVE'`);

  ensureColumn('restaurants', 'operational_state', `TEXT NOT NULL DEFAULT 'ACTIVE'`);
  ensureColumn('restaurants', 'description', `TEXT`);
  ensureColumn('restaurants', 'phone', `TEXT`);
  ensureColumn('restaurants', 'email', `TEXT`);
  ensureColumn('restaurants', 'website', `TEXT`);
  ensureColumn('restaurants', 'city', `TEXT`);
  ensureColumn('restaurants', 'state', `TEXT`);
  ensureColumn('restaurants', 'country', `TEXT NOT NULL DEFAULT 'India'`);
  ensureColumn('restaurants', 'postal_code', `TEXT`);
  ensureColumn('restaurants', 'last_active_at', `TEXT`);
  ensureColumn('restaurants', 'suspension_reason', `TEXT`);
  ensureColumn('restaurants', 'category', `TEXT DEFAULT 'Fine Dining'`);
  ensureColumn('restaurants', 'capacity', `INTEGER NOT NULL DEFAULT 48`);
  ensureColumn('restaurants', 'latitude', `TEXT`);
  ensureColumn('restaurants', 'longitude', `TEXT`);
  ensureColumn('restaurants', 'public_page_status', `TEXT NOT NULL DEFAULT 'PUBLISHED'`);
  ensureColumn('restaurants', 'social_links_json', `TEXT NOT NULL DEFAULT '{}'`);
  ensureColumn('restaurants', 'opening_hours_json', `TEXT NOT NULL DEFAULT '{"mon":"11:00 - 23:00","tue":"11:00 - 23:00","wed":"11:00 - 23:00","thu":"11:00 - 23:00","fri":"11:00 - 23:30","sat":"11:00 - 23:30","sun":"11:00 - 23:00"}'`);
  ensureColumn('restaurants', 'holiday_schedule_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('restaurants', 'dining_options_json', `TEXT NOT NULL DEFAULT '{"dineIn":true,"takeaway":true,"delivery":false,"reservations":true}'`);
  ensureColumn('restaurants', 'gallery_json', `TEXT NOT NULL DEFAULT '[]'`);

  ensureColumn('restaurant_settings', 'is_open', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('restaurant_settings', 'online_ordering_paused', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('restaurant_settings', 'qr_ordering_enabled', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('restaurant_settings', 'pos_enabled', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('restaurant_settings', 'kitchen_enabled', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('restaurant_settings', 'min_order_paise', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('restaurant_settings', 'menu_theme', `TEXT NOT NULL DEFAULT 'HYBRID_LUXURY'`);
  ensureColumn('restaurant_settings', 'receipt_footer', `TEXT`);
  ensureColumn('restaurant_settings', 'notification_prefs_json', `TEXT NOT NULL DEFAULT '{"newOrder":true,"delayedOrder":true,"payment":true,"lowStock":true,"reviews":true}'`);
  ensureColumn('restaurant_settings', 'loyalty_enabled', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('restaurant_settings', 'loyalty_points_per_100', `INTEGER NOT NULL DEFAULT 10`);
  ensureColumn('restaurant_settings', 'loyalty_redeem_threshold', `INTEGER NOT NULL DEFAULT 100`);

  ensureColumn('branches', 'operating_status', `TEXT NOT NULL DEFAULT 'OPEN'`);
  ensureColumn('branches', 'manager_user_id', `TEXT`);
  ensureColumn('branches', 'opening_hours_json', `TEXT NOT NULL DEFAULT '{}'`);

  ensureColumn('floors', 'area_type', `TEXT NOT NULL DEFAULT 'INDOOR'`);
  ensureColumn('tables', 'shape', `TEXT NOT NULL DEFAULT 'SQUARE'`);
  ensureColumn('tables', 'width_px', `INTEGER NOT NULL DEFAULT 96`);
  ensureColumn('tables', 'height_px', `INTEGER NOT NULL DEFAULT 96`);

  ensureColumn('menu_categories', 'description', `TEXT`);
  ensureColumn('menu_categories', 'image_url', `TEXT`);
  ensureColumn('menu_categories', 'is_active', `INTEGER NOT NULL DEFAULT 1`);

  ensureColumn('menu_items', 'discounted_price_paise', `INTEGER`);
  ensureColumn('menu_items', 'food_type', `TEXT NOT NULL DEFAULT 'VEG'`);
  ensureColumn('menu_items', 'tags_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('menu_items', 'allergens_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('menu_items', 'meal_period', `TEXT NOT NULL DEFAULT 'ALL_DAY'`);
  ensureColumn('menu_items', 'is_chef_special', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('menu_items', 'is_bestseller', `INTEGER NOT NULL DEFAULT 0`);

  ensureColumn('reviews', 'reply_text', `TEXT`);
  ensureColumn('reviews', 'replied_at', `TEXT`);
  ensureColumn('reviews', 'is_abused_reported', `INTEGER NOT NULL DEFAULT 0`);

  ensureColumn('coupons', 'title', `TEXT`);
  ensureColumn('coupons', 'description', `TEXT`);
  ensureColumn('coupons', 'max_discount_paise', `INTEGER`);
  ensureColumn('coupons', 'usage_limit', `INTEGER`);
  ensureColumn('coupons', 'per_customer_limit', `INTEGER`);
  ensureColumn('coupons', 'starts_at', `TEXT`);
  ensureColumn('coupons', 'expires_at', `TEXT`);
  ensureColumn('coupons', 'branch_id', `TEXT`);

  ensureColumn('website_settings', 'about_story', `TEXT`);
  ensureColumn('website_settings', 'about_mission', `TEXT`);
  ensureColumn('website_settings', 'about_vision', `TEXT`);
  ensureColumn('website_settings', 'seo_title', `TEXT`);
  ensureColumn('website_settings', 'seo_description', `TEXT`);
  ensureColumn('website_settings', 'og_image_url', `TEXT`);

  ensureColumn('ingredients', 'category', `TEXT NOT NULL DEFAULT 'Produce'`);
  ensureColumn('ingredients', 'max_stock', `REAL NOT NULL DEFAULT 100`);
  ensureColumn('ingredients', 'supplier_id', `TEXT`);
  ensureColumn('ingredients', 'supplier_name', `TEXT`);
  ensureColumn('ingredients', 'expiry_date', `TEXT`);
  ensureColumn('ingredients', 'storage_location', `TEXT`);
  ensureColumn('ingredients', 'batch_code', `TEXT`);

  ensureColumn('online_orders', 'assigned_driver_name', `TEXT`);
  ensureColumn('online_orders', 'assigned_driver_phone', `TEXT`);
  ensureColumn('online_orders', 'assigned_driver_user_id', `TEXT`);
  ensureColumn('online_orders', 'dispatched_at', `TEXT`);
  ensureColumn('online_orders', 'delivered_at', `TEXT`);
  ensureColumn('online_orders', 'is_priority', `INTEGER NOT NULL DEFAULT 0`);

  ensureColumn('orders', 'assigned_driver_name', `TEXT`);
  ensureColumn('orders', 'assigned_driver_phone', `TEXT`);
  ensureColumn('orders', 'assigned_driver_user_id', `TEXT`);

  ensureColumn('subscription_plans', 'description', `TEXT`);
  ensureColumn('subscription_plans', 'annual_price_paise', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('subscription_plans', 'trial_days', `INTEGER NOT NULL DEFAULT 14`);
  ensureColumn('subscription_plans', 'storage_limit_mb', `INTEGER NOT NULL DEFAULT 2048`);
  ensureColumn('subscription_plans', 'order_limit_monthly', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('subscription_plans', 'is_active', `INTEGER NOT NULL DEFAULT 1`);

  ensureColumn('subscriptions', 'billing_cycle', `TEXT NOT NULL DEFAULT 'MONTHLY'`);
  ensureColumn('subscriptions', 'auto_renew', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('subscriptions', 'started_at', `TEXT`);
  ensureColumn('subscriptions', 'cancelled_at', `TEXT`);

  ensureColumn('support_tickets', 'category', `TEXT NOT NULL DEFAULT 'TECHNICAL'`);
  ensureColumn('support_tickets', 'assigned_to_user_id', `TEXT`);
  ensureColumn('support_tickets', 'resolution_notes', `TEXT`);
  ensureColumn('support_tickets', 'due_at', `TEXT`);
  ensureColumn('support_tickets', 'updated_at', `TEXT`);

  ensureColumn('audit_logs', 'actor_role', `TEXT`);
  ensureColumn('audit_logs', 'ip_address', `TEXT`);
  ensureColumn('audit_logs', 'user_agent', `TEXT`);
  ensureColumn('audit_logs', 'result', `TEXT NOT NULL DEFAULT 'SUCCESS'`);
  ensureColumn('audit_logs', 'reason', `TEXT`);

  ensureColumn('tables', 'merged_with_table_id', `TEXT`);
  ensureColumn('tables', 'guest_count', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('orders', 'assigned_station', `TEXT`);
  ensureColumn('service_requests', 'acknowledged_at', `TEXT`);
  ensureColumn('service_requests', 'response_seconds', `INTEGER`);
  ensureColumn('staff_attendance', 'break_minutes', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('staff_attendance', 'correction_note', `TEXT`);
  ensureColumn('staff_attendance', 'corrected_by_user_id', `TEXT`);

  // Upgrade table_reservations CHECK constraint safely if older DB lacks PENDING / ARRIVED / NO_SHOW
  const resMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'table_reservations'`)
    .get() as { sql?: string } | undefined;
  if (resMeta?.sql && !resMeta.sql.includes("'NO_SHOW'")) {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE table_reservations_v2 (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
          table_id TEXT REFERENCES tables(id) ON DELETE SET NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          party_size INTEGER NOT NULL DEFAULT 2,
          reserved_for TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK(status IN ('PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
          notes TEXT,
          special_requests TEXT,
          duration_minutes INTEGER NOT NULL DEFAULT 90,
          updated_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO table_reservations_v2 (id, restaurant_id, branch_id, table_id, customer_name, customer_phone, party_size, reserved_for, status, notes, created_at)
        SELECT id, restaurant_id, branch_id, table_id, customer_name, customer_phone, party_size, reserved_for, status, notes, created_at FROM table_reservations;
        DROP TABLE table_reservations;
        ALTER TABLE table_reservations_v2 RENAME TO table_reservations;
      `);
    })();
  } else {
    ensureColumn('table_reservations', 'special_requests', `TEXT`);
    ensureColumn('table_reservations', 'duration_minutes', `INTEGER NOT NULL DEFAULT 90`);
    ensureColumn('table_reservations', 'updated_at', `TEXT`);
  }

  ensureColumn('table_reservations', 'customer_email', `TEXT`);
  ensureColumn('table_reservations', 'occasion', `TEXT`);
  ensureColumn('table_reservations', 'table_code', `TEXT`);
  ensureColumn('table_reservations', 'seating_zone', `TEXT DEFAULT 'Main Dining Hall'`);
  ensureColumn('table_reservations', 'customer_user_id', `TEXT`);

  ensureColumn('reviews', 'reviewer_name', `TEXT`);
  ensureColumn('reviews', 'dish_name', `TEXT`);
  ensureColumn('reviews', 'is_featured', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('reviews', 'status', `TEXT NOT NULL DEFAULT 'PUBLISHED'`);
  ensureColumn('reviews', 'user_id', `TEXT`);

  ensureColumn('menu_items', 'cuisine_group', `TEXT DEFAULT 'Indian'`);
  ensureColumn('menu_items', 'ingredients_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('menu_items', 'stock_qty', `INTEGER`);
  ensureColumn('menu_items', 'low_stock_threshold', `INTEGER NOT NULL DEFAULT 5`);

  ensureColumn('orders', 'order_type', `TEXT NOT NULL DEFAULT 'DINE_IN'`);
  ensureColumn('orders', 'order_source', `TEXT NOT NULL DEFAULT 'QR_MENU'`);
  ensureColumn('orders', 'customer_name', `TEXT`);
  ensureColumn('orders', 'customer_phone', `TEXT`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS menu_inventory_logs (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      delta_qty INTEGER NOT NULL,
      resulting_qty INTEGER,
      reason TEXT NOT NULL,
      actor_user_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_menu_inv_logs_item ON menu_inventory_logs(restaurant_id, menu_item_id, created_at);
  `);

  // Upgrade online_orders CHECK constraints safely to support order_source & PAY_AT_RESTAURANT / CASH
  const onlineMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'online_orders'`)
    .get() as { sql?: string } | undefined;
  if (onlineMeta?.sql && !onlineMeta.sql.includes('PAY_AT_RESTAURANT')) {
    db.exec(`PRAGMA foreign_keys = OFF;`);
    db.transaction(() => {
      db.exec(`
        CREATE TABLE online_orders_v2 (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          order_number TEXT UNIQUE NOT NULL,
          customer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          customer_email TEXT,
          delivery_address TEXT,
          landmark TEXT,
          instructions TEXT,
          order_source TEXT NOT NULL DEFAULT 'WEBSITE' CHECK(order_source IN ('WEBSITE', 'POS', 'QR_MENU', 'PHONE', 'STAFF_ENTRY')),
          order_type TEXT NOT NULL DEFAULT 'DELIVERY' CHECK(order_type IN ('DELIVERY', 'TAKEAWAY', 'DINE_IN')),
          table_id TEXT,
          table_code TEXT,
          idempotency_key TEXT,
          items_json TEXT NOT NULL,
          coupon_code TEXT,
          subtotal_paise INTEGER NOT NULL,
          discount_paise INTEGER NOT NULL DEFAULT 0,
          gst_paise INTEGER NOT NULL DEFAULT 0,
          delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
          total_paise INTEGER NOT NULL,
          payment_method TEXT NOT NULL CHECK(payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'COD', 'CASH', 'PAY_AT_RESTAURANT', 'ONLINE_GATEWAY')),
          payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PENDING', 'VERIFIED', 'FAILED', 'REFUNDED')),
          gateway_order_id TEXT,
          gateway_payment_id TEXT,
          status TEXT NOT NULL DEFAULT 'ORDER_PLACED' CHECK(status IN ('ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
          rejection_reason TEXT,
          estimated_minutes INTEGER NOT NULL DEFAULT 32,
          timeline_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO online_orders_v2 (
          id, restaurant_id, order_number, customer_user_id, customer_id, customer_name, customer_phone, customer_email,
          delivery_address, landmark, instructions, order_type, items_json, coupon_code, subtotal_paise, discount_paise,
          gst_paise, delivery_fee_paise, total_paise, payment_method, payment_status, gateway_order_id, gateway_payment_id,
          status, rejection_reason, estimated_minutes, timeline_json, created_at, updated_at
        )
        SELECT
          id, restaurant_id, order_number, customer_user_id, customer_id, customer_name, customer_phone, customer_email,
          delivery_address, landmark, instructions, order_type, items_json, coupon_code, subtotal_paise, discount_paise,
          gst_paise, delivery_fee_paise, total_paise, payment_method, payment_status, gateway_order_id, gateway_payment_id,
          status, rejection_reason, estimated_minutes, timeline_json, created_at, updated_at
        FROM online_orders;
        DROP TABLE online_orders;
        ALTER TABLE online_orders_v2 RENAME TO online_orders;
        CREATE INDEX IF NOT EXISTS idx_online_orders_num ON online_orders(order_number, customer_phone);
        CREATE INDEX IF NOT EXISTS idx_online_orders_user ON online_orders(customer_user_id, created_at);
      `);
    })();
    db.exec(`PRAGMA foreign_keys = ON;`);
  } else {
    ensureColumn('online_orders', 'order_source', `TEXT NOT NULL DEFAULT 'WEBSITE'`);
    ensureColumn('online_orders', 'table_id', `TEXT`);
    ensureColumn('online_orders', 'table_code', `TEXT`);
    ensureColumn('online_orders', 'idempotency_key', `TEXT`);
  }

  // Upgrade whatsapp_alert_config CHECK constraint to allow TEXTMEBOT & TELEGRAM providers
  const waMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'whatsapp_alert_config'`)
    .get() as { sql?: string } | undefined;
  if (waMeta?.sql && !waMeta.sql.includes('TELEGRAM')) {
    db.exec(`PRAGMA foreign_keys = OFF;`);
    db.transaction(() => {
      db.exec(`
        CREATE TABLE whatsapp_alert_config_v2 (
          restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
          is_enabled INTEGER NOT NULL DEFAULT 1,
          provider TEXT NOT NULL DEFAULT 'TELEGRAM' CHECK(provider IN ('CALLMEBOT', 'TEXTMEBOT', 'TELEGRAM', 'WEBHOOK', 'META_CLOUD')),
          owner_phone TEXT NOT NULL DEFAULT '+919693533817',
          callmebot_apikey_enc TEXT,
          webhook_url_enc TEXT,
          meta_token_enc TEXT,
          meta_phone_id TEXT,
          telegram_chat_id TEXT,
          notify_on_signup INTEGER NOT NULL DEFAULT 1,
          notify_on_login INTEGER NOT NULL DEFAULT 1,
          notify_on_order INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO whatsapp_alert_config_v2 (
          restaurant_id, is_enabled, provider, owner_phone,
          callmebot_apikey_enc, webhook_url_enc, meta_token_enc, meta_phone_id,
          notify_on_signup, notify_on_login, notify_on_order, updated_at
        )
        SELECT
          restaurant_id, is_enabled, provider, owner_phone,
          callmebot_apikey_enc, webhook_url_enc, meta_token_enc, meta_phone_id,
          notify_on_signup, notify_on_login, notify_on_order, updated_at
        FROM whatsapp_alert_config;
        DROP TABLE whatsapp_alert_config;
        ALTER TABLE whatsapp_alert_config_v2 RENAME TO whatsapp_alert_config;
      `);
    })();
    db.exec(`PRAGMA foreign_keys = ON;`);
  } else {
    ensureColumn('whatsapp_alert_config', 'telegram_chat_id', `TEXT`);
  }

  // Ensure existing POS rows on orders have order_source = 'POS'
  db.exec(`
    UPDATE orders SET order_source = 'POS' WHERE source = 'POS' AND order_source = 'QR_MENU';
  `);

  // ÉLÉGANCE 4-Role RBAC columns on users
  ensureColumn('users', 'role', `TEXT NOT NULL DEFAULT 'CUSTOMER'`);
  ensureColumn('users', 'permissions_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn('users', 'is_active', `INTEGER NOT NULL DEFAULT 1`);
  ensureColumn('users', 'email_verified', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn('users', 'preferred_cuisine', `TEXT DEFAULT 'Indian'`);
  ensureColumn('users', 'default_address', `TEXT`);
  ensureColumn('users', 'profile_completed', `INTEGER NOT NULL DEFAULT 0`);

  // Upgrade restaurant_members CHECK constraint safely if 'ADMIN' is not yet supported
  const rmMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'restaurant_members'`)
    .get() as { sql?: string } | undefined;
  if (rmMeta?.sql && !rmMeta.sql.includes("'ADMIN'")) {
    db.exec(`PRAGMA foreign_keys = OFF;`);
    db.transaction(() => {
      db.exec(`
        CREATE TABLE restaurant_members_v2 (
          id TEXT PRIMARY KEY,
          restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK(role IN ('OWNER', 'ADMIN', 'MANAGER', 'KITCHEN', 'WAITER', 'POS')),
          branch_ids_json TEXT NOT NULL DEFAULT '[]',
          permissions_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(restaurant_id, user_id)
        );
        INSERT INTO restaurant_members_v2 (id, restaurant_id, user_id, role, branch_ids_json, status, created_at)
        SELECT id, restaurant_id, user_id, role, branch_ids_json, status, created_at FROM restaurant_members;
        DROP TABLE restaurant_members;
        ALTER TABLE restaurant_members_v2 RENAME TO restaurant_members;
      `);
    })();
    db.exec(`PRAGMA foreign_keys = ON;`);
  } else {
    ensureColumn('restaurant_members', 'permissions_json', `TEXT NOT NULL DEFAULT '[]'`);
  }

  // Synchronize existing active OWNER / ADMIN / MANAGER memberships onto users.role without touching existing OWNERs
  db.exec(`
    UPDATE users
    SET role = 'OWNER',
        email_verified = 1
    WHERE id IN (
      SELECT user_id FROM restaurant_members WHERE role = 'OWNER' AND status = 'ACTIVE'
    ) AND role != 'OWNER';

    UPDATE users
    SET role = 'ADMIN',
        email_verified = 1
    WHERE id IN (
      SELECT user_id FROM restaurant_members WHERE role = 'ADMIN' AND status = 'ACTIVE'
    ) AND role = 'CUSTOMER';

    UPDATE users
    SET role = 'MANAGER',
        email_verified = 1
    WHERE id IN (
      SELECT user_id FROM restaurant_members WHERE role = 'MANAGER' AND status = 'ACTIVE'
    ) AND role = 'CUSTOMER';

    UPDATE users
    SET is_active = CASE WHEN status = 'SUSPENDED' THEN 0 ELSE 1 END
    WHERE is_active IS NULL;
  `);
}

function seedPlatformDefaults(): void {
  // 1. Seed Subscription Plans (idempotent)
  const insertPlan = db.prepare(`
    INSERT OR IGNORE INTO subscription_plans (code, name, monthly_price_paise, max_branches, max_staff, features_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertPlan.run(
    'STARTER',
    'Starter',
    199900,
    1,
    8,
    JSON.stringify(['qr_menu', 'basic_orders', 'table_management', 'basic_reports'])
  );
  insertPlan.run(
    'GROWTH',
    'Growth',
    499900,
    3,
    20,
    JSON.stringify([
      'qr_menu',
      'basic_orders',
      'table_management',
      'basic_reports',
      'kds',
      'staff_management',
      'payments',
      'analytics',
      'customer_engagement',
      'inventory',
      'loyalty',
    ])
  );
  insertPlan.run(
    'ENTERPRISE',
    'Enterprise',
    999900,
    25,
    200,
    JSON.stringify([
      'qr_menu',
      'basic_orders',
      'table_management',
      'basic_reports',
      'kds',
      'staff_management',
      'payments',
      'analytics',
      'customer_engagement',
      'inventory',
      'loyalty',
      'multi_branch',
      'custom_domain',
      'advanced_reports',
      'dedicated_support',
    ])
  );

  db.prepare(`UPDATE subscription_plans SET description = COALESCE(description, 'For small restaurants starting with digital operations.'), annual_price_paise = CASE WHEN annual_price_paise = 0 THEN 1999000 ELSE annual_price_paise END WHERE code = 'STARTER'`).run();
  db.prepare(`UPDATE subscription_plans SET description = COALESCE(description, 'For restaurants that need connected operations and team management.'), annual_price_paise = CASE WHEN annual_price_paise = 0 THEN 4999000 ELSE annual_price_paise END WHERE code = 'GROWTH'`).run();
  db.prepare(`UPDATE subscription_plans SET description = COALESCE(description, 'For multi-branch dining groups and growing hospitality brands.'), annual_price_paise = CASE WHEN annual_price_paise = 0 THEN 9999000 ELSE annual_price_paise END WHERE code = 'ENTERPRISE'`).run();

  // 2. Platform global config
  db.prepare(`INSERT OR IGNORE INTO platform_config (key, value_json) VALUES (?, ?)`).run(
    'global',
    JSON.stringify({
      platformName: 'SANJU',
      supportEmail: 'support@sanju-platform.example',
      defaultTimezone: 'Asia/Kolkata',
      defaultCurrency: 'INR',
      dateFormat: 'DD MMM YYYY',
      maintenanceMode: false,
      maintenanceMessage: '',
      systemAnnouncement: '',
      defaultTrialDays: 14,
      gracePeriodDays: 7,
      requireMfaForOwners: true,
      requireMfaForSuperAdmin: true,
      sessionDurationHours: 12,
      maxLoginAttempts: 5,
      lockoutMinutes: 15,
      minPasswordLength: 8,
      pilotFirstOrderConfirmDefault: true,
      smsRouteMode: 'SANDBOX_OTP',
      emailProviderMode: 'SMTP_CONFIGURABLE',
      paymentGatewayProvider: 'RAZORPAY',
    })
  );

  // 3. Seed one verified Pilot Restaurant (Royal Bites Restaurant) for instant QR menu testing
  const existingPilot = db.prepare(`SELECT id FROM restaurants WHERE slug = ?`).get('royal-bites') as { id: string } | undefined;
  if (existingPilot) {
    db.prepare(`UPDATE restaurants SET city = CASE WHEN city IS NULL OR city = 'Mumbai' THEN 'Mathura' ELSE city END, state = CASE WHEN state IS NULL OR state = 'Maharashtra' THEN 'Uttar Pradesh' ELSE state END, phone = CASE WHEN phone IS NULL OR phone = '+912240001122' THEN '+919693533817' ELSE phone END, email = CASE WHEN email IS NULL OR email = 'concierge@royalbites.in' THEN 'kumark04906@gmail.com' ELSE email END, postal_code = CASE WHEN postal_code IS NULL OR postal_code = '400051' THEN '281406' ELSE postal_code END WHERE id = 'rest_royal_bites'`).run();
    db.prepare(`UPDATE restaurants SET cover_url = '/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg' WHERE cover_url = '/src/assets/images/sanju_hero_dining_1795843356560.jpg'`).run();
    const pilotSet = db
      .prepare(`SELECT id, guest_wifi_password_enc FROM restaurant_settings WHERE id = 'set_rb_1'`)
      .get() as { id: string; guest_wifi_password_enc: string | null } | undefined;
    if (pilotSet?.guest_wifi_password_enc && !decryptSecret(pilotSet.guest_wifi_password_enc)) {
      db.prepare(`UPDATE restaurant_settings SET guest_wifi_password_enc = ? WHERE id = 'set_rb_1'`).run(
        encryptSecret('DineWithSanju2026')
      );
    }
    const pilotPay = db
      .prepare(`SELECT id, credentials_enc FROM restaurant_payment_accounts WHERE id = 'payacct_rb_1'`)
      .get() as { id: string; credentials_enc: string | null } | undefined;
    if (pilotPay?.credentials_enc && !decryptSecret(pilotPay.credentials_enc)) {
      db.prepare(`UPDATE restaurant_payment_accounts SET credentials_enc = ?, webhook_secret_enc = ? WHERE id = 'payacct_rb_1'`).run(
        encryptSecret(JSON.stringify({ keyId: 'rzp_test_royalbites', keySecret: 'sandbox_secret_placeholder' })),
        encryptSecret('rzp_whsec_sandbox_royalbites')
      );
    }
    seedEleganceCatalog();
    return;
  }

  const restId = 'rest_royal_bites';
  const branchId = 'branch_rb_main';
  const floorMainId = 'floor_rb_main';
  const floorRooftopId = 'floor_rb_rooftop';

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO restaurants (id, clerk_org_id, name, slug, cuisine, logo_url, cover_url, status, is_pilot)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1)
    `).run(
      restId,
      'org_sanju_royal_bites',
      'ÉLÉGANCE RESTAURANT',
      'royal-bites',
      'Luxury Multi-Cuisine · Hearth, Wok & Stone-Ground Craft',
      '/assets/aistudio/image_a56571b2.png',
      '/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg'
    );

    db.prepare(`
      INSERT INTO restaurant_legal_details (id, restaurant_id, gstin, fssai_license, legal_name, address, state_code)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'legal_rb_1',
      restId,
      '27AABCR1234F1Z5',
      '11524001000482',
      'Royal Bites Hospitality Pvt. Ltd.',
      '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
      '27'
    );

    db.prepare(`
      INSERT INTO restaurant_settings (
        id, restaurant_id, tax_inclusive, gst_rate_bps, charges_gst, service_charge_bps,
        require_first_order_confirm, require_table_code, primary_color_hex, accent_color_hex,
        guest_wifi_ssid, guest_wifi_password_enc
      ) VALUES (?, ?, 0, 500, 1, 0, 0, 0, '#7C3AED', '#FF7A1A', ?, ?)
    `).run(
      'set_rb_1',
      restId,
      'RoyalBites_Guest_5G',
      encryptSecret('DineWithSanju2026')
    );

    db.prepare(`
      INSERT INTO subscriptions (id, restaurant_id, plan_code, status, trial_ends_at, renews_at)
      VALUES (?, ?, 'ENTERPRISE', 'ACTIVE', datetime('now', '+14 days'), datetime('now', '+30 days'))
    `).run('sub_rb_1', restId);

    db.prepare(`
      INSERT INTO restaurant_payment_accounts (id, restaurant_id, provider, merchant_id, credentials_enc, webhook_secret_enc, is_sandbox, is_active)
      VALUES (?, ?, 'RAZORPAY', 'rzp_test_royalbites', ?, ?, 1, 1)
    `).run(
      'payacct_rb_1',
      restId,
      encryptSecret(JSON.stringify({ keyId: 'rzp_test_royalbites', keySecret: 'sandbox_secret_placeholder' })),
      encryptSecret('rzp_whsec_sandbox_royalbites')
    );

    db.prepare(`
      INSERT INTO branches (id, restaurant_id, name, address, phone, is_primary)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(branchId, restId, 'NH-19 Mathura Flagship', '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406', '+919693533817');

    db.prepare(`INSERT INTO floors (id, restaurant_id, branch_id, name, sort_order) VALUES (?, ?, ?, ?, ?)`).run(
      floorMainId,
      restId,
      branchId,
      'Main Dining Hall',
      1
    );
    db.prepare(`INSERT INTO floors (id, restaurant_id, branch_id, name, sort_order) VALUES (?, ?, ?, ?, ?)`).run(
      floorRooftopId,
      restId,
      branchId,
      'Rooftop Lounge',
      2
    );

    // 12 tables with unique opaque QR tokens
    const insertTable = db.prepare(`
      INSERT INTO tables (id, restaurant_id, branch_id, floor_id, code, capacity, table_pin, status, pos_x, pos_y)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', ?, ?)
    `);
    const insertQr = db.prepare(`
      INSERT INTO qr_codes (id, restaurant_id, branch_id, table_id, token, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    for (let i = 1; i <= 12; i++) {
      const padded = String(i).padStart(2, '0');
      const code = `T-${padded}`;
      const tableId = `tbl_rb_${padded}`;
      const floorId = i <= 8 ? floorMainId : floorRooftopId;
      const cap = i % 3 === 0 ? 6 : i % 2 === 0 ? 4 : 2;
      const pin = String(1000 + i * 111).slice(0, 4);
      const token = i === 12 ? 'rb-t12-royal' : `rb-t${padded}-${crypto.randomBytes(4).toString('hex')}`;
      insertTable.run(tableId, restId, branchId, floorId, code, cap, pin, ((i - 1) % 4) * 160, Math.floor((i - 1) / 4) * 140);
      insertQr.run(`qr_rb_${padded}`, restId, branchId, tableId, token);
    }

    // Categories with EN / HI / MR names
    const categories = [
      { id: 'cat_rb_starters', name: 'Starters', hi: 'स्टार्टर्स', mr: 'स्टार्टर्स', sort: 1 },
      { id: 'cat_rb_pizzas', name: 'Wood-Fired Pizzas', hi: 'वुड-फायर्ड पिज़्ज़ा', mr: 'लाकडी भट्टीतला पिझ्झा', sort: 2 },
      { id: 'cat_rb_burgers', name: 'Continental Grills', hi: 'कॉन्टिनेंटल ग्रिल्स', mr: 'कॉन्टिनेंटल ग्रिल्स', sort: 3 },
      { id: 'cat_rb_mains', name: 'Main Course', hi: 'मुख्य भोजन', mr: 'मुख्य जेवण', sort: 4 },
      { id: 'cat_rb_desserts', name: 'Desserts', hi: 'मिठाई', mr: 'गोड पदार्थ', sort: 5 },
      { id: 'cat_rb_drinks', name: 'Craft Beverages', hi: 'पेय पदार्थ', mr: 'पेये', sort: 6 },
    ];
    const insertCat = db.prepare(`
      INSERT INTO menu_categories (id, restaurant_id, name, name_hi, name_mr, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const c of categories) {
      insertCat.run(c.id, restId, c.name, c.hi, c.mr, c.sort);
    }

    const items = [
      {
        id: 'item_rb_paneer',
        catId: 'cat_rb_starters',
        name: 'Smoky Tandoori Paneer Tikka',
        hi: 'स्मॉकी तंदूरी पनीर टिक्का',
        mr: 'स्मॉकी तंदूरी पनीर टिक्का',
        desc: 'Char-grilled cottage cheese marinated in Kashmiri chili, hung curd, and charred shallots with mint chutney.',
        price: 29900,
        img: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg',
        veg: 1,
        popular: 1,
        prep: 14,
        addons: [
          { name: 'Extra Mint Chutney', pricePaise: 3000 },
          { name: 'Truffle Butter Glaze', pricePaise: 6000 },
        ],
        variants: ['Regular (6 pcs)', 'Large Platter (10 pcs)'],
      },
      {
        id: 'item_rb_pizza',
        catId: 'cat_rb_pizzas',
        name: 'Neapolitan Margherita Pizza',
        hi: 'मार्गेरिटा पिज़्ज़ा',
        mr: 'मार्गेरिटा पिझ्झा',
        desc: '72-hour fermented sourdough crust, crushed San Marzano tomatoes, fresh buffalo mozzarella, and sweet basil.',
        price: 39900,
        img: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
        veg: 1,
        popular: 1,
        prep: 16,
        addons: [
          { name: 'Extra Burrata', pricePaise: 12000 },
          { name: 'Roasted Garlic Oil', pricePaise: 3500 },
        ],
        variants: ['10" Classic', '12" Artisanal'],
      },
      {
        id: 'item_rb_burger',
        catId: 'cat_rb_burgers',
        name: 'Pan-Seared Salmon & Mushroom Risotto',
        hi: 'पैन-सियर्ड सैल्मन और मशरूम रिसोट्टो',
        mr: 'पॅन-सिअर्ड सॅल्मन आणि मशरूम रिसोट्टो',
        desc: 'Herb-crusted pan-seared salmon fillet over creamy wild mushroom Arborio risotto with blistered heirloom carrots and saffron beurre blanc.',
        price: 49900,
        img: '/src/assets/images/experience_continental_grill_1797605095682.jpg',
        veg: 0,
        popular: 1,
        prep: 16,
        addons: [
          { name: 'Extra Truffle Jus', pricePaise: 7000 },
          { name: 'Charred Herb Focaccia', pricePaise: 4500 },
        ],
        variants: ['Single Platter', 'Chef Tasting Portion'],
      },
      {
        id: 'item_rb_pasta',
        catId: 'cat_rb_mains',
        name: 'Parmesan Fettuccine Alfredo',
        hi: 'पार्मेसन फेटुचिनी अल्फ्रेडो',
        mr: 'पार्मेसन फेटुचिनी अल्फ्रेडो',
        desc: 'Hand-rolled ribbon pasta tossed in slow-simmered cream, 24-month aged Parmigiano, cracked pepper, and thyme.',
        price: 37900,
        img: '/src/assets/images/dish_pasta_alfredo_1795843357481.jpg',
        veg: 1,
        popular: 1,
        prep: 14,
        addons: [
          { name: 'Grilled Herb Chicken', pricePaise: 11000 },
          { name: 'Garlic Sourdough Bread', pricePaise: 6500 },
        ],
        variants: ['Regular Bowl', 'Sharing Bowl'],
      },
      {
        id: 'item_rb_lava',
        catId: 'cat_rb_desserts',
        name: 'Molten Belgian Chocolate Lava',
        hi: 'बेल्जियन चॉकलेट लावा केक',
        mr: 'बेल्जियन चॉकलेट लावा केक',
        desc: 'Warm 70% dark chocolate fondant with flowing ganache center, paired with Madagascar vanilla bean ice cream.',
        price: 24900,
        img: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
        veg: 1,
        popular: 1,
        prep: 12,
        addons: [
          { name: 'Salted Caramel Drizzle', pricePaise: 4000 },
          { name: 'Extra Vanilla Quenelle', pricePaise: 6000 },
        ],
        variants: ['Single Serve'],
      },
      {
        id: 'item_rb_espresso',
        catId: 'cat_rb_drinks',
        name: 'Cold Brew Tonic & Yuzu',
        hi: 'कोल्ड ब्रू टॉनिक',
        mr: 'कोल्ड ब्रू टॉनिक',
        desc: '18-hour single-estate Chikmagalur cold brew poured over artisanal tonic water and charred yuzu peel.',
        price: 18900,
        img: '',
        veg: 1,
        popular: 0,
        prep: 5,
        addons: [{ name: 'Oat Milk Float', pricePaise: 4000 }],
        variants: ['Tall Iced'],
      },
      {
        id: 'item_rb_jamun',
        catId: 'cat_rb_drinks',
        name: 'Smoked Kokum & Mint Cooler',
        hi: 'कोकम मिंट कूलर',
        mr: 'कोकम पुदिना कूलर',
        desc: 'Coastal Konkan kokum reduction, crushed garden mint, rock salt rim, and sparkling botanical fizz.',
        price: 16900,
        img: '',
        veg: 1,
        popular: 0,
        prep: 4,
        addons: [],
        variants: ['Tall Glass'],
      },
    ];

    const insertItem = db.prepare(`
      INSERT INTO menu_items (
        id, restaurant_id, category_id, name, name_hi, name_mr, description,
        price_paise, image_url, is_veg, is_available, is_popular, prep_minutes,
        addons_json, variants_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `);
    for (const item of items) {
      insertItem.run(
        item.id,
        restId,
        item.catId,
        item.name,
        item.hi,
        item.mr,
        item.desc,
        item.price,
        item.img || null,
        item.veg,
        item.popular,
        item.prep,
        JSON.stringify(item.addons),
        JSON.stringify(item.variants)
      );
    }

    // Seed Ingredients for recipe costing & low-stock alerts
    const insertIng = db.prepare(`
      INSERT INTO ingredients (id, restaurant_id, name, unit, stock_qty, reorder_level, unit_cost_paise, linked_menu_item_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertIng.run('ing_rb_1', restId, 'Malai Paneer Block', 'kg', 14.5, 5.0, 42000, 'item_rb_paneer');
    insertIng.run('ing_rb_2', restId, 'Buffalo Mozzarella', 'kg', 3.2, 4.0, 88000, 'item_rb_pizza');
    insertIng.run('ing_rb_3', restId, 'Brioche Burger Buns', 'pcs', 48, 20, 3500, 'item_rb_burger');
    insertIng.run('ing_rb_4', restId, 'Parmigiano Reggiano', 'kg', 2.4, 3.0, 240000, 'item_rb_pasta');
    insertIng.run('ing_rb_5', restId, 'Belgian 70% Couverture', 'kg', 6.0, 2.5, 135000, 'item_rb_lava');

    // Coupons
    db.prepare(`
      INSERT INTO coupons (id, restaurant_id, code, discount_type, discount_value, min_order_paise, is_active)
      VALUES (?, ?, ?, 'PERCENT', 10, 50000, 1)
    `).run('cpn_rb_1', restId, 'SANJU10');
    db.prepare(`
      INSERT INTO coupons (id, restaurant_id, code, discount_type, discount_value, min_order_paise, is_active)
      VALUES (?, ?, ?, 'FLAT_PAISE', 10000, 99900, 1)
    `).run('cpn_rb_2', restId, 'ROYAL100');
  });

  tx();
  seedEleganceCatalog();
}

function seedEleganceCatalog(): void {
  const restId = 'rest_royal_bites';

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT OR IGNORE INTO website_settings (
        id, restaurant_id, restaurant_name, tagline, address, phone, email, whatsapp,
        opening_hours_json, delivery_fee_paise, free_delivery_above_paise, gst_rate_bps, max_guests_per_slot,
        hero_headline, hero_subtext
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 4900, 79900, 500, 48, ?, ?)
    `).run(
      'wset_elegance_1',
      restId,
      'ÉLÉGANCE RESTAURANT',
      'Where Every Flavour Tells a Story.',
      '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
      '+91 96935 33817',
      'kumark04906@gmail.com',
      '+919693533817',
      JSON.stringify({ monThu: '12:00 PM - 11:00 PM', friSun: '12:00 PM - 12:00 AM' }),
      'Where Every Flavour Tells a Story.',
      'Discover an extraordinary dining experience with handcrafted dishes, exceptional ingredients and flavours from around the world.'
    );

    db.prepare(`
      UPDATE website_settings
      SET address = CASE WHEN address = 'Level 2, Bandra Kurla Complex, Mumbai 400051' THEN '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406' ELSE address END,
          phone = CASE WHEN phone = '+91 22 4000 1122' THEN '+91 96935 33817' ELSE phone END,
          email = CASE WHEN email = 'concierge@elegancerestaurant.in' THEN 'kumark04906@gmail.com' ELSE email END,
          whatsapp = CASE WHEN whatsapp = '+919820011223' THEN '+919693533817' ELSE whatsapp END
      WHERE restaurant_id = ?
    `).run(restId);

    db.prepare(`
      UPDATE restaurant_legal_details
      SET address = '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
          state_code = '09'
      WHERE restaurant_id = ? AND address = 'Level 2, Bandra Kurla Complex, Mumbai 400051'
    `).run(restId);

    db.prepare(`
      UPDATE branches
      SET name = 'NH-19 Mathura Flagship',
          address = '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406'
      WHERE restaurant_id = ? AND address LIKE '%Bandra Kurla Complex%'
    `).run(restId);

    const eleganceCats = [
      { id: 'cat_el_indian', name: 'Indian Cuisine', hi: 'भारतीय व्यंजन', mr: 'भारतीय पदार्थ', sort: 10 },
      { id: 'cat_el_chinese', name: 'Chinese Cuisine', hi: 'चाइनीज व्यंजन', mr: 'चायनीज पदार्थ', sort: 11 },
      { id: 'cat_el_italian', name: 'Italian Cuisine', hi: 'इटैलियन व्यंजन', mr: 'इटालियन पदार्थ', sort: 12 },
      { id: 'cat_el_continental', name: 'Continental', hi: 'कॉन्टिनेंटल', mr: 'कॉन्टिनेंटल', sort: 13 },
      { id: 'cat_el_mexican', name: 'Mexican', hi: 'मेक्सिकन', mr: 'मेक्सिकन', sort: 14 },
      { id: 'cat_el_desserts', name: 'Desserts', hi: 'मिठाइयाँ', mr: 'गोड पदार्थ', sort: 15 },
      { id: 'cat_el_beverages', name: 'Beverages', hi: 'पेय पदार्थ', mr: 'पेये', sort: 16 },
    ];
    const insertCat = db.prepare(`
      INSERT OR IGNORE INTO menu_categories (id, restaurant_id, name, name_hi, name_mr, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    for (const c of eleganceCats) {
      insertCat.run(c.id, restId, c.name, c.hi, c.mr, c.sort);
    }

    // Backfill cuisine_group and drink imagery on original pilot items without overriding custom edits
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Indian', is_chef_special = 1, ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_paneer'`).run(
      JSON.stringify(['Malai Paneer', 'Hung Curd', 'Kashmiri Chilli', 'Carom Seeds', 'Charred Bell Peppers', 'Mint Chutney'])
    );
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Italian', is_chef_special = 1, ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_pizza'`).run(
      JSON.stringify(['72-Hr Sourdough', 'San Marzano Tomatoes', 'Buffalo Mozzarella', 'Sweet Basil', 'Extra Virgin Olive Oil'])
    );
    db.prepare(`UPDATE menu_categories SET name = 'Continental Grills', name_hi = 'कॉन्टिनेंटल ग्रिल्स', name_mr = 'कॉन्टिनेंटल ग्रिल्स' WHERE id = 'cat_rb_burgers'`).run();
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Continental', is_chef_special = 1, name = 'Pan-Seared Salmon & Mushroom Risotto', name_hi = 'पैन-सियर्ड सैल्मन और मशरूम रिसोट्टो', name_mr = 'पॅन-सिअर्ड सॅल्मन आणि मशरूम रिसोट्टो', description = 'Herb-crusted pan-seared salmon fillet over creamy wild mushroom Arborio risotto with blistered heirloom carrots and saffron beurre blanc.', image_url = '/src/assets/images/experience_continental_grill_1797605095682.jpg', variants_json = ?, ingredients_json = ? WHERE id = 'item_rb_burger'`).run(
      JSON.stringify(['Single Platter', 'Chef Tasting Portion']),
      JSON.stringify(['Atlantic Salmon', 'Wild Mushroom Risotto', 'Heirloom Baby Carrots', 'Saffron Beurre Blanc', 'Fresh Thyme'])
    );
    db.prepare(`UPDATE menu_items SET image_url = '/src/assets/images/experience_continental_grill_1797605095682.jpg' WHERE id = 'item_el_grilled_platter' AND image_url LIKE '%dish_smash_burger%'`).run();
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Italian', is_chef_special = 0, ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_pasta'`).run(
      JSON.stringify(['Ribbon Fettuccine', '24-Month Parmigiano', 'Cultured Cream', 'Cracked Tellicherry Pepper', 'Thyme'])
    );
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Desserts', is_chef_special = 1, ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_lava'`).run(
      JSON.stringify(['70% Belgian Couverture', 'Madagascar Vanilla Bean', 'Salted Butter', 'Sea-Salt Caramel'])
    );
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Beverages', image_url = COALESCE(NULLIF(image_url,''), '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg'), ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_espresso'`).run(
      JSON.stringify(['Chikmagalur Cold Brew', 'Artisanal Tonic', 'Charred Yuzu Peel', 'Cane Syrup'])
    );
    db.prepare(`UPDATE menu_items SET cuisine_group = 'Beverages', image_url = COALESCE(NULLIF(image_url,''), '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg'), ingredients_json = COALESCE(NULLIF(ingredients_json,'[]'), ?) WHERE id = 'item_rb_jamun'`).run(
      JSON.stringify(['Konkan Kokum', 'Garden Mint', 'Black Salt Rim', 'Botanical Fizz'])
    );

    const newDishes = [
      {
        id: 'item_el_dal_makhani',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: '18-Hour Ember Dal Makhani',
        desc: 'Whole black urad lentils simmered overnight over dying charcoal embers, finished with white butter & ginger juliennes.',
        price: 34900,
        img: '/src/assets/images/dish_dal_makhani_plate_1796827589944.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 18,
        allergens: ['Dairy'],
        ingredients: ['Whole Black Urad', 'Vine Tomatoes', 'Cultured White Butter', 'Kasuri Methi', 'Fresh Ginger'],
        addons: [{ name: 'Truffle Butter Finish', pricePaise: 6500 }, { name: 'Garlic Naan Pairing', pricePaise: 7500 }],
        variants: ['Half Handi', 'Full Handi'],
      },
      {
        id: 'item_el_dum_biryani',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Royal Saffron Dum Biryani',
        desc: 'Aged basmati steamed under a sealed pastry crust with Pampore saffron, caramelized birista & burhani raita.',
        price: 42900,
        img: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 22,
        allergens: ['Dairy', 'Tree Nuts'],
        ingredients: ['Aged Basmati Rice', 'Kashmiri Saffron', 'Whole Garam Masala', 'Crispy Birista', 'Mint & Raita'],
        addons: [{ name: 'Extra Burhani Raita', pricePaise: 4500 }, { name: 'Mirchi Ka Salan', pricePaise: 5500 }],
        variants: ['Classic Handi', 'Royal Feast Pot'],
      },
      {
        id: 'item_el_butter_chicken',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Signature Old-Delhi Butter Chicken',
        desc: 'Char-roasted chicken tikka folded into velvety heirloom tomato makhani gravy with roasted fenugreek & cream.',
        price: 44900,
        img: '/src/assets/images/dish_butter_chicken_plate_1796827591142.jpg',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 18,
        allergens: ['Dairy', 'Cashews'],
        ingredients: ['Tandoor Chicken Tikka', 'Heirloom Tomatoes', 'White Butter', 'Kasuri Methi', 'Cardamom Cream'],
        addons: [{ name: 'Butter Garlic Naan', pricePaise: 7500 }, { name: 'Extra Makhani Gravy', pricePaise: 6000 }],
        variants: ['Boneless Classic', 'Chef Platter'],
      },
      {
        id: 'item_el_hakka_noodles',
        catId: 'cat_el_chinese',
        cuisine: 'Chinese',
        name: 'Wok-Tossed Hakka Noodles & Manchurian',
        desc: 'High-flame cast-iron wok noodles with charred scallions, crisp water chestnuts & hand-rolled vegetable manchurian.',
        price: 31900,
        img: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 14,
        allergens: ['Soy', 'Gluten', 'Sesame'],
        ingredients: ['Artisan Wheat Noodles', 'Shiitake Mushroom', 'Scallions', 'Roasted Garlic Soy', 'Crisp Manchurian'],
        addons: [{ name: 'Chilli Crisp Oil', pricePaise: 3500 }, { name: 'Extra Manchurian (4 pcs)', pricePaise: 9000 }],
        variants: ['Classic Bowl', 'Sharing Wok'],
      },
      {
        id: 'item_el_fried_rice',
        catId: 'cat_el_chinese',
        cuisine: 'Chinese',
        name: 'Burnt Garlic & Wild Mushroom Fried Rice',
        desc: 'Jasmine rice seared with golden crispy garlic chips, king oyster mushrooms, edamame & toasted sesame.',
        price: 29900,
        img: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg',
        veg: 1,
        popular: 0,
        chefSpecial: 0,
        prep: 13,
        allergens: ['Soy', 'Sesame'],
        ingredients: ['Steamed Jasmine Rice', 'Crispy Burnt Garlic', 'King Oyster Mushroom', 'Edamame', 'Spring Onion'],
        addons: [{ name: 'Wok Chilli Tofu', pricePaise: 9500 }],
        variants: ['Regular', 'Large'],
      },
      {
        id: 'item_el_lasagna',
        catId: 'cat_el_italian',
        cuisine: 'Italian',
        name: 'Baked Truffle Penne & Lasagna Al Forno',
        desc: 'Layered handmade pasta sheets with slow-braised herb ragu, nutmeg béchamel & bubbling aged Grana Padano.',
        price: 43900,
        img: '/src/assets/images/dish_pasta_alfredo_1795843357481.jpg',
        veg: 1,
        popular: 0,
        chefSpecial: 1,
        prep: 20,
        allergens: ['Dairy', 'Gluten'],
        ingredients: ['Fresh Eggless Pasta', 'San Marzano Ragu', 'Nutmeg Béchamel', 'Aged Parmesan', 'Truffle Oil'],
        addons: [{ name: 'Herb Focaccia Slices', pricePaise: 7000 }],
        variants: ['Individual Skillet'],
      },
      {
        id: 'item_el_grilled_platter',
        catId: 'cat_el_continental',
        cuisine: 'Continental',
        name: 'Herb-Crusted Grill & Charred Garden Platter',
        desc: 'Rosemary-thyme seared fillet with blistered baby carrots, whipped truffle mash & red wine jus.',
        price: 49900,
        img: '/src/assets/images/experience_continental_grill_1797605095682.jpg',
        veg: 0,
        popular: 0,
        chefSpecial: 1,
        prep: 22,
        allergens: ['Dairy'],
        ingredients: ['Herb-Marinated Breast', 'Truffle Potato Mash', 'Glazed Baby Carrots', 'Thyme Jus'],
        addons: [{ name: 'Sautéed Garlic Greens', pricePaise: 8500 }],
        variants: ['Single Platter'],
      },
      {
        id: 'item_el_tacos',
        catId: 'cat_el_mexican',
        cuisine: 'Mexican',
        name: 'Charred Corn Tacos & Avocado Crema',
        desc: 'Pressed heirloom corn tortillas filled with smoky chipotle glazed paneer or chicken, charred salsa & lime crema.',
        price: 32900,
        img: '/src/assets/images/dish_artisan_tacos_mexican_1797187276363.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 12,
        allergens: ['Dairy'],
        ingredients: ['Heirloom Corn Tortilla', 'Smoky Chipotle Glaze', 'Hass Avocado Crema', 'Pickled Red Onion', 'Charred Salsa'],
        addons: [{ name: 'Extra Guacamole & Chips', pricePaise: 9500 }],
        variants: ['3 Street Tacos', '6 Sharing Tacos'],
      },
      {
        id: 'item_el_nachos',
        catId: 'cat_el_mexican',
        cuisine: 'Mexican',
        name: 'Fire-Roasted Quesadilla & Loaded Nachos',
        desc: 'Crisp blue-corn totopos layered with aged cheddar queso, black beans, jalapeños & smoked tomato pico.',
        price: 34900,
        img: '/src/assets/images/dish_artisan_tacos_mexican_1797187276363.jpg',
        veg: 1,
        popular: 0,
        chefSpecial: 0,
        prep: 13,
        allergens: ['Dairy', 'Gluten'],
        ingredients: ['Blue-Corn Totopos', 'Aged Queso', 'Black Beans', 'Smoked Jalapeño', 'Sour Cream'],
        addons: [{ name: 'Chipotle Chicken Topping', pricePaise: 11000 }],
        variants: ['Regular Share', 'Grand Platter'],
      },
      {
        id: 'item_el_rasmalai',
        catId: 'cat_el_desserts',
        cuisine: 'Desserts',
        name: 'Pistachio Saffron Rasmalai',
        desc: 'Feather-light handmade chenna medallions poached in chilled Pampore saffron milk with toasted pistachio slivers.',
        price: 21900,
        img: '/src/assets/images/dish_saffron_rasmalai_plate_1796827592949.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 6,
        allergens: ['Dairy', 'Tree Nuts'],
        ingredients: ['Fresh Chenna', 'Pampore Saffron', 'Green Cardamom', 'Roasted Pistachio', 'Rose Petals'],
        addons: [{ name: 'Warm Almond Flakes', pricePaise: 3500 }],
        variants: ['2 Pieces', '4 Pieces Gift Box'],
      },
      {
        id: 'item_el_saffron_spritz',
        catId: 'cat_el_beverages',
        cuisine: 'Beverages',
        name: 'Amber Saffron Botanical Spritz',
        desc: 'House-steeped Kashmiri saffron cordial, Seville orange peel, rosemary mist & crisp sparkling tonic.',
        price: 22900,
        img: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 5,
        allergens: [],
        ingredients: ['Saffron Cordial', 'Seville Orange', 'Fresh Rosemary', 'Botanical Tonic'],
        addons: [],
        variants: ['Chilled Coupe'],
      },
      {
        id: 'item_el_tandoori_platter',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Grand Tandoori Kebab & Tikka Platter',
        desc: 'Sizzling charcoal-grilled Murgh Malai Tikka & Spiced Mutton Seekh Kebabs served with pickled shallots & mint chutney.',
        price: 59900,
        img: '/src/assets/images/indian_tandoori_platter_1797515552218.jpg',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 20,
        allergens: ['Dairy'],
        ingredients: ['Chicken Tikka', 'Mutton Seekh', 'Kashmiri Chilli', 'Charred Lime', 'Mint Coriander Chutney'],
        addons: [{ name: 'Extra Mint Chutney', pricePaise: 3000 }, { name: 'Roomali Roti (2 pcs)', pricePaise: 7000 }],
        variants: ['8 Pieces Platter', '12 Pieces Feast'],
      },
      {
        id: 'item_el_palak_paneer',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Lasooni Emerald Palak Paneer',
        desc: 'Velvety stone-pureed baby spinach simmered with golden seared malai paneer, roasted cumin & burnt garlic tadka.',
        price: 36900,
        img: '/src/assets/images/indian_palak_paneer_1797515552266.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 16,
        allergens: ['Dairy'],
        ingredients: ['Baby Spinach', 'Malai Paneer', 'Burnt Garlic Tadka', 'Roasted Cumin', 'Cultured Cream'],
        addons: [{ name: 'Butter Garlic Naan', pricePaise: 7500 }, { name: 'Laccha Paratha', pricePaise: 6500 }],
        variants: ['Classic Brass Bowl', 'Family Handi'],
      },
      {
        id: 'item_el_rogan_josh',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Kashmiri Saffron Mutton Rogan Josh',
        desc: 'Slow-braised tender lamb cuts in a crimson Kashmiri mirch, ratan jot, green cardamom & saffron reduction.',
        price: 52900,
        img: '/src/assets/images/indian_rogan_josh_1797515552762.jpg',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 22,
        allergens: [],
        ingredients: ['Slow-Braised Lamb', 'Kashmiri Saffron', 'Fennel & Dry Ginger', 'Black Cardamom', 'Ghee'],
        addons: [{ name: 'Steamed Jeera Basmati', pricePaise: 14000 }, { name: 'Sheermal Saffron Bread', pricePaise: 9500 }],
        variants: ['Classic Lagan', 'Royal Feast'],
      },
      {
        id: 'item_el_masala_dosa',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Ghee Roast Masala Dosa & Sambar',
        desc: 'Crisp fermented lentil-rice crepe brushed with A2 bilona ghee, stuffed with spiced potato masala, coconut chutney & drumstick sambar.',
        price: 28900,
        img: '/src/assets/images/indian_masala_dosa_1797515553016.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 12,
        allergens: ['Dairy', 'Mustard'],
        ingredients: ['Fermented Rice Batter', 'A2 Bilona Ghee', 'Curry Leaves', 'Spiced Potato Masala', 'Coconut Chutney'],
        addons: [{ name: 'Extra Filter Coffee Shot', pricePaise: 9500 }, { name: 'Extra Ghee Drizzle', pricePaise: 4500 }],
        variants: ['Classic Ghee Roast', 'Mysore Podi Roast'],
      },
      {
        id: 'item_el_kadai_paneer',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Sizzling Kadai Paneer & Pepper Skillet',
        desc: 'Charred cottage cheese & tricolor bell peppers tossed in freshly pounded coriander seeds, kasuri methi & smoky tomato masala.',
        price: 37900,
        img: '/src/assets/images/tikka_skillet_finish_1797182577728.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 0,
        prep: 16,
        allergens: ['Dairy'],
        ingredients: ['Cottage Cheese', 'Pounded Coriander', 'Charred Bell Peppers', 'Heirloom Tomato Gravy', 'Ginger Juliennes'],
        addons: [{ name: 'Tandoori Butter Roti (2 pcs)', pricePaise: 7000 }],
        variants: ['Cast-Iron Skillet'],
      },
      {
        id: 'item_el_subz_biryani',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Awadhi Subz Tarkari Dum Biryani',
        desc: 'Fragrant saffron basmati layered with spiced paneer, baby jackfruit, mint & fried shallots slow-cooked in a sealed earthen handi.',
        price: 37900,
        img: '/src/assets/images/biryani_handi_finish_1797182575847.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 0,
        prep: 20,
        allergens: ['Dairy', 'Tree Nuts'],
        ingredients: ['Aged Basmati', 'Kewra Water', 'Pampore Saffron', 'Fresh Mint', 'Crispy Birista'],
        addons: [{ name: 'Burhani Garlic Raita', pricePaise: 4500 }],
        variants: ['Classic Handi', 'Family Pot'],
      },
      {
        id: 'item_el_garlic_naan',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Chur-Chur Butter Garlic Naan & Laccha Basket',
        desc: 'Hand-stretched clay-tandoor leavened naans & flaky multi-layered laccha parathas brushed with roasted garlic & white butter.',
        price: 17900,
        img: '/src/assets/images/flatbread_stone_finish_1797182576621.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 0,
        prep: 10,
        allergens: ['Dairy', 'Gluten'],
        ingredients: ['Artisan Tandoor Dough', 'Roasted Garlic', 'Cultured Butter', 'Fresh Coriander', 'Kalonji'],
        addons: [{ name: 'Truffle Cheese Stuffing', pricePaise: 6500 }],
        variants: ['3-Piece Basket', '5-Piece Family Basket'],
      },
      {
        id: 'item_el_maharaja_thali',
        catId: 'cat_el_indian',
        cuisine: 'Indian',
        name: 'Royal Maharaja Heritage Thali',
        desc: 'Curated brass feast featuring Dal Makhani, Paneer Tikka Masala, Subz Biryani, Garlic Naan, raita, papad & saffron sweet.',
        price: 69900,
        img: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 22,
        allergens: ['Dairy', 'Gluten', 'Tree Nuts'],
        ingredients: ['Dal Makhani', 'Paneer Masala', 'Saffron Pulao', 'Tandoor Breads', 'Kesar Sweet'],
        addons: [{ name: 'Upgrade with Butter Chicken', pricePaise: 14900 }],
        variants: ['Grand Vegetarian Brass Thali', 'Royal Non-Veg Brass Thali'],
      },
      {
        id: 'item_el_gulab_jamun',
        catId: 'cat_el_desserts',
        cuisine: 'Desserts',
        name: 'Warm Saffron Gulab Jamun & Rabri',
        desc: 'Soft khoya dumplings steeped in rose-cardamom nectar, nestled over thick saffron malai rabri & green pistachios.',
        price: 22900,
        img: '/src/assets/images/indian_gulab_jamun_1797515553898.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 8,
        allergens: ['Dairy', 'Tree Nuts'],
        ingredients: ['Fresh Khoya', 'Saffron Malai Rabri', 'Green Cardamom', 'Roasted Pistachios', 'Rose Petals'],
        addons: [{ name: 'Vanilla Bean Gelato Scoop', pricePaise: 7500 }],
        variants: ['3 Pieces in Rabri'],
      },
      {
        id: 'item_el_mango_lassi',
        catId: 'cat_el_beverages',
        cuisine: 'Beverages',
        name: 'Alphonso Mango & Kesar Lassi',
        desc: 'Hand-churned farm yogurt blended with Ratnagiri Alphonso mango pulp, Kashmiri saffron strands & crushed pistachios.',
        price: 19900,
        img: '/src/assets/images/indian_mango_lassi_1797515552888.jpg',
        veg: 1,
        popular: 1,
        chefSpecial: 1,
        prep: 5,
        allergens: ['Dairy', 'Tree Nuts'],
        ingredients: ['Churned Dahi', 'Ratnagiri Alphonso Mango', 'Kashmiri Saffron', 'Cardamom', 'Pistachio Crumb'],
        addons: [],
        variants: ['Tall Artisan Glass'],
      },
      {
        id: 'seoul-dumplings',
        catId: 'cat_el_chinese',
        cuisine: 'Chinese',
        name: 'The Steamer (Dumplings · 12 Pieces)',
        desc: 'Hand-pleated pork & chive with chili soy.',
        price: 54000,
        img: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184537_8af92c4e-97aa-4845-a6ca-0ce8ff63b28f.png&w=1920&q=85',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 14,
        allergens: ['Gluten', 'Soy', 'Sesame'],
        ingredients: ['Hand-Pleated Dough', 'Minced Pork & Garlic Chives', 'Ginger Broth Gel', 'Toasted Sesame Chili Soy'],
        addons: [{ name: 'Extra Chili Crisp Oil', pricePaise: 4500 }],
        variants: ['Twelve Pieces'],
      },
      {
        id: 'seoul-bibimbap',
        catId: 'cat_el_chinese',
        cuisine: 'Chinese',
        name: 'The Stone Bowl',
        desc: 'Sizzling rice, bulgogi beef & smoky gochujang.',
        price: 69000,
        img: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184531_4c1d66bb-d81d-4b3f-a4df-5b0837613dc9.png&w=1920&q=85',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 16,
        allergens: ['Soy', 'Sesame', 'Egg'],
        ingredients: ['Toasted Stone-Pot Rice', 'Marinated Bulgogi Beef', 'Smoky Gochujang', 'Seasoned Namul', 'Farm Egg Yolk'],
        addons: [{ name: 'Extra Smoky Gochujang', pricePaise: 4000 }],
        variants: ['Single Stone Bowl', 'Chef Feast Portion'],
      },
      {
        id: 'seoul-chicken',
        catId: 'cat_el_chinese',
        cuisine: 'Chinese',
        name: 'The Crunch Bucket',
        desc: 'Double-fried crispy glaze tossed over skillet flames.',
        price: 79000,
        img: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184544_ef140212-c090-4256-a78a-b814a7214469.png&w=1920&q=85',
        veg: 0,
        popular: 1,
        chefSpecial: 1,
        prep: 18,
        allergens: ['Gluten', 'Soy', 'Sesame'],
        ingredients: ['Double-Dredged Boneless Thighs (8 Pieces)', 'Aged Soy Garlic Reduction', 'Gochujang Yangnyeom Glaze', 'Toasted Sesame'],
        addons: [{ name: 'Extra Yangnyeom Dip', pricePaise: 5000 }],
        variants: ['Soy garlic', 'Yangnyeom', 'Honey butter'],
      },
    ];

    const insertDish = db.prepare(`
      INSERT OR IGNORE INTO menu_items (
        id, restaurant_id, category_id, name, description, price_paise, image_url,
        is_veg, food_type, is_available, is_popular, is_chef_special, prep_minutes,
        cuisine_group, allergens_json, ingredients_json, addons_json, variants_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const d of newDishes) {
      insertDish.run(
        d.id,
        restId,
        d.catId,
        d.name,
        d.desc,
        d.price,
        d.img,
        d.veg,
        d.veg ? 'VEG' : 'NON_VEG',
        d.popular,
        d.chefSpecial,
        d.prep,
        d.cuisine,
        JSON.stringify(d.allergens),
        JSON.stringify(d.ingredients),
        JSON.stringify(d.addons),
        JSON.stringify(d.variants)
      );
    }

    // Seed Coupons for ÉLÉGANCE
    db.prepare(`
      INSERT OR IGNORE INTO coupons (id, restaurant_id, code, discount_type, discount_value, min_order_paise, max_discount_paise, is_active)
      VALUES (?, ?, ?, 'PERCENT', 15, 69900, 30000, 1)
    `).run('cpn_el_welcome', restId, 'ELEGANCE15');
    db.prepare(`
      INSERT OR IGNORE INTO coupons (id, restaurant_id, code, discount_type, discount_value, min_order_paise, max_discount_paise, is_active)
      VALUES (?, ?, ?, 'FLAT_PAISE', 15000, 120000, 15000, 1)
    `).run('cpn_el_feast', restId, 'FEAST150');

    // Seed curated reviews cleanly
    const seedReviews = [
      {
        id: 'rev_el_1',
        name: 'Ananya Deshmukh',
        dish: 'Royal Saffron Dum Biryani',
        rating: 5,
        food: 5,
        service: 5,
        comment: 'The candlelight dining room, crisp Saffron Dum Biryani crust, and warm attentive service made our anniversary unforgettable.',
      },
      {
        id: 'rev_el_2',
        name: 'Kabir Sethi',
        dish: 'Neapolitan Margherita Pizza',
        rating: 5,
        food: 5,
        service: 5,
        comment: 'Incredible fusion of smoky Indian tandoor classics and blistered wood-fired Neapolitan pizzas. Best dinner spot in BKC.',
      },
      {
        id: 'rev_el_3',
        name: 'Meera & Devansh Kapoor',
        dish: 'Charred Corn Tacos & Avocado Crema',
        rating: 5,
        food: 5,
        service: 4,
        comment: 'From the Amber Saffron Spritz to the warm Chocolate Fondant, every single course arrived hot and impeccably plated.',
      },
      {
        id: 'rev_el_4',
        name: 'Rohan Kulkarni',
        dish: '18-Hour Ember Dal Makhani',
        rating: 5,
        food: 5,
        service: 5,
        comment: 'That slow-simmered Dal Makhani and flaky garlic naan brought everyone at our table to silence. Pure culinary craft.',
      },
    ];
    const insertRev = db.prepare(`
      INSERT OR IGNORE INTO reviews (id, restaurant_id, reviewer_name, dish_name, rating, food_rating, service_rating, comment, is_featured, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'PUBLISHED')
    `);
    for (const r of seedReviews) {
      insertRev.run(r.id, restId, r.name, r.dish, r.rating, r.food, r.service, r.comment);
    }

    const gallerySeeds = [
      {
        id: 'gal_1',
        category: 'Restaurant Interior',
        title: 'Candlelight Evening Dining Hall',
        caption: 'Warm brass candlelight, sculpted stone arches, and an open hearth kitchen pass.',
        img: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
        sort: 1,
      },
      {
        id: 'gal_2',
        category: 'Food',
        title: 'Royal Saffron Dum Biryani',
        caption: 'Sealed pastry earthen pot opened tableside with mint & roasted garlic raita.',
        img: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
        sort: 2,
      },
      {
        id: 'gal_3',
        category: 'Food',
        title: 'Neapolitan Sourdough Margherita',
        caption: '72-hour fermented blistered crust with sweet basil and buffalo mozzarella.',
        img: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
        sort: 3,
      },
      {
        id: 'gal_4',
        category: 'Kitchen',
        title: 'Wok-Fired Hakka & Manchurian',
        caption: 'High-flame heirloom wok tossed crisp with charred scallions and garlic soy.',
        img: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg',
        sort: 4,
      },
      {
        id: 'gal_5',
        category: 'Food',
        title: 'Charred Corn Tacos & Crema',
        caption: 'Fresh pressed corn tortillas layered with chipotle glaze and hass avocado.',
        img: '/src/assets/images/dish_artisan_tacos_mexican_1797187276363.jpg',
        sort: 5,
      },
      {
        id: 'gal_6',
        category: 'Special Moments',
        title: 'Sunlit Hospitality Spread',
        caption: 'Brass thalis, hand-simmered gravies, and welcoming afternoon tastings.',
        img: '/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg',
        sort: 6,
      },
      {
        id: 'gal_7',
        category: 'Events',
        title: 'Signature Grand Banquet',
        caption: 'Private chef’s table tastings curated for anniversaries & executive gatherings.',
        img: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
        sort: 7,
      },
      {
        id: 'gal_8',
        category: 'Food',
        title: 'Amber Saffron Botanical Spritz',
        caption: 'Signature house-steeped Kashmiri saffron cordial & Seville citrus.',
        img: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg',
        sort: 8,
      },
      {
        id: 'gal_9',
        category: 'Restaurant Interior',
        title: 'Rosewood Private Dining Salon',
        caption: 'Sound-insulated carved rosewood suite hosting up to 24 guests by reservation.',
        img: '/src/assets/images/auth_private_salon_1797519719742.jpg',
        sort: 9,
      },
      {
        id: 'gal_10',
        category: 'Restaurant Interior',
        title: 'Rooftop Jasmine Terrace',
        caption: 'Open-sky BKC evening seating illuminated by hammered brass lanterns.',
        img: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
        sort: 10,
      },
      {
        id: 'gal_11',
        category: 'Kitchen',
        title: 'Charcoal Clay Tandoor Craft',
        caption: 'Live white-hot sheesham embers searing hand-stretched naan and spiced skewers.',
        img: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
        sort: 11,
      },
      {
        id: 'gal_12',
        category: 'Kitchen',
        title: 'Stone-Ground Spice Mill',
        caption: 'Daily 6:00 AM dry-roasting of Tellicherry pepper, green cardamom, and Kashmiri saffron.',
        img: '/src/assets/images/hero_spice_stone_grind_1796827591276.jpg',
        sort: 12,
      },
      {
        id: 'gal_13',
        category: 'Food',
        title: 'Pan-Seared Salmon & Mushroom Risotto',
        caption: 'Crisp herb-crusted salmon over carnaroli rice steeped in wild truffle jus.',
        img: '/src/assets/images/experience_continental_grill_1797605095682.jpg',
        sort: 13,
      },
      {
        id: 'gal_14',
        category: 'Events',
        title: 'Evening Salon Candlelight Gala',
        caption: 'Bespoke five-course tasting evenings paired with calligraphed keepsake menus.',
        img: '/src/assets/images/experience_evening_salon_hero_1797605095878.jpg',
        sort: 14,
      },
      {
        id: 'gal_15',
        category: 'Special Moments',
        title: 'Botanical Elixir & Sommelier Pour',
        caption: 'Tableside zero-proof infusion rituals crafted by our apothecary bar stewards.',
        img: '/src/assets/images/auth_sommelier_pour_1797519722856.jpg',
        sort: 15,
      },
      {
        id: 'gal_16',
        category: 'Kitchen',
        title: 'Wood-Fired Stone Hearth Pull',
        caption: 'Long-fermented flatbreads blistered to order over seasoned oak embers.',
        img: '/src/assets/images/flatbread_stone_finish_1797182576621.jpg',
        sort: 16,
      },
      {
        id: 'gal_17',
        category: 'Restaurant Interior',
        title: 'Candlelit Brass Table for Two',
        caption: 'Intimate corner alcoves dressed in warm linen and hand-hammered copperware.',
        img: '/src/assets/images/auth_candlelit_table_1797519718293.jpg',
        sort: 17,
      },
      {
        id: 'gal_18',
        category: 'Food',
        title: 'Belgian Dark Chocolate Fondant',
        caption: '70% single-origin molten centre served warm beside Madagascar vanilla bean gelato.',
        img: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
        sort: 18,
      },
    ];
    const insertGal = db.prepare(`
      INSERT OR IGNORE INTO elegance_gallery (id, restaurant_id, category, title, caption, image_url, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const g of gallerySeeds) {
      insertGal.run(g.id, restId, g.category, g.title, g.caption, g.img, g.sort);
    }

    // Seed verified hospitality suppliers & enrich ingredient metadata if empty
    const supplierSeeds = [
      {
        id: 'sup_el_1',
        name: 'Sahyadri Artisanal Dairy & Paneer Co.',
        contact: 'Rajeshwari Kulkarni',
        phone: '+91 98201 44510',
        email: 'orders@sahyadridairy.in',
        address: 'Vashi Agro Terminal, Navi Mumbai 400703',
        categories: ['Dairy', 'Artisanal Cheese', 'Butter'],
      },
      {
        id: 'sup_el_2',
        name: 'Pampore Saffron & Spice Guild',
        contact: 'Tariq Ahmad',
        phone: '+91 98192 77820',
        email: 'supply@pamporespice.in',
        address: 'Crawford Market Spice Wing, Mumbai 400001',
        categories: ['Spices', 'Dry Goods', 'Grains'],
      },
      {
        id: 'sup_el_3',
        name: 'Bombay Fine Bakery & Imports',
        contact: 'Elena D’Souza',
        phone: '+91 98209 33108',
        email: 'b2b@bombayimports.in',
        address: 'Lower Parel Industrial Estate, Mumbai 400013',
        categories: ['Bakery', 'Italian Imports', 'Chocolate'],
      },
    ];
    const insertSup = db.prepare(`
      INSERT OR IGNORE INTO suppliers (id, restaurant_id, name, contact_name, phone, email, address, categories_json, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `);
    for (const s of supplierSeeds) {
      insertSup.run(s.id, restId, s.name, s.contact, s.phone, s.email, s.address, JSON.stringify(s.categories));
    }

    db.prepare(
      `UPDATE ingredients
       SET category = CASE
             WHEN id IN ('ing_rb_1','ing_rb_2','ing_rb_4') THEN 'Dairy & Cheese'
             WHEN id = 'ing_rb_3' THEN 'Bakery'
             ELSE 'Pastry & Pantry'
           END,
           supplier_id = COALESCE(supplier_id, CASE WHEN id IN ('ing_rb_1','ing_rb_2','ing_rb_4') THEN 'sup_el_1' ELSE 'sup_el_3' END),
           supplier_name = COALESCE(supplier_name, CASE WHEN id IN ('ing_rb_1','ing_rb_2','ing_rb_4') THEN 'Sahyadri Artisanal Dairy & Paneer Co.' ELSE 'Bombay Fine Bakery & Imports' END),
           storage_location = COALESCE(storage_location, CASE WHEN id IN ('ing_rb_1','ing_rb_2','ing_rb_4') THEN 'Walk-in Chiller A' ELSE 'Dry Pantry B' END),
           expiry_date = COALESCE(expiry_date, CASE WHEN id = 'ing_rb_2' THEN date('now', '+4 days') WHEN id = 'ing_rb_4' THEN date('now', '+12 days') ELSE date('now', '+18 days') END)
       WHERE restaurant_id = ?`
    ).run(restId);

    // Ensure the requested Admin portal account exists on fresh environments without overriding Owner changes
    const existingAdmin = db
      .prepare(`SELECT id FROM users WHERE email = 'kumark04906@gmail.com'`)
      .get() as { id: string } | undefined;
    if (!existingAdmin) {
      const adminId = 'usr_el_admin_primary';
      db.prepare(
        `INSERT OR IGNORE INTO users (
          id, clerk_user_id, email, full_name, password_hash, role, permissions_json,
          status, is_active, email_verified, profile_completed
        ) VALUES (?, ?, ?, ?, ?, 'ADMIN', ?, 'ACTIVE', 1, 1, 1)`
      ).run(
        adminId,
        'user_el_admin_krishna',
        'kumark04906@gmail.com',
        'Krishna Admin',
        hashPassword('krishna@123'),
        JSON.stringify([
          'manage_orders',
          'manage_menu',
          'manage_categories',
          'manage_reservations',
          'manage_customers',
          'manage_coupons',
          'manage_reviews',
          'manage_gallery',
          'manage_website',
          'view_reports',
          'delete_food',
          'view_revenue',
        ])
      );
      db.prepare(
        `INSERT OR IGNORE INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
         VALUES ('mem_el_admin_primary', ?, ?, 'ADMIN', '["branch_rb_main"]', 'ACTIVE')`
      ).run(restId, adminId);
    }
    db.prepare(
      `UPDATE restaurants
       SET logo_url = '/assets/aistudio/image_a56571b2.png'
       WHERE id = ? AND (logo_url IS NULL OR logo_url = '' OR logo_url = '/assets/aistudio/image_d095b80e.png')`
    ).run(restId);
  });

  tx();
}
