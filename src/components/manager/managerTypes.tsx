import { useState, type ReactNode } from 'react';
import { AlertTriangle, Lock, X } from 'lucide-react';

export type ManagerModuleId =
  | 'overview'
  | 'orders'
  | 'tables'
  | 'reservations'
  | 'requests'
  | 'waiters'
  | 'kitchen'
  | 'service-perf'
  | 'staff'
  | 'attendance'
  | 'staff-perf'
  | 'tasks'
  | 'pos'
  | 'inventory'
  | 'suppliers'
  | 'reports'
  | 'notifications'
  | 'announcements'
  | 'messages'
  | 'profile'
  | 'activity'
  | 'support';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage';
export type PermissionMatrix = Record<ManagerModuleId, Partial<Record<PermissionAction, boolean>>>;

export interface ManagerPolicy {
  membershipId: string;
  restaurantId: string;
  userId: string;
  role: string;
  isOwner: boolean;
  assignedBranchIds: string[];
  allBranchIds: string[];
  permissions: PermissionMatrix;
  financialAccess: boolean;
  refundLimitPaise: number;
  discountLimitBps: number;
  maxPoLimitPaise: number;
  workHoursStart: string | null;
  workHoursEnd: string | null;
  allowedDays: string[];
  canCreateStaff: boolean;
  canEditStaff: boolean;
  canCreateAnnouncements: boolean;
  timezone: string;
  notes: string | null;
}

export interface ManagerBranch {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  is_primary: number;
  operating_status?: string;
}

export interface ManagerWorkspacePayload {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    cuisine: string | null;
    logo_url: string | null;
    timezone: string;
    status: string;
    liveStatus: {
      isOpen: boolean;
      onlineOrderingPaused: boolean;
      qrOrderingEnabled: boolean;
      posEnabled: boolean;
      kitchenEnabled: boolean;
    };
  };
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  allowedModules: ManagerModuleId[];
  counts: {
    activeOrders: number;
    openRequests: number;
    delayedOrders: number;
    pendingTasks: number;
    unreadNotifications: number;
  };
}

export interface ManagerOverviewPayload {
  kpis: {
    activeOrders: number;
    pendingOrders: number;
    preparingOrders: number;
    readyOrders: number;
    completedToday: number;
    cancelledToday: number;
    delayedOrders: number;
    totalOrdersToday: number;
    occupiedTables: number;
    availableTables: number;
    reservedTables: number;
    cleaningTables: number;
    totalTables: number;
    openRequests: number;
    avgResponseSeconds: number;
    staffOnDuty: number;
    staffPresentToday: number;
    reservationsToday: number;
    avgPrepMinutes: number;
    revenueTodayPaise: number | null;
    discountsTodayPaise: number | null;
    avgOrderValuePaise: number | null;
  };
  urgentOrders: Array<{
    id: string;
    order_number: string;
    source: string;
    status: string;
    is_priority: number;
    total_paise: number | null;
    created_at: string;
    assigned_station: string | null;
    table_code: string;
    branch_name: string;
    elapsed_minutes: number;
  }>;
  recentRequests: Array<{
    id: string;
    type: string;
    status: string;
    table_code: string;
    branch_name: string;
    waiter_name: string | null;
    waiting_minutes: number;
    created_at: string;
  }>;
  upcomingReservations: Array<{
    id: string;
    customer_name: string;
    customer_phone: string;
    party_size: number;
    reserved_for: string;
    status: string;
    table_code: string | null;
    branch_name: string;
  }>;
  activeStaffOnDuty: Array<{
    id: string;
    shift_name: string;
    started_at: string;
    user_id: string;
    full_name: string;
    role: string;
    branch_name: string;
  }>;
  lowStockAlerts: Array<{
    id: string;
    name: string;
    unit: string;
    stock_qty: number;
    reorder_level: number;
  }>;
}

export function canManagerDo(policy: ManagerPolicy, mod: ManagerModuleId, act: PermissionAction = 'view'): boolean {
  if (policy.isOwner) return true;
  return Boolean(policy.permissions?.[mod]?.[act]);
}

export function formatMoneyOrMasked(paise: number | null | undefined, fallback = 'Restricted'): string {
  if (paise === null || paise === undefined) return fallback;
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function ManagerStatusBadge({ status }: { status: string }) {
  const s = (status || 'UNKNOWN').toUpperCase();
  let cls = 'bg-[#EFE5D5] text-[#44261B] border-[#2B1710]/15';
  let dot = 'bg-[#6B4E42]';

  if (['ACTIVE', 'OPEN', 'AVAILABLE', 'COMPLETED', 'SERVED', 'PAID', 'VERIFIED', 'PRESENT', 'CONFIRMED', 'RESOLVED', 'RECEIVED'].includes(s)) {
    cls = 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]';
    dot = 'bg-[#16A34A]';
  } else if (['PREPARING', 'IN_SERVICE', 'IN_PROGRESS', 'PARTIALLY_PAID', 'PARTIALLY_REFUNDED', 'PARTIAL', 'WORKING', 'LATE', 'ACKNOWLEDGED', 'PENDING', 'WAITLIST', 'SEATED', 'ARRIVED', 'CLEANING'].includes(s)) {
    cls = 'bg-[#E6B15C]/20 text-[#8A5A12] border-[#E6B15C]/45';
    dot = 'bg-[#D97706]';
  } else if (['CREATED', 'ACCEPTED', 'READY', 'OCCUPIED', 'RESERVED', 'APPROVED', 'MEDIUM'].includes(s)) {
    cls = 'bg-[#B4532A]/12 text-[#933F1D] border-[#B4532A]/30';
    dot = 'bg-[#B4532A]';
  } else if (['SUSPENDED', 'CANCELLED', 'CLOSED', 'ABSENT', 'REFUNDED', 'OVERDUE', 'NO_SHOW', 'HIGH', 'URGENT', 'DENIED'].includes(s)) {
    cls = 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
    dot = 'bg-[#DC4545]';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function ManagerEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#DFD1BE] bg-[#FAF5ED] py-12 px-6 text-center flex flex-col items-center justify-center gap-2.5">
      <div className="w-10 h-10 rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] text-[#B4532A] flex items-center justify-center">
        {icon}
      </div>
      <div className="text-sm font-bold text-[#2B1710]">{title}</div>
      <p className="text-xs text-[#6B4E42] max-w-md">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ManagerRestrictedNotice({ message }: { message: string }) {
  return (
    <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-8 text-center space-y-2.5">
      <div className="w-10 h-10 rounded-xl bg-[#EFE5D5] text-[#B4532A] flex items-center justify-center mx-auto">
        <Lock className="w-5 h-5" />
      </div>
      <h3 className="font-editorial text-base font-normal text-[#2B1710]">Owner Permission Restriction</h3>
      <p className="text-xs text-[#6B4E42] max-w-md mx-auto">{message}</p>
    </div>
  );
}

export function ManagerModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#2B1710]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidthClass} rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}>
        <div className="px-6 py-4 border-b border-[#E5D9C8] flex items-start justify-between gap-4 bg-[#F6EFE4]/70">
          <div>
            <h3 className="font-editorial text-lg font-normal text-[#2B1710] tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-[#6B4E42] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[#6B4E42] hover:bg-[#EFE5D5] hover:text-[#2B1710] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ManagerConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  danger = true,
  requireReason = false,
  reasonPlaceholder = 'Enter operational audit reason...',
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  return (
    <ManagerModal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${danger ? 'bg-[#FEF2F2] text-[#DC4545]' : 'bg-[#E6B15C]/20 text-[#933F1D]'}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-xs text-[#2B1710] leading-relaxed font-medium">{description}</p>
        </div>

        {requireReason && (
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Audit Reason (required)</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6EFE4] border border-[#DFD1BE] text-xs text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#DFD1BE] text-xs font-semibold text-[#44261B] hover:bg-[#EFE5D5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || (requireReason && reason.trim().length < 3)}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
                setReason('');
                onClose();
              } finally {
                setBusy(false);
              }
            }}
            className={`px-5 py-2 rounded-full text-xs font-bold text-[#F6EFE4] cursor-pointer disabled:opacity-50 ${
              danger ? 'bg-[#DC4545] hover:bg-[#B91C1C]' : 'bg-[#B4532A] hover:bg-[#933F1D]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </ManagerModal>
  );
}
