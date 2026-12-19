import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChefHat,
  Copy,
  Gift,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useCart } from '../components/CartContext';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { DietarySquare } from '../components/elegance/EleganceHomeSections';
import { FoodImage } from '../components/FoodImage';
import { apiRequest } from '../lib/api';
import { usePublicStorefrontSync, useWebsiteSettings } from '../lib/useWebsiteSettings';
import { type EleganceDish, type EleganceOffer, formatInr } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

interface TastingComboConfig {
  id: string;
  title: string;
  subtitle: string;
  serves: string;
  dietary: 'veg' | 'non-veg';
  badge: string;
  recommendedCode: string;
  imageUrl: string;
  dishIds: string[];
  highlightNote: string;
}

const TASTING_COMBOS: TastingComboConfig[] = [
  {
    id: 'combo_royal_mughlai',
    title: 'Royal Mughlai Family Feast',
    subtitle: 'Slow-simmered lentils, saffron dum biryani, tandoor breads & warm rabri.',
    serves: 'Serves 4',
    dietary: 'non-veg',
    badge: 'Most Ordered Feast',
    recommendedCode: 'FEAST150',
    imageUrl: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
    dishIds: [
      'item_el_dum_biryani',
      'item_el_dal_makhani',
      'item_el_garlic_naan',
      'item_el_gulab_jamun',
    ],
    highlightNote: 'Pairs with FEAST150 for ₹150 flat savings + free doorstep delivery',
  },
  {
    id: 'combo_saffron_tandoor',
    title: 'Saffron & Tandoor Couple’s Tasting',
    subtitle: 'Charcoal kebab platter, Old-Delhi butter chicken, garlic naan & pistachio rasmalai.',
    serves: 'Serves 2–3',
    dietary: 'non-veg',
    badge: 'Chef’s Signature',
    recommendedCode: 'ELEGANCE15',
    imageUrl: '/src/assets/images/indian_tandoori_platter_1797515552218.jpg',
    dishIds: [
      'item_el_tandoori_platter',
      'item_el_butter_chicken',
      'item_el_garlic_naan',
      'item_el_rasmalai',
    ],
    highlightNote: 'Unlock 15% privilege savings with ELEGANCE15 + free delivery',
  },
  {
    id: 'combo_veg_heritage',
    title: 'Vegetarian Heritage Brass Table',
    subtitle: 'Lasooni palak paneer, Awadhi subz biryani, flaky naan basket & mango kesar lassi.',
    serves: 'Serves 2–3',
    dietary: 'veg',
    badge: 'Pure Vegetarian',
    recommendedCode: 'ELEGANCE15',
    imageUrl: '/src/assets/images/dish_dal_makhani_plate_1796827589944.jpg',
    dishIds: [
      'item_el_palak_paneer',
      'item_el_subz_biryani',
      'item_el_garlic_naan',
      'item_el_mango_lassi',
    ],
    highlightNote: 'Crafted pure-veg feast eligible for 15% off via ELEGANCE15',
  },
  {
    id: 'combo_global_ember',
    title: 'Global Ember & Wok Sharing Set',
    subtitle: 'Wood-fired Margherita, wok-tossed Hakka noodles, corn tacos & botanical saffron spritz.',
    serves: 'Serves 2–3',
    dietary: 'veg',
    badge: 'Multi-Cuisine Edit',
    recommendedCode: 'ROYAL100',
    imageUrl: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
    dishIds: [
      'item_rb_margherita',
      'item_el_hakka_noodles',
      'item_el_tacos',
      'item_el_saffron_spritz',
    ],
    highlightNote: 'Ideal multi-cuisine table · Unlock ₹100 off with ROYAL100',
  },
];

const COUPON_META: Record<
  string,
  { tier: string; title: string; note: string; accent: string }
> = {
  SANJU10: {
    tier: 'Everyday Privilege',
    title: '10% Off Signature Dishes',
    note: 'Great for quick solo lunches, starters, or dessert cravings.',
    accent: 'bg-[#EFE5D5] text-[#2B1710]',
  },
  ELEGANCE15: {
    tier: 'Guest Favourite',
    title: '15% Off Evening Table',
    note: 'Our most versatile seasonal savings up to ₹300 on mains & combos.',
    accent: 'bg-[#E6B15C]/25 text-[#2B1710]',
  },
  ROYAL100: {
    tier: 'Curated Dining',
    title: '₹100 Flat Table Savings',
    note: 'Instant flat deduction once your order reaches ₹999.',
    accent: 'bg-[#B4532A]/12 text-[#B4532A]',
  },
  FEAST150: {
    tier: 'Family Celebration',
    title: '₹150 Flat Feast Privilege',
    note: 'Tailored for family platters, group dinners & tasting menus.',
    accent: 'bg-[#2B1710] text-[#E6B15C]',
  },
};

function computeOfferSavingsPaise(offer: EleganceOffer, orderPaise: number): number {
  if (orderPaise < offer.min_order_paise || orderPaise <= 0) return 0;
  if (offer.discount_type === 'PERCENT') {
    const raw = Math.round((orderPaise * offer.discount_value) / 100);
    return offer.max_discount_paise ? Math.min(raw, offer.max_discount_paise) : raw;
  }
  return Math.min(offer.discount_value, orderPaise);
}

type ComboFilter = 'all' | 'veg' | 'non-veg';

export function OffersPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const settings = useWebsiteSettings();
  const { items, totalCount, subtotalPaise, couponCode, setCouponCode, setCartOpen, addDish } =
    useCart();

  const [offers, setOffers] = useState<EleganceOffer[]>([]);
  const [dishes, setDishes] = useState<EleganceDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [addedComboId, setAddedComboId] = useState<string | null>(null);
  const [comboFilter, setComboFilter] = useState<ComboFilter>('all');

  const fetchOffers = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    apiRequest<{ offers: EleganceOffer[]; items: EleganceDish[] }>('/api/menu')
      .then((res) => {
        setOffers(res.offers || []);
        setDishes(res.items || []);
      })
      .catch(() => {
        if (!silent) {
          setOffers([]);
          setDishes([]);
        }
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchOffers(false);
  }, [fetchOffers]);

  usePublicStorefrontSync(['offers.updated', 'menu.updated'], () => fetchOffers(true));

  const dishById = useMemo(() => {
    const map = new Map<string, EleganceDish>();
    for (const d of dishes) map.set(d.id, d);
    return map;
  }, [dishes]);

  const offerByCode = useMemo(() => {
    const map = new Map<string, EleganceOffer>();
    for (const o of offers) map.set(o.code.toUpperCase(), o);
    return map;
  }, [offers]);

  // Determine the single best coupon for the current cart subtotal
  const bestOfferForCart = useMemo(() => {
    if (subtotalPaise <= 0 || offers.length === 0) return null;
    let best: { offer: EleganceOffer; savingsPaise: number } | null = null;
    for (const off of offers) {
      const savings = computeOfferSavingsPaise(off, subtotalPaise);
      if (savings > 0 && (!best || savings > best.savingsPaise)) {
        best = { offer: off, savingsPaise: savings };
      }
    }
    return best;
  }, [offers, subtotalPaise]);

  const resolvedCombos = useMemo(() => {
    return TASTING_COMBOS.map((combo) => {
      const matchedDishes = combo.dishIds
        .map((id) => dishById.get(id))
        .filter((d): d is EleganceDish => Boolean(d));

      // Also fallback by fuzzy name/cuisine if an ID differs
      const regularTotalPaise = matchedDishes.reduce((sum, d) => sum + d.pricePaise, 0);
      const recOffer =
        offerByCode.get(combo.recommendedCode.toUpperCase()) ||
        offers.find((o) => regularTotalPaise >= o.min_order_paise) ||
        null;

      const estimatedSavingsPaise =
        recOffer && regularTotalPaise > 0
          ? computeOfferSavingsPaise(recOffer, regularTotalPaise)
          : 0;

      return {
        ...combo,
        dishes: matchedDishes,
        regularTotalPaise,
        estimatedSavingsPaise,
        netTotalPaise: Math.max(0, regularTotalPaise - estimatedSavingsPaise),
        appliedOfferCode: recOffer?.code || combo.recommendedCode,
      };
    }).filter((c) => {
      if (comboFilter === 'veg') return c.dietary === 'veg';
      if (comboFilter === 'non-veg') return c.dietary === 'non-veg';
      return true;
    });
  }, [comboFilter, dishById, offerByCode, offers]);

  function handleCopyCode(code: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((cur) => (cur === code ? null : cur));
    }, 1800);
  }

  function handleApplyCoupon(code: string) {
    setCouponCode(code);
    handleCopyCode(code);
    setCartOpen(true);
  }

  function handleAddComboToBag(combo: (typeof resolvedCombos)[number]) {
    if (combo.dishes.length === 0) {
      onNavigate('/menu');
      return;
    }
    for (const dish of combo.dishes) {
      addDish(dish, {
        quantity: 1,
        variant: dish.variants[0] || null,
        spiceLevel: dish.spiceLevels[1] || dish.spiceLevels[0] || null,
      });
    }
    setCouponCode(combo.appliedOfferCode);
    setAddedComboId(combo.id);
    setCartOpen(true);
    window.setTimeout(() => {
      setAddedComboId((cur) => (cur === combo.id ? null : cur));
    }, 2000);
  }

  const freeDeliveryThreshold = settings.freeDeliveryAbovePaise || 79900;
  const remainingForFreeDelivery = Math.max(0, freeDeliveryThreshold - subtotalPaise);

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/offers" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pt-16">
        {/* 1. LUXURY DARK ESPRESSO HERO */}
        <section className="relative overflow-hidden bg-[#17110E] text-[#F6EFE4] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#E6B15C]/12 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-10 h-64 w-64 rounded-full bg-[#B4532A]/16 blur-3xl"
          />

          <div className="relative z-10 mx-auto max-w-6xl grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 space-y-5"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E6B15C]/30 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Privileges &amp; Dining Combos · NH-19, Mathura</span>
              </div>

              <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] sm:text-5xl lg:text-[54px]">
                Exclusive Offers &amp; Chef’s Tasting Feasts
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-[#F6EFE4]/78 sm:text-base">
                Apply seasonal privilege codes directly to your bag or add curated multi-course
                tasting combinations prepared fresh from our charcoal tandoor, stone oven, and
                copper handi pass.
              </p>

              {/* Live Bag Status Pill */}
              <div className="rounded-2xl border border-white/12 bg-white/5 p-4 backdrop-blur-xs max-w-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6B15C]/15 text-[#E6B15C]">
                      <ShoppingBag className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#F6EFE4]">
                        {totalCount > 0
                          ? `${totalCount} ${totalCount === 1 ? 'dish' : 'dishes'} in your bag · ${formatInr(subtotalPaise)}`
                          : 'Your dining bag is currently empty'}
                      </div>
                      <div className="text-[11px] text-[#F6EFE4]/68 mt-0.5">
                        {totalCount === 0
                          ? 'Add a tasting combo below or pick a coupon code for checkout.'
                          : bestOfferForCart
                          ? `Best match: ${bestOfferForCart.offer.code} saves ${formatInr(bestOfferForCart.savingsPaise)} right now`
                          : remainingForFreeDelivery > 0
                          ? `Add ${formatInr(remainingForFreeDelivery)} more for complimentary delivery`
                          : 'Complimentary doorstep delivery unlocked'}
                      </div>
                    </div>
                  </div>

                  {totalCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (bestOfferForCart && !couponCode) {
                          setCouponCode(bestOfferForCart.offer.code);
                        }
                        setCartOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#E6B15C] px-4 py-2 text-xs font-bold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{couponCode ? `Active: ${couponCode}` : 'Open Bag'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <a
                      href="#tasting-combos"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#E6B15C] px-4 py-2 text-xs font-bold text-[#17110E] hover:bg-[#F6EFE4] transition-colors whitespace-nowrap"
                    >
                      <span>Explore Combos</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </motion.div>

            {/* Right Visual Card */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5"
            >
              <div className="relative overflow-hidden rounded-[28px] border border-[#E6B15C]/25 bg-[#22140E] shadow-2xl">
                <div className="aspect-[4/3] w-full overflow-hidden">
                  <FoodImage
                    src="/src/assets/images/signature_indian_feast_1796827590765.jpg"
                    alt="ÉLÉGANCE Royal Mughlai Family Feast spread"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E] via-[#17110E]/30 to-transparent"
                />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6B15C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#17110E]">
                      Complimentary Delivery {formatInr(freeDeliveryThreshold)}+
                    </span>
                    <div className="mt-2 font-luxury text-xl text-[#F6EFE4]">
                      Up to ₹300 Off + Free Delivery
                    </div>
                    <div className="text-xs text-[#F6EFE4]/75">
                      Use ELEGANCE15 or FEAST150 at checkout
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. ACTIVE COUPON VAULT (BALANCED 2x2 GRID WITH LIVE SAVINGS) */}
        <section id="coupon-vault" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                Verified Seasonal Vouchers
              </p>
              <h2 className="mt-1 font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                Active Privilege Codes
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-[#6B4E42] sm:text-sm">
              Tap <strong>Apply to Bag</strong> to attach a code straight to your order or copy it
              for later. Eligibility updates live with your cart.
            </p>
          </div>

          {loading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-56 animate-pulse rounded-3xl border border-[#2B1710]/10 bg-[#EFE5D5]"
                />
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {offers.map((off) => {
                const meta = {
                  tier: COUPON_META[off.code]?.tier || 'Seasonal Privilege',
                  title:
                    off.title?.trim() ||
                    COUPON_META[off.code]?.title ||
                    (off.discount_type === 'PERCENT'
                      ? `${off.discount_value}% Off Your Order`
                      : `${formatInr(off.discount_value)} Flat Savings`),
                  note:
                    off.description?.trim() ||
                    COUPON_META[off.code]?.note ||
                    'Applicable on online delivery, takeaway & dine-in pre-orders.',
                  accent: COUPON_META[off.code]?.accent || 'bg-[#B4532A]/12 text-[#B4532A]',
                };
                const isActive = couponCode.toUpperCase() === off.code.toUpperCase();
                const isBest = bestOfferForCart?.offer.id === off.id;
                const cartSavings = computeOfferSavingsPaise(off, subtotalPaise);
                const shortfall = Math.max(0, off.min_order_paise - subtotalPaise);
                const progressPct =
                  off.min_order_paise > 0
                    ? Math.min(100, Math.round((subtotalPaise / off.min_order_paise) * 100))
                    : 100;

                return (
                  <article
                    key={off.id}
                    className={`soft-card relative overflow-hidden rounded-3xl border p-6 flex flex-col justify-between transition-all ${
                      isActive
                        ? 'border-[#B4532A] bg-[#FAF5ED] ring-2 ring-[#B4532A]/20'
                        : 'border-[#2B1710]/12 bg-[#FAF5ED] hover:-translate-y-0.5'
                    }`}
                  >
                    {/* Top row badges */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${meta.accent}`}
                        >
                          <Tag className="h-3 w-3" />
                          {meta.tier}
                        </span>

                        <div className="flex items-center gap-2">
                          {isBest && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                              <Sparkles className="h-3 w-3" />
                              Best For Your Bag
                            </span>
                          )}
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#B4532A] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F6EFE4]">
                              <Check className="h-3 w-3" />
                              Selected
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between gap-4">
                        <h3 className="font-luxury text-2xl text-[#2B1710] sm:text-[26px]">
                          {off.title?.trim()
                            ? `${off.title.trim()} (${
                                off.discount_type === 'PERCENT'
                                  ? `${off.discount_value}% Off`
                                  : `${formatInr(off.discount_value)} Off`
                              })`
                            : off.discount_type === 'PERCENT'
                            ? `${off.discount_value}% Off Your Order`
                            : `${formatInr(off.discount_value)} Flat Savings`}
                        </h3>
                        <span className="shrink-0 text-xs font-semibold text-[#B4532A]">
                          Min {formatInr(off.min_order_paise)}
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-[#6B4E42] sm:text-sm">
                        {meta.note}
                        {off.max_discount_paise
                          ? ` Maximum discount ${formatInr(off.max_discount_paise)}.`
                          : ''}
                      </p>

                      {/* Dynamic Cart Eligibility Bar */}
                      <div className="mt-4 rounded-2xl border border-[#2B1710]/8 bg-[#F6EFE4] px-3.5 py-2.5">
                        <div className="flex items-center justify-between text-[11px] font-medium">
                          {subtotalPaise === 0 ? (
                            <span className="text-[#6B4E42]">
                              Minimum order: <strong className="text-[#2B1710]">{formatInr(off.min_order_paise)}</strong>
                            </span>
                          ) : cartSavings > 0 ? (
                            <span className="font-semibold text-emerald-800">
                              Unlocked · Saves {formatInr(cartSavings)} on your current bag
                            </span>
                          ) : (
                            <span className="text-[#6B4E42]">
                              Add <strong className="text-[#B4532A]">{formatInr(shortfall)}</strong> more to unlock
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-[#8A6D5E] tabular-nums">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2B1710]/10">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              cartSavings > 0 ? 'bg-emerald-700' : 'bg-[#B4532A]'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Ticket dashed divider + actions */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#2B1710]/20 pt-4">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(off.code)}
                        title={`Copy ${off.code}`}
                        className="group inline-flex items-center gap-2 rounded-xl border border-[#E6B15C]/40 bg-[#2B1710] px-3.5 py-2 font-mono text-sm font-bold tracking-wider text-[#E6B15C] hover:bg-[#17110E] cursor-pointer"
                      >
                        <span>{off.code}</span>
                        {copiedCode === off.code ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 opacity-75 group-hover:opacity-100" />
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(off.code)}
                          className="rounded-full border border-[#2B1710]/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                        >
                          {copiedCode === off.code ? 'Copied!' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyCoupon(off.code)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer"
                        >
                          <span>{isActive ? 'Applied in Bag' : 'Apply to Bag'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. CURATED FAMILY TASTING MENUS & DINING COMBOS */}
        <section
          id="tasting-combos"
          className="border-y border-[#2B1710]/10 bg-[#EFE5D5] px-4 py-16 sm:px-6 lg:px-8"
        >
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                  Chef&apos;s Family Tasting Menu
                </p>
                <h2 className="font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                  Curated Multi-Course Dining Combos
                </h2>
                <p className="text-xs leading-relaxed text-[#6B4E42] sm:text-sm">
                  One tap adds every paired course into your bag and attaches the highest-value
                  coupon automatically.
                </p>
              </div>

              {/* Dietary Filter Pills */}
              <div className="inline-flex rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] p-1 self-start">
                {(
                  [
                    { key: 'all', label: 'All Feasts' },
                    { key: 'veg', label: 'Pure Veg' },
                    { key: 'non-veg', label: 'Signature Non-Veg' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setComboFilter(tab.key)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      comboFilter === tab.key
                        ? 'bg-[#2B1710] text-[#F6EFE4]'
                        : 'text-[#6B4E42] hover:text-[#2B1710]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              {resolvedCombos.map((combo) => {
                const isAdded = addedComboId === combo.id;
                const qualifiesFreeDelivery = combo.regularTotalPaise >= freeDeliveryThreshold;

                return (
                  <article
                    key={combo.id}
                    className="soft-card group overflow-hidden rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] flex flex-col justify-between"
                  >
                    <div>
                      {/* Combo Photography */}
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#17110E]">
                        <FoodImage
                          src={combo.imageUrl}
                          alt={combo.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E]/85 via-[#17110E]/20 to-transparent"
                        />
                        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#17110E]/80 backdrop-blur-xs px-3 py-1 text-[11px] font-semibold text-[#E6B15C] border border-[#E6B15C]/30">
                            <ChefHat className="h-3.5 w-3.5" />
                            {combo.badge}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF5ED]/95 px-3 py-1 text-[11px] font-semibold text-[#2B1710]">
                            <Users className="h-3.5 w-3.5 text-[#B4532A]" />
                            {combo.serves}
                          </span>
                        </div>
                        <div className="absolute bottom-4 left-5 right-5 text-[#F6EFE4]">
                          <div className="flex items-center gap-2">
                            <DietarySquare isVeg={combo.dietary === 'veg'} />
                            <span className="text-[11px] font-medium text-[#E6B15C]">
                              4-Course Pairing · Code {combo.appliedOfferCode}
                            </span>
                          </div>
                          <h3 className="mt-1 font-luxury text-2xl">{combo.title}</h3>
                        </div>
                      </div>

                      {/* Included Courses */}
                      <div className="p-6 space-y-4">
                        <p className="text-xs leading-relaxed text-[#6B4E42] sm:text-sm">
                          {combo.subtitle}
                        </p>

                        {combo.dishes.length > 0 && (
                          <div className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4 space-y-2.5">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8A6D5E]">
                              Included Courses ({combo.dishes.length})
                            </div>
                            <ul className="divide-y divide-[#2B1710]/8">
                              {combo.dishes.map((dish) => (
                                <li
                                  key={dish.id}
                                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <DietarySquare isVeg={dish.isVeg} />
                                    <span className="font-medium text-[#2B1710] truncate">
                                      {dish.name}
                                    </span>
                                  </span>
                                  <span className="font-mono text-[#6B4E42] shrink-0 tabular-nums">
                                    {formatInr(dish.pricePaise)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-medium text-emerald-800">
                            <Gift className="h-3 w-3" />
                            {combo.highlightNote}
                          </span>
                          {qualifiesFreeDelivery && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D5] px-2.5 py-1 font-medium text-[#2B1710]">
                              <Truck className="h-3 w-3 text-[#B4532A]" />
                              Free Delivery
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Footer Pricing & Add CTA */}
                    <div className="border-t border-[#2B1710]/10 bg-[#F6EFE4] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-[11px] text-[#8A6D5E]">
                          With <span className="font-mono font-bold text-[#2B1710]">{combo.appliedOfferCode}</span>
                          {combo.estimatedSavingsPaise > 0 && (
                            <span className="ml-1.5 text-emerald-800 font-semibold">
                              (Save {formatInr(combo.estimatedSavingsPaise)})
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="font-mono text-xl font-bold text-[#B4532A] tabular-nums">
                            {combo.netTotalPaise > 0 ? formatInr(combo.netTotalPaise) : 'From Menu'}
                          </span>
                          {combo.estimatedSavingsPaise > 0 && (
                            <span className="font-mono text-xs text-[#8A6D5E] line-through tabular-nums">
                              {formatInr(combo.regularTotalPaise)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddComboToBag(combo)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#E6B15C]" />
                            <span>Added with {combo.appliedOfferCode}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5 text-[#E6B15C]" />
                            <span>Add Feast &amp; Apply Code</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. DINING PRIVILEGES & CLOSING INVITATION */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                icon: <Truck className="h-5 w-5 text-[#B4532A]" />,
                title: 'Complimentary Doorstep Delivery',
                desc: `Orders above ${formatInr(freeDeliveryThreshold)} travel in heat-retaining copper-toned boxes with zero delivery fee across Chaumuhan, NH-19 & nearby Mathura zones.`,
              },
              {
                icon: <UtensilsCrossed className="h-5 w-5 text-[#B4532A]" />,
                title: 'One-Tap Checkout Validation',
                desc: 'Coupon discounts and GST calculations preview transparently in your order summary before payment.',
              },
              {
                icon: <CalendarDays className="h-5 w-5 text-[#B4532A]" />,
                title: 'Private Salon Group Tastings',
                desc: 'Hosting 8–24 guests? Reserve our Rosewood Salon for bespoke five-course menus crafted by Chef Arjun.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] p-6 space-y-2.5"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#B4532A]/10">
                  {item.icon}
                </div>
                <h3 className="font-luxury text-xl text-[#2B1710]">{item.title}</h3>
                <p className="text-xs leading-relaxed text-[#6B4E42] sm:text-sm">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[28px] bg-[#17110E] p-8 sm:p-10 text-[#F6EFE4] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 border border-[#E6B15C]/25">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                <Sparkles className="h-4 w-4" /> Ready for Tonight&apos;s Table?
              </div>
              <h3 className="mt-2 font-luxury text-3xl sm:text-4xl">
                Ready to Order Your Feast?
              </h3>
              <p className="mt-2 text-xs text-[#F6EFE4]/78 sm:text-sm">
                Complimentary doorstep delivery on all orders above {formatInr(freeDeliveryThreshold)}, or reserve a candlelit
                table at NH-19, Chaumuhan, Mathura.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/menu')}
                className="inline-flex items-center gap-2 rounded-full bg-[#E6B15C] px-6 py-3 text-xs font-bold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Order From Menu</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/reservations')}
                className="inline-flex items-center gap-2 rounded-full border border-[#F6EFE4]/25 bg-white/5 px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Reserve a Table</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
