import { AlertTriangle, X } from 'lucide-react';
import type { ReactNode } from 'react';

export type AdminModuleId =
  | 'overview'
  | 'restaurants'
  | 'owners'
  | 'subscriptions'
  | 'revenue'
  | 'analytics'
  | 'platform-users'
  | 'support'
  | 'notifications'
  | 'audit-logs'
  | 'security'
  | 'system-health'
  | 'settings'
  | 'profile';

export interface AdminRestaurant {
  id: string;
  clerk_org_id: string;
  name: string;
  slug: string;
  cuisine: string | null;
  logo_url: string | null;
  description: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  status: string;
  operational_state: string | null;
  suspension_reason: string | null;
  last_active_at: string | null;
  created_at: string;
  subscription_id: string | null;
  plan_code: string | null;
  sub_status: string | null;
  billing_cycle: string | null;
  renews_at: string | null;
  trial_ends_at: string | null;
  gstin: string | null;
  fssai_license: string | null;
  legal_name: string | null;
  legal_address: string | null;
  owner_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  owner_phone: string | null;
  owner_status: string | null;
  owner_mfa_enabled: number | null;
  owner_activated?: number;
  order_count: number;
  gmv_paise: number;
  staff_count: number;
  branch_count: number;
}

export interface SystemHealthPayload {
  checkedAt: string;
  services: Array<{
    name: string;
    status: string;
    latencyMs: number | null;
    detail: string;
  }>;
  incidents: Array<{
    id: string;
    service_name: string;
    status: string;
    summary: string;
    started_at: string;
    resolved_at: string | null;
  }>;
}

export interface SecuritySnapshotPayload {
  mfaAdoption: { total: number; enabled: number };
  failedLogins24h: number;
  crossTenantBlocks: number;
  lockedAccounts: Array<{
    id: string;
    full_name: string;
    email: string;
    failed_login_attempts: number;
    locked_until: string;
  }>;
  activeSessions: Array<{
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    scope: string;
    ip_address: string | null;
    device_label: string | null;
    last_seen_at: string;
    expires_at: string;
  }>;
  securityEvents: Array<{
    id: string;
    user_id: string | null;
    full_name: string | null;
    email: string | null;
    event_type: string;
    severity: string;
    ip_address: string | null;
    details_json: string | null;
    created_at: string;
  }>;
}

export interface AdminOverviewPayload {
  rangeDays: number;
  rangeStart?: string;
  rangeEnd?: string;
  kpis: {
    totalRestaurants: number;
    activeRestaurants: number;
    inactiveRestaurants: number;
    suspendedRestaurants: number;
    totalOwners: number;
    activeSubscriptions: number;
    trialSubscriptions: number;
    expiredSubscriptions: number;
    expiringSoonSubscriptions?: number;
    pendingOwnerActivations?: number;
    resolvedTodayTickets?: number;
    mrrPaise: number;
    arrPaise: number;
    collectedRevenueTotalPaise?: number;
    pendingPaymentsPaise?: number;
    failedPaymentsPaise?: number;
    totalOrders: number;
    totalCustomers: number;
    orderBreakdown?: {
      total: number;
      qr: number;
      pos: number;
      completed: number;
      cancelled: number;
    };
    periodComparisons: {
      newRestaurants: { current: number; previous: number };
      orders: { current: number; previous: number };
      subscriptionRevenuePaise: { current: number; previous: number };
    };
  };
  charts: {
    restaurantTrend: Array<{ period: string; count: number; activated?: number; suspended?: number }>;
    revenueTrend: Array<{ period: string; amount_paise: number }>;
    orderTrend: Array<{ period: string; orders: number; completed?: number; cancelled?: number; gmv_paise: number }>;
    planDistribution: Array<{ code?: string; name: string; value: number; activeCount?: number }>;
    statusBreakdown: Array<{ name: string; value: number }>;
  };
  recentActivities: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    restaurant_id: string | null;
    result?: string | null;
    created_at: string;
    reason: string | null;
    actor_name: string | null;
    restaurant_name: string | null;
  }>;
  restaurants: AdminRestaurant[];
  plans: Array<{
    code: string;
    name: string;
    description: string | null;
    monthly_price_paise: number;
    annual_price_paise: number;
    trial_days: number;
    max_branches: number;
    max_staff: number;
    storage_limit_mb: number;
    order_limit_monthly: number;
    is_active: number;
    features_json: string;
  }>;
  tickets: Array<{
    id: string;
    restaurant_id: string;
    restaurant_name: string;
    subject: string;
    description: string;
    category: string;
    priority: string;
    status: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    actor_name: string | null;
    created_at: string;
  }>;
  contactInquiries: Array<{
    id: string;
    name: string;
    email: string;
    restaurant_name: string;
    branch_count: string;
    plan_interest: string | null;
    message: string;
    status: string;
    created_at: string;
  }>;
  unreadNotifications: number;
  globalConfig: Record<string, unknown>;
}

export function StatusBadge({ value }: { value: string }) {
  const norm = value.toUpperCase();
  let cls = 'text-[#D8C7B4] border-[#4E2F23] bg-[#3A2118]';
  if (['ACTIVE', 'SUCCESSFUL', 'RESOLVED', 'OPERATIONAL', 'VERIFIED'].includes(norm)) {
    cls = 'text-[#22C55E] border-[#22C55E]/30 bg-[#22C55E]/10';
  } else if (['TRIAL', 'PENDING', 'IN_PROGRESS', 'SANDBOX_MODE', 'INVITED', 'NEW', 'WARNING'].includes(norm)) {
    cls = 'text-[#E6B15C] border-[#E6B15C]/35 bg-[#E6B15C]/10';
  } else if (['SUSPENDED', 'FAILED', 'CANCELLED', 'PAST_DUE', 'DEGRADED', 'CRITICAL', 'LOCKED', 'HIGH'].includes(norm)) {
    cls = 'text-[#EF4444] border-[#EF4444]/30 bg-[#EF4444]/10';
  } else if (['INACTIVE', 'PENDING_VERIFICATION', 'NOT_CONFIGURED'].includes(norm)) {
    cls = 'text-[#F4D08A] border-[#B4532A]/40 bg-[#B4532A]/15';
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium tracking-wide whitespace-nowrap ${cls}`}>
      {norm.replace(/_/g, ' ')}
    </span>
  );
}

export function exportCsvFile(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>): void {
  const escapeCell = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AdminModal({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#1C0E09]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className={`w-full ${maxWidth} rounded-2xl bg-[#2B1710] border border-[#4E2F23] shadow-2xl my-8 overflow-hidden`}>
        <div className="px-6 py-4 border-b border-[#4E2F23] bg-[#1C0E09]/60 flex items-start justify-between gap-4">
          <div>
            <h3 className="font-editorial text-lg font-normal text-[#F6EFE4] tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-[#D8C7B4] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-full bg-[#3A2118] border border-[#4E2F23] text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  danger = false,
  requireReason = true,
  reason,
  onReasonChange,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reason: string;
  onReasonChange: (v: string) => void;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AdminModal title={title} onClose={onCancel} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${danger ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#FCA5A5]' : 'bg-[#E6B15C]/10 border-[#E6B15C]/30 text-[#F4D08A]'}`}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{description}</span>
        </div>

        {requireReason && (
          <div>
            <label className="block text-xs font-semibold text-[#F6EFE4] mb-1.5">
              Audit Reason (recorded in immutable logs)
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Enter operational or security justification..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4] focus:border-[#E6B15C] focus:outline-none"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-full border border-[#4E2F23] text-xs font-semibold text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || (requireReason && reason.trim().length < 3)}
            onClick={onConfirm}
            className={`px-5 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50 ${
              danger ? 'bg-[#EF4444] text-white hover:bg-[#dc2626]' : 'bg-[#B4532A] text-[#F6EFE4] hover:bg-[#933F1D]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </AdminModal>
  );
}
