import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  CupSoda,
  Gamepad2,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  UserCheck,
  Utensils,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FoodImage } from '../components/FoodImage';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest, getGuestSessionId, setAuthToken, setGuestSessionId } from '../lib/api';
import { buildMerchantUpiUri, MERCHANT_INFO } from '../lib/merchantInfo';
import { useSanjuSocket } from '../lib/socket';
import {
  formatPaise,
  generateIdempotencyKey,
  type BillRecord,
  type MenuCategory,
  type MenuItem,
  type OrderRecord,
  type RepricedCart,
  type UserProfile,
} from '../types/sanju';

interface GuestMenuPayload {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    cuisine: string;
    cover_url?: string | null;
    gstin?: string | null;
    fssai_license?: string | null;
    require_table_code?: number;
    guest_wifi_ssid?: string | null;
  };
  categories: MenuCategory[];
  items: MenuItem[];
  coupons: Array<{ code: string; discount_type: string; discount_value: number; min_order_paise: number }>;
  tableSession: {
    id: string;
    tableId: string;
    tableCode: string;
    branchName: string;
    floorName: string;
    customerId: string | null;
  } | null;
  cart: RepricedCart;
  orders: OrderRecord[];
  bill: BillRecord | null;
}

const TRIVIA_QUESTIONS = [
  {
    q: 'Which spice gives Tandoori Paneer its signature vibrant crimson hue without overpowering heat?',
    options: ['Kashmiri Red Chili', 'Black Cardamom', 'Star Anise'],
    answer: 0,
  },
  {
    q: 'Authentic Neapolitan pizza dough is traditionally fermented for how long for optimal digestibility?',
    options: ['2 hours', '48 to 72 hours', '6 hours'],
    answer: 1,
  },
  {
    q: 'Which Indian coastal fruit powers our Smoked Kokum & Mint Cooler?',
    options: ['Tamarind', 'Garcinia Indica (Kokum)', 'Starfruit'],
    answer: 1,
  },
];

export function CustomerMenuPage({
  qrToken,
  slug,
  user,
  onUserChange,
  onNavigate,
}: {
  qrToken?: string;
  slug?: string;
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<GuestMenuPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<'en' | 'hi' | 'mr'>('en');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [custVariant, setCustVariant] = useState('');
  const [custSpice, setCustSpice] = useState('Medium');
  const [custAddons, setCustAddons] = useState<string[]>([]);
  const [custNote, setCustNote] = useState('');

  const [cartOpen, setCartOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [toast, setToast] = useState('');

  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'otp' | 'google'>('otp');
  const [otpPhone, setOtpPhone] = useState('+91');
  const [otpName, setOtpName] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sandboxOtpHint, setSandboxOtpHint] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeModal, setActiveModal] = useState<null | 'track' | 'bill' | 'loyalty' | 'game' | 'wifi' | 'feedback'>(null);
  const [splitCount, setSplitCount] = useState(1);
  const [tipRupees, setTipRupees] = useState(50);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CARD' | 'ONLINE_GATEWAY'>('UPI');
  const [paying, setPaying] = useState(false);
  const [loyaltyData, setLoyaltyData] = useState<{ account: { points_balance: number; tier: string } | null; transactions: Array<{ id: string; delta_points: number; description: string }> }>({
    account: null,
    transactions: [],
  });
  const [wifiCreds, setWifiCreds] = useState<{ ssid: string | null; password: string | null } | null>(null);
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [gameStep, setGameStep] = useState(0);
  const [gameScore, setGameScore] = useState(0);
  const [gameBadge, setGameBadge] = useState('');

  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadMenuAndSession = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let targetSlug = slug || '';
      if (qrToken) {
        const qrRes = await apiRequest<{ tableSessionId: string; restaurant: { slug: string } }>(`/api/q/${qrToken}`);
        setGuestSessionId(qrRes.tableSessionId);
        targetSlug = qrRes.restaurant.slug;
      }
      if (!targetSlug) throw new Error('Restaurant identifier missing.');
      const menuRes = await apiRequest<GuestMenuPayload>(`/api/guest/menu/${targetSlug}`);
      if (menuRes.tableSession?.id) {
        setGuestSessionId(menuRes.tableSession.id);
      }
      setData(menuRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurant menu.');
    } finally {
      setLoading(false);
    }
  }, [qrToken, slug]);

  useEffect(() => {
    loadMenuAndSession();
  }, [loadMenuAndSession]);

  const { connected: socketConnected } = useSanjuSocket({
    enabled: Boolean(data?.tableSession?.id || getGuestSessionId()),
    onEvent: (eventName, payload) => {
      if (eventName === 'order.updated' || eventName === 'payment.completed') {
        loadMenuAndSession();
        const ord = payload as { order_number?: string; status?: string };
        if (ord?.order_number && ord?.status) {
          showToast(`Order ${ord.order_number} is now ${ord.status}`);
        }
      }
    },
  });

  const filteredItems = useMemo(() => {
    if (!data) return [];
    return data.items.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category_id !== selectedCategory) return false;
      if (vegOnly && !item.isVeg) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [data, selectedCategory, vegOnly, searchQuery]);

  async function syncCartToServer(
    nextLines: Array<{ menuItemId: string; quantity: number; variant?: string; spiceLevel?: string; addons?: string[]; instructions?: string }>,
    coupon?: string | null
  ) {
    try {
      const res = await apiRequest<{ cart: RepricedCart }>('/api/guest/session/cart', {
        method: 'PUT',
        body: { items: nextLines, couponCode: coupon },
      });
      setData((prev) => (prev ? { ...prev, cart: res.cart } : prev));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart');
    }
  }

  function currentCartInputs() {
    return (data?.cart.items || []).map((i) => ({
      menuItemId: i.menuItemId,
      quantity: i.quantity,
      variant: i.variant || undefined,
      spiceLevel: i.spiceLevel || undefined,
      addons: i.addons,
      instructions: i.instructions || undefined,
    }));
  }

  function handleQuickAdd(item: MenuItem, delta: number) {
    const existing = currentCartInputs();
    const idx = existing.findIndex((x) => x.menuItemId === item.id && !x.variant && (!x.addons || x.addons.length === 0));
    if (idx >= 0) {
      const nextQty = existing[idx].quantity + delta;
      if (nextQty <= 0) existing.splice(idx, 1);
      else existing[idx] = { ...existing[idx], quantity: nextQty };
    } else if (delta > 0) {
      existing.push({
        menuItemId: item.id,
        quantity: 1,
        variant: undefined,
        spiceLevel: undefined,
        addons: [],
        instructions: undefined,
      });
    }
    syncCartToServer(existing);
  }

  function handleAddCustomized() {
    if (!customizingItem) return;
    const existing = currentCartInputs();
    existing.push({
      menuItemId: customizingItem.id,
      quantity: 1,
      variant: custVariant || undefined,
      spiceLevel: custSpice || undefined,
      addons: custAddons,
      instructions: custNote.trim() || undefined,
    });
    syncCartToServer(existing);
    setCustomizingItem(null);
    setCustAddons([]);
    setCustNote('');
    showToast(`Added ${customizingItem.name} to cart`);
  }

  async function executePlaceOrder() {
    setPlacingOrder(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>('/api/guest/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey('ord') },
        body: { notes: orderNotes },
      });
      setCartOpen(false);
      setOrderNotes('');
      await loadMenuAndSession();
      setActiveModal('track');
      showToast(`Order ${res.order.order_number} sent to kitchen!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to place order');
    } finally {
      setPlacingOrder(false);
    }
  }

  function handlePlaceOrderClick() {
    if (!data?.cart.items.length) return;
    if (!user) {
      setAuthSheetOpen(true);
      return;
    }
    executePlaceOrder();
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ challengeId: string; resendCooldownSeconds: number; sandboxOtpPreview?: string }>(
        '/api/auth/otp/send',
        { method: 'POST', body: { phone: otpPhone } }
      );
      setOtpChallengeId(res.challengeId);
      setOtpCooldown(res.resendCooldownSeconds);
      if (res.sandboxOtpPreview) {
        setSandboxOtpHint(res.sandboxOtpPreview);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/otp/verify', {
        method: 'POST',
        body: {
          challengeId: otpChallengeId,
          phone: otpPhone,
          code: otpCode,
          fullName: otpName || undefined,
          consentAccepted: dpdpConsent,
        },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setAuthSheetOpen(false);
      await executePlaceOrder();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleGoogleCustomerSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        body: { email: googleEmail, fullName: googleName, consentAccepted: dpdpConsent },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setAuthSheetOpen(false);
      await executePlaceOrder();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setAuthLoading(false);
    }
  }

  async function sendServiceRequest(type: 'WAITER_CALL' | 'WATER_REQUEST' | 'BILL_REQUEST') {
    try {
      await apiRequest('/api/guest/service-request', { method: 'POST', body: { type } });
      const labels = {
        WAITER_CALL: 'Waiter notified! Someone is heading to your table.',
        WATER_REQUEST: 'Water request sent to your floor server.',
        BILL_REQUEST: 'Bill request sent.',
      };
      showToast(labels[type]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send request');
    }
  }

  async function openBillModal() {
    if (!user) {
      setAuthSheetOpen(true);
      return;
    }
    try {
      const res = await apiRequest<{ bill: BillRecord }>('/api/guest/bill/prepare', {
        method: 'POST',
        body: { tipPaise: tipRupees * 100, splits: splitCount > 1 ? [{ count: splitCount }] : [] },
      });
      setData((prev) => (prev ? { ...prev, bill: res.bill } : prev));
      setActiveModal('bill');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No active orders to bill yet.');
    }
  }

  async function handlePayBill() {
    if (!data?.bill) return;
    setPaying(true);
    try {
      const prep = await apiRequest<{ bill: BillRecord }>('/api/guest/bill/prepare', {
        method: 'POST',
        body: { tipPaise: tipRupees * 100 },
      });
      const remaining = prep.bill.total_paise - prep.bill.paid_paise;
      const payAmount = splitCount > 1 ? Math.ceil(remaining / splitCount) : remaining;

      const init = await apiRequest<{
        paymentId: string;
        gatewayOrderId: string;
        sandboxChallenge?: { gatewayPaymentId: string; signature: string };
      }>('/api/guest/bill/pay/initiate', {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey('pay') },
        body: { billId: prep.bill.id, method: payMethod, amountPaise: payAmount },
      });

      if (!init.sandboxChallenge) {
        showToast('Live gateway checkout requires merchant webhook completion.');
        return;
      }

      const verify = await apiRequest<{ verified: boolean; bill: BillRecord }>('/api/guest/bill/pay/verify', {
        method: 'POST',
        body: {
          paymentId: init.paymentId,
          gatewayOrderId: init.gatewayOrderId,
          gatewayPaymentId: init.sandboxChallenge.gatewayPaymentId,
          signature: init.sandboxChallenge.signature,
        },
      });
      setData((prev) => (prev ? { ...prev, bill: verify.bill } : prev));
      showToast('Payment verified! Thank you for dining with us.');
      if (verify.bill.status === 'PAID') {
        setActiveModal('feedback');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setPaying(false);
    }
  }

  async function openLoyalty() {
    if (!user || !data) {
      setAuthSheetOpen(true);
      return;
    }
    const res = await apiRequest<{ account: { points_balance: number; tier: string } | null; transactions: Array<{ id: string; delta_points: number; description: string }> }>(
      `/api/guest/loyalty?restaurantId=${data.restaurant.id}`
    );
    setLoyaltyData(res);
    setActiveModal('loyalty');
  }

  async function openWifi() {
    const res = await apiRequest<{ ssid: string | null; password: string | null }>('/api/guest/wifi');
    setWifiCreds(res);
    setActiveModal('wifi');
  }

  async function handleAnswerGame(optIndex: number) {
    const q = TRIVIA_QUESTIONS[gameStep];
    const nextScore = optIndex === q.answer ? gameScore + 40 : gameScore;
    setGameScore(nextScore);
    if (gameStep + 1 < TRIVIA_QUESTIONS.length) {
      setGameStep(gameStep + 1);
    } else {
      const res = await apiRequest<{ badge: string }>('/api/guest/game', {
        method: 'POST',
        body: { gameName: 'Culinary Trivia', score: nextScore },
      });
      setGameBadge(res.badge);
    }
  }

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/guest/feedback', {
      method: 'POST',
      body: { rating, comment: feedbackComment },
    });
    setActiveModal(null);
    showToast('Thank you for your feedback!');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <SanjuLogo size={42} variant="cream" />
          <p className="text-sm text-[#6B4E42]">Connecting to your table menu...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-4">
          <h1 className="font-editorial text-2xl text-[#2B1710]">QR Code Unavailable</h1>
          <p className="text-sm text-[#6B4E42]">{error || 'Please scan the QR code on your table stand again.'}</p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-6 py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer"
          >
            Back to SANJU Home
          </button>
        </div>
      </div>
    );
  }

  const cartCount = data.cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const getLocalizedName = (obj: { name: string; name_hi?: string | null; name_mr?: string | null }) => {
    if (lang === 'hi' && obj.name_hi) return obj.name_hi;
    if (lang === 'mr' && obj.name_mr) return obj.name_mr;
    return obj.name;
  };

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] pb-24">
      {!isOnline && (
        <div className="bg-[#D97706] text-[#F6EFE4] px-4 py-2 text-xs font-bold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          Weak restaurant Wi-Fi detected. Browsing cached menu — reconnect to submit order.
        </div>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-[#2B1710] text-[#E6B15C] border border-[#E6B15C]/30 font-bold text-xs shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Sticky Top Header (<= 56px) */}
      <header className="sticky top-0 z-30 h-14 bg-[#F6EFE4]/92 backdrop-blur-md border-b border-[#2B1710]/10 px-4 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer shrink-0">
            <SanjuLogo size={30} showWordmark={false} variant="dark" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold text-[#2B1710] truncate">{data.restaurant.name}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#B4532A] shrink-0" />
            </div>
            <div className="text-[11px] text-[#15803D] font-semibold truncate">
              Table {data.tableSession?.tableCode || 'Dining'} · {data.tableSession?.floorName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center bg-[#EFE5D5] border border-[#2B1710]/12 rounded-full p-0.5 text-[11px]">
            {(['en', 'hi', 'mr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                  lang === l ? 'bg-[#2B1710] text-[#F6EFE4]' : 'text-[#44261B]'
                }`}
              >
                {l === 'en' ? 'EN' : l === 'hi' ? 'हिन्दी' : 'मराठी'}
              </button>
            ))}
          </div>

          {data.restaurant.guest_wifi_ssid && (
            <button
              type="button"
              onClick={openWifi}
              aria-label="Guest Wi-Fi"
              className="p-2 rounded-full bg-[#FAF5ED] border border-[#2B1710]/12 text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
            >
              <Wifi className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={openLoyalty}
            aria-label="Loyalty Rewards"
            className="p-2 rounded-full bg-[#FAF5ED] border border-[#2B1710]/12 text-[#B4532A] hover:bg-[#EFE5D5] cursor-pointer"
          >
            <Award className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer shadow-sm"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="font-mono tabular-nums">{cartCount}</span>
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Menu Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Editorial Food Banner */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative rounded-3xl overflow-hidden bg-[#2B1710] border border-[#2B1710]/15 h-48 sm:h-56 shadow-xl"
          >
            <FoodImage
              src={data.restaurant.cover_url || '/src/assets/images/signature_indian_feast_1796827590765.jpg'}
              alt={data.restaurant.name}
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#2B1710]/95 via-[#2B1710]/75 to-[#2B1710]/35" />
            <div className="absolute inset-0 p-6 sm:p-8 flex items-center justify-between gap-4">
              <div className="flex flex-col justify-center max-w-lg">
                <div className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#E6B15C]">
                  {data.restaurant.cuisine}
                </div>
                <h1 className="font-editorial text-2xl sm:text-4xl text-[#F6EFE4] mt-1.5 leading-tight">
                  Good Food,{' '}
                  <span className="font-[var(--font-display)] italic text-[#E6B15C]">Good Mood.</span>
                </h1>
                <p className="text-xs text-[#D8C7B4] mt-2">
                  {user
                    ? `Signed in as ${user.full_name} · Table ${data.tableSession?.tableCode}`
                    : `Browse & customize freely — sign in only when you tap Place Order.`}
                </p>
              </div>
              <img
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE Culinary Crest"
                className="hidden sm:block w-40 aspect-[3/2] rounded-2xl object-cover border border-[#E6B15C]/55 shadow-2xl shrink-0 bg-[#110D0A]"
              />
            </div>
          </motion.div>

          {/* Search & Veg Filter */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#6B4E42] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search paneer, biryani, masala, drinks..."
                className="w-full pl-11 pr-4 py-3 rounded-full bg-[#FAF5ED] border border-[#2B1710]/15 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/65 focus:border-[#B4532A] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`px-5 py-3 rounded-full border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                vegOnly
                  ? 'bg-[#15803D] border-[#15803D] text-[#F6EFE4]'
                  : 'bg-[#FAF5ED] border-[#2B1710]/15 text-[#2B1710] hover:border-[#B4532A]'
              }`}
            >
              Pure Veg Only
            </button>
          </div>

          {/* Category Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedCategory === 'ALL'
                  ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                  : 'bg-[#FAF5ED] border border-[#2B1710]/12 text-[#44261B] hover:border-[#B4532A]'
              }`}
            >
              All Dishes
            </button>
            {data.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                    : 'bg-[#FAF5ED] border border-[#2B1710]/12 text-[#44261B] hover:border-[#B4532A]'
                }`}
              >
                {getLocalizedName(cat)}
              </button>
            ))}
          </div>

          {/* Menu Grid */}
          {filteredItems.length === 0 ? (
            <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-10 text-center">
              <Utensils className="w-8 h-8 text-[#B4532A] mx-auto mb-3" />
              <div className="text-sm font-extrabold text-[#2B1710]">No dishes match your filter</div>
              <p className="text-xs text-[#6B4E42] mt-1">Try clearing your search or switching categories.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {filteredItems.map((item, idx) => {
                const qtyInCart = data.cart.items
                  .filter((c) => c.menuItemId === item.id)
                  .reduce((s, c) => s + c.quantity, 0);

                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.25) }}
                    className={`soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${
                      !item.isAvailable ? 'opacity-60' : ''
                    }`}
                  >
                    <div>
                      <div className="relative h-48 bg-[#EFE5D5] overflow-hidden">
                        <FoodImage src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#2B1710]/30 via-transparent to-transparent" />
                      </div>
                      <div className="p-5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B4E42] mb-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span
                              className={`w-2.5 h-2.5 rounded-sm border ${
                                item.isVeg ? 'border-[#15803D] bg-[#15803D]/25' : 'border-[#DC2626] bg-[#DC2626]/25'
                              }`}
                            />
                            {item.isVeg ? 'Veg' : 'Non-Veg'} · {item.prep_minutes} min
                          </span>
                          {typeof item.stockQty === 'number' &&
                          item.stockQty > 0 &&
                          item.stockQty <= (item.lowStockThreshold ?? 5) ? (
                            <span className="text-[#B4532A] font-bold">Only {item.stockQty} left</span>
                          ) : (
                            item.isPopular && <span className="text-[#B4532A] font-bold">Chef Special</span>
                          )}
                        </div>
                        <h3 className="text-base font-extrabold text-[#2B1710] leading-snug">{getLocalizedName(item)}</h3>
                        <p className="text-xs text-[#6B4E42] mt-1.5 line-clamp-2 leading-relaxed">{item.description}</p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 flex items-center justify-between gap-3">
                      <span className="text-lg font-extrabold font-mono tabular-nums text-[#B4532A]">
                        {formatPaise(item.price_paise)}
                      </span>

                      {!item.isAvailable || (typeof item.stockQty === 'number' && item.stockQty <= 0) ? (
                        <span className="text-xs font-bold text-[#DC2626]">Sold Out</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          {(item.variants.length > 0 || item.addons.length > 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomizingItem(item);
                                setCustVariant(item.variants[0] || '');
                                setCustSpice(item.spiceLevels[1] || 'Medium');
                                setCustAddons([]);
                                setCustNote('');
                              }}
                              className="px-3 py-2 rounded-full bg-[#EFE5D5] hover:bg-[#2B1710] hover:text-[#F6EFE4] text-[11px] font-semibold text-[#2B1710] transition-colors cursor-pointer"
                            >
                              Customize
                            </button>
                          )}

                          {qtyInCart === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleQuickAdd(item, 1)}
                              className="px-4 py-2 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] text-xs font-bold cursor-pointer min-h-[40px] transition-colors shadow-xs"
                            >
                              + Add
                            </button>
                          ) : (
                            <div className="flex items-center gap-2 bg-[#2B1710] text-[#F6EFE4] rounded-full px-2 py-1">
                              <button
                                type="button"
                                onClick={() => handleQuickAdd(item, -1)}
                                className="w-7 h-7 flex items-center justify-center text-[#F6EFE4] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono tabular-nums text-xs font-bold w-4 text-center">
                                {qtyInCart}
                              </span>
                              <button
                                type="button"
                                disabled={typeof item.stockQty === 'number' && qtyInCart >= item.stockQty}
                                onClick={() => handleQuickAdd(item, 1)}
                                className="w-7 h-7 flex items-center justify-center text-[#E6B15C] cursor-pointer disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Sticky Live Cart Panel */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-20 soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-3">
            <h2 className="font-editorial text-lg text-[#2B1710]">Your Table Tray ({cartCount})</h2>
            <span className="text-xs text-[#15803D] font-mono font-bold">
              {data.tableSession?.tableCode}
            </span>
          </div>

          {data.cart.items.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <ShoppingBag className="w-8 h-8 text-[#B4532A]/60 mx-auto" />
              <p className="text-xs text-[#6B4E42]">Add dishes from the menu to build your table order.</p>
            </div>
          ) : (
            <>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {data.cart.items.map((line, idx) => (
                  <div key={`${line.menuItemId}-${idx}`} className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#2B1710] truncate">{line.name}</div>
                      {(line.variant || line.addons.length > 0) && (
                        <div className="text-[11px] text-[#6B4E42]">
                          {[line.variant, ...line.addons].filter(Boolean).join(' · ')}
                        </div>
                      )}
                      <div className="text-[11px] text-[#6B4E42] font-mono tabular-nums mt-0.5">
                        Qty {line.quantity}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-bold text-[#2B1710] shrink-0">
                      {formatPaise(line.lineTotalPaise)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#2B1710]/10">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo (e.g. SANJU10)"
                  className="flex-1 px-3.5 py-2 rounded-full bg-[#F6EFE4] border border-[#2B1710]/15 text-xs font-mono text-[#2B1710]"
                />
                <button
                  type="button"
                  onClick={() => syncCartToServer(currentCartInputs(), couponInput)}
                  className="px-4 py-2 rounded-full bg-[#2B1710] text-[#F6EFE4] text-xs font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>

              <div className="space-y-1.5 text-xs border-t border-[#2B1710]/10 pt-3">
                <div className="flex justify-between text-[#44261B]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatPaise(data.cart.subtotalPaise)}</span>
                </div>
                {data.cart.discountPaise > 0 && (
                  <div className="flex justify-between text-[#15803D] font-semibold">
                    <span>Discount ({data.cart.appliedCoupon?.code})</span>
                    <span className="font-mono tabular-nums">-{formatPaise(data.cart.discountPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#44261B]">
                  <span>GST (5%)</span>
                  <span className="font-mono tabular-nums">{formatPaise(data.cart.gstPaise)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-[#2B1710] pt-2 border-t border-[#2B1710]/10">
                  <span>Total</span>
                  <span className="font-mono tabular-nums text-[#B4532A]">{formatPaise(data.cart.totalPaise)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={placingOrder}
                onClick={handlePlaceOrderClick}
                className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-extrabold text-sm transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {placingOrder ? 'Sending to Kitchen...' : 'Place Order'}
              </button>
            </>
          )}

          {data.orders.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveModal('track')}
              className="w-full py-2.5 rounded-full bg-[#EFE5D5] hover:bg-[#2B1710] hover:text-[#F6EFE4] border border-[#2B1710]/15 text-xs font-semibold text-[#2B1710] transition-colors cursor-pointer"
            >
              Track {data.orders.length} Active Order(s)
            </button>
          )}
        </aside>
      </div>

      {/* Bottom Ergonomic Quick-Action Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#2B1710] border-t border-[#E6B15C]/20 px-2">
        <div className="max-w-4xl mx-auto h-full grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setActiveModal('track')}
            className="flex flex-col items-center justify-center gap-0.5 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer min-h-[44px]"
          >
            <Clock className="w-4 h-4 text-[#E6B15C]" />
            <span className="text-[10px] font-semibold">Track</span>
          </button>
          <button
            type="button"
            onClick={() => sendServiceRequest('WAITER_CALL')}
            className="flex flex-col items-center justify-center gap-0.5 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer min-h-[44px]"
          >
            <Sparkles className="w-4 h-4 text-[#B4532A]" />
            <span className="text-[10px] font-semibold">Call Waiter</span>
          </button>
          <button
            type="button"
            onClick={() => sendServiceRequest('WATER_REQUEST')}
            className="flex flex-col items-center justify-center gap-0.5 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer min-h-[44px]"
          >
            <CupSoda className="w-4 h-4 text-[#60A5FA]" />
            <span className="text-[10px] font-semibold">Water</span>
          </button>
          <button
            type="button"
            onClick={openBillModal}
            className="flex flex-col items-center justify-center gap-0.5 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer min-h-[44px]"
          >
            <Receipt className="w-4 h-4 text-[#34D399]" />
            <span className="text-[10px] font-semibold">Split & Pay</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setGameStep(0);
              setGameScore(0);
              setGameBadge('');
              setActiveModal('game');
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer min-h-[44px]"
          >
            <Gamepad2 className="w-4 h-4 text-[#E6B15C]" />
            <span className="text-[10px] font-semibold">Play Game</span>
          </button>
        </div>
      </nav>

      {/* Mobile Cart Drawer */}
      <AnimatePresence>
        {cartOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-[#2B1710]/60 backdrop-blur-sm flex items-end lg:items-center justify-center"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="w-full max-w-lg rounded-t-3xl lg:rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-4 max-h-[85vh] overflow-y-auto text-[#2B1710]"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-lg">Table {data.tableSession?.tableCode} Cart</h2>
                <button type="button" onClick={() => setCartOpen(false)} className="p-2 text-[#6B4E42] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {data.cart.items.length === 0 ? (
                <p className="text-sm text-[#6B4E42] py-6 text-center">Your cart is empty.</p>
              ) : (
                <>
                  <div className="space-y-3">
                    {data.cart.items.map((line, i) => (
                      <div key={`${line.menuItemId}-${i}`} className="flex justify-between text-sm">
                        <div>
                          <div className="font-bold text-[#2B1710]">
                            {line.name} × {line.quantity}
                          </div>
                          {(line.variant || line.addons.length > 0) && (
                            <div className="text-xs text-[#6B4E42]">
                              {[line.variant, ...line.addons].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#2B1710]">
                          {formatPaise(line.lineTotalPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <textarea
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Optional kitchen note (e.g. less spicy, allergies)..."
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
                    rows={2}
                  />
                  <div className="border-t border-[#2B1710]/10 pt-3 space-y-1 text-xs">
                    <div className="flex justify-between text-[#44261B]">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatPaise(data.cart.subtotalPaise)}</span>
                    </div>
                    <div className="flex justify-between text-[#44261B]">
                      <span>GST (5%)</span>
                      <span className="font-mono tabular-nums">{formatPaise(data.cart.gstPaise)}</span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-[#2B1710] pt-1">
                      <span>Total</span>
                      <span className="font-mono tabular-nums text-[#B4532A]">{formatPaise(data.cart.totalPaise)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={placingOrder}
                    onClick={handlePlaceOrderClick}
                    className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-extrabold text-sm cursor-pointer"
                  >
                    {placingOrder ? 'Placing Order...' : 'Place Order'}
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dish Customization Modal */}
      {customizingItem && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg">{customizingItem.name}</h3>
              <button type="button" onClick={() => setCustomizingItem(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {customizingItem.variants.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#44261B] mb-2">Portion / Variant</div>
                <div className="flex flex-wrap gap-2">
                  {customizingItem.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setCustVariant(v)}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                        custVariant === v ? 'bg-[#2B1710] text-[#F6EFE4]' : 'bg-[#EFE5D5] text-[#44261B]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <div className="text-xs font-semibold text-[#44261B] mb-2">Spice Level</div>
              <div className="flex flex-wrap gap-2">
                {customizingItem.spiceLevels.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setCustSpice(sp)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      custSpice === sp ? 'bg-[#B4532A] text-[#F6EFE4]' : 'bg-[#EFE5D5] text-[#44261B]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
            {customizingItem.addons.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#44261B] mb-2">Add-ons</div>
                <div className="space-y-2">
                  {customizingItem.addons.map((a) => {
                    const checked = custAddons.includes(a.name);
                    return (
                      <label
                        key={a.name}
                        className="flex items-center justify-between p-3 rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/10 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-[#2B1710] font-semibold">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCustAddons((prev) =>
                                checked ? prev.filter((x) => x !== a.name) : [...prev, a.name]
                              )
                            }
                            className="accent-[#B4532A]"
                          />
                          {a.name}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-[#B4532A]">+{formatPaise(a.pricePaise)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <input
              type="text"
              value={custNote}
              onChange={(e) => setCustNote(e.target.value)}
              placeholder="Special preparation instructions..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
            />
            <button
              type="button"
              onClick={handleAddCustomized}
              className="w-full py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-sm cursor-pointer"
            >
              Add to Cart
            </button>
          </div>
        </div>
      )}

      {/* Account Sheet Modal (Opens ONLY at Place Order) */}
      {authSheetOpen && (
        <div className="fixed inset-0 z-50 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-editorial text-lg">Confirm Your Order</h2>
                <p className="text-xs text-[#6B4E42] mt-0.5">
                  Sign in once to place your order, track live kitchen updates, and earn reward points. Your cart is preserved.
                </p>
              </div>
              <button type="button" onClick={() => setAuthSheetOpen(false)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#EFE5D5]">
              <button
                type="button"
                onClick={() => setAuthTab('otp')}
                className={`py-2 rounded-full text-xs font-bold cursor-pointer ${
                  authTab === 'otp' ? 'bg-[#2B1710] text-[#F6EFE4]' : 'text-[#44261B]'
                }`}
              >
                Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('google')}
                className={`py-2 rounded-full text-xs font-bold cursor-pointer ${
                  authTab === 'google' ? 'bg-[#2B1710] text-[#F6EFE4]' : 'text-[#44261B]'
                }`}
              >
                Continue with Google
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#991B1B]">
                {authError}
              </div>
            )}

            {authTab === 'otp' ? (
              !otpChallengeId ? (
                <form onSubmit={handleSendOtp} className="space-y-3">
                  <input
                    type="text"
                    value={otpName}
                    onChange={(e) => setOtpName(e.target.value)}
                    placeholder="Your Name (optional)"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710]"
                  />
                  <input
                    type="tel"
                    required
                    value={otpPhone}
                    onChange={(e) => setOtpPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm font-mono text-[#2B1710]"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-sm cursor-pointer"
                  >
                    {authLoading ? 'Sending OTP...' : 'Send OTP →'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-3">
                  {sandboxOtpHint && (
                    <div className="p-3 rounded-xl bg-[#15803D]/10 border border-[#15803D]/30 text-xs text-[#15803D]">
                      Sandbox OTP Code (dev preview): <strong className="font-mono">{sandboxOtpHint}</strong>
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-center text-lg font-mono tracking-widest text-[#2B1710]"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-[#6B4E42]">
                    <input
                      type="checkbox"
                      checked={dpdpConsent}
                      onChange={(e) => setDpdpConsent(e.target.checked)}
                      className="mt-0.5 accent-[#B4532A]"
                    />
                    <span>I agree to SANJU Terms & DPDP Act 2023 Privacy Policy for order & bill records.</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="flex-1 py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-sm cursor-pointer"
                    >
                      {authLoading ? 'Verifying...' : 'Verify & Place Order'}
                    </button>
                    <button
                      type="button"
                      disabled={otpCooldown > 0}
                      onClick={handleSendOtp}
                      className="px-4 py-3 rounded-full bg-[#EFE5D5] text-xs font-semibold text-[#2B1710] disabled:opacity-40 cursor-pointer"
                    >
                      {otpCooldown > 0 ? `${otpCooldown}s` : 'Resend'}
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handleGoogleCustomerSignIn} className="space-y-3">
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710]"
                />
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710]"
                />
                <label className="flex items-start gap-2 text-[11px] text-[#6B4E42]">
                  <input
                    type="checkbox"
                    checked={dpdpConsent}
                    onChange={(e) => setDpdpConsent(e.target.checked)}
                    className="mt-0.5 accent-[#B4532A]"
                  />
                  <span>I agree to SANJU Terms & DPDP Act 2023 Privacy Policy.</span>
                </label>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-sm cursor-pointer"
                >
                  {authLoading ? 'Connecting...' : 'Continue with Google & Place Order'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Live Order Tracking Modal */}
      {activeModal === 'track' && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 max-h-[85vh] overflow-y-auto text-[#2B1710]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-lg">Live Order Status</h2>
                {socketConnected && <span className="text-[11px] text-[#15803D] font-mono font-bold">Live</span>}
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {data.orders.length === 0 ? (
              <p className="text-sm text-[#6B4E42] py-6 text-center">No orders placed at this table yet.</p>
            ) : (
              <div className="space-y-4">
                {data.orders.map((ord) => {
                  const steps = ['CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];
                  const currentIdx = steps.indexOf(ord.status);
                  return (
                    <div key={ord.id} className="rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/12 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-sm text-[#2B1710]">{ord.order_number}</span>
                        <span
                          className={`text-xs font-bold ${
                            ord.status === 'CANCELLED'
                              ? 'text-[#DC2626]'
                              : ord.status === 'READY' || ord.status === 'SERVED'
                              ? 'text-[#15803D]'
                              : 'text-[#B4532A]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      {ord.status === 'CANCELLED' ? (
                        <div className="text-xs text-[#991B1B]">
                          Kitchen note: {ord.rejection_reason || 'Cancelled'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-5 gap-1">
                          {steps.map((st, idx) => (
                            <div key={st} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  idx <= currentIdx || ord.status === 'COMPLETED' ? 'bg-[#15803D]' : 'bg-[#2B1710]/12'
                                }`}
                              />
                              <div className="text-[10px] text-[#6B4E42] text-center truncate">{st}</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="space-y-1 text-xs text-[#44261B]">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span>{it.name} × {it.quantity}</span>
                            <span className="font-mono tabular-nums">{formatPaise(it.line_total_paise)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Split Bill, Tip & Verified Payment Modal */}
      {activeModal === 'bill' && data.bill && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-editorial text-lg">Table Bill · {data.bill.invoice_number}</h2>
                <p className="text-xs text-[#6B4E42]">Status: {data.bill.status}</p>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/12 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#44261B]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPaise(data.bill.subtotal_paise)}</span>
              </div>
              <div className="flex justify-between text-[#44261B]">
                <span>CGST + SGST</span>
                <span className="font-mono tabular-nums">
                  {formatPaise(data.bill.cgst_paise + data.bill.sgst_paise)}
                </span>
              </div>
              <div className="flex justify-between text-[#44261B]">
                <span>Voluntary Tip</span>
                <span className="font-mono tabular-nums">{formatPaise(tipRupees * 100)}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-[#2B1710] pt-2 border-t border-[#2B1710]/10">
                <span>Total Due</span>
                <span className="font-mono tabular-nums text-[#B4532A]">
                  {formatPaise(Math.max(0, data.bill.total_paise - data.bill.paid_paise))}
                </span>
              </div>
            </div>

            {data.bill.status !== 'PAID' && (
              <>
                <div>
                  <div className="text-xs font-semibold text-[#44261B] mb-1.5">Split Equal Ways</div>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSplitCount(n)}
                        className={`py-2 rounded-full text-xs font-bold cursor-pointer ${
                          splitCount === n ? 'bg-[#2B1710] text-[#F6EFE4]' : 'bg-[#EFE5D5] text-[#44261B]'
                        }`}
                      >
                        {n === 1 ? 'Full Bill' : `${n} Ways`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#44261B] mb-1.5">Staff Tip (Voluntary)</div>
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 30, 50, 100].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTipRupees(t)}
                        className={`py-2 rounded-full text-xs font-mono font-bold cursor-pointer ${
                          tipRupees === t ? 'bg-[#15803D] text-[#F6EFE4]' : 'bg-[#EFE5D5] text-[#44261B]'
                        }`}
                      >
                        ₹{t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(['UPI', 'CARD', 'ONLINE_GATEWAY'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`py-2 rounded-full text-[11px] font-bold cursor-pointer ${
                        payMethod === m ? 'bg-[#B4532A] text-[#F6EFE4]' : 'bg-[#EFE5D5] text-[#44261B]'
                      }`}
                    >
                      {m.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                {payMethod === 'UPI' && (
                  <div className="flex items-center gap-3 rounded-2xl border border-[#2B1710]/12 bg-[#F6EFE4] p-3">
                    <img
                      src={MERCHANT_INFO.upiQrImageUrl}
                      alt={`${MERCHANT_INFO.upiPayeeName} UPI QR`}
                      className="h-24 w-20 rounded-xl object-cover border border-[#2B1710]/12 bg-white shrink-0"
                    />
                    <div className="space-y-1 text-xs min-w-0">
                      <p className="font-bold text-[#2B1710]">
                        Pay via UPI QR · {MERCHANT_INFO.upiPayeeName}
                      </p>
                      <p className="font-mono text-[11px] text-[#B4532A] font-semibold">
                        {MERCHANT_INFO.upiId}
                      </p>
                      <a
                        href={buildMerchantUpiUri({
                          amountPaise: Math.max(100, data.bill.total_paise - data.bill.paid_paise),
                          transactionRef: data.bill.invoice_number || data.bill.id,
                        })}
                        className="inline-block rounded-full bg-[#2B1710] px-3 py-1 text-[10px] font-semibold text-[#E6B15C]"
                      >
                        Open UPI App
                      </a>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={paying}
                  onClick={handlePayBill}
                  className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-extrabold text-sm cursor-pointer disabled:opacity-50"
                >
                  {paying ? 'Verifying Signature...' : `Proceed to Pay (${payMethod})`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Loyalty Rewards Modal */}
      {activeModal === 'loyalty' && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg">Loyalty Rewards</h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#2B1710] text-[#F6EFE4] p-5 text-center">
              <div className="text-xs text-[#E6B15C] font-semibold tracking-wider">{loyaltyData.account?.tier || 'BRONZE'} MEMBER</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#F6EFE4] mt-1">
                {loyaltyData.account?.points_balance || 0} pts
              </div>
              <div className="text-xs text-[#D8C7B4] mt-1">Earn 1 point per ₹10 ordered</div>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {loyaltyData.transactions.map((t) => (
                <div key={t.id} className="flex justify-between text-xs p-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/10">
                  <span className="text-[#44261B]">{t.description}</span>
                  <span className="font-mono font-bold text-[#15803D]">+{t.delta_points}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dining Mini-Game Modal */}
      {activeModal === 'game' && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg">Game On · Culinary Trivia</h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {gameBadge ? (
              <div className="text-center py-6 space-y-3">
                <Award className="w-10 h-10 text-[#B4532A] mx-auto" />
                <div className="font-editorial text-xl text-[#2B1710]">{gameBadge}</div>
                <div className="text-sm font-mono font-bold text-[#15803D]">Score: {gameScore} / 120</div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-xs text-[#6B4E42]">
                  Question {gameStep + 1} of {TRIVIA_QUESTIONS.length} · Score {gameScore}
                </div>
                <p className="text-sm font-bold text-[#2B1710]">{TRIVIA_QUESTIONS[gameStep].q}</p>
                <div className="space-y-2">
                  {TRIVIA_QUESTIONS[gameStep].options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleAnswerGame(idx)}
                      className="w-full text-left p-3.5 rounded-2xl bg-[#F6EFE4] hover:bg-[#2B1710] hover:text-[#F6EFE4] border border-[#2B1710]/12 text-xs font-semibold text-[#2B1710] transition-colors cursor-pointer"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guest Wi-Fi Modal */}
      {activeModal === 'wifi' && wifiCreds && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg">Guest Wi-Fi Access</h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/12 p-4 space-y-2 text-xs">
              <div>
                <span className="text-[#6B4E42]">Network SSID: </span>
                <span className="font-mono font-bold text-[#2B1710]">{wifiCreds.ssid || 'Not configured'}</span>
              </div>
              <div>
                <span className="text-[#6B4E42]">Password: </span>
                <span className="font-mono font-bold text-[#B4532A] select-all">{wifiCreds.password || 'Open Network'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post-Meal Feedback Modal */}
      {activeModal === 'feedback' && (
        <div className="fixed inset-0 z-40 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSubmitFeedback} className="w-full max-w-md rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg">Rate Your Dining Experience</h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1 text-[#6B4E42] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-2 cursor-pointer"
                >
                  <Star className={`w-7 h-7 ${n <= rating ? 'fill-[#E6B15C] text-[#E6B15C]' : 'text-[#2B1710]/20'}`} />
                </button>
              ))}
            </div>
            <textarea
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
              placeholder="Tell the chef and service team how your meal was..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
              rows={3}
            />
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-sm cursor-pointer"
            >
              Submit Feedback
            </button>
          </form>
        </div>
      )}

      {/* Signed-in user indicator / delete DPDP link */}
      {user && (
        <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-6 text-[11px] text-[#6B4E42] flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#15803D]" />
            Diner Account: {user.full_name} ({user.phone || user.email})
          </span>
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/api/auth/delete-account', { method: 'POST' });
              setAuthToken(null);
              onUserChange(null);
              showToast('Your personal profile has been anonymized per DPDP Act 2023.');
            }}
            className="hover:text-[#DC2626] underline cursor-pointer"
          >
            Delete & Anonymize Account
          </button>
        </div>
      )}
    </div>
  );
}
