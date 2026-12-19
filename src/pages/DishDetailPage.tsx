import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  ChefHat,
  Clock,
  Flame,
  Heart,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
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

const HERO_DISH_FALLBACKS: Record<string, EleganceDish> = {
  'seoul-bibimbap': {
    id: 'seoul-bibimbap',
    categoryId: 'cat_rb_mains',
    categoryName: 'Signature Bowl',
    cuisine: 'Korean · Chef Drop',
    name: 'The Stone Bowl',
    description:
      'Sizzling dolsot stone-pot rice layered with caramelized bulgogi beef, seasoned garden namul, farm egg yolk, and smoky fermented gochujang.',
    pricePaise: 69000,
    imageUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184531_4c1d66bb-d81d-4b3f-a4df-5b0837613dc9.png&w=1920&q=85',
    isVeg: false,
    isAvailable: true,
    isPopular: true,
    isChefSpecial: true,
    prepMinutes: 18,
    stockQty: 15,
    lowStockThreshold: 4,
    allergens: ['Soy', 'Sesame', 'Egg'],
    ingredients: ['Short-Grain Rice', 'Bulgogi Beef', 'Gochujang', 'Toasted Sesame', 'Spinach Namul', 'Shiitake'],
    addons: [
      { name: 'Extra Crispy Kimchi', pricePaise: 7900 },
      { name: 'Extra Bulgogi Sear', pricePaise: 14900 },
    ],
    variants: ['Single Stone Bowl', 'Chef Feast Portion'],
    spiceLevels: ['Mild Gochujang', 'Classic Smoky', 'Extra Fiery'],
  },
  'seoul-dumplings': {
    id: 'seoul-dumplings',
    categoryId: 'cat_rb_starters',
    categoryName: 'Artisan Dumplings',
    cuisine: 'East Asian · Chef Drop',
    name: 'The Steamer',
    description:
      'Twelve hand-pleated pork & garlic-chive dumplings steamed in stacked woven bamboo baskets beside smoky house chili-soy oil.',
    pricePaise: 54000,
    imageUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184537_8af92c4e-97aa-4845-a6ca-0ce8ff63b28f.png&w=1920&q=85',
    isVeg: false,
    isAvailable: true,
    isPopular: true,
    isChefSpecial: true,
    prepMinutes: 15,
    stockQty: 18,
    lowStockThreshold: 4,
    allergens: ['Gluten', 'Soy', 'Sesame'],
    ingredients: ['Hand-Rolled Wrapper', 'Garlic Chives', 'Fresh Ginger', 'Chili-Soy Oil', 'Sesame'],
    addons: [{ name: 'Extra Ginger-Chili Dipping Oil', pricePaise: 5900 }],
    variants: ['Twelve Pieces'],
    spiceLevels: ['Mild Soy', 'Chili Oil Kick'],
  },
  'seoul-chicken': {
    id: 'seoul-chicken',
    categoryId: 'cat_rb_starters',
    categoryName: 'Wok & Fire',
    cuisine: 'Korean · Chef Drop',
    name: 'The Crunch Bucket',
    description:
      'Eight double-fried crispy pieces tossed over blazing skillet flames in your choice of Soy Garlic, spicy Yangnyeom, or Honey Butter glaze.',
    pricePaise: 79000,
    imageUrl:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184544_ef140212-c090-4256-a78a-b814a7214469.png&w=1920&q=85',
    isVeg: false,
    isAvailable: true,
    isPopular: true,
    isChefSpecial: true,
    prepMinutes: 20,
    stockQty: 14,
    lowStockThreshold: 4,
    allergens: ['Soy', 'Sesame', 'Dairy'],
    ingredients: ['Double-Fried Crisp Crust', 'Potato Starch', 'Toasted Sesame', 'Pickled Daikon'],
    addons: [
      { name: 'Pickled Daikon Slaw', pricePaise: 6900 },
      { name: 'Extra Glaze Dip', pricePaise: 5900 },
    ],
    variants: ['8 Pieces · Soy Garlic', '8 Pieces · Yangnyeom', '8 Pieces · Honey Butter'],
    spiceLevels: ['Honey Butter (Mild)', 'Soy Garlic (Savory)', 'Yangnyeom (Hot)'],
  },
};

export function DishDetailPage({
  dishId,
  user,
  onNavigate,
}: {
  dishId: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const { addDish, setCartOpen } = useCart();
  const [dish, setDish] = useState<EleganceDish | null>(null);
  const [recommended, setRecommended] = useState<EleganceDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [variant, setVariant] = useState('');
  const [spiceLevel, setSpiceLevel] = useState('');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [savedWish, setSavedWish] = useState(false);
  const [addedDone, setAddedDone] = useState(false);

  const loadDish = useCallback(
    (silent = false) => {
      const heroFallback = HERO_DISH_FALLBACKS[dishId];
      if (!silent) setLoading(true);
      apiRequest<{ dish: EleganceDish; recommended: EleganceDish[] }>(
        `/api/menu/${encodeURIComponent(dishId)}`
      )
        .then((res) => {
          setDish(res.dish);
          setRecommended(res.recommended || []);
          if (!silent) {
            setVariant(res.dish.variants?.[0] || '');
            setSpiceLevel(res.dish.spiceLevels?.[1] || res.dish.spiceLevels?.[0] || '');
            setSelectedAddons([]);
            setQty(1);
          }
        })
        .catch(() => {
          if (heroFallback) {
            setDish(heroFallback);
            setRecommended([]);
            if (!silent) {
              setVariant(heroFallback.variants[0] || '');
              setSpiceLevel(heroFallback.spiceLevels[1] || heroFallback.spiceLevels[0] || '');
              setSelectedAddons([]);
              setQty(1);
            }
          } else if (!silent) {
            setDish(null);
            setRecommended([]);
          }
        })
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [dishId]
  );

  useEffect(() => {
    loadDish(false);
  }, [loadDish]);

  usePublicStorefrontSync(['menu.updated'], () => loadDish(true));

  useEffect(() => {
    if (!user) {
      setSavedWish(false);
      return;
    }
    apiRequest<{ wishlist: Array<{ id: string }> }>('/api/customer/dashboard')
      .then((res) => {
        const list = res.wishlist || [];
        setSavedWish(list.some((item) => item.id === dishId));
      })
      .catch(() => {});
  }, [user, dishId]);

  async function toggleWishlist() {
    if (!dish) return;
    if (!user) {
      onNavigate('/login');
      return;
    }
    try {
      const res = await apiRequest<{ saved: boolean }>('/api/customer/wishlist/toggle', {
        method: 'POST',
        body: { menuItemId: dish.id },
      });
      setSavedWish(res.saved);
    } catch {
      // ignore
    }
  }

  function toggleAddon(name: string) {
    setSelectedAddons((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]
    );
  }

  function handleAddToCart() {
    if (!dish || !dish.isAvailable || dish.stockQty === 0) return;
    addDish(dish, {
      quantity: qty,
      variant: variant || null,
      spiceLevel: spiceLevel || null,
      addons: selectedAddons,
      instructions: instructions.trim() || null,
    });
    setAddedDone(true);
    setTimeout(() => setAddedDone(false), 1600);
  }

  const addonsTotalPaise =
    dish?.addons
      ?.filter((a) => selectedAddons.includes(a.name))
      .reduce((s, a) => s + a.pricePaise, 0) || 0;
  const computedTotal = dish ? (dish.pricePaise + addonsTotalPaise) * qty : 0;
  const story = dish ? getDishCulinaryStory(dish) : null;

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/menu" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <button
            type="button"
            onClick={() => onNavigate('/menu')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4532A] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Explore Menu</span>
          </button>

          {loading ? (
            <div className="mt-6 h-96 animate-pulse rounded-3xl bg-[#EFE5D5]" />
          ) : !dish || !story ? (
            <div className="mt-8 rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] p-12 text-center">
              <h1 className="font-luxury text-3xl text-[#2B1710]">Dish Not Found</h1>
              <button
                type="button"
                onClick={() => onNavigate('/menu')}
                className="mt-4 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <>
              <div className="mt-6 grid gap-10 lg:grid-cols-12 items-start">
                {/* Left Photo Stage + Famous Origin Banner */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="soft-card overflow-hidden rounded-[34px] border border-[#2B1710]/12 bg-[#FAF5ED]">
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1D120D]">
                      <FoodImage
                        src={dish.imageUrl}
                        alt={dish.name}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C0F0A]/88 px-3.5 py-1.5 text-[11px] font-semibold text-[#E6B15C] backdrop-blur-md">
                          <MapPin className="h-3.5 w-3.5 text-[#E6B15C]" />
                          <span>{story.regionTag} Heritage</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFE4]/95 px-3 py-1.5 text-[11px] font-semibold text-[#2B1710] shadow-xs">
                          <Clock className="h-3.5 w-3.5 text-[#B4532A]" />
                          <span>Crafted in ~{dish.prepMinutes} mins</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Origin & Signature Highlight Box under Photo */}
                  <div className="rounded-3xl border border-[#E6B15C]/45 bg-[#22110C] p-6 text-[#F6EFE4] shadow-md">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Where It Is Famous</span>
                    </div>
                    <h2 className="mt-2 font-luxury text-xl font-semibold text-[#F6EFE4] sm:text-2xl">
                      {story.famousFrom}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#F6EFE4]/82">
                      {story.heritageStory}
                    </p>
                    <div className="mt-4 flex items-start gap-2.5 border-t border-[#E6B15C]/20 pt-3.5 text-xs text-[#E6B15C]">
                      <ChefHat className="mt-0.5 h-4 w-4 shrink-0" />
                      <p className="leading-relaxed">
                        <strong className="font-semibold text-[#F6EFE4]">Chef Arjun&apos;s Secret: </strong>
                        <span className="text-[#F6EFE4]/85">{story.chefSecret}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Editorial Details & Customization */}
                <div className="lg:col-span-6 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <DietarySquare isVeg={dish.isVeg} />
                        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                          {dish.cuisine} · {dish.categoryName}
                        </span>
                      </div>
                      <h1 className="mt-2 font-luxury text-3xl font-semibold text-[#2B1710] sm:text-4xl">
                        {dish.name}
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={toggleWishlist}
                      aria-label="Save to Wishlist"
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                        savedWish
                          ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4]'
                          : 'border-[#2B1710]/18 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${savedWish ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-luxury text-3xl font-semibold text-[#B4532A] tabular-nums">
                      {formatInr(dish.pricePaise)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D5] px-3 py-1 text-xs font-semibold text-[#2B1710]/80">
                      <Clock className="h-3.5 w-3.5 text-[#B4532A]" /> ~{dish.prepMinutes} mins
                    </span>
                    {(!dish.isAvailable || dish.stockQty === 0) && (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
                        Sold Out Today
                      </span>
                    )}
                    {dish.isAvailable &&
                      typeof dish.stockQty === 'number' &&
                      dish.stockQty > 0 &&
                      dish.stockQty <= (dish.lowStockThreshold ?? 5) && (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                          Only {dish.stockQty} portions left
                        </span>
                      )}
                  </div>

                  <p className="text-sm leading-relaxed text-[#2B1710]/84 sm:text-base">
                    {dish.description}
                  </p>

                  {/* Flavour & Cooking Architecture */}
                  <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#2B1710]/12 bg-[#EFE5D5]/65 p-4 sm:grid-cols-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                        Cooking Method
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2B1710]">
                        {story.cookingMethod}
                      </p>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                        Aroma Profile
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2B1710]">
                        {story.aromaNotes}
                      </p>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                        Texture &amp; Mouthfeel
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2B1710]">
                        {story.textureNotes}
                      </p>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                        Spice Character
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2B1710]">
                        {story.spiceCharacter}
                      </p>
                    </div>
                  </div>

                  {/* Ingredients & Allergens */}
                  {dish.ingredients.length > 0 && (
                    <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#B4532A]">
                        Key Chef Ingredients
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {dish.ingredients.map((ing) => (
                          <span
                            key={ing}
                            className="rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] px-3 py-1 text-xs font-medium"
                          >
                            {ing}
                          </span>
                        ))}
                      </div>
                      {dish.allergens.length > 0 && (
                        <div className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Allergen Advisory: Contains {dish.allergens.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Customizations: Portion / Spice / Add-ons */}
                  {dish.variants.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#2B1710]/70">
                        Portion Selection
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {dish.variants.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setVariant(v)}
                            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                              variant === v
                                ? 'bg-[#2B1710] text-[#E6B15C]'
                                : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710]'
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {dish.spiceLevels.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#2B1710]/70">
                        Spice Preference
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {dish.spiceLevels.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => setSpiceLevel(sp)}
                            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                              spiceLevel === sp
                                ? 'bg-[#B4532A] text-[#F6EFE4]'
                                : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710]'
                            }`}
                          >
                            {sp}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {dish.addons.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#2B1710]/70">
                        Optional Chef Accompaniments
                      </div>
                      <div className="mt-2 space-y-2">
                        {dish.addons.map((ad) => {
                          const checked = selectedAddons.includes(ad.name);
                          return (
                            <button
                              key={ad.name}
                              type="button"
                              onClick={() => toggleAddon(ad.name)}
                              className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                                checked
                                  ? 'border-[#B4532A] bg-[#FAF5ED]'
                                  : 'border-[#2B1710]/12 bg-[#FAF5ED]/60'
                              }`}
                            >
                              <span>{ad.name}</span>
                              <span className="font-mono text-[#B4532A]">
                                +{formatInr(ad.pricePaise)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="dish-note"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#2B1710]/70"
                    >
                      Kitchen Instructions (Optional)
                    </label>
                    <input
                      id="dish-note"
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g., Less oil, extra mint chutney, no nuts..."
                      className="mt-2 w-full rounded-2xl border border-[#2B1710]/18 bg-[#FAF5ED] px-4 py-3 text-xs text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>

                  {/* Qty + Primary CTA */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <div className="flex items-center gap-3 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="p-1 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm font-bold tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQty((q) =>
                            Math.min(
                              typeof dish.stockQty === 'number' && dish.stockQty > 0
                                ? dish.stockQty
                                : 20,
                              q + 1
                            )
                          )
                        }
                        aria-label="Increase quantity"
                        className="p-1 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!dish.isAvailable || dish.stockQty === 0}
                      onClick={handleAddToCart}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md hover:bg-[#933F1D] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {!dish.isAvailable || dish.stockQty === 0 ? (
                        <span>Currently Sold Out</span>
                      ) : addedDone ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Added to Cart</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-4 w-4" />
                          <span>Add to Cart · {formatInr(computedTotal)}</span>
                        </>
                      )}
                    </button>

                    {addedDone && (
                      <button
                        type="button"
                        onClick={() => setCartOpen(true)}
                        className="rounded-full border border-[#2B1710]/20 bg-[#2B1710] px-5 py-3.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                      >
                        View Bag
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* FULL CULINARY DOSSIER: HOW IT IS PREPARED + BEST SERVED WITH */}
              <section
                aria-labelledby="craft-story-heading"
                className="mt-14 rounded-[34px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 sm:p-10 shadow-sm"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-[#2B1710]/10 pb-6 md:flex-row md:items-end">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Inside Our Kitchen · Kaise Banta Hai</span>
                    </div>
                    <h2
                      id="craft-story-heading"
                      className="mt-2 font-luxury text-2xl font-semibold text-[#2B1710] sm:text-3xl"
                    >
                      How {dish.name} Is Crafted Fresh to Order
                    </h2>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#EFE5D5] px-4 py-2 text-xs font-semibold text-[#2B1710]">
                    <Flame className="h-3.5 w-3.5 text-[#B4532A]" />
                    <span>{story.cookingMethod}</span>
                  </div>
                </div>

                {/* Step-by-Step Kitchen Preparation */}
                <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
                  {story.howItIsMade.map((step, idx) => (
                    <div
                      key={step.title}
                      className="relative flex items-start gap-4 rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4]/75 p-5"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2B1710] font-mono text-sm font-bold text-[#E6B15C]">
                        0{idx + 1}
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="font-luxury text-lg font-semibold text-[#2B1710]">
                          {step.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-[#44261B]/85 sm:text-sm">
                          {step.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Best Enjoyed With Serving Ritual */}
                <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E6B15C]/45 bg-[#EFE5D5] px-6 py-5 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#B4532A] text-[#F6EFE4]">
                      <UtensilsCrossed className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                        Best Served With · Tasting Ritual
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#2B1710]">
                        {story.bestServedWith}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[#B4532A]">
                    <Sparkles className="h-4 w-4" />
                    <span>Handcrafted Fresh</span>
                  </div>
                </div>
              </section>

              {/* Recommended Pairing Dishes */}
              {recommended.length > 0 && (
                <section className="mt-16 border-t border-[#2B1710]/10 pt-12">
                  <h2 className="font-luxury text-2xl font-semibold text-[#2B1710] sm:text-3xl">
                    Recommended Chef Pairings
                  </h2>
                  <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {recommended.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => onNavigate(`/menu/item/${rec.id}`)}
                        className="soft-card group overflow-hidden rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] text-left cursor-pointer"
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden">
                          <FoodImage
                            src={rec.imageUrl}
                            alt={rec.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-4">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B4532A]">
                            {rec.cuisine}
                          </div>
                          <div className="mt-0.5 font-luxury text-base font-semibold text-[#2B1710] truncate">
                            {rec.name}
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold text-[#B4532A]">
                            {formatInr(rec.pricePaise)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
