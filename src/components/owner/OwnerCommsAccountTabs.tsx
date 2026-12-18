import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  KeyRound,
  LifeBuoy,
  Lock,
  Megaphone,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise, type UserProfile } from '../../types/sanju';
import {
  OwnerEmptyState,
  OwnerModal,
  OwnerStatusBadge,
  type OwnerCommandCenterPayload,
} from './ownerTypes';

export function OwnerNotificationsModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [notifications, setNotifications] = useState<
    Array<{ id: string; category: string; title: string; message: string; severity: string; is_read: number; created_at: string }>
  >([]);
  const [catFilter, setCatFilter] = useState('ALL');

  const loadNotifs = () => {
    apiRequest<{ notifications: typeof notifications }>(`/api/owner/${restaurantId}/notifications`)
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifs();
  }, [restaurantId]);

  const filtered = notifications.filter((n) => catFilter === 'ALL' || n.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {['ALL', 'ORDERS', 'INVENTORY', 'STAFF', 'BILLING', 'SUPPORT', 'SYSTEM'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                catFilter === c ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            onRunAction(async () => {
              await apiRequest(`/api/owner/${restaurantId}/notifications/read-all`, { method: 'PATCH' });
              loadNotifs();
            }, 'All notifications marked read.')
          }
          className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5 text-[#16A34A]" /> Mark All Read
        </button>
      </div>

      {filtered.length === 0 ? (
        <OwnerEmptyState
          icon={<Bell className="w-5 h-5" />}
          title="No alerts in this category"
          description="Operational alerts, low-stock warnings, and billing notices appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                n.is_read ? 'bg-[#FAF5ED] border-[#E5D9C8]' : 'bg-[#FAF5ED] border-[#E5D9C8]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#2B1710]">{n.title}</span>
                  <span className="text-[10px] font-mono font-bold text-[#B4532A]">{n.category}</span>
                </div>
                <p className="text-xs text-[#44261B] mt-1">{n.message}</p>
              </div>
              <span className="text-[11px] font-mono text-[#6B4E42] shrink-0">
                {new Date(n.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerAnnouncementsModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [announcements, setAnnouncements] = useState<
    Array<{ id: string; title: string; message: string; audience: string; created_at: string }>
  >([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'ALL' | 'STAFF' | 'CUSTOMERS'>('STAFF');

  const loadAnn = () => {
    apiRequest<{ announcements: typeof announcements }>(`/api/owner/${restaurantId}/notifications`)
      .then((res) => setAnnouncements(res.announcements))
      .catch(() => {});
  };

  useEffect(() => {
    loadAnn();
  }, [restaurantId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(async () => {
            await apiRequest(`/api/owner/${restaurantId}/announcements`, {
              method: 'POST',
              body: { title, message, audience },
            });
            setTitle('');
            setMessage('');
            loadAnn();
          }, 'Announcement published.');
        }}
        className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#B4532A]" /> Broadcast Restaurant Notice
        </h3>
        <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notice Headline" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <select value={audience} onChange={(e) => setAudience(e.target.value as typeof audience)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
          <option value="STAFF">Internal Staff Broadcast</option>
          <option value="CUSTOMERS">Public Customer Banner</option>
          <option value="ALL">All Staff & Guests</option>
        </select>
        <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write announcement details..." className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
          Publish Notice
        </button>
      </form>

      <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Published Announcements</h3>
        {announcements.length === 0 ? (
          <OwnerEmptyState icon={<Megaphone className="w-5 h-5" />} title="No notices published yet" description="Post shift updates for staff or special festival hours for diners." />
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#2B1710]">{a.title}</span>
                  <OwnerStatusBadge status={a.audience} />
                </div>
                <p className="text-xs text-[#44261B]">{a.message}</p>
                <div className="text-[10px] font-mono text-[#6B4E42] pt-1">{new Date(a.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnerSubscriptionModule({
  restaurantId,
  data,
  mfaEnabled,
  onRunAction,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [plans, setPlans] = useState<Array<{ code: string; name: string; monthly_price_paise: number; max_branches: number; max_staff: number; features: string[] }>>([]);
  const [invoices, setInvoices] = useState<Array<{ id: string; plan_name: string | null; amount_paise: number; status: string; created_at: string }>>([]);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  useEffect(() => {
    apiRequest<{ plans: typeof plans }>('/api/plans')
      .then((res) => setPlans(res.plans))
      .catch(() => {});
    if (mfaEnabled) {
      apiRequest<{ subscriptionInvoices: typeof invoices }>(`/api/owner/${restaurantId}/transactions`)
        .then((res) => setInvoices(res.subscriptionInvoices))
        .catch(() => {});
    }
  }, [restaurantId, mfaEnabled]);

  const sub = data.subscription;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] text-white p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6B15C]">SANJU Subscription Plan</div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-extrabold">{sub?.plan_name || 'Growth'} Plan</h2>
            {sub && <OwnerStatusBadge status={sub.status} />}
          </div>
          <p className="text-xs text-[#D8C7B4]">
            {formatPaise(sub?.monthly_price_paise || 0)}/month · Up to {sub?.max_branches ?? 1} branches · Up to {sub?.max_staff ?? 10} staff seats
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUpgradeModal(true)}
          className="px-5 py-2.5 rounded-xl bg-[#E6B15C] text-[#2B1710] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" /> Compare & Change Plan
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => {
          const isCurr = sub?.plan_code === p.code;
          return (
            <div key={p.code} className={`rounded-2xl bg-[#FAF5ED] border p-5 space-y-4 ${isCurr ? 'border-[#B4532A] ring-1 ring-[#B4532A]/25' : 'border-[#E5D9C8]'}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#2B1710]">{p.name}</h3>
                {isCurr && <span className="text-[11px] font-bold text-[#B4532A]">CURRENT</span>}
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#2B1710]">
                {formatPaise(p.monthly_price_paise)}<span className="text-xs font-normal text-[#6B4E42]">/mo</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#44261B]">
                <li>Up to {p.max_branches} branch(es)</li>
                <li>Up to {p.max_staff} staff accounts</li>
                {p.features.slice(0, 4).map((f) => (
                  <li key={f}>· {f}</li>
                ))}
              </ul>
              {!isCurr && (
                <button
                  type="button"
                  disabled={!mfaEnabled}
                  onClick={() =>
                    onRunAction(
                      () =>
                        apiRequest(`/api/restaurants/${restaurantId}/subscription/upgrade`, {
                          method: 'POST',
                          body: { planCode: p.code },
                        }),
                      `Subscription updated to ${p.name} Plan.`
                    )
                  }
                  className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {mfaEnabled ? `Switch to ${p.name}` : 'Enable MFA to Switch'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Billing Statements & Invoices</h3>
        {invoices.length === 0 ? (
          <p className="text-xs text-[#6B4E42]">No SANJU subscription invoices recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {invoices.map((inv) => (
              <div key={inv.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#2B1710]">{inv.plan_name || 'SANJU SaaS'}</div>
                  <div className="font-mono text-[11px] text-[#6B4E42]">{inv.id} · {new Date(inv.created_at).toLocaleDateString()}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold">{formatPaise(inv.amount_paise)}</span>
                  <OwnerStatusBadge status={inv.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <OwnerModal open={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} title="Upgrade Request to SANJU Billing Desk">
        <p className="text-xs text-[#44261B] mb-4">
          Need custom enterprise SLAs, additional multi-city branches, or custom POS hardware provisioning? Select a tier directly on this page or message SANJU Support.
        </p>
        <div className="flex justify-end">
          <button type="button" onClick={() => setShowUpgradeModal(false)} className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
            Got It
          </button>
        </div>
      </OwnerModal>
    </div>
  );
}

export function OwnerSupportModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [tickets, setTickets] = useState<
    Array<{
      id: string;
      subject: string;
      description: string;
      status: string;
      priority: string;
      category: string;
      created_at: string;
      messages: Array<{ id: string; sender_role: string; sender_name: string; message: string; created_at: string }>;
    }>
  >([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'TECHNICAL' | 'BILLING' | 'SUBSCRIPTION' | 'RESTAURANT_OPERATIONS' | 'ACCOUNT'>('TECHNICAL');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [description, setDescription] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadTickets = () => {
    apiRequest<{ tickets: typeof tickets }>(`/api/owner/${restaurantId}/tickets`)
      .then((res) => setTickets(res.tickets))
      .catch(() => {});
  };

  useEffect(() => {
    loadTickets();
  }, [restaurantId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(async () => {
            await apiRequest(`/api/restaurants/${restaurantId}/tickets`, {
              method: 'POST',
              body: { subject, category, priority, description },
            });
            setSubject('');
            setDescription('');
            loadTickets();
          }, 'Support ticket submitted to SANJU Super Admin.');
        }}
        className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <LifeBuoy className="w-4 h-4 text-[#B4532A]" /> Create Support Ticket
        </h3>
        <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject (e.g. Receipt printer alignment)" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <div className="grid grid-cols-2 gap-2.5">
          <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
            <option value="TECHNICAL">Technical</option>
            <option value="BILLING">Billing</option>
            <option value="SUBSCRIPTION">Subscription</option>
            <option value="RESTAURANT_OPERATIONS">Operations</option>
            <option value="ACCOUNT">Account / Credentials</option>
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
            <option value="LOW">Low Priority</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High Priority</option>
          </select>
        </div>
        <textarea required rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your issue or request..." className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
          Submit Ticket
        </button>
      </form>

      <div className="xl:col-span-8 space-y-4">
        {tickets.length === 0 ? (
          <OwnerEmptyState icon={<LifeBuoy className="w-5 h-5" />} title="No open support tickets" description="Need help with hardware, GST settings, or account credentials? Submit a ticket on the left." />
        ) : (
          tickets.map((t) => (
            <div key={t.id} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#2B1710]">{t.subject}</h4>
                  <div className="text-[11px] font-mono text-[#6B4E42]">{t.category} · {new Date(t.created_at).toLocaleString()}</div>
                </div>
                <div className="flex items-center gap-2">
                  <OwnerStatusBadge status={t.priority} />
                  <OwnerStatusBadge status={t.status} />
                </div>
              </div>

              <p className="text-xs text-[#44261B]">{t.description}</p>

              {t.messages.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#EFE5D5]">
                  {t.messages.map((m) => (
                    <div key={m.id} className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] px-3.5 py-2.5 text-xs">
                      <div className="font-bold text-[#B4532A]">{m.sender_name} ({m.sender_role})</div>
                      <div className="text-[#2B1710] mt-0.5">{m.message}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={replyDrafts[t.id] || ''}
                  onChange={(e) => setReplyDrafts({ ...replyDrafts, [t.id]: e.target.value })}
                  placeholder="Add follow-up note to support team..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    onRunAction(async () => {
                      await apiRequest(`/api/owner/${restaurantId}/tickets/${t.id}/messages`, {
                        method: 'POST',
                        body: { message: replyDrafts[t.id] || '' },
                      });
                      setReplyDrafts({ ...replyDrafts, [t.id]: '' });
                      loadTickets();
                    }, 'Reply sent.')
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#2B1710] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Reply
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function OwnerSettingsModule({
  restaurantId,
  data,
  mfaEnabled,
  onRunAction,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const rest = data.restaurant;
  const [gstRatePct, setGstRatePct] = useState(Number(rest.gst_rate_bps ?? 500) / 100);
  const [taxInclusive, setTaxInclusive] = useState(Boolean(rest.tax_inclusive ?? 0));
  const [servicePct, setServicePct] = useState(Number(rest.service_charge_bps ?? 0) / 100);
  const [requireFirstConfirm, setRequireFirstConfirm] = useState(Boolean(rest.require_first_order_confirm ?? 0));
  const [requireTableCode, setRequireTableCode] = useState(Boolean(rest.require_table_code ?? 0));
  const [primaryColor, setPrimaryColor] = useState(String(rest.primary_color_hex || '#B4532A'));
  const [customDomain, setCustomDomain] = useState(String(rest.custom_domain || ''));
  const [wifiSsid, setWifiSsid] = useState(String(rest.guest_wifi_ssid || ''));
  const [wifiPass, setWifiPass] = useState('');
  const [gwProvider, setGwProvider] = useState<'RAZORPAY' | 'CASHFREE'>('RAZORPAY');
  const [merchantId, setMerchantId] = useState('');
  const [keySecret, setKeySecret] = useState('');

  if (!mfaEnabled) {
    return (
      <OwnerEmptyState
        icon={<ShieldAlert className="w-5 h-5 text-[#F59E0B]" />}
        title="Enable TOTP MFA to Edit Restaurant Settings"
        description="Tax rules, payment gateway keys, and ordering security preferences require active MFA."
      />
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onRunAction(
          () =>
            apiRequest(`/api/restaurants/${restaurantId}/settings`, {
              method: 'PUT',
              body: {
                gstRateBps: Math.round(gstRatePct * 100),
                taxInclusive,
                serviceChargeBps: Math.round(servicePct * 100),
                requireFirstOrderConfirm: requireFirstConfirm,
                requireTableCode,
                primaryColorHex: primaryColor,
                customDomain: customDomain || undefined,
                guestWifiSsid: wifiSsid || undefined,
                guestWifiPassword: wifiPass || undefined,
                ...(merchantId && keySecret ? { gatewayProvider: gwProvider, merchantId, keySecret } : {}),
              },
            }),
          'Restaurant settings & encrypted credentials saved.'
        );
      }}
      className="grid grid-cols-1 xl:grid-cols-12 gap-6"
    >
      <div className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-5">
        <h3 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#B4532A]" /> Tax, Ordering & Floor Security
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">GST Tax Rate (%)</label>
            <input type="number" step="0.5" min={0} max={28} value={gstRatePct} onChange={(e) => setGstRatePct(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Service Charge (%)</label>
            <input type="number" step="0.5" min={0} max={20} value={servicePct} onChange={(e) => setServicePct(Number(e.target.value))} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Custom Domain</label>
            <input type="text" value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="menu.yourrestaurant.com" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Guest Wi-Fi SSID</label>
            <input type="text" value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} placeholder="Restaurant_Guest_5G" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Guest Wi-Fi Password (Encrypted)</label>
            <input type="password" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Leave blank to keep existing" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Menu Primary Accent Color</label>
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-full h-10 p-1 rounded-xl border border-[#DFD1BE]" />
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#EFE5D5] text-xs text-[#2B1710]">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} className="accent-[#B4532A]" />
            Menu prices are tax-inclusive
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={requireFirstConfirm} onChange={(e) => setRequireFirstConfirm(e.target.checked)} className="accent-[#B4532A]" />
            Require staff confirmation before sending first QR table order to Kitchen
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={requireTableCode} onChange={(e) => setRequireTableCode(e.target.checked)} className="accent-[#B4532A]" />
            Require 4-digit table PIN entry for QR dining sessions
          </label>
        </div>

        <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
          Save Restaurant Settings
        </button>
      </div>

      <div className="xl:col-span-5 rounded-2xl bg-[#2B1710] border border-[#4E2F23] text-white p-6 space-y-4 h-fit">
        <h3 className="text-base font-bold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#E6B15C]" /> Payment Gateway Vault (AES-256 Encrypted)
        </h3>
        <p className="text-xs text-[#D8C7B4]">
          Configure direct payouts into your restaurant merchant account. Secret keys are encrypted at rest and never exposed in browser responses.
        </p>
        <div>
          <label className="block text-[11px] font-semibold text-[#E6B15C] mb-1">Gateway Provider</label>
          <select value={gwProvider} onChange={(e) => setGwProvider(e.target.value as typeof gwProvider)} className="w-full px-3 py-2.5 rounded-xl bg-[#2B1710] border border-white/15 text-xs text-white">
            <option value="RAZORPAY">Razorpay Direct</option>
            <option value="CASHFREE">Cashfree Payments</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#E6B15C] mb-1">Merchant Key ID</label>
          <input type="text" value={merchantId} onChange={(e) => setMerchantId(e.target.value)} placeholder="rzp_live_..." className="w-full px-3 py-2.5 rounded-xl bg-[#2B1710] border border-white/15 text-xs font-mono text-white" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#E6B15C] mb-1">Merchant Key Secret</label>
          <input type="password" value={keySecret} onChange={(e) => setKeySecret(e.target.value)} placeholder="Leave empty to keep existing keys" className="w-full px-3 py-2.5 rounded-xl bg-[#2B1710] border border-white/15 text-xs font-mono text-white" />
        </div>
      </div>
    </form>
  );
}

export function OwnerSecurityModule({
  restaurantId,
  user,
  onUserChange,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  user: UserProfile;
  onUserChange: (u: UserProfile) => void;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (p: string) => void;
}) {
  const [secData, setSecData] = useState<{
    profile: { full_name: string; email: string | null; phone: string | null; language_pref: string; timezone_pref: string; mfa_enabled: number };
    activeSessions: Array<{ id: string; ip_address: string | null; device_label: string | null; last_seen_at: string; is_current: number }>;
    loginHistory: Array<{ id: string; event_type: string; severity: string; ip_address: string | null; created_at: string }>;
  } | null>(null);

  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone || '');
  const [lang, setLang] = useState<'en' | 'hi' | 'mr'>('en');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [credType, setCredType] = useState<'PASSWORD_RESET' | 'EMAIL_CHANGE'>('PASSWORD_RESET');
  const [credDetails, setCredDetails] = useState('');

  const loadSec = () => {
    apiRequest<NonNullable<typeof secData>>(`/api/owner/${restaurantId}/security`)
      .then((res) => {
        setSecData(res);
        setFullName(res.profile.full_name);
        setPhone(res.profile.phone || '');
        if (res.profile.language_pref === 'hi' || res.profile.language_pref === 'mr') setLang(res.profile.language_pref);
        if (res.profile.timezone_pref) setTimezone(res.profile.timezone_pref);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadSec();
  }, [restaurantId]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAction(async () => {
              const res = await apiRequest<{ user: UserProfile }>(`/api/owner/${restaurantId}/profile`, {
                method: 'PATCH',
                body: { fullName, phone, languagePref: lang, timezonePref: timezone },
              });
              if (res.user) onUserChange(res.user);
              loadSec();
            }, 'Owner display profile updated.');
          }}
          className="xl:col-span-6 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4"
        >
          <h3 className="text-base font-bold text-[#2B1710]">My Owner Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Full Display Name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Contact Phone</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Preferred Language</label>
              <select value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="mr">Marathi (mr)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Timezone</label>
              <input type="text" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
          </div>

          <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#2B1710] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#B4532A]" /> Assigned Login Email (Platform Managed)
            </div>
            <div className="font-mono text-[#44261B]">{user.email || 'Managed by SANJU Super Admin'}</div>
            <p className="text-[11px] text-[#6B4E42]">
              Per SANJU multi-tenant governance, login email and password are issued exclusively by Super Admin.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
              Save Display Preferences
            </button>
            <button
              type="button"
              onClick={() => onNavigateRoute('/auth')}
              className="px-4 py-2.5 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] cursor-pointer"
            >
              {user.mfaEnabled ? 'TOTP MFA Active' : 'Enable TOTP MFA'}
            </button>
          </div>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAction(async () => {
              await apiRequest(`/api/owner/${restaurantId}/security/credential-request`, {
                method: 'POST',
                body: { requestType: credType, details: credDetails },
              });
              setCredDetails('');
            }, 'Credential assistance request sent to SANJU Super Admin.');
          }}
          className="xl:col-span-6 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4"
        >
          <h3 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#E6B15C]" /> Request Login Email / Password Reset Assistance
          </h3>
          <p className="text-xs text-[#6B4E42]">
            Need to rotate your owner password or update the primary login email? Submit a verified request to SANJU Super Admin support.
          </p>
          <select value={credType} onChange={(e) => setCredType(e.target.value as typeof credType)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
            <option value="PASSWORD_RESET">Request Owner Password Reset</option>
            <option value="EMAIL_CHANGE">Request Primary Login Email Change</option>
          </select>
          <textarea
            required
            rows={4}
            value={credDetails}
            onChange={(e) => setCredDetails(e.target.value)}
            placeholder="Specify reason or new email request for Super Admin verification..."
            className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs"
          />
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
            Send Request to Super Admin
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <h3 className="text-base font-bold text-[#2B1710]">Active Owner Sessions</h3>
          {(secData?.activeSessions || []).length === 0 ? (
            <p className="text-xs text-[#6B4E42]">No active session metadata returned.</p>
          ) : (
            <div className="space-y-2.5">
              {secData!.activeSessions.map((s) => (
                <div key={s.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">
                      {s.device_label || 'Web Session'} {s.is_current ? '(Current)' : ''}
                    </div>
                    <div className="text-[11px] font-mono text-[#6B4E42]">
                      IP: {s.ip_address || 'local'} · Seen {new Date(s.last_seen_at).toLocaleString()}
                    </div>
                  </div>
                  {!s.is_current && (
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(async () => {
                          await apiRequest(`/api/owner/${restaurantId}/security/sessions/${s.id}/revoke`, { method: 'POST' });
                          loadSec();
                        }, 'Session revoked.')
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] font-bold cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <h3 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> Security & Login Events
          </h3>
          {(secData?.loginHistory || []).length === 0 ? (
            <p className="text-xs text-[#6B4E42]">No security events logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {secData!.loginHistory.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-[#E5D9C8] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#2B1710]">{ev.event_type.replace(/_/g, ' ')}</div>
                    <div className="text-[10px] font-mono text-[#6B4E42]">IP: {ev.ip_address || '—'}</div>
                  </div>
                  <span className="text-[10px] font-mono text-[#6B4E42]">{new Date(ev.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
