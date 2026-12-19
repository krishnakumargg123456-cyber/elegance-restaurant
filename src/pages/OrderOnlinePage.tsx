import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChefHat,
  Clock,
  Flame,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Truck,
  Utensils,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useCart } from '../components/CartContext';
import { FoodImage } from '../components/FoodImage';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { DietarySquare } from '../components/elegance/EleganceHomeSections';
import { apiRequest } from '../lib/api';
import { usePublicStorefrontSync, useWebsiteSettings } from '../lib/useWebsiteSettings';
import { type EleganceDish, type EleganceOffer, formatInr } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

const BASE_CUISINES = [
  'All',
  'Indian',
  'Chinese',
  'Italian',
  'Continental',
  'Mexican',
  'Desserts',
  'Beverages',
];

type SortMode = 'recommended' | 'price_asc' | 'price_desc' | 'fastest';

const FREE_DELIVERY_THRESHOLD_PAISE = 79900;

const DELIVERY_ZONES = [
  { id: 'nh19', label: 'Chaumuhan & NH-19 Corridor', eta: '~20 mins' },
  { id: 'vrindavan', label: 'Vrindavan & Chhatikara', eta: '~30 mins' },
  { id: 'mathura_city', label: 'Mathura City & Krishna Nagar', eta: '~35 mins' },
  { id: 'highway', label: 'Mathura-Delhi Highway & Refineries', eta: '~40 mins' },
] as const;

const TAKEAWAY_SLOTS = [
  { id: 'asap', label: 'Express Counter · ~20 mins' },
  { id: '45m', label: 'Ready in 45 mins' },
  { id: 'evening', label: 'Evening Slot · 7:30 PM' },
] as const;

const PACKAGING_STANDARDS = [
  {
    icon: Flame,
    title: 'Copper-Lined Thermal Boxes',
    copy: 'Tamper-evident double-wall containers engineered to keep slow curries and sourdough crusts piping hot.',
  },
  {
    icon: ChefHat,
    title: 'Separate Finishing Condiments',
    copy: 'Burhani raita, crisp birista onions, fresh basil leaves, and mint chutneys pack separately for crisp arrival.',
  },
  {
    icon: ShieldCheck,
    title: 'Direct NH-19 Kitchen Dispatch',
    copy: 'Handled exclusively by our trained in-house riders—never stacked across multiple restaurant pickups.',
  },
];

export function OrderOnlinePage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const settings = useWebsiteSettings();
  const freeDeliveryThresholdPaise = settings.freeDeliveryAbovePaise || FREE_DELIVERY_THRESHOLD_PAISE;
  const {
    items,
    addDish,
    updateQty,
    totalCount,
    subtotalPaise,
    couponCode,
    setCouponCode,
    setCartOpen,
  } = useCart();

  const [serviceMode, setServiceMode] = useState<'DELIVERY' | 'TAKEAWAY' | 'DINE_IN'>('DELIVERY');
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>(DELIVERY_ZONES[0].id);
  const [takeawaySlotId, setTakeawaySlotId] = useState<string>(TAKEAWAY_SLOTS[0].id);
  const [dishes, setDishes] = useState<EleganceDish[]>([]);
  const [offers, setOffers] = useState<EleganceOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [dietary, setDietary] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('recommended');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [addedFlash, setAddedFlash] = useState<string | null>(null);

  const fetchOrderMenu = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    apiRequest<{ items: EleganceDish[]; offers?: EleganceOffer[] }>('/api/menu')
      .then((menuRes) => {
        setDishes(menuRes.items || []);
        setOffers(menuRes.offers || []);
      })
      .catch(() => {
        if (!silent) setDishes([]);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchOrderMenu(false);
  }, [fetchOrderMenu]);

  usePublicStorefrontSync(['menu.updated', 'offers.updated'], () => fetchOrderMenu(true));

  const cuisineList = useMemo(() => {
    const extra = Array.from(
      new Set(dishes.map((d) => d.cuisine?.trim()).filter((c): c is string => Boolean(c)))
    ).filter((c) => !BASE_CUISINES.some((b) => b.toLowerCase() === c.toLowerCase()));
    return [...BASE_CUISINES, ...extra];
  }, [dishes]);

  const activeZone =
    DELIVERY_ZONES.find((z) => z.id === deliveryZoneId) || DELIVERY_ZONES[0];

  const cuisineCounts = useMemo(() => {
    const map: Record<string, number> = { All: dishes.length };
    for (const d of dishes) {
      const key = d.cuisine || 'Other';
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [dishes]);

  const chefSignatures = useMemo(() => {
    return dishes
      .filter((d) => d.isAvailable && d.stockQty !== 0 && d.isChefSpecial)
      .slice(0, 3);
  }, [dishes]);

  const filtered = useMemo(() => {
    let list = dishes.slice();
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.cuisine.toLowerCase().includes(q)
      );
    }
    if (cuisine !== 'All') {
      list = list.filter((d) => d.cuisine.toLowerCase() === cuisine.toLowerCase());
    }
    if (dietary === 'VEG') list = list.filter((d) => d.isVeg);
    if (dietary === 'NON_VEG') list = list.filter((d) => !d.isVeg);

    if (sortBy === 'price_asc') {
      list.sort((a, b) => a.pricePaise - b.pricePaise);
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => b.pricePaise - a.pricePaise);
    } else if (sortBy === 'fastest') {
      list.sort((a, b) => (a.prepMinutes || 15) - (b.prepMinutes || 15));
    } else {
      list.sort(
        (a, b) =>
          Number(b.isChefSpecial) - Number(a.isChefSpecial) ||
          Number(b.isPopular) - Number(a.isPopular)
      );
    }
    return list;
  }, [dishes, search, cuisine, dietary, sortBy]);

  function getActiveVariant(dish: EleganceDish): string | null {
    return selectedVariants[dish.id] || dish.variants[0] || null;
  }

  function getDishCartInfo(dish: EleganceDish): { qty: number; targetKey: string | null } {
    const activeVariant = getActiveVariant(dish);
    const activeSpice = dish.spiceLevels[1] || dish.spiceLevels[0] || null;
    const matches = items.filter((entry) => entry.menuItemId === dish.id);
    const qty = matches.reduce((sum, entry) => sum + entry.quantity, 0);
    const exactMatch = matches.find(
      (entry) =>
        (entry.variant || null) === activeVariant &&
        (entry.spiceLevel || null) === activeSpice
    );
    return { qty, targetKey: exactMatch?.key || matches[0]?.key || null };
  }

  function handleQuickAdd(dish: EleganceDish) {
    if (!dish.isAvailable || dish.stockQty === 0) return;
    const chosenVariant = getActiveVariant(dish);
    addDish(dish, {
      quantity: 1,
      variant: chosenVariant,
      spiceLevel: dish.spiceLevels[1] || dish.spiceLevels[0] || null,
    });
    setAddedFlash(dish.id);
    window.setTimeout(() => setAddedFlash((cur) => (cur === dish.id ? null : cur)), 1000);
  }

  const remainingForFreeDelivery = Math.max(0, freeDeliveryThresholdPaise - subtotalPaise);
  const deliveryProgressPct = Math.min(
    100,
    Math.round((subtotalPaise / freeDeliveryThresholdPaise) * 100)
  );

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/order-online" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pb-24 lg:pb-16">
        {/* 1. ESPRESSO KITCHEN ORDERING HERO + FULFILLMENT MODES */}
        <section className="bg-[#110D0A] pt-28 pb-12 text-[#F6EFE4] sm:pt-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
            >
              <div className="max-w-2xl space-y-3">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Direct From Our Kitchen · NH-19, Chaumuhan, Mathura</span>
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] sm:text-5xl text-[#F6EFE4] text-balance">
                  Order Online with{' '}
                  <span className="italic font-normal text-[#E6B15C]">ÉLÉGANCE</span>
                </h1>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/78 sm:text-base">
                  Choose insulated doorstep delivery, express Level 2 counter takeaway, or
                  pre-order courses to fire just before your party arrives. Every dish reflects
                  live kitchen stock.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('/track-order')}
                  className="min-h-[44px] rounded-full border border-[#E6B15C]/35 bg-[#1B1410] px-5 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Track Live Order
                </button>
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="h-4 w-4 text-[#E6B15C]" />
                  <span>View Bag ({totalCount})</span>
                </button>
              </div>
            </motion.div>

            {/* Fulfillment Mode Switcher */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {[
                {
                  id: 'DELIVERY' as const,
                  title: 'Home Delivery',
                  detail: `Insulated copper-foil boxes · Free above ${formatInr(freeDeliveryThresholdPaise)}`,
                  eta: activeZone.eta,
                  icon: Truck,
                },
                {
                  id: 'TAKEAWAY' as const,
                  title: 'Express Takeaway',
                  detail: 'Skip queues · Collect warm at NH-19 highway pass',
                  eta: '~20 mins',
                  icon: Store,
                },
                {
                  id: 'DINE_IN' as const,
                  title: 'Dine-In Pre-Order',
                  detail: 'Courses timed cleanly as your party arrives',
                  eta: 'Table Ready',
                  icon: Utensils,
                },
              ].map((m) => {
                const Icon = m.icon;
                const active = serviceMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setServiceMode(m.id)}
                    className={`rounded-2xl border p-5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#E6B15C] bg-[#251914] text-[#F6EFE4] shadow-[0_12px_28px_rgba(0,0,0,0.35)]'
                        : 'border-white/12 bg-[#19120F] text-[#F6EFE4]/78 hover:border-[#E6B15C]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${
                          active ? 'bg-[#E6B15C] text-[#110D0A]' : 'bg-white/8 text-[#E6B15C]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#E6B15C] tabular-nums">
                        <Clock className="h-3 w-3" /> {m.eta}
                      </span>
                    </div>
                    <div className="mt-3 font-luxury text-xl text-[#F6EFE4]">{m.title}</div>
                    <p className="mt-0.5 text-xs text-[#F6EFE4]/68">{m.detail}</p>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Service Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#18120F] px-5 py-3.5 text-xs text-[#F6EFE4]/80">
              {serviceMode === 'DELIVERY' ? (
                <>
                  <div className="inline-flex items-center gap-2 font-medium text-[#E6B15C]">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Delivery Zone:</span>
                  </div>
                  <div className="flex flex-wrap gap-2 flex-1">
                    {DELIVERY_ZONES.map((z) => (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setDeliveryZoneId(z.id)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          deliveryZoneId === z.id
                            ? 'bg-[#E6B15C] text-[#110D0A]'
                            : 'bg-white/6 text-[#F6EFE4]/75 hover:bg-white/12'
                        }`}
                      >
                        {z.label} ({z.eta})
                      </button>
                    ))}
                  </div>
                </>
              ) : serviceMode === 'TAKEAWAY' ? (
                <>
                  <div className="inline-flex items-center gap-2 font-medium text-[#E6B15C]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Pickup Window:</span>
                  </div>
                  <div className="flex flex-wrap gap-2 flex-1">
                    {TAKEAWAY_SLOTS.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setTakeawaySlotId(slot.id)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          takeawaySlotId === slot.id
                            ? 'bg-[#E6B15C] text-[#110D0A]'
                            : 'bg-white/6 text-[#F6EFE4]/75 hover:bg-white/12'
                        }`}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-3">
                  <span>
                    Pre-select courses now and link your seating slot—our hearth brigade fires
                    starters 10 minutes before you arrive.
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/reservations')}
                    className="font-semibold text-[#E6B15C] hover:underline cursor-pointer"
                  >
                    Also reserve a table →
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. OFFERS & COMPLIMENTARY DELIVERY TRACKER */}
        <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8 space-y-4">
          {serviceMode === 'DELIVERY' && (
            <div className="rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] px-5 py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs font-medium text-[#2B1710]">
                {remainingForFreeDelivery === 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <Check className="h-4 w-4" /> Complimentary insulated delivery unlocked on your
                    order.
                  </span>
                ) : (
                  <span>
                    Add{' '}
                    <strong className="font-mono text-[#B4532A] tabular-nums">
                      {formatInr(remainingForFreeDelivery)}
                    </strong>{' '}
                    more for complimentary Mathura delivery.
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full sm:w-52 overflow-hidden rounded-full bg-[#EFE5D5]">
                <div
                  style={{ width: `${deliveryProgressPct}%` }}
                  className="h-full rounded-full bg-[#B4532A] transition-all duration-300"
                />
              </div>
            </div>
          )}

          {offers.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E6B15C]/40 bg-[#EFE5D5] px-5 py-3.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B4532A]">
                <Tag className="h-3.5 w-3.5" />
                <span>Dining Privileges</span>
              </div>
              <div className="flex flex-wrap gap-2 flex-1">
                {offers.slice(0, 4).map((o) => {
                  const applied = couponCode === o.code;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setCouponCode(applied ? '' : o.code)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        applied
                          ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4]'
                          : 'border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]'
                      }`}
                    >
                      <span className="font-mono">{o.code}</span> ·{' '}
                      {o.discount_type === 'PERCENT'
                        ? `${o.discount_value}% off`
                        : `${formatInr(o.discount_value)} off`}
                      {applied ? ' · Applied' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 3. CHEF'S RECOMMENDED SPOTLIGHT */}
        {!loading && cuisine === 'All' && !search.trim() && dietary === 'ALL' && chefSignatures.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between mb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                  Hearth Selection
                </p>
                <h2 className="mt-1 font-luxury text-2xl text-[#2B1710]">
                  Most Ordered Signatures Tonight
                </h2>
              </div>
              <span className="hidden sm:inline text-xs text-[#6B4E42]">
                Tap any plate to customize portion or add immediately
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {chefSignatures.map((sig) => {
                const sigCart = getDishCartInfo(sig);
                return (
                  <div
                    key={sig.id}
                    className="flex items-center gap-3.5 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-3 transition-colors hover:border-[#B4532A]/45"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(`/menu/item/${sig.id}`)}
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#17110E] cursor-pointer"
                    >
                      <FoodImage
                        src={sig.imageUrl}
                        alt={sig.name}
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B4532A]">
                        {sig.cuisine} · ~{sig.prepMinutes} mins
                      </p>
                      <h3 className="truncate font-luxury text-base text-[#2B1710]">{sig.name}</h3>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#B4532A] tabular-nums">
                          {formatInr(sig.pricePaise)}
                        </span>
                        {sigCart.qty > 0 && sigCart.targetKey ? (
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2B1710] px-2 py-0.5 text-[11px] font-semibold text-[#E6B15C]">
                            <button
                              type="button"
                              aria-label={`Remove one ${sig.name}`}
                              onClick={() => updateQty(sigCart.targetKey!, -1)}
                              className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono tabular-nums">{sigCart.qty}</span>
                            <button
                              type="button"
                              aria-label={`Add another ${sig.name}`}
                              onClick={() => handleQuickAdd(sig)}
                              className="inline-flex h-5 w-5 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(sig)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#2B1710] px-3 py-1 text-[11px] font-semibold text-[#E6B15C] hover:bg-[#B4532A] hover:text-[#F6EFE4] transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" /> Add
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. SEARCH, DIETARY, CUISINE FILTERS + CATALOG + DESKTOP FOLIO */}
        <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes, spices, or cuisines..."
                aria-label="Search dishes"
                className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#FAF5ED] py-2.5 pl-11 pr-4 text-sm text-[#2B1710] placeholder:text-[#8A6D5E] focus:border-[#B4532A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 rounded-2xl border border-[#2B1710]/14 bg-[#FAF5ED] p-1">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'VEG', label: 'Pure Veg' },
                    { id: 'NON_VEG', label: 'Non-Veg' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDietary(d.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      dietary === d.id
                        ? 'bg-[#B4532A] text-[#F6EFE4]'
                        : 'text-[#6B4E42] hover:text-[#2B1710]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                aria-label="Sort dishes"
                className="rounded-2xl border border-[#2B1710]/14 bg-[#FAF5ED] px-3.5 py-2 text-xs font-semibold text-[#2B1710] focus:border-[#B4532A] focus:outline-none cursor-pointer"
              >
                <option value="recommended">Chef’s Recommended</option>
                <option value="fastest">Fastest Prep Time</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {cuisineList.map((c) => {
              const count = cuisineCounts[c] || 0;
              const active = cuisine === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCuisine(c)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2B1710] text-[#E6B15C]'
                      : 'border border-[#2B1710]/12 bg-[#FAF5ED] text-[#6B4E42] hover:border-[#B4532A] hover:text-[#2B1710]'
                  }`}
                >
                  <span>{c}</span>
                  {!loading && count > 0 && (
                    <span className="font-mono text-[10px] opacity-70 tabular-nums">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Dish Grid (8 columns on lg) */}
            <div className="lg:col-span-8">
              {loading ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="h-80 animate-pulse rounded-3xl bg-[#EFE5D5]" />
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] p-10 text-center space-y-3">
                  <p className="font-luxury text-2xl text-[#2B1710]">No matching dishes found</p>
                  <p className="text-xs text-[#6B4E42]">
                    Try resetting the cuisine or dietary filters to explore our full kitchen
                    selection.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCuisine('All');
                      setDietary('ALL');
                    }}
                    className="rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {filtered.map((dish) => {
                    const soldOut = !dish.isAvailable || dish.stockQty === 0;
                    const lowStock =
                      !soldOut &&
                      typeof dish.stockQty === 'number' &&
                      dish.stockQty <= (dish.lowStockThreshold ?? 5);
                    const isAdded = addedFlash === dish.id;
                    const activeVariant = getActiveVariant(dish);
                    const cartInfo = getDishCartInfo(dish);

                    return (
                      <article
                        key={dish.id}
                        className={`group flex flex-col justify-between overflow-hidden rounded-[24px] border border-[#2B1710]/12 bg-[#FAF5ED] transition-all duration-200 hover:border-[#B4532A]/45 ${
                          soldOut ? 'opacity-70' : ''
                        }`}
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                            className="relative block aspect-[4/3] w-full overflow-hidden bg-[#17110E] text-left cursor-pointer"
                          >
                            <FoodImage
                              src={dish.imageUrl}
                              alt={dish.name}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#17110E]/70 to-transparent"
                            />
                            <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] text-[#F6EFE4]">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <DietarySquare isVeg={dish.isVeg} />
                                <span>{dish.cuisine}</span>
                              </span>
                              <span className="font-mono tabular-nums text-[#E6B15C]">
                                ~{dish.prepMinutes} mins
                              </span>
                            </div>
                            {soldOut && (
                              <div className="absolute inset-0 flex items-center justify-center bg-[#17110E]/70">
                                <span className="rounded-lg bg-[#F6EFE4] px-3.5 py-1 text-xs font-bold text-[#9E2A2B]">
                                  Sold Out Today
                                </span>
                              </div>
                            )}
                          </button>

                          <div className="p-5 pb-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="font-luxury text-xl leading-snug text-[#2B1710]">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                                  className="text-left hover:text-[#B4532A] transition-colors cursor-pointer"
                                >
                                  {dish.name}
                                </button>
                              </h3>
                              <span className="font-mono text-base font-bold text-[#B4532A] tabular-nums shrink-0">
                                {formatInr(dish.pricePaise)}
                              </span>
                            </div>

                            <p className="text-xs leading-relaxed text-[#6B4E42] line-clamp-2">
                              {dish.description}
                            </p>

                            {/* Interactive Portion Selector or Crisp Single Label */}
                            {(dish.variants.length > 0 || lowStock) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                {dish.variants.length > 1 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {dish.variants.map((variantLabel) => {
                                      const isSelected = activeVariant === variantLabel;
                                      return (
                                        <button
                                          key={variantLabel}
                                          type="button"
                                          onClick={() =>
                                            setSelectedVariants((prev) => ({
                                              ...prev,
                                              [dish.id]: variantLabel,
                                            }))
                                          }
                                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                            isSelected
                                              ? 'bg-[#2B1710] text-[#E6B15C]'
                                              : 'border border-[#2B1710]/14 bg-[#F6EFE4] text-[#6B4E42] hover:border-[#B4532A]'
                                          }`}
                                        >
                                          {variantLabel}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-medium text-[#8A6D5E]">
                                    {dish.variants[0] || 'Standard House Portion'}
                                  </span>
                                )}
                                {lowStock && (
                                  <span className="text-[11px] font-semibold text-[#B4532A] tabular-nums">
                                    Only {dish.stockQty} left
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 border-t border-[#2B1710]/10 px-5 py-3.5">
                          {cartInfo.qty > 0 && cartInfo.targetKey ? (
                            <div className="flex-1 inline-flex items-center justify-between rounded-full border border-[#B4532A] bg-[#2B1710] px-2 py-1 text-xs font-semibold text-[#F6EFE4]">
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${dish.name}`}
                                onClick={() => updateQty(cartInfo.targetKey!, -1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="font-mono tabular-nums text-[#E6B15C]">
                                {cartInfo.qty} in Bag
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${dish.name}`}
                                onClick={() => handleQuickAdd(dish)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={soldOut}
                              onClick={() => handleQuickAdd(dish)}
                              className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#B4532A] py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {soldOut ? (
                                <span>Unavailable</span>
                              ) : isAdded ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Add to Order</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                            className="min-h-[40px] rounded-full border border-[#2B1710]/18 bg-[#F6EFE4] px-4 py-2 text-xs font-semibold text-[#44261B] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Dish Story
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Desktop Order Folio (4 columns on lg) */}
            <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-[24px] border border-[#2B1710]/14 bg-[#17110E] p-6 text-[#F6EFE4] shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                      Your Kitchen Folio
                    </p>
                    <h3 className="mt-0.5 font-luxury text-xl text-[#F6EFE4]">
                      {serviceMode === 'DELIVERY'
                        ? activeZone.label
                        : serviceMode === 'TAKEAWAY'
                        ? 'Express Level 2 Counter'
                        : 'Dine-In Table Pre-Order'}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#E6B15C] tabular-nums">
                    {totalCount} {totalCount === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <ShoppingBag className="mx-auto h-7 w-7 text-[#E6B15C]/55" />
                    <p className="font-luxury text-lg text-[#F6EFE4]/90">Your slip awaits selection</p>
                    <p className="text-xs leading-relaxed text-[#F6EFE4]/60">
                      Choose dishes from our seven kitchens on the left to prepare your{' '}
                      {serviceMode.toLowerCase().replace('_', '-')} order.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                    {items.map((entry) => (
                      <div
                        key={entry.key}
                        className="flex items-start justify-between gap-3 border-b border-white/8 pb-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-medium text-[#F6EFE4]">
                            <DietarySquare isVeg={entry.isVeg} />
                            <span className="truncate">{entry.name}</span>
                          </div>
                          {(entry.variant || entry.spiceLevel) && (
                            <p className="mt-0.5 text-[11px] text-[#F6EFE4]/55">
                              {[entry.variant, entry.spiceLevel].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-2 py-0.5">
                            <button
                              type="button"
                              aria-label={`Remove ${entry.name}`}
                              onClick={() => updateQty(entry.key, -1)}
                              className="hover:text-[#E6B15C] cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono text-[11px] tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Add ${entry.name}`}
                              onClick={() => updateQty(entry.key, 1)}
                              className="hover:text-[#E6B15C] cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-[#E6B15C] tabular-nums">
                          {formatInr((entry.unitPricePaise + entry.addonsPricePaise) * entry.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between text-xs text-[#F6EFE4]/75">
                    <span>Subtotal (excl. GST)</span>
                    <span className="font-mono text-sm font-bold text-[#F6EFE4] tabular-nums">
                      {formatInr(subtotalPaise)}
                    </span>
                  </div>
                  {couponCode && (
                    <div className="flex items-center justify-between text-[11px] text-[#E6B15C]">
                      <span>Privilege Applied: {couponCode}</span>
                      <button
                        type="button"
                        onClick={() => setCouponCode('')}
                        className="underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setCartOpen(true)}
                      className="min-h-[42px] rounded-full border border-white/20 px-3 py-2 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer"
                    >
                      Edit Bag
                    </button>
                    <button
                      type="button"
                      disabled={totalCount === 0}
                      onClick={() => onNavigate(`/checkout?mode=${serviceMode}`)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#B4532A] px-3 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>Checkout</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* 5. INSULATED PACKAGING & DISPATCH STANDARDS */}
        <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 lg:px-8">
          <div className="grid gap-4 rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 sm:p-8 md:grid-cols-3">
            {PACKAGING_STANDARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-2">
                  <Icon className="h-5 w-5 text-[#B4532A]" />
                  <h3 className="font-luxury text-lg text-[#2B1710]">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-[#6B4E42]">{item.copy}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mobile Floating Bag Summary Bar (below lg) */}
        {totalCount > 0 && (
          <div className="fixed bottom-4 inset-x-0 z-30 mx-auto max-w-xl px-4 lg:hidden">
            <div className="flex items-center justify-between gap-4 rounded-full border border-[#E6B15C]/45 bg-[#17110E] px-5 py-3 text-[#F6EFE4] shadow-2xl">
              <div>
                <div className="text-xs font-semibold text-[#E6B15C] tabular-nums">
                  {totalCount} {totalCount === 1 ? 'dish' : 'dishes'} ·{' '}
                  {serviceMode.replace('_', '-')}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums">
                  {formatInr(subtotalPaise)} + GST
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="rounded-full border border-white/25 px-3.5 py-2 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  View Bag
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/checkout?mode=${serviceMode}`)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Checkout</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
