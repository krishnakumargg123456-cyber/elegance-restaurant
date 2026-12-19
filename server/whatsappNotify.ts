import crypto from 'node:crypto';
import type { Request } from 'express';
import { db } from './db.ts';
import { decryptSecret, encryptSecret } from './security.ts';
import { emitRealtimeEvent } from './socket.ts';

const DEFAULT_RESTAURANT_ID = 'rest_royal_bites';
const DEFAULT_OWNER_WHATSAPP = '+919693533817';

export type WhatsAppProvider = 'CALLMEBOT' | 'TEXTMEBOT' | 'TELEGRAM' | 'WEBHOOK' | 'META_CLOUD';

export interface WhatsAppAlertStatus {
  isEnabled: boolean;
  provider: WhatsAppProvider;
  ownerPhone: string;
  notifyOnSignup: boolean;
  notifyOnLogin: boolean;
  notifyOnOrder: boolean;
  hasCallMeBotKey: boolean;
  hasWebhookUrl: boolean;
  hasMetaToken: boolean;
  hasTelegramToken: boolean;
  metaPhoneId: string;
  telegramChatId: string;
  externalDeliveryReady: boolean;
  source: 'DATABASE' | 'ENV' | 'UNCONFIGURED';
}

interface WhatsAppAlertRow {
  restaurant_id: string;
  is_enabled: number;
  provider: string;
  owner_phone: string;
  callmebot_apikey_enc: string | null;
  webhook_url_enc: string | null;
  meta_token_enc: string | null;
  meta_phone_id: string | null;
  telegram_chat_id?: string | null;
  notify_on_signup: number;
  notify_on_login: number;
  notify_on_order: number;
}

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

const SUPPORTED_PROVIDERS: WhatsAppProvider[] = ['CALLMEBOT', 'TEXTMEBOT', 'TELEGRAM', 'WEBHOOK', 'META_CLOUD'];

export function getWhatsAppAlertStatus(restaurantId = DEFAULT_RESTAURANT_ID): WhatsAppAlertStatus {
  let row: WhatsAppAlertRow | undefined;
  try {
    row = db
      .prepare(`SELECT * FROM whatsapp_alert_config WHERE restaurant_id = ?`)
      .get(restaurantId) as WhatsAppAlertRow | undefined;
  } catch {
    row = undefined;
  }

  const dbCallMeBot = row?.callmebot_apikey_enc ? decryptSecret(row.callmebot_apikey_enc).trim() : '';
  const dbWebhook = row?.webhook_url_enc ? decryptSecret(row.webhook_url_enc).trim() : '';
  const dbMetaToken = row?.meta_token_enc ? decryptSecret(row.meta_token_enc).trim() : '';

  const envCallMeBot = String(process.env.CALLMEBOT_APIKEY || '').trim();
  const envTextMeBot = String(process.env.TEXTMEBOT_APIKEY || '').trim();
  const envTelegramToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const envTelegramChatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  const envWebhook = String(process.env.WHATSAPP_WEBHOOK_URL || '').trim();
  const envMetaToken = String(process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const envMetaPhoneId = String(process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || '').trim();
  const envPhone = String(process.env.WHATSAPP_ALERT_PHONE || '').trim();

  const provider: WhatsAppProvider =
    row?.provider && SUPPORTED_PROVIDERS.includes(row.provider as WhatsAppProvider)
      ? (row.provider as WhatsAppProvider)
      : envTelegramToken
        ? 'TELEGRAM'
        : envTextMeBot
          ? 'TEXTMEBOT'
          : envWebhook
            ? 'WEBHOOK'
            : envMetaToken
              ? 'META_CLOUD'
              : 'CALLMEBOT';

  const hasCallMeBotKey = Boolean(dbCallMeBot || envCallMeBot || envTextMeBot);
  const hasWebhookUrl = Boolean(dbWebhook || envWebhook);
  const hasMetaToken = Boolean(dbMetaToken || envMetaToken);
  const hasTelegramToken = Boolean(dbCallMeBot || envTelegramToken);
  const metaPhoneId = String(row?.meta_phone_id || envMetaPhoneId || '').trim();
  const telegramChatId = String(row?.telegram_chat_id || envTelegramChatId || '').trim();

  const externalDeliveryReady =
    (provider === 'CALLMEBOT' && Boolean(dbCallMeBot || envCallMeBot)) ||
    (provider === 'TEXTMEBOT' && Boolean(dbCallMeBot || envTextMeBot)) ||
    (provider === 'TELEGRAM' && Boolean(dbCallMeBot || envTelegramToken) && Boolean(telegramChatId)) ||
    (provider === 'WEBHOOK' && hasWebhookUrl) ||
    (provider === 'META_CLOUD' && hasMetaToken && Boolean(metaPhoneId));

  const hasDbCreds = Boolean(dbCallMeBot || dbWebhook || dbMetaToken);
  const hasEnvCreds = Boolean(envCallMeBot || envTextMeBot || envTelegramToken || envWebhook || envMetaToken);

  return {
    isEnabled: row ? Boolean(row.is_enabled) : true,
    provider,
    ownerPhone: row?.owner_phone || envPhone || DEFAULT_OWNER_WHATSAPP,
    notifyOnSignup: row ? Boolean(row.notify_on_signup) : true,
    notifyOnLogin: row ? Boolean(row.notify_on_login) : true,
    notifyOnOrder: row ? Boolean(row.notify_on_order) : true,
    hasCallMeBotKey,
    hasWebhookUrl,
    hasMetaToken,
    hasTelegramToken,
    metaPhoneId,
    telegramChatId,
    externalDeliveryReady,
    source: hasDbCreds ? 'DATABASE' : hasEnvCreds ? 'ENV' : 'UNCONFIGURED',
  };
}

export function saveWhatsAppAlertConfig(
  input: {
    isEnabled?: boolean;
    provider?: WhatsAppProvider;
    ownerPhone?: string;
    callmebotApiKey?: string;
    telegramBotToken?: string;
    telegramChatId?: string;
    webhookUrl?: string;
    metaToken?: string;
    metaPhoneId?: string;
    notifyOnSignup?: boolean;
    notifyOnLogin?: boolean;
    notifyOnOrder?: boolean;
  },
  restaurantId = DEFAULT_RESTAURANT_ID
): WhatsAppAlertStatus {
  const existing = db
    .prepare(`SELECT * FROM whatsapp_alert_config WHERE restaurant_id = ?`)
    .get(restaurantId) as WhatsAppAlertRow | undefined;

  const nextProvider =
    input.provider ||
    (existing?.provider as WhatsAppProvider | undefined) ||
    'CALLMEBOT';
  const nextPhone = (input.ownerPhone || existing?.owner_phone || DEFAULT_OWNER_WHATSAPP).trim();

  const rawSharedSecret = input.telegramBotToken?.trim() || input.callmebotApiKey?.trim() || '';
  const nextCallMeBotEnc = rawSharedSecret
    ? encryptSecret(rawSharedSecret)
    : existing?.callmebot_apikey_enc || null;

  const nextWebhookEnc =
    input.webhookUrl && input.webhookUrl.trim()
      ? encryptSecret(input.webhookUrl.trim())
      : existing?.webhook_url_enc || null;
  const nextMetaTokenEnc =
    input.metaToken && input.metaToken.trim()
      ? encryptSecret(input.metaToken.trim())
      : existing?.meta_token_enc || null;
  const nextMetaPhoneId =
    input.metaPhoneId !== undefined
      ? input.metaPhoneId.trim() || null
      : existing?.meta_phone_id || null;
  const nextTelegramChatId =
    input.telegramChatId !== undefined
      ? input.telegramChatId.trim() || null
      : existing?.telegram_chat_id || null;

  db.prepare(
    `INSERT INTO whatsapp_alert_config (
      restaurant_id, is_enabled, provider, owner_phone,
      callmebot_apikey_enc, webhook_url_enc, meta_token_enc, meta_phone_id, telegram_chat_id,
      notify_on_signup, notify_on_login, notify_on_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(restaurant_id) DO UPDATE SET
      is_enabled = excluded.is_enabled,
      provider = excluded.provider,
      owner_phone = excluded.owner_phone,
      callmebot_apikey_enc = excluded.callmebot_apikey_enc,
      webhook_url_enc = excluded.webhook_url_enc,
      meta_token_enc = excluded.meta_token_enc,
      meta_phone_id = excluded.meta_phone_id,
      telegram_chat_id = excluded.telegram_chat_id,
      notify_on_signup = excluded.notify_on_signup,
      notify_on_login = excluded.notify_on_login,
      notify_on_order = excluded.notify_on_order,
      updated_at = datetime('now')`
  ).run(
    restaurantId,
    input.isEnabled !== undefined ? (input.isEnabled ? 1 : 0) : existing ? existing.is_enabled : 1,
    nextProvider,
    nextPhone,
    nextCallMeBotEnc,
    nextWebhookEnc,
    nextMetaTokenEnc,
    nextMetaPhoneId,
    nextTelegramChatId,
    input.notifyOnSignup !== undefined ? (input.notifyOnSignup ? 1 : 0) : existing ? existing.notify_on_signup : 1,
    input.notifyOnLogin !== undefined ? (input.notifyOnLogin ? 1 : 0) : existing ? existing.notify_on_login : 1,
    input.notifyOnOrder !== undefined ? (input.notifyOnOrder ? 1 : 0) : existing ? existing.notify_on_order : 1
  );

  return getWhatsAppAlertStatus(restaurantId);
}

export async function dispatchWhatsAppAlert(params: {
  title: string;
  message: string;
  kind: 'SIGNUP' | 'LOGIN' | 'ORDER' | 'TEST';
  referenceId?: string | null;
  metadata?: Record<string, unknown>;
  restaurantId?: string;
}): Promise<{ delivered: boolean; channel: string; error?: string }> {
  const restaurantId = params.restaurantId || DEFAULT_RESTAURANT_ID;
  const status = getWhatsAppAlertStatus(restaurantId);

  try {
    const notifId = `notif_${crypto.randomBytes(6).toString('hex')}`;
    const notifCategory = params.kind === 'ORDER' ? 'ORDER' : 'SYSTEM';
    db.prepare(
      `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
       VALUES (?, ?, ?, ?, ?, ?, 'INFO')`
    ).run(
      notifId,
      restaurantId,
      notifCategory,
      params.title.slice(0, 140),
      params.message.slice(0, 500),
      params.referenceId || null
    );
    emitRealtimeEvent(restaurantId, `rest:${restaurantId}:all`, 'notification.created', {
      id: notifId,
      category: notifCategory,
      title: params.title,
    });
  } catch {
    // non-fatal notification log
  }

  if (!status.isEnabled && params.kind !== 'TEST') {
    return { delivered: false, channel: 'DISABLED' };
  }
  if (params.kind === 'SIGNUP' && !status.notifyOnSignup) {
    return { delivered: false, channel: 'MUTED_SIGNUP' };
  }
  if (params.kind === 'LOGIN' && !status.notifyOnLogin) {
    return { delivered: false, channel: 'MUTED_LOGIN' };
  }
  if (params.kind === 'ORDER' && !status.notifyOnOrder) {
    return { delivered: false, channel: 'MUTED_ORDER' };
  }

  let row: WhatsAppAlertRow | undefined;
  try {
    row = db
      .prepare(`SELECT * FROM whatsapp_alert_config WHERE restaurant_id = ?`)
      .get(restaurantId) as WhatsAppAlertRow | undefined;
  } catch {
    row = undefined;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    if (status.provider === 'TELEGRAM') {
      const botToken =
        (row?.callmebot_apikey_enc ? decryptSecret(row.callmebot_apikey_enc).trim() : '') ||
        String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const chatId = status.telegramChatId;
      if (!botToken || !chatId) {
        return {
          delivered: false,
          channel: 'TELEGRAM_UNCONFIGURED',
          error: 'Telegram Bot Token & Chat ID are required.',
        };
      }
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: params.message,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { delivered: false, channel: 'TELEGRAM', error: `Telegram HTTP ${resp.status}` };
      }
      return { delivered: true, channel: 'TELEGRAM' };
    }

    if (status.provider === 'TEXTMEBOT') {
      const apiKey =
        (row?.callmebot_apikey_enc ? decryptSecret(row.callmebot_apikey_enc).trim() : '') ||
        String(process.env.TEXTMEBOT_APIKEY || '').trim();
      if (!apiKey) {
        return {
          delivered: false,
          channel: 'TEXTMEBOT_UNCONFIGURED',
          error: 'TextMeBot API Key is not configured yet.',
        };
      }
      const phoneDigits = `+${normalizeWhatsAppDigits(status.ownerPhone)}`;
      const url = `https://api.textmebot.com/send.php?recipient=${encodeURIComponent(phoneDigits)}&apikey=${encodeURIComponent(apiKey)}&text=${encodeURIComponent(params.message)}`;
      const resp = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!resp.ok) {
        return { delivered: false, channel: 'TEXTMEBOT', error: `TextMeBot HTTP ${resp.status}` };
      }
      return { delivered: true, channel: 'TEXTMEBOT' };
    }

    if (status.provider === 'CALLMEBOT') {
      const apiKey =
        (row?.callmebot_apikey_enc ? decryptSecret(row.callmebot_apikey_enc).trim() : '') ||
        String(process.env.CALLMEBOT_APIKEY || '').trim();
      if (!apiKey) {
        return {
          delivered: false,
          channel: 'CALLMEBOT_UNCONFIGURED',
          error: 'CallMeBot API Key is not configured yet.',
        };
      }
      const phoneDigits = normalizeWhatsAppDigits(status.ownerPhone);
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phoneDigits)}&text=${encodeURIComponent(params.message)}&apikey=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!resp.ok) {
        return { delivered: false, channel: 'CALLMEBOT', error: `CallMeBot HTTP ${resp.status}` };
      }
      return { delivered: true, channel: 'CALLMEBOT' };
    }

    if (status.provider === 'WEBHOOK') {
      const webhookUrl =
        (row?.webhook_url_enc ? decryptSecret(row.webhook_url_enc).trim() : '') ||
        String(process.env.WHATSAPP_WEBHOOK_URL || '').trim();
      if (!webhookUrl) {
        return {
          delivered: false,
          channel: 'WEBHOOK_UNCONFIGURED',
          error: 'Webhook URL is not configured yet.',
        };
      }
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurant: 'ÉLÉGANCE RESTAURANT',
          kind: params.kind,
          title: params.title,
          message: params.message,
          ownerPhone: status.ownerPhone,
          metadata: params.metadata || {},
          timestamp: new Date().toISOString(),
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { delivered: false, channel: 'WEBHOOK', error: `Webhook HTTP ${resp.status}` };
      }
      return { delivered: true, channel: 'WEBHOOK' };
    }

    if (status.provider === 'META_CLOUD') {
      const token =
        (row?.meta_token_enc ? decryptSecret(row.meta_token_enc).trim() : '') ||
        String(process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
      const phoneId = status.metaPhoneId;
      if (!token || !phoneId) {
        return {
          delivered: false,
          channel: 'META_CLOUD_UNCONFIGURED',
          error: 'Meta WhatsApp Cloud API token and Phone Number ID are required.',
        };
      }
      const toDigits = normalizeWhatsAppDigits(status.ownerPhone);
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'text',
          text: { body: params.message },
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { delivered: false, channel: 'META_CLOUD', error: `Meta Graph HTTP ${resp.status}` };
      }
      return { delivered: true, channel: 'META_CLOUD' };
    }

    return { delivered: false, channel: 'UNCONFIGURED' };
  } catch (err) {
    return {
      delivered: false,
      channel: status.provider,
      error: err instanceof Error ? err.message : 'Alert dispatch failed',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function notifyOwnerAuthActivity(params: {
  event: 'SIGNUP' | 'LOGIN';
  method: string;
  userId: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  req?: Request;
}): void {
  const istTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const ip = params.req
    ? String(params.req.ip || params.req.socket?.remoteAddress || 'unknown').slice(0, 48)
    : 'web';
  const heading =
    params.event === 'SIGNUP'
      ? `New Account Created (${params.method})`
      : `User Logged In (${params.method})`;
  const message = [
    `*ÉLÉGANCE RESTAURANT · ${params.event === 'SIGNUP' ? 'New Account' : 'Member Login'}*`,
    `Method: ${params.method}`,
    `Name: ${params.fullName}`,
    params.email ? `Email: ${params.email}` : null,
    params.phone ? `Phone: ${params.phone}` : null,
    `Time (IST): ${istTime}`,
    `IP: ${ip}`,
  ]
    .filter(Boolean)
    .join('\n');

  void dispatchWhatsAppAlert({
    kind: params.event,
    title: `${heading} · ${params.fullName}`,
    message,
    referenceId: params.userId,
    metadata: {
      method: params.method,
      fullName: params.fullName,
      email: params.email || null,
      phone: params.phone || null,
      ip,
    },
  });
}
