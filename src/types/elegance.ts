export interface EleganceDish {
  id: string;
  categoryId: string;
  categoryName: string;
  cuisine: string;
  name: string;
  description: string;
  pricePaise: number;
  discountedPricePaise?: number | null;
  imageUrl?: string | null;
  isVeg: boolean;
  isAvailable: boolean;
  isPopular: boolean;
  isChefSpecial: boolean;
  prepMinutes: number;
  stockQty?: number | null;
  lowStockThreshold?: number;
  allergens: string[];
  ingredients: string[];
  addons: Array<{ name: string; pricePaise: number }>;
  variants: string[];
  spiceLevels: string[];
}

export interface EleganceCategory {
  id: string;
  name: string;
  name_hi?: string | null;
  name_mr?: string | null;
  sort_order: number;
  is_active: number;
}

export interface EleganceOffer {
  id: string;
  code: string;
  title?: string | null;
  description?: string | null;
  discount_type: 'PERCENT' | 'FLAT_PAISE';
  discount_value: number;
  min_order_paise: number;
  max_discount_paise?: number | null;
  expires_at?: string | null;
}

export interface EleganceReview {
  id: string;
  reviewer_name: string | null;
  dish_name: string | null;
  rating: number;
  food_rating?: number | null;
  service_rating?: number | null;
  comment: string | null;
  reply_text?: string | null;
  created_at: string;
}

export interface EleganceChef {
  id: string;
  name: string;
  role: string;
  experience: string;
  specialty: string;
  bio: string;
  signatureDish: string;
  imageUrl: string;
}

export interface EleganceGalleryItem {
  id: string;
  category: string;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface EleganceWebsiteSettings {
  restaurantName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  openingHours: { monThu: string; friSun: string };
  deliveryFeePaise: number;
  freeDeliveryAbovePaise: number;
  gstRateBps: number;
  heroHeadline: string;
  heroSubtext: string;
  aboutStory?: string | null;
  aboutMission?: string | null;
  aboutVision?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  ogImageUrl?: string | null;
}

export interface EleganceCartEntry {
  key: string;
  menuItemId: string;
  name: string;
  imageUrl: string | null;
  isVeg: boolean;
  unitPricePaise: number;
  addonsPricePaise: number;
  quantity: number;
  variant: string | null;
  spiceLevel: string | null;
  addons: string[];
  instructions: string | null;
}

export interface OnlineOrderRecord {
  id: string;
  order_number: string;
  order_source?: 'WEBSITE' | 'POS' | 'QR_MENU' | 'PHONE' | 'STAFF_ENTRY';
  channel?: 'ONLINE' | 'OFFLINE';
  table_code?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  delivery_address?: string | null;
  landmark?: string | null;
  instructions?: string | null;
  order_type: 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN';
  items_json: string;
  coupon_code?: string | null;
  subtotal_paise: number;
  discount_paise: number;
  gst_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  payment_method: 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET' | 'RAZORPAY' | 'COD' | 'PAY_AT_RESTAURANT' | 'CASH';
  payment_status: 'PENDING' | 'VERIFIED' | 'FAILED' | 'REFUNDED';
  gateway_order_id?: string | null;
  gateway_payment_id?: string | null;
  status:
    | 'ORDER_PLACED'
    | 'ORDER_CONFIRMED'
    | 'PREPARING'
    | 'READY_FOR_PICKUP'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'CANCELLED';
  rejection_reason?: string | null;
  estimated_minutes: number;
  timeline_json: string;
  created_at: string;
  updated_at: string;
}

export interface ReservationRecord {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  party_size: number;
  reserved_for: string;
  status: string;
  occasion?: string | null;
  seating_zone?: string | null;
  table_code?: string | null;
  special_requests?: string | null;
  created_at: string;
}

export function formatInr(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}
