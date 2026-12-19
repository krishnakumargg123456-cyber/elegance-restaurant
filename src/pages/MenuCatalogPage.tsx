import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChefHat,
  Eye,
  Flame,
  Heart,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { DietarySquare } from '../components/elegance/EleganceHomeSections';
import { useCart } from '../components/CartContext';
import { FoodImage } from '../components/FoodImage';
import { getDishCulinaryStory } from '../data/dishStories';
import { apiRequest } from '../lib/api';
import { usePublicStorefrontSync } from '../lib/useWebsiteSettings';
import { type EleganceDish, formatInr } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

const BASE_CUISINE_TABS = [
  'All',
  'Indian',
  'Chinese',
  'Italian',
  'Continental',
  'Mexican',
  'Desserts',
  'Beverages',
];

export function MenuCatalogPage({
  user,
  initialCuisine,
  initialCategory,
  initialSpecial,
  initialSearch,
  onNavigate,
}: {
  user: UserProfile | null;
  initialCuisine?: string;
  initialCategory?: string;
  initialSpecial?: boolean;
  initialSearch?: string;
  onNavigate: (path: string) => void;
}) {
  const { addDish, setCartOpen } = useCart();
  const [dishes, setDishes] = useState<EleganceDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch || '');
  const [cuisine, setCuisine] = useState(initialCuisine || 'All');
  const [categoryPreset, setCategoryPreset] = useState(initialCategory || '');
  const [specialOnly, setSpecialOnly] = useState(Boolean(initialSpecial));
  const [dietary, setDietary] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [quickViewDish, setQuickViewDish] = useState<EleganceDish | null>(null);
  const [addedFlash, setAddedFlash] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  useEffect(() => {
    setCuisine(initialCuisine || 'All');
  }, [initialCuisine]);

  useEffect(() => {
    setCategoryPreset(initialCategory || '');
  }, [initialCategory]);

  useEffect(() => {
    setSpecialOnly(Boolean(initialSpecial));
  }, [initialSpecial]);

  useEffect(() => {
    if (initialSearch !== undefined) setSearch(initialSearch);
  }, [initialSearch]);

  const fetchMenu = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    apiRequest<{ items: EleganceDish[] }>('/api/menu')
      .then((res) => setDishes(res.items || []))
      .catch(() => {
        if (!silent) setDishes([]);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchMenu(false);
  }, [fetchMenu]);

  usePublicStorefrontSync(['menu.updated'], () => fetchMenu(true));

  const cuisineTabs = useMemo(() => {
    const extra = Array.from(
      new Set(dishes.map((d) => d.cuisine?.trim()).filter((c): c is string => Boolean(c)))
    ).filter((c) => !BASE_CUISINE_TABS.some((b) => b.toLowerCase() === c.toLowerCase()));
    return [...BASE_CUISINE_TABS, ...extra];
  }, [dishes]);

  useEffect(() => {
    if (!user) {
      setWishlistIds([]);
      return;
    }
    apiRequest<{ wishlist: Array<{ id: string }> }>('/api/customer/dashboard')
      .then((res) => setWishlistIds((res.wishlist || []).map((item) => item.id)))
      .catch(() => {});
  }, [user]);

  async function handleToggleWishlist(dishId: string) {
    if (!user) {
      onNavigate('/login');
      return;
    }
    try {
      const res = await apiRequest<{ saved: boolean }>('/api/customer/wishlist/toggle', {
        method: 'POST',
        body: { menuItemId: dishId },
      });
      setWishlistIds((prev) =>
        res.saved ? (prev.includes(dishId) ? prev : [...prev, dishId]) : prev.filter((id) => id !== dishId)
      );
    } catch {
      // ignore
    }
  }

  const filteredDishes = useMemo(() => {
    let list = dishes.slice();
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.cuisine.toLowerCase().includes(q) ||
          d.ingredients.some((i) => i.toLowerCase().includes(q))
      );
    }
    if (cuisine !== 'All') {
      list = list.filter((d) => d.cuisine.toLowerCase() === cuisine.toLowerCase());
    }
    if (categoryPreset === 'starters') {
      list = list.filter((d) => {
        const txt = `${d.categoryName} ${d.name} ${d.description}`.toLowerCase();
        return /starter|tikka|taco|dim sum|kebab|soup|salad|appetizer/.test(txt);
      });
    } else if (categoryPreset === 'mains') {
      list = list.filter((d) => {
        const txt = `${d.categoryName} ${d.cuisine}`.toLowerCase();
        return (
          !/dessert|beverage|drink/.test(txt) &&
          !/starter|taco|dim sum/.test(d.name.toLowerCase())
        );
      });
    }
    if (specialOnly) {
      list = list.filter((d) => d.isChefSpecial || d.isPopular);
    }
    if (dietary === 'VEG') list = list.filter((d) => d.isVeg);
    if (dietary === 'NON_VEG') list = list.filter((d) => !d.isVeg);

    if (sortBy === 'price_asc') list.sort((a, b) => a.pricePaise - b.pricePaise);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.pricePaise - a.pricePaise);
    else list.sort((a, b) => Number(b.isPopular) - Number(a.isPopular) || Number(b.isChefSpecial) - Number(a.isChefSpecial));

    return list;
  }, [dishes, search, cuisine, categoryPreset, specialOnly, dietary, sortBy]);

  const chefSpecials = useMemo(
    () => dishes.filter((d) => d.isChefSpecial).slice(0, 3),
    [dishes]
  );

  function handleQuickAdd(dish: EleganceDish) {
    if (!dish.isAvailable || dish.stockQty === 0) return;
    addDish(dish, {
      quantity: 1,
      variant: dish.variants[0] || null,
      spiceLevel: dish.spiceLevels[1] || dish.spiceLevels[0] || null,
    });
    setAddedFlash(dish.id);
    setTimeout(() => setAddedFlash((c) => (c === dish.id ? null : c)), 1400);
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/menu" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pt-24 pb-20">
        {/* Top Hero Strip */}
        <section className="border-b border-[#2B1710]/10 bg-[#EFE5D5] px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Handcrafted Global Kitchen
            </p>
            <div className="mt-2 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div>
                <h1 className="font-editorial text-4xl text-[#2B1710] sm:text-5xl">
                  Explore Our Menu
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-[#2B1710]/75 sm:text-base">
                  Order freshly cooked Indian, Chinese, Italian, Continental &amp; Mexican dishes,
                  artisanal desserts, and botanical beverages directly to your doorstep or table.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-2 self-start rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#44261B] cursor-pointer"
              >
                <span>Open Cart Bag</span>
              </button>
            </div>

            {/* Search, Dietary & Price Sort Toolbar */}
            <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#2B1710]/45" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search dishes, ingredients, or flavours..."
                  className="w-full rounded-full border border-[#2B1710]/18 bg-[#FAF5ED] py-3 pl-11 pr-4 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] p-1 md:col-span-4">
                {(
                  [
                    { id: 'ALL', label: 'All Items' },
                    { id: 'VEG', label: 'Pure Veg' },
                    { id: 'NON_VEG', label: 'Non-Veg' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDietary(d.id)}
                    className={`flex-1 rounded-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      dietary === d.id
                        ? 'bg-[#B4532A] text-[#F6EFE4]'
                        : 'text-[#2B1710]/75 hover:text-[#2B1710]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="relative md:col-span-3">
                <ArrowUpDown className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#B4532A]" />
                <select
                  aria-label="Sort dishes"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="w-full rounded-full border border-[#2B1710]/18 bg-[#FAF5ED] py-3 pl-10 pr-4 text-xs font-semibold text-[#2B1710] focus:border-[#B4532A] focus:outline-none cursor-pointer"
                >
                  <option value="popular">Popular &amp; Chef Specials</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {/* 7-Cuisine Category Navigation Tabs */}
            <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1">
              {cuisineTabs.map((tab) => {
                const active = cuisine.toLowerCase() === tab.toLowerCase();
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCuisine(tab)}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2B1710] text-[#E6B15C]'
                        : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710]/80 hover:border-[#B4532A]'
                    }`}
                  >
                    {tab === 'All' ? 'All Cuisines' : tab}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Chef Specials Spotlight Strip */}
        {cuisine === 'All' && !search && dietary === 'ALL' && chefSpecials.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
              <ChefHat className="h-4 w-4" />
              <span>Chef Arjun&apos;s Signature Picks</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {chefSpecials.map((sp) => (
                <div
                  key={sp.id}
                  className="flex items-center gap-4 rounded-3xl border border-[#E6B15C]/40 bg-[#2B1710] p-4 text-[#F6EFE4] shadow-md"
                >
                  <div className="plate-frame h-18 w-18 shrink-0 overflow-hidden rounded-full p-1">
                    <FoodImage
                      src={sp.imageUrl}
                      alt={sp.name}
                      className="h-full w-full rounded-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#E6B15C]">
                      <Sparkles className="h-3 w-3" /> {sp.cuisine}
                    </div>
                    <h3
                      onClick={() => onNavigate(`/menu/item/${sp.id}`)}
                      className="font-editorial text-base truncate hover:text-[#E6B15C] cursor-pointer transition-colors"
                    >
                      {sp.name}
                    </h3>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#E6B15C] tabular-nums">
                        {formatInr(sp.pricePaise)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/menu/item/${sp.id}`)}
                          className="rounded-full border border-[#E6B15C]/40 px-2.5 py-1 text-[10px] font-semibold text-[#E6B15C] hover:bg-[#E6B15C]/15 cursor-pointer"
                        >
                          Story
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(sp)}
                          className="rounded-full bg-[#B4532A] px-3 py-1 text-[11px] font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                        >
                          {addedFlash === sp.id ? 'Added' : '+ Add'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Complete Dish Grid */}
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between text-xs text-[#2B1710]/70">
            <span>
              Showing <strong className="text-[#2B1710]">{filteredDishes.length}</strong> handcrafted
              dishes
            </span>
            {(cuisine !== 'All' || dietary !== 'ALL' || search) && (
              <button
                type="button"
                onClick={() => {
                  setCuisine('All');
                  setDietary('ALL');
                  setSearch('');
                }}
                className="font-semibold text-[#B4532A] hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-80 animate-pulse rounded-3xl border border-[#2B1710]/10 bg-[#EFE5D5]"
                />
              ))}
            </div>
          ) : filteredDishes.length === 0 ? (
            <div className="rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] p-12 text-center">
              <Flame className="mx-auto h-8 w-8 text-[#B4532A]" />
              <h3 className="mt-3 font-editorial text-2xl text-[#2B1710]">
                No matching dishes found
              </h3>
              <p className="mt-1 text-sm text-[#2B1710]/70">
                Try clearing your dietary or search filters to view the full kitchen menu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDishes.map((dish) => {
                const isAdded = addedFlash === dish.id;
                const soldOut = !dish.isAvailable || dish.stockQty === 0;
                const lowStock =
                  !soldOut &&
                  typeof dish.stockQty === 'number' &&
                  dish.stockQty <= (dish.lowStockThreshold ?? 5);
                return (
                  <article
                    key={dish.id}
                    className={`soft-card group flex flex-col justify-between overflow-hidden rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] ${
                      soldOut ? 'opacity-75' : ''
                    }`}
                  >
                    <div>
                      <div
                        onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                        className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFE5D5] cursor-pointer"
                      >
                        <FoodImage
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-[#F6EFE4]/95 px-2.5 py-1 shadow-xs">
                          <DietarySquare isVeg={dish.isVeg} />
                          <span className="text-[11px] font-semibold text-[#2B1710]">
                            {dish.cuisine}
                          </span>
                        </div>
                        <div className="absolute top-3 right-3 flex items-center gap-1.5">
                          {dish.isPopular && !soldOut && (
                            <span className="rounded-full bg-[#B4532A] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#F6EFE4]">
                              Popular
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleWishlist(dish.id);
                            }}
                            aria-label={wishlistIds.includes(dish.id) ? `Remove ${dish.name} from wishlist` : `Save ${dish.name} to wishlist`}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                              wishlistIds.includes(dish.id)
                                ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4]'
                                : 'border-[#2B1710]/15 bg-[#F6EFE4]/95 text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A]'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${wishlistIds.includes(dish.id) ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                        {soldOut && (
                          <div className="absolute inset-0 flex items-center justify-center bg-[#2B1710]/60">
                            <span className="rounded-full bg-[#F6EFE4] px-4 py-1 text-xs font-bold uppercase tracking-wider text-[#9E2A2B]">
                              Sold Out Today
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-5 pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                            className="font-editorial text-xl leading-snug text-[#2B1710] hover:text-[#B4532A] transition-colors cursor-pointer"
                          >
                            {dish.name}
                          </h3>
                          <span className="font-mono text-base font-bold text-[#B4532A] tabular-nums shrink-0">
                            {formatInr(dish.pricePaise)}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#2B1710]/75 line-clamp-2 sm:text-sm">
                          {dish.description}
                        </p>
                        <div className="mt-3 flex items-center justify-between text-[11px] text-[#2B1710]/55">
                          <span>Prep ~{dish.prepMinutes} mins · {dish.variants[0] || 'Standard Serve'}</span>
                          {lowStock && (
                            <span className="font-semibold text-[#B4532A]">Only {dish.stockQty} left</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-[#2B1710]/8 px-5 py-4">
                      <button
                        type="button"
                        disabled={soldOut}
                        onClick={() => handleQuickAdd(dish)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B4532A] py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
                            <span>Add to Cart</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickViewDish(dish)}
                        className="inline-flex items-center justify-center gap-1 rounded-full border border-[#2B1710]/18 bg-[#F6EFE4] px-3 py-2.5 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Quick View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                        className="rounded-full border border-[#2B1710]/18 bg-[#F6EFE4] px-3 py-2.5 text-xs font-semibold text-[#B4532A] hover:border-[#B4532A] cursor-pointer"
                      >
                        Dish Story
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />

      {/* Quick-View Modal */}
      <AnimatePresence>
        {quickViewDish && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQuickViewDish(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1710]/80 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] shadow-2xl grid md:grid-cols-12"
            >
              <div className="relative aspect-[4/3] md:aspect-auto md:col-span-5 bg-[#EFE5D5]">
                <FoodImage
                  src={quickViewDish.imageUrl}
                  alt={quickViewDish.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 md:col-span-7 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <DietarySquare isVeg={quickViewDish.isVeg} />
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#B4532A]">
                        {quickViewDish.cuisine}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleWishlist(quickViewDish.id)}
                        aria-label="Toggle wishlist"
                        className={`rounded-full border p-1.5 transition-colors cursor-pointer ${
                          wishlistIds.includes(quickViewDish.id)
                            ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4]'
                            : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710]/70 hover:text-[#B4532A]'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${wishlistIds.includes(quickViewDish.id) ? 'fill-current' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickViewDish(null)}
                        aria-label="Close quick view"
                        className="rounded-full p-1 text-[#2B1710]/60 hover:text-[#B4532A] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <h3 className="mt-2 font-editorial text-2xl text-[#2B1710]">
                    {quickViewDish.name}
                  </h3>
                  <div className="mt-1 font-mono text-xl font-bold text-[#B4532A] tabular-nums">
                    {formatInr(quickViewDish.pricePaise)}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#2B1710]/80 sm:text-sm">
                    {quickViewDish.description}
                  </p>

                  {(() => {
                    const qStory = getDishCulinaryStory(quickViewDish);
                    return (
                      <div className="mt-4 space-y-2 rounded-2xl border border-[#2B1710]/10 bg-[#EFE5D5]/70 p-3.5">
                        <div className="flex items-start gap-2 text-xs">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4532A]" />
                          <div>
                            <span className="font-semibold text-[#B4532A]">Famous From: </span>
                            <span className="font-medium text-[#2B1710]">{qStory.famousFrom}</span>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 text-xs">
                          <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B4532A]" />
                          <div>
                            <span className="font-semibold text-[#B4532A]">Crafted By: </span>
                            <span className="text-[#2B1710]/85">{qStory.cookingMethod}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {quickViewDish.ingredients.length > 0 && (
                    <div className="mt-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2B1710]/60">
                        Key Ingredients
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {quickViewDish.ingredients.map((ing) => (
                          <span
                            key={ing}
                            className="rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] px-2.5 py-0.5 text-[11px] font-medium"
                          >
                            {ing}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickViewDish.allergens.length > 0 && (
                    <p className="mt-3 text-[11px] font-medium text-amber-800">
                      Allergens: {quickViewDish.allergens.join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleQuickAdd(quickViewDish);
                      setQuickViewDish(null);
                      setCartOpen(true);
                    }}
                    className="flex-1 rounded-full bg-[#B4532A] py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                  >
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = quickViewDish.id;
                      setQuickViewDish(null);
                      onNavigate(`/menu/item/${targetId}`);
                    }}
                    className="rounded-full border border-[#2B1710]/20 bg-[#2B1710] px-4 py-3 text-xs font-semibold text-[#E6B15C] hover:bg-[#44261B] cursor-pointer"
                  >
                    Full Origin &amp; Recipe
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
