import { useEffect, useState } from 'react';
import { BellRing, Check, CreditCard, LogOut, MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { UserProfile } from '../../types/sanju';
import { GalleryPanel, WebsiteContentPanel } from '../dashboards/EleganceManagementPanels';
import type { AdminNotificationRow } from './AdminPortalLayout';

/* ============================================================================
 * 1. NOTIFICATIONS & GUEST BROADCAST VIEW
 * ============================================================================ */
export function AdminNotificationsView({
  notifications,
  onRefresh,
  onMarkRead,
  onNotify,
}: {
  notifications: AdminNotificationRow[];
  onRefresh: () => void;
  onMarkRead: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<'OFFER' | 'ORDER' | 'RESERVATION' | 'GENERAL'>('OFFER');
  const [sending, setSending] = useState(false);

  async function sendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiRequest<{ sentCount: number }>('/api/elegance/admin/notify-customer', {
        method: 'POST',
        body: {
          broadcastAllCustomers: true,
          title,
          message,
          category,
        },
      });
      setTitle('');
      setMessage('');
      onNotify('success', `Notification dispatched to ${res.sentCount} guest account(s).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to broadcast.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">
          Notifications &amp; Guest Alerts
        </h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Operational dining alerts and registered guest broadcast announcements
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-luxury text-xl text-[#111111]">Operational Alerts Feed</h2>
            <button
              type="button"
              onClick={onRefresh}
              className="text-xs font-medium text-[#9C7632] hover:text-[#111111] cursor-pointer"
            >
              Refresh
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#74785A] py-4">No active operational alerts.</p>
          ) : (
            <div className="divide-y divide-[#E7E0D3]/65 text-xs">
              {notifications.map((n) => (
                <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#111111]">{n.title}</p>
                    <p className="text-[#74785A] mt-0.5">{n.message}</p>
                    <span className="text-[10px] text-[#74785A]/80 block mt-1">
                      {n.category || 'GENERAL'} · {String(n.created_at || '').slice(0, 16)}
                    </span>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#C6A15B]/40 px-2.5 py-1 text-[11px] text-[#9C7632] cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      <span>Mark Read</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={sendBroadcast}
          className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 h-fit"
        >
          <div>
            <h2 className="font-luxury text-xl text-[#111111]">Send Guest Notification</h2>
            <p className="text-xs text-[#74785A] mt-1">
              Deliver seasonal tasting menu invitations or offers to registered diner accounts.
            </p>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Category</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as 'OFFER' | 'ORDER' | 'RESERVATION' | 'GENERAL')
              }
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
            >
              <option value="OFFER">Special Offer / Seasonal Menu</option>
              <option value="RESERVATION">Reservation &amp; Dining Update</option>
              <option value="ORDER">Order Service Update</option>
              <option value="GENERAL">General Announcement</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Headline</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Weekend Chef's Tasting Menu Now Open"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Message</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enjoy complimentary saffron welcome elixir on table bookings..."
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
          >
            <Send className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>{sending ? 'Dispatching...' : 'Broadcast to Guest Accounts'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. WEBSITE CONTENT & GALLERY VIEW
 * ============================================================================ */
export function AdminWebsiteView({
  canEditWebsite,
  canEditGallery,
  onNotify,
}: {
  canEditWebsite: boolean;
  canEditGallery: boolean;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<'copy' | 'gallery'>(canEditWebsite ? 'copy' : 'gallery');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">
            Website Copy &amp; Photo Gallery
          </h1>
          <p className="text-xs text-[#74785A] mt-0.5">
            Manage public storefront copy, dining hours, SEO tags, and photography showcase
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[#E7E0D3] bg-white p-1 self-start">
          {canEditWebsite && (
            <button
              type="button"
              onClick={() => setSubTab('copy')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                subTab === 'copy' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A]'
              }`}
            >
              Website Content
            </button>
          )}
          {canEditGallery && (
            <button
              type="button"
              onClick={() => setSubTab('gallery')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                subTab === 'gallery' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A]'
              }`}
            >
              Photo Gallery
            </button>
          )}
        </div>
      </div>

      {subTab === 'copy' && canEditWebsite && <WebsiteContentPanel onNotify={onNotify} />}
      {subTab === 'gallery' && canEditGallery && <GalleryPanel onNotify={onNotify} />}
    </div>
  );
}

/* ============================================================================
 * 3. GOVERNANCE SETTINGS & ADMIN PROFILE VIEWS
 * ============================================================================ */
export function AdminSettingsView({
  settingsReadOnly,
  canEditWebsite,
  onOpenWebsite,
  onRevokeOthers,
  onNavigate,
}: {
  settingsReadOnly: Record<string, unknown> | null;
  canEditWebsite: boolean;
  onOpenWebsite: () => void;
  onRevokeOthers: () => void;
  onNavigate: (path: string) => void;
}) {
  const [gwInfo, setGwInfo] = useState<{
    liveConfigured: boolean;
    mode: string;
    source: string;
    keyId: string;
    hasSecret: boolean;
    hasWebhookSecret: boolean;
    isSandbox: boolean;
  } | null>(null);
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [rzpWebhookSecret, setRzpWebhookSecret] = useState('');
  const [savingGw, setSavingGw] = useState(false);
  const [gwMsg, setGwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [waProvider, setWaProvider] = useState<
    'CALLMEBOT' | 'TEXTMEBOT' | 'TELEGRAM' | 'WEBHOOK' | 'META_CLOUD'
  >('TELEGRAM');
  const [waPhone, setWaPhone] = useState('+919693533817');
  const [waEnabled, setWaEnabled] = useState(true);
  const [waNotifySignup, setWaNotifySignup] = useState(true);
  const [waNotifyLogin, setWaNotifyLogin] = useState(true);
  const [waNotifyOrder, setWaNotifyOrder] = useState(true);
  const [waCallMeBotKey, setWaCallMeBotKey] = useState('');
  const [waTelegramChatId, setWaTelegramChatId] = useState('');
  const [waWebhookUrl, setWaWebhookUrl] = useState('');
  const [waMetaToken, setWaMetaToken] = useState('');
  const [waMetaPhoneId, setWaMetaPhoneId] = useState('');
  const [waExternalReady, setWaExternalReady] = useState(false);
  const [waHasKey, setWaHasKey] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [testingWa, setTestingWa] = useState(false);
  const [waMsg, setWaMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    apiRequest<{
      liveConfigured: boolean;
      mode: string;
      source: string;
      keyId: string;
      hasSecret: boolean;
      hasWebhookSecret: boolean;
      isSandbox: boolean;
    }>('/api/admin/restaurant/payment-gateway')
      .then((res) => setGwInfo(res))
      .catch(() => {});

    apiRequest<{
      isEnabled: boolean;
      provider: 'CALLMEBOT' | 'TEXTMEBOT' | 'TELEGRAM' | 'WEBHOOK' | 'META_CLOUD';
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
    }>('/api/admin/restaurant/whatsapp-alerts')
      .then((wa) => {
        setWaEnabled(wa.isEnabled);
        setWaProvider(wa.provider);
        setWaPhone(wa.ownerPhone || '+919693533817');
        setWaNotifySignup(wa.notifyOnSignup);
        setWaNotifyLogin(wa.notifyOnLogin);
        setWaNotifyOrder(wa.notifyOnOrder);
        setWaMetaPhoneId(wa.metaPhoneId || '');
        setWaTelegramChatId(wa.telegramChatId || '');
        setWaExternalReady(wa.externalDeliveryReady);
        setWaHasKey(
          wa.hasCallMeBotKey || wa.hasTelegramToken || wa.hasWebhookUrl || wa.hasMetaToken
        );
      })
      .catch(() => {});
  }, []);

  async function saveWhatsAppAlerts(e: React.FormEvent) {
    e.preventDefault();
    setSavingWa(true);
    setWaMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        config: {
          externalDeliveryReady: boolean;
          hasCallMeBotKey: boolean;
          hasTelegramToken: boolean;
          hasWebhookUrl: boolean;
          hasMetaToken: boolean;
        };
      }>('/api/admin/restaurant/whatsapp-alerts', {
        method: 'PATCH',
        body: {
          isEnabled: waEnabled,
          provider: waProvider,
          ownerPhone: waPhone.trim(),
          callmebotApiKey: waCallMeBotKey.trim() || undefined,
          telegramBotToken: waProvider === 'TELEGRAM' ? waCallMeBotKey.trim() || undefined : undefined,
          telegramChatId: waTelegramChatId.trim() || undefined,
          webhookUrl: waWebhookUrl.trim() || undefined,
          metaToken: waMetaToken.trim() || undefined,
          metaPhoneId: waMetaPhoneId.trim() || undefined,
          notifyOnSignup: waNotifySignup,
          notifyOnLogin: waNotifyLogin,
          notifyOnOrder: waNotifyOrder,
        },
      });
      setWaCallMeBotKey('');
      setWaWebhookUrl('');
      setWaMetaToken('');
      setWaExternalReady(res.config.externalDeliveryReady);
      setWaHasKey(
        res.config.hasCallMeBotKey ||
          res.config.hasTelegramToken ||
          res.config.hasWebhookUrl ||
          res.config.hasMetaToken
      );
      setWaMsg({
        type: 'ok',
        text: res.config.externalDeliveryReady
          ? `Auth alerts active via ${waProvider}!`
          : 'Alert preferences saved (complete API Key / Token & click Send Test).',
      });
    } catch (err) {
      setWaMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save WhatsApp alert settings.',
      });
    } finally {
      setSavingWa(false);
    }
  }

  async function sendTestWhatsApp() {
    setTestingWa(true);
    setWaMsg(null);
    try {
      const res = await apiRequest<{ delivered: boolean; channel: string; error?: string }>(
        '/api/admin/restaurant/whatsapp-alerts/test',
        { method: 'POST' }
      );
      if (res.delivered) {
        setWaMsg({
          type: 'ok',
          text: `Test WhatsApp alert delivered to ${waPhone} via ${res.channel}!`,
        });
      } else {
        setWaMsg({
          type: 'err',
          text:
            res.error ||
            `Admin feed notification logged, but external WhatsApp API needs CallMeBot API Key / Webhook configuration (${res.channel}).`,
        });
      }
    } catch (err) {
      setWaMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Test alert failed.',
      });
    } finally {
      setTestingWa(false);
    }
  }

  async function saveRazorpayKeys(e: React.FormEvent) {
    e.preventDefault();
    setSavingGw(true);
    setGwMsg(null);
    try {
      const res = await apiRequest<{ ok: boolean; liveConfigured: boolean; mode: string; keyIdPrefix: string }>(
        '/api/admin/restaurant/payment-gateway',
        {
          method: 'PATCH',
          body: {
            keyId: rzpKeyId.trim(),
            keySecret: rzpKeySecret.trim() || undefined,
            webhookSecret: rzpWebhookSecret.trim() || undefined,
          },
        }
      );
      setGwMsg({
        type: 'ok',
        text: `Razorpay ${res.mode} gateway saved & encrypted (${res.keyIdPrefix}...).`,
      });
      setRzpKeySecret('');
      setRzpWebhookSecret('');
      const refreshed = await apiRequest<typeof gwInfo>('/api/admin/restaurant/payment-gateway');
      setGwInfo(refreshed);
    } catch (err) {
      setGwMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save Razorpay configuration.',
      });
    } finally {
      setSavingGw(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Settings &amp; Governance</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Restaurant operational defaults and security controls
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4">
          <h2 className="font-luxury text-xl text-[#111111]">Restaurant Governance Summary</h2>
          <p className="text-xs text-[#74785A]">
            Financial tax rates, payment gateways, and role permissions are governed by the Restaurant
            Owner. Update editorial copy and dining hours in Website Content.
          </p>
          {settingsReadOnly && (
            <div className="rounded-xl bg-[#FAF8F4] p-4 text-xs space-y-2">
              <p>
                <strong>Brand:</strong> {String(settingsReadOnly.restaurant_name || 'ÉLÉGANCE')}
              </p>
              <p>
                <strong>GST Rate:</strong>{' '}
                {(Number(settingsReadOnly.gst_rate_bps || 500) / 100).toFixed(1)}%
              </p>
              <p>
                <strong>Slot Capacity:</strong>{' '}
                {Number(settingsReadOnly.max_guests_per_slot || 48)} Guests / Slot
              </p>
              <p>
                <strong>Contact:</strong> {String(settingsReadOnly.phone || '')} ·{' '}
                {String(settingsReadOnly.email || '')}
              </p>
            </div>
          )}
          {canEditWebsite && (
            <button
              type="button"
              onClick={onOpenWebsite}
              className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
            >
              Edit Website Content &amp; Hours
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4">
          <h2 className="font-luxury text-xl text-[#111111]">Admin Security Controls</h2>
          <p className="text-xs text-[#74785A]">
            Manage active browser sessions or initiate a credential reset.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onRevokeOthers}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#9E2A2B]/35 px-4 py-2 text-xs font-medium text-[#9E2A2B] hover:bg-[#9E2A2B]/8 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out Other Devices</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-4 py-2 text-xs font-medium text-[#111111] cursor-pointer"
            >
              Change / Reset Password
            </button>
          </div>
        </div>

        <form
          onSubmit={saveRazorpayKeys}
          className="lg:col-span-2 rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-luxury text-xl text-[#111111] flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#9C7632]" />
                <span>Razorpay Payment Gateway</span>
              </h2>
              <p className="text-xs text-[#74785A] mt-0.5">
                Configure live or test Razorpay API credentials (AES-256-GCM encrypted in SQLite).
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                gwInfo?.liveConfigured
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-[#FAF8F4] text-[#9C7632] border border-[#E7E0D3]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {gwInfo?.liveConfigured
                  ? `Razorpay ${gwInfo.mode} Active (${gwInfo.keyId || 'Configured'})`
                  : 'Sandbox HMAC Fallback (Enter keys for Razorpay popup)'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Razorpay Key ID *
              </label>
              <input
                type="text"
                required
                value={rzpKeyId}
                onChange={(e) => setRzpKeyId(e.target.value)}
                placeholder={gwInfo?.keyId || 'rzp_test_... or rzp_live_...'}
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Razorpay Key Secret {gwInfo?.hasSecret ? '(Leave blank to keep existing)' : '*'}
              </label>
              <input
                type="password"
                required={!gwInfo?.hasSecret}
                value={rzpKeySecret}
                onChange={(e) => setRzpKeySecret(e.target.value)}
                placeholder="Enter Key Secret"
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Webhook Secret (Optional)
              </label>
              <input
                type="password"
                value={rzpWebhookSecret}
                onChange={(e) => setRzpWebhookSecret(e.target.value)}
                placeholder={gwInfo?.hasWebhookSecret ? 'Saved' : 'whsec_...'}
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
            </div>
          </div>

          {gwMsg && (
            <p
              className={`text-xs font-medium ${
                gwMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#9E2A2B]'
              }`}
            >
              {gwMsg.text}
            </p>
          )}

          <button
            type="submit"
            disabled={savingGw}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-[#F8F5EF] hover:bg-[#2B1710] disabled:opacity-60 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>{savingGw ? 'Encrypting & Saving...' : 'Save Razorpay Credentials'}</span>
          </button>
        </form>

        <form
          onSubmit={saveWhatsAppAlerts}
          className="lg:col-span-2 rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-luxury text-xl text-[#111111] flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-emerald-700" />
                <span>WhatsApp Login &amp; Account Alerts</span>
              </h2>
              <p className="text-xs text-[#74785A] mt-0.5">
                Get instant WhatsApp messages on <strong>{waPhone}</strong> whenever anyone logs in or creates an account.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                waExternalReady
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>
                {waExternalReady
                  ? `${waProvider} Active (${waPhone})`
                  : 'In-App Alerts Live · Add Key for WhatsApp Push'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Owner WhatsApp Number
              </label>
              <input
                type="text"
                required
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="+919693533817"
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Alert Channel / Provider
              </label>
              <select
                value={waProvider}
                onChange={(e) =>
                  setWaProvider(
                    e.target.value as
                      | 'CALLMEBOT'
                      | 'TEXTMEBOT'
                      | 'TELEGRAM'
                      | 'WEBHOOK'
                      | 'META_CLOUD'
                  )
                }
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs"
              >
                <option value="TELEGRAM">Telegram Bot (Instant Free · Never Full)</option>
                <option value="TEXTMEBOT">TextMeBot (WhatsApp Alternative)</option>
                <option value="CALLMEBOT">CallMeBot (Free Personal WhatsApp)</option>
                <option value="WEBHOOK">Webhook (Make / Zapier / n8n / Twilio)</option>
                <option value="META_CLOUD">Meta WhatsApp Cloud API</option>
              </select>
            </div>

            {waProvider === 'CALLMEBOT' || waProvider === 'TEXTMEBOT' ? (
              <div>
                <label className="block text-[11px] font-medium text-[#111111] mb-1">
                  {waProvider === 'TEXTMEBOT' ? 'TextMeBot API Key' : 'CallMeBot API Key'}{' '}
                  {waHasKey ? '(Saved — enter to update)' : ''}
                </label>
                <input
                  type="password"
                  value={waCallMeBotKey}
                  onChange={(e) => setWaCallMeBotKey(e.target.value)}
                  placeholder={`Enter ${waProvider} API key`}
                  className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
                />
              </div>
            ) : waProvider === 'TELEGRAM' ? (
              <div>
                <label className="block text-[11px] font-medium text-[#111111] mb-1">
                  Telegram Chat ID
                </label>
                <input
                  type="text"
                  value={waTelegramChatId}
                  onChange={(e) => setWaTelegramChatId(e.target.value)}
                  placeholder="e.g. 123456789"
                  className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
                />
              </div>
            ) : waProvider === 'WEBHOOK' ? (
              <div>
                <label className="block text-[11px] font-medium text-[#111111] mb-1">
                  Webhook URL {waHasKey ? '(Saved — enter to update)' : ''}
                </label>
                <input
                  type="url"
                  value={waWebhookUrl}
                  onChange={(e) => setWaWebhookUrl(e.target.value)}
                  placeholder="https://hook.eu2.make.com/..."
                  className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-[#111111] mb-1">
                  Meta Phone Number ID
                </label>
                <input
                  type="text"
                  value={waMetaPhoneId}
                  onChange={(e) => setWaMetaPhoneId(e.target.value)}
                  placeholder="104..."
                  className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
                />
              </div>
            )}
          </div>

          {waProvider === 'TELEGRAM' && (
            <div className="space-y-2">
              <label className="block text-[11px] font-medium text-[#111111]">
                Telegram Bot Token {waHasKey ? '(Saved — enter to update)' : ''}
              </label>
              <input
                type="password"
                value={waCallMeBotKey}
                onChange={(e) => setWaCallMeBotKey(e.target.value)}
                placeholder="123456789:AA..."
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-[11px] text-emerald-900">
                Fastest 30-sec option (when CallMeBot WhatsApp doesn&apos;t reply): Open Telegram → message <strong>@BotFather</strong> → <code>/newbot</code> to get Bot Token, send 1 message to your bot, get Chat ID from <strong>@userinfobot</strong>, save &amp; click <strong>Send Test</strong>.
              </div>
            </div>
          )}

          {waProvider === 'META_CLOUD' && (
            <div>
              <label className="block text-[11px] font-medium text-[#111111] mb-1">
                Meta Cloud Access Token {waHasKey ? '(Saved — enter to update)' : ''}
              </label>
              <input
                type="password"
                value={waMetaToken}
                onChange={(e) => setWaMetaToken(e.target.value)}
                placeholder="EAAG..."
                className="w-full h-10 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 text-xs font-mono"
              />
            </div>
          )}

          {(waProvider === 'CALLMEBOT' || waProvider === 'TEXTMEBOT') && (
            <div className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3.5 py-2.5 text-[11px] text-[#74785A]">
              {waProvider === 'CALLMEBOT'
                ? 'Note: If CallMeBot bot does not reply with an API key (capacity full or number rotated), check callmebot.com for the latest bot number or switch to Telegram Bot / TextMeBot above — instant activation with zero queue.'
                : 'Get your WhatsApp API key in 1 minute from textmebot.com (scan QR with +91 96935 33817) and paste it above.'}
            </div>
          )}

          <div className="flex flex-wrap gap-4 text-xs text-[#111111]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={waEnabled}
                onChange={(e) => setWaEnabled(e.target.checked)}
              />
              <span>Enable Alerts</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={waNotifySignup}
                onChange={(e) => setWaNotifySignup(e.target.checked)}
              />
              <span>Alert on Account Create / Google Signup</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={waNotifyLogin}
                onChange={(e) => setWaNotifyLogin(e.target.checked)}
              />
              <span>Alert on Member Login</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={waNotifyOrder}
                onChange={(e) => setWaNotifyOrder(e.target.checked)}
              />
              <span>Alert on Order / UTR</span>
            </label>
          </div>

          {waMsg && (
            <p
              className={`text-xs font-medium ${
                waMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#9E2A2B]'
              }`}
            >
              {waMsg.text}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={savingWa}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-[#F8F5EF] hover:bg-[#2B1710] disabled:opacity-60 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>{savingWa ? 'Saving...' : 'Save WhatsApp Alerts'}</span>
            </button>
            <button
              type="button"
              disabled={testingWa}
              onClick={sendTestWhatsApp}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/35 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{testingWa ? 'Sending Test...' : 'Send Test WhatsApp'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminProfileView({
  user,
  sessionData,
  onNavigate,
  onRevokeOthers,
}: {
  user: UserProfile;
  sessionData: {
    sessions: Array<Record<string, unknown>>;
    recentActivity: Array<Record<string, unknown>>;
  } | null;
  onNavigate: (path: string) => void;
  onRevokeOthers: () => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Admin Profile</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Authorized identity, granted capabilities, and active device sessions
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4">
          <div className="flex items-center gap-4">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.full_name}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-[#C6A15B]/40"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#111111] font-luxury text-xl text-[#C6A15B]">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="font-luxury text-xl text-[#111111]">{user.full_name}</h2>
              <p className="text-xs text-[#74785A]">
                {user.email} {user.phone ? `· ${user.phone}` : ''}
              </p>
              <p className="text-[11px] font-semibold text-[#9C7632] mt-0.5">
                {user.role} · Active
              </p>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74785A] mb-2">
              Granted Permissions
            </p>
            <div className="flex flex-wrap gap-1.5">
              {user.permissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded-lg bg-[#FAF8F4] border border-[#E7E0D3] px-2.5 py-1 text-[11px] font-mono text-[#111111]"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/profile-setup')}
              className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
            >
              Update Photo &amp; Contact
            </button>
            <button
              type="button"
              onClick={onRevokeOthers}
              className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-4 py-2 text-xs font-medium text-[#111111] cursor-pointer"
            >
              Revoke Other Sessions
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4">
          <h2 className="font-luxury text-xl text-[#111111]">Active Sessions &amp; Activity</h2>
          <div className="space-y-2 text-xs">
            {(sessionData?.sessions || []).map((s) => (
              <div
                key={String(s.id)}
                className="flex items-center justify-between rounded-xl bg-[#FAF8F4] px-3.5 py-2.5"
              >
                <div>
                  <p className="font-semibold text-[#111111]">
                    {String(s.device_label || 'Web Client')}{' '}
                    {Boolean(s.isCurrent) && (
                      <span className="text-[11px] text-[#9C7632] font-semibold ml-1">
                        (Current)
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#74785A] tabular-nums">
                    IP {String(s.ip_address || '—')} · Last active{' '}
                    {String(s.last_seen_at || '').slice(0, 16)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#E7E0D3] space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74785A]">
              Recent Actions
            </p>
            <div className="divide-y divide-[#E7E0D3]/65 text-xs">
              {(sessionData?.recentActivity || []).slice(0, 6).map((act) => (
                <div key={String(act.id)} className="py-2 flex justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#111111]">{String(act.action)}</span>
                  <span className="text-[11px] text-[#74785A] tabular-nums">
                    {String(act.created_at).slice(0, 16)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
