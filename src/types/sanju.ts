export type EleganceRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'CUSTOMER';
export type MemberRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'WAITER' | 'POS';
export type PlatformRole = 'SUPER_ADMIN' | 'SUPPORT';
export type OrderStatus =
  | 'CREATED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface RestaurantMembership {
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus: string;
  isPilot: boolean;
  role: MemberRole;
  branchIds: string[];
}

export interface UserProfile {
  id: string;
  clerk_user_id: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  full_name: string;
  role: EleganceRole;
  permissions: string[];
  isActive: boolean;
  emailVerified: boolean;
  avatarUrl?: string | null;
  preferredCuisine?: string | null;
  defaultAddress?: string | null;
  profileCompleted?: boolean;
  redirectTo: '/owner' | '/admin' | '/manager' | '/dashboard';
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  platformRoles: PlatformRole[];
  memberships: RestaurantMembership[];
  customer: { id: string; phone: string | null; name: string } | null;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  name_hi?: string | null;
  name_mr?: string | null;
  sort_order: number;
}

export interface MenuAddon {
  name: string;
  pricePaise: number;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  name_hi?: string | null;
  name_mr?: string | null;
  description: string;
  price_paise: number;
  image_url?: string | null;
  isVeg: boolean;
  isAvailable: boolean;
  isPopular: boolean;
  stockQty?: number | null;
  lowStockThreshold?: number;
  prep_minutes: number;
  spiceLevels: string[];
  addons: MenuAddon[];
  variants: string[];
}

export interface CartLine {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  addonsPricePaise: number;
  lineTotalPaise: number;
  variant: string | null;
  spiceLevel: string | null;
  addons: string[];
  instructions: string | null;
  isAvailable: boolean;
}

export interface RepricedCart {
  items: CartLine[];
  subtotalPaise: number;
  discountPaise: number;
  appliedCoupon: { code: string; discountType: string; discountValue: number } | null;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  gstPaise: number;
  servicePaise: number;
  totalPaise: number;
}

export interface OrderItemRow {
  id: string;
  menu_item_id: string;
  name: string;
  quantity: number;
  unit_price_paise: number;
  addons_price_paise: number;
  line_total_paise: number;
  variant?: string | null;
  spice_level?: string | null;
  addons_json?: string;
  instructions?: string | null;
}

export interface OrderRecord {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string;
  table_code?: string;
  tableCode?: string;
  order_number: string;
  source: 'QR' | 'POS';
  order_type?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  order_source?: 'POS' | 'QR_MENU' | 'PHONE' | 'STAFF_ENTRY';
  customer_name?: string | null;
  customer_phone?: string | null;
  status: OrderStatus;
  is_priority: number;
  requires_staff_confirm: number;
  rejection_reason?: string | null;
  notes?: string | null;
  subtotal_paise: number;
  gst_paise: number;
  discount_paise: number;
  total_paise: number;
  created_at: string;
  updated_at: string;
  items: OrderItemRow[];
}

export interface ServiceRequestRecord {
  id: string;
  table_id: string;
  table_code: string;
  type: 'WAITER_CALL' | 'WATER_REQUEST' | 'BILL_REQUEST' | 'ASSISTANCE';
  note?: string | null;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  waiter_name?: string | null;
  created_at: string;
}

export interface BillRecord {
  id: string;
  table_id: string;
  table_code?: string;
  invoice_number: string;
  subtotal_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  service_paise: number;
  discount_paise: number;
  tip_paise: number;
  total_paise: number;
  paid_paise: number;
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  splits_json?: string;
  created_at: string;
  payments?: Array<{
    id: string;
    method: string;
    status: string;
    amount_paise: number;
    refunded_paise: number;
    created_at: string;
  }>;
  refunds?: Array<{
    id: string;
    amount_paise: number;
    reason: string;
    created_at: string;
  }>;
}

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function generateIdempotencyKey(prefix = 'idem'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
