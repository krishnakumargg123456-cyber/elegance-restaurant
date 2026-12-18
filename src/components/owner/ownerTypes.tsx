import { useState, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import dishChocolateLava from '../../assets/images/dish_chocolate_lava_1795843358347.jpg';
import dishMargheritaPizza from '../../assets/images/dish_margherita_pizza_1795843356979.jpg';
import dishPaneerTikka from '../../assets/images/dish_paneer_tikka_1795843356754.jpg';
import dishPastaAlfredo from '../../assets/images/dish_pasta_alfredo_1795843357481.jpg';
import dishContinentalGrill from '../../assets/images/experience_continental_grill_1797605095682.jpg';
import heroDining from '../../assets/images/sanju_warm_hospitality_dining_1797089002551.jpg';

export type OwnerModuleId =
  | 'overview'
  | 'profile'
  | 'branches'
  | 'tables'
  | 'menu'
  | 'qr'
  | 'orders'
  | 'kitchen'
  | 'waiters'
  | 'staff'
  | 'access-control'
  | 'attendance'
  | 'pos'
  | 'transactions'
  | 'expenses'
  | 'inventory'
  | 'suppliers'
  | 'customers'
  | 'reviews'
  | 'coupons'
  | 'loyalty'
  | 'analytics'
  | 'notifications'
  | 'announcements'
  | 'subscription'
  | 'support'
  | 'settings'
  | 'security';

export type OwnerDateRange = 'today' | 'yesterday' | '7d' | '30d' | 'month' | '90d' | '12m' | 'custom';

export interface OwnerBranch {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  is_primary: number;
  operating_status?: string;
  manager_user_id?: string | null;
  manager_name?: string | null;
  orders_today?: number;
  revenue_today_paise?: number;
}

export interface OwnerFloor {
  id: string;
  branch_id: string;
  name: string;
  area_type?: string;
  sort_order: number;
}

export interface OwnerTable {
  id: string;
  branch_id: string;
  floor_id: string;
  floor_name?: string;
  code: string;
  capacity: number;
  status: string;
  assigned_waiter_id?: string | null;
  waiter_name?: string | null;
  qr_id: string;
  qr_token: string;
  qr_active: number;
  scan_count: number;
  last_scanned_at?: string | null;
  shape?: 'SQUARE' | 'ROUND' | 'RECT';
  pos_x?: number;
  pos_y?: number;
  width_px?: number;
  height_px?: number;
  current_order_number?: string | null;
  current_order_paise?: number | null;
  occupied_since?: string | null;
}

export interface OwnerLiveOrder {
  id: string;
  branch_id: string;
  branch_name?: string;
  table_id: string;
  table_code: string;
  waiter_name?: string | null;
  customer_name?: string | null;
  order_number: string;
  source: 'QR' | 'POS';
  status: string;
  is_priority: number;
  notes?: string | null;
  subtotal_paise: number;
  gst_paise: number;
  discount_paise: number;
  total_paise: number;
  created_at: string;
  updated_at: string;
  items: Array<{
    id: string;
    menu_item_id: string;
    name: string;
    quantity: number;
    unit_price_paise: number;
    line_total_paise: number;
    instructions?: string | null;
  }>;
}

export interface OwnerMenuItemPerf {
  id: string;
  name: string;
  image_url: string | null;
  price_paise: number;
  is_available: number;
  is_veg: number;
  category_name: string;
  qty_sold: number;
  sales_paise: number;
}

export interface OwnerCommandCenterPayload {
  restaurant: Record<string, unknown>;
  branches: OwnerBranch[];
  activeBranchId: string | null;
  subscription: {
    id: string;
    plan_code: string;
    plan_name: string;
    plan_description?: string;
    status: string;
    monthly_price_paise: number;
    annual_price_paise?: number;
    max_branches: number;
    max_staff: number;
    branchCount: number;
    staffCount: number;
    features: string[];
    trial_ends_at?: string | null;
    renews_at?: string | null;
  } | null;
  liveStatus: {
    isOpen: boolean;
    onlineOrderingPaused: boolean;
    qrOrderingEnabled: boolean;
    posEnabled: boolean;
    kitchenEnabled: boolean;
    openingHours: Record<string, string>;
  };
  kpis: {
    grossSalesPaise: number;
    discountsPaise: number;
    refundsPaise: number;
    taxPaise: number;
    netSalesPaise: number;
    collectedCashPaise: number;
    prevRevenuePaise: number;
    totalOrders: number;
    prevOrders: number;
    completedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    qrOrders: number;
    posOrders: number;
    avgOrderValuePaise: number;
    prevAovPaise: number;
    activeOrders: number;
    activeBreakdown: Record<string, number>;
    totalCustomers: number;
    periodCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    avgCustomerSpendPaise: number;
    occupiedTables: number;
    availableTables: number;
    totalTables: number;
  };
  salesTrend: Array<{
    period: string;
    gross_paise: number;
    net_paise: number;
    discounts_paise: number;
    tax_paise: number;
    orders: number;
    qr_orders: number;
    pos_orders: number;
  }>;
  liveOrders: OwnerLiveOrder[];
  floors: OwnerFloor[];
  tables: OwnerTable[];
  kitchenStats: {
    activeCount: number;
    preparingCount: number;
    readyCount: number;
    delayedCount: number;
    avgPrepMinutes: number;
    stations: Array<{ id: string; name: string; code: string; is_active: number }>;
  };
  menuInsights: {
    topDishes: OwnerMenuItemPerf[];
    lowPerforming: OwnerMenuItemPerf[];
    unavailableCount: number;
    lowStockCount: number;
    totalItems: number;
  };
  staffSnapshot: {
    total: number;
    managers: number;
    kitchen: number;
    waiters: number;
    pos: number;
    presentToday: number;
    onShift: number;
    absentToday: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    actor_name: string | null;
    created_at: string;
  }>;
  unreadNotifications: number;
  openServiceRequests: number;
}

export const LOCAL_HERO_IMAGE = heroDining;

export function resolveLocalDishImage(name: string, imageUrl?: string | null): string {
  if (imageUrl && (imageUrl.startsWith('/') || imageUrl.startsWith('data:'))) {
    return imageUrl;
  }
  const lower = name.toLowerCase();
  if (lower.includes('pizza') || lower.includes('margherita')) return dishMargheritaPizza;
  if (lower.includes('salmon') || lower.includes('grill') || lower.includes('risotto')) return dishContinentalGrill;
  if (lower.includes('pasta') || lower.includes('alfredo') || lower.includes('noodle')) return dishPastaAlfredo;
  if (lower.includes('lava') || lower.includes('chocolate') || lower.includes('cake') || lower.includes('brownie') || lower.includes('dessert')) {
    return dishChocolateLava;
  }
  return dishPaneerTikka;
}

export function OwnerStatusBadge({ status }: { status: string }) {
  const s = (status || 'UNKNOWN').toUpperCase();
  let cls = 'bg-[#EFE5D5] text-[#44261B] border-[#2B1710]/15';
  let dot = 'bg-[#6B4E42]';

  if (['ACTIVE', 'OPEN', 'AVAILABLE', 'COMPLETED', 'SERVED', 'PAID', 'VERIFIED', 'PUBLISHED', 'PRESENT', 'CONFIRMED', 'RESOLVED', 'RECEIVED'].includes(s)) {
    cls = 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]';
    dot = 'bg-[#16A34A]';
  } else if (['TRIAL', 'PREPARING', 'IN_SERVICE', 'PARTIALLY_PAID', 'PARTIALLY_REFUNDED', 'WORKING', 'LATE', 'ACKNOWLEDGED', 'PENDING', 'WAITLIST', 'SEATED'].includes(s)) {
    cls = 'bg-[#E6B15C]/20 text-[#8A5A12] border-[#E6B15C]/45';
    dot = 'bg-[#D97706]';
  } else if (['CREATED', 'ACCEPTED', 'READY', 'OCCUPIED', 'RESERVED', 'APPROVED', 'DRAFT'].includes(s)) {
    cls = 'bg-[#B4532A]/12 text-[#933F1D] border-[#B4532A]/30';
    dot = 'bg-[#B4532A]';
  } else if (['SUSPENDED', 'CANCELLED', 'CLOSED', 'ABSENT', 'REFUNDED', 'PAUSED', 'UNPUBLISHED', 'HIGH'].includes(s)) {
    cls = 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
    dot = 'bg-[#DC2626]';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function OwnerEmptyState({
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
    <div className="rounded-2xl border border-dashed border-[#DFD1BE] bg-[#F6EFE4] py-10 px-6 text-center flex flex-col items-center justify-center gap-2.5">
      <div className="w-10 h-10 rounded-xl bg-[#FAF5ED] border border-[#E5D9C8] text-[#B4532A] flex items-center justify-center">
        {icon}
      </div>
      <div className="text-sm font-bold text-[#2B1710]">{title}</div>
      <p className="text-xs text-[#6B4E42] max-w-md">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function OwnerModal({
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

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  consequence,
  confirmLabel,
  danger = true,
  requireReason = false,
  reasonPlaceholder = 'Enter reason for audit log...',
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  consequence?: string;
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
    <OwnerModal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${danger ? 'bg-[#FEF2F2] text-[#DC2626]' : 'bg-[#E6B15C]/20 text-[#933F1D]'}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-[#2B1710] leading-relaxed font-medium">{description}</p>
            {consequence && <p className="text-[11px] text-[#6B4E42] leading-relaxed">{consequence}</p>}
          </div>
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
              danger ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#B4532A] hover:bg-[#933F1D]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </OwnerModal>
  );
}
