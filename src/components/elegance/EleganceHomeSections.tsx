import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { type EleganceDish, formatInr } from '../../types/elegance';
import { useCart } from '../CartContext';
import { FoodImage } from '../FoodImage';
import { needsCustomerAuthOrProfile, useAuthSession } from '../../lib/authContext';

export function DietarySquare({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border bg-white ${
        isVeg ? 'border-emerald-700' : 'border-red-700'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-red-700'}`} />
    </span>
  );
}

type SignatureFilter = 'all' | 'indian' | 'global' | 'sweet';

const CRAFT_TICKER_ITEMS = [
  '18-Hour Slow Embers',
  'Whole Kashmiri Saffron',
  'Stone-Ground Daily Spices',
  'Wood-Fired Clay Tandoors',
  '7 Global Culinary Traditions',
  'NH-19 Mathura · Est. 2016',
];

export function EleganceHomeSections({
  dishes,
  onNavigate,
}: {
  dishes: EleganceDish[];
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = Boolean(useReducedMotion());
  const { addDish } = useCart();
  const authUser = useAuthSession();
  const [addedId, setAddedId] = useState<string | null>(null);
  const [sigFilter, setSigFilter] = useState<SignatureFilter>('all');
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const aboutRef = useRef<HTMLElement>(null);
  const { scrollYProgress: aboutProgress } = useScroll({
    target: aboutRef,
    offset: ['start end', 'end start'],
  });
  const aboutImgY = useTransform(aboutProgress, [0, 1], prefersReduced ? [0, 0] : [-18, 18]);

  const signatureList = useMemo(() => {
    let pool = dishes;
    if (sigFilter === 'indian') {
      pool = dishes.filter((d) => d.cuisine.toLowerCase().includes('indian'));
    } else if (sigFilter === 'global') {
      pool = dishes.filter((d) =>
        ['italian', 'chinese', 'continental', 'mexican'].some((c) =>
          d.cuisine.toLowerCase().includes(c)
        )
      );
    } else if (sigFilter === 'sweet') {
      pool = dishes.filter((d) =>
        ['dessert', 'beverage'].some((c) => d.cuisine.toLowerCase().includes(c))
      );
    }
    const popular = pool.filter((d) => d.isPopular || d.isChefSpecial);
    return (popular.length >= 3 ? popular : pool).slice(0, 5);
  }, [dishes, sigFilter]);

  useEffect(() => {
    setSpotlightIdx(0);
  }, [sigFilter]);

  const safeSpotlightIdx =
    signatureList.length > 0 ? Math.min(spotlightIdx, signatureList.length - 1) : 0;
  const spotlightDish = signatureList[safeSpotlightIdx] ?? null;

  const tastingPairings = useMemo(
    () =>
      signatureList
        .map((dish, originalIdx) => ({ dish, originalIdx }))
        .filter(({ originalIdx }) => originalIdx !== safeSpotlightIdx),
    [signatureList, safeSpotlightIdx]
  );

  function handleQuickAdd(dish: EleganceDish) {
    if (needsCustomerAuthOrProfile(authUser)) {
      onNavigate(`/menu/item/${encodeURIComponent(dish.id)}`);
      return;
    }
    addDish(dish, {
      quantity: 1,
      variant: dish.variants[0] || null,
      spiceLevel: dish.spiceLevels[1] || dish.spiceLevels[0] || null,
    });
    setAddedId(dish.id);
    window.setTimeout(() => setAddedId((cur) => (cur === dish.id ? null : cur)), 1500);
  }

  function stepSpotlight(dir: 1 | -1) {
    if (signatureList.length <= 1) return;
    setSpotlightIdx((cur) => (cur + dir + signatureList.length) % signatureList.length);
  }

  return (
    <>
      {/* SEAMLESS CULINARY CRAFT RIBBON TRANSITION */}
      <div
        aria-label="Culinary craft highlights"
        className="marquee-row relative overflow-hidden border-y border-[#E6B15C]/25 bg-[#22110C] py-3.5 text-[#E6B15C]"
      >
        <div className="animate-marquee-left flex w-max items-center gap-10 whitespace-nowrap">
          {[...CRAFT_TICKER_ITEMS, ...CRAFT_TICKER_ITEMS, ...CRAFT_TICKER_ITEMS].map(
            (item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-4 text-[11px] font-semibold uppercase tracking-[0.26em]"
              >
                <span>{item}</span>
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#B4532A]" />
              </span>
            )
          )}
        </div>
      </div>

      {/* SECTION 2: OUR CULINARY CRAFT (Asymmetric Parallax Editorial + Spice Seal) */}
      <section
        ref={aboutRef}
        id="about-intro"
        aria-labelledby="intro-heading"
        className="relative overflow-hidden bg-[#F6EFE4] px-5 py-20 text-[#2B1710] sm:px-8 lg:px-10 lg:py-28"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-[32px] border border-[#2B1710]/12 bg-[#2B1710] shadow-[0_28px_64px_rgba(43,23,16,0.16)]">
              <motion.div
                style={{ y: aboutImgY }}
                className="aspect-[4/3] w-full overflow-hidden scale-[1.06]"
              >
                <FoodImage
                  src="/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg"
                  alt="Candlelit multi-cuisine hospitality dining table at ÉLÉGANCE"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.05]"
                />
              </motion.div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2B1710]/45 via-transparent to-transparent"
              />
            </div>

            {/* Rotating Brass-Spice Seal Accent */}
            <motion.div
              aria-hidden="true"
              animate={prefersReduced ? undefined : { rotate: 360 }}
              transition={{ duration: 42, repeat: Infinity, ease: 'linear' }}
              className="pointer-events-none absolute -top-6 -right-6 hidden h-28 w-28 rounded-full border border-dashed border-[#B4532A]/45 bg-[#FAF5ED]/75 backdrop-blur-xs sm:block"
            />

            {/* Floating Editorial Heritage Note */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: 0.16 }}
              className="mt-4 sm:mt-0 sm:absolute sm:-bottom-6 sm:left-6 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED]/95 px-5 py-3.5 shadow-[0_18px_38px_rgba(43,23,16,0.14)] backdrop-blur-md"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#B4532A]/12 text-[#B4532A]">
                  <Flame className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                    Freshly Ground Daily
                  </p>
                  <p className="font-luxury text-sm font-semibold text-[#2B1710]">
                    42 Single-Origin Whole Spices
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6 pt-2 sm:pt-6 lg:pt-0"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#B4532A]">
              Our Culinary Craft
            </p>
            <h2
              id="intro-heading"
              className="font-luxury text-3xl font-semibold leading-[1.12] text-[#2B1710] text-balance sm:text-4xl lg:text-[46px]"
            >
              A sanctuary of{' '}
              <span className="italic font-normal text-[#B4532A]">slow embers</span>, whole
              spices, and warm hospitality.
            </h2>
            <p className="text-base leading-relaxed text-[#44261B]/85">
              Every morning begins with hand-roasting whole Kashmiri chillies, green cardamom, and
              star anise on hot granite before our clay tandoors and 18-hour handis ignite.
            </p>

            {/* Clean Architectural Metrics Row */}
            <div className="grid grid-cols-3 gap-4 border-y border-[#2B1710]/12 py-5">
              <div>
                <div className="font-luxury text-2xl font-semibold text-[#2B1710] sm:text-3xl">
                  18<span className="text-[#B4532A]">h</span>
                </div>
                <div className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-[#6B4E42]">
                  Slow Ember Simmer
                </div>
              </div>
              <div>
                <div className="font-luxury text-2xl font-semibold text-[#2B1710] sm:text-3xl">
                  7
                </div>
                <div className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-[#6B4E42]">
                  Global Cuisines
                </div>
              </div>
              <div>
                <div className="font-luxury text-2xl font-semibold text-[#2B1710] sm:text-3xl">
                  2016
                </div>
                <div className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-[#6B4E42]">
                  Mathura, UP
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/about')}
                className="group inline-flex items-center gap-3 rounded-full bg-[#2B1710] px-7 py-3.5 text-xs font-semibold tracking-wide text-[#F6EFE4] shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#44261B] cursor-pointer whitespace-nowrap"
              >
                <span>Discover Our Story</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C] transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 3: CHEF'S SIGNATURE TABLE (Interactive Spotlight Platter + Course Selector) */}
      <section
        id="signature-menu"
        aria-labelledby="signature-heading"
        className="relative overflow-hidden border-y border-[#2B1710]/12 bg-[#EFE5D5] px-5 py-20 text-[#2B1710] sm:px-8 lg:px-10 lg:py-28"
      >
        {/* Warm Atmospheric Radial Highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-20 h-96 w-96 rounded-full bg-[#E6B15C]/22 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-12 h-96 w-96 rounded-full bg-[#B4532A]/12 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-6xl">
          {/* Header + Sliding Underline Tabs */}
          <div className="flex flex-col justify-between gap-6 border-b border-[#2B1710]/12 pb-6 md:flex-row md:items-end">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.55 }}
              className="space-y-2"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#B4532A]">
                Chef&apos;s Signature Table
              </p>
              <h2
                id="signature-heading"
                className="font-luxury text-3xl font-semibold text-[#2B1710] text-balance sm:text-4xl lg:text-[48px]"
              >
                Signature{' '}
                <span className="italic font-normal text-[#B4532A]">Dishes</span>
              </h2>
            </motion.div>

            <div className="flex flex-wrap items-center gap-6">
              <div
                role="tablist"
                aria-label="Filter signature dishes"
                className="flex flex-wrap items-center gap-5 sm:gap-7"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'indian', label: 'Indian Hearth' },
                    { id: 'global', label: 'Global Plates' },
                    { id: 'sweet', label: 'Desserts & Bar' },
                  ] as const
                ).map((tab) => {
                  const active = sigFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSigFilter(tab.id)}
                      className={`relative pb-2 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'text-[#B4532A]' : 'text-[#44261B]/75 hover:text-[#2B1710]'
                      }`}
                    >
                      {tab.label}
                      {active && (
                        <motion.span
                          layoutId="sigFilterUnderline"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#B4532A]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/menu')}
                className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED]/85 px-4 py-2 text-xs font-semibold text-[#2B1710] transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer whitespace-nowrap"
              >
                <span>Full Menu</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={sigFilter}
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.32 }}
              className="mt-12 space-y-14"
            >
              {/* INTERACTIVE SPOTLIGHT PLATTER STAGE */}
              {spotlightDish && (
                <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
                  {/* Left: Rotating Porcelain & Gold Platter */}
                  <div className="lg:col-span-5 flex flex-col items-center">
                    <div className="relative flex h-72 w-72 items-center justify-center sm:h-[340px] sm:w-[340px]">
                      {/* Warm Halo Behind Plate */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(230,177,92,0.42)_0%,rgba(180,83,42,0.16)_52%,transparent_75%)] blur-xl"
                      />

                      {/* Slow Rotating Outer Brass Spice Ring */}
                      <motion.div
                        aria-hidden="true"
                        animate={prefersReduced ? undefined : { rotate: 360 }}
                        transition={{ duration: 54, repeat: Infinity, ease: 'linear' }}
                        className="pointer-events-none absolute -inset-3 rounded-full border border-dashed border-[#B4532A]/40"
                      />

                      {/* Animated Platter Swap */}
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={spotlightDish.id}
                          initial={
                            prefersReduced
                              ? { opacity: 1 }
                              : { opacity: 0, scale: 0.92, rotate: -10 }
                          }
                          animate={{ opacity: 1, scale: 1, rotate: 0 }}
                          exit={
                            prefersReduced
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.94, rotate: 8 }
                          }
                          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                          onClick={() => onNavigate(`/menu/item/${spotlightDish.id}`)}
                          className="plate-frame group relative h-full w-full rounded-full p-2.5 cursor-pointer"
                        >
                          <div className="relative h-full w-full overflow-hidden rounded-full bg-[#2B1710]">
                            <FoodImage
                              src={spotlightDish.imageUrl}
                              alt={spotlightDish.name}
                              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-108"
                            />
                          </div>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    {/* Platter Step Controls */}
                    {signatureList.length > 1 && (
                      <div className="mt-6 flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => stepSpotlight(-1)}
                          aria-label="Previous signature dish"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#2B1710]/20 bg-[#FAF5ED]/80 text-[#2B1710] transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="font-mono text-xs font-semibold tracking-widest text-[#6B4E42] tabular-nums">
                          0{safeSpotlightIdx + 1} / 0{signatureList.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepSpotlight(1)}
                          aria-label="Next signature dish"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#2B1710]/20 bg-[#FAF5ED]/80 text-[#2B1710] transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right: Spotlight Course Details */}
                  <div className="lg:col-span-7">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={spotlightDish.id}
                        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="space-y-5 text-center lg:text-left"
                      >
                        <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium text-[#6B4E42] lg:justify-start">
                          <span className="font-mono font-bold text-[#B4532A]">
                            COURSE 0{safeSpotlightIdx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <DietarySquare isVeg={spotlightDish.isVeg} />
                          <span>{spotlightDish.cuisine}</span>
                          {spotlightDish.isChefSpecial && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#B4532A]">
                                Chef&apos;s Spotlight
                              </span>
                            </>
                          )}
                          {spotlightDish.prepMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{spotlightDish.prepMinutes} mins</span>
                            </>
                          )}
                        </div>

                        <h3
                          onClick={() => onNavigate(`/menu/item/${spotlightDish.id}`)}
                          className="font-luxury text-3xl font-semibold leading-[1.12] text-[#2B1710] transition-colors hover:text-[#B4532A] sm:text-4xl lg:text-[42px] cursor-pointer"
                        >
                          {spotlightDish.name}
                        </h3>

                        <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#44261B]/85 sm:text-base lg:mx-0">
                          {spotlightDish.description}
                        </p>

                        {spotlightDish.ingredients.length > 0 && (
                          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#6B4E42] lg:justify-start">
                            <span className="font-semibold uppercase tracking-[0.16em] text-[#B4532A]">
                              Tasting Notes:
                            </span>
                            <span className="italic">
                              {spotlightDish.ingredients.slice(0, 4).join(' · ')}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-center gap-5 border-t border-[#2B1710]/12 pt-5 lg:justify-start">
                          <span className="font-mono text-2xl font-bold text-[#B4532A] tabular-nums">
                            {formatInr(spotlightDish.pricePaise)}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleQuickAdd(spotlightDish)}
                            className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                              addedId === spotlightDish.id
                                ? 'bg-emerald-700 text-white'
                                : 'bg-[#2B1710] text-[#F6EFE4] shadow-md hover:-translate-y-0.5 hover:bg-[#B4532A]'
                            }`}
                          >
                            {addedId === spotlightDish.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>Added to Cart</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5 text-[#E6B15C]" />
                                <span>Add to Cart</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigate(`/menu/item/${spotlightDish.id}`)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2B1710] underline-offset-4 transition-colors hover:text-[#B4532A] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <span>View Dish Story</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {/* PAIRED TASTING COURSES (Click plate to Spotlight, Title/Details for full view, + Add for Cart) */}
              {tastingPairings.length > 0 && (
                <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
                  {tastingPairings.map(({ dish, originalIdx }, idx) => {
                    const isAdded = addedId === dish.id;
                    const courseNo = `0${originalIdx + 1}`;
                    return (
                      <motion.article
                        key={dish.id}
                        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.2 }}
                        transition={{ duration: 0.45, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                        className="group flex items-start gap-5 border-t border-[#2B1710]/12 pt-7"
                      >
                        <button
                          type="button"
                          onClick={() => setSpotlightIdx(originalIdx)}
                          aria-label={`Highlight ${dish.name} on platter`}
                          title="Bring onto platter"
                          className="plate-frame relative h-24 w-24 shrink-0 rounded-full p-1 transition-transform duration-500 group-hover:scale-105 sm:h-28 sm:w-28 cursor-pointer"
                        >
                          <span className="block h-full w-full overflow-hidden rounded-full bg-[#2B1710]">
                            <FoodImage
                              src={dish.imageUrl}
                              alt={dish.name}
                              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                            />
                          </span>
                        </button>

                        <div className="flex flex-1 flex-col justify-between space-y-2 min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-medium text-[#6B4E42]">
                            <span className="font-mono font-bold text-[#B4532A]">{courseNo}</span>
                            <span aria-hidden="true">·</span>
                            <DietarySquare isVeg={dish.isVeg} />
                            <span className="truncate">{dish.cuisine}</span>
                            {dish.isChefSpecial && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#B4532A] shrink-0">
                                  Chef Special
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-baseline justify-between gap-3">
                            <h3
                              onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                              className="font-luxury text-xl font-semibold leading-snug text-[#2B1710] transition-colors group-hover:text-[#B4532A] cursor-pointer"
                            >
                              {dish.name}
                            </h3>
                            <span className="font-mono text-sm font-bold text-[#B4532A] tabular-nums shrink-0">
                              {formatInr(dish.pricePaise)}
                            </span>
                          </div>

                          <p className="text-xs leading-relaxed text-[#44261B]/80 line-clamp-2 sm:text-sm">
                            {dish.description}
                          </p>

                          <div className="flex items-center justify-between gap-3 pt-1.5">
                            <div className="flex items-center gap-3.5">
                              <button
                                type="button"
                                onClick={() => setSpotlightIdx(originalIdx)}
                                className="text-xs font-semibold text-[#B4532A] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                              >
                                Preview Plate
                              </button>
                              <span aria-hidden="true" className="text-[#2B1710]/25">
                                ·
                              </span>
                              <button
                                type="button"
                                onClick={() => onNavigate(`/menu/item/${dish.id}`)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B1710]/80 hover:text-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <span>Details</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleQuickAdd(dish)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                                isAdded
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-[#2B1710] text-[#F6EFE4] hover:bg-[#B4532A]'
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3 text-[#E6B15C]" />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* SECTION 4: THE DINING EXPERIENCE (Deep Espresso Salon & Layered Hospitality Visual) */}
      <section
        id="dining-experience"
        aria-labelledby="experience-heading"
        className="relative overflow-hidden bg-[#2B1710] px-5 py-20 text-[#F6EFE4] sm:px-8 lg:px-10 lg:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#B4532A]/24 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-[#E6B15C]/12 blur-3xl"
        />

        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-center space-y-6 order-2 lg:order-1"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#E6B15C]">
              Private Dining &amp; Evenings
            </p>
            <h2
              id="experience-heading"
              className="font-luxury text-3xl font-semibold leading-[1.12] text-[#F6EFE4] text-balance sm:text-4xl lg:text-[46px]"
            >
              The Dining{' '}
              <span className="italic font-normal text-[#E6B15C]">Experience</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#F6EFE4]/82 sm:text-base">
              From glowing brass candlelit salons and live tandoor aromas to private alcove tastings,
              every evening unfolds with unhurried grace.
            </p>

            <div className="space-y-3.5 border-t border-[#F6EFE4]/12 pt-5 text-xs sm:text-sm text-[#F6EFE4]/88">
              {[
                { icon: Flame, text: 'Open Charcoal Hearth & Aroma-Infused Courses' },
                { icon: ChefHat, text: 'Bespoke 7-Course Chef Tasting Salons' },
                { icon: Sparkles, text: 'Curated Celebrations & Sommelier Pairings' },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.text}
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.45, delay: 0.1 + idx * 0.08 }}
                    className="flex items-center gap-3"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E6B15C]/30 bg-[#E6B15C]/10 text-[#E6B15C]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span>{item.text}</span>
                  </motion.div>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/experience')}
                className="group inline-flex items-center gap-2.5 rounded-full border border-[#E6B15C] px-7 py-3 text-xs font-semibold tracking-wide text-[#E6B15C] transition-all duration-200 hover:bg-[#E6B15C] hover:text-[#2B1710] cursor-pointer whitespace-nowrap"
              >
                <span>Explore Experience</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative lg:col-span-7 order-1 lg:order-2"
          >
            <div className="overflow-hidden rounded-[32px] border border-[#E6B15C]/30 shadow-[0_28px_64px_rgba(0,0,0,0.42)]">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <FoodImage
                  src="/src/assets/images/signature_indian_feast_1796827590765.jpg"
                  alt="Curated multi-course evening table at ÉLÉGANCE"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.04]"
                />
              </div>
            </div>

            {/* Layered Brass-Rimmed Detail Medallion */}
            <motion.div
              aria-hidden="true"
              animate={prefersReduced ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -bottom-7 -left-5 hidden h-28 w-28 overflow-hidden rounded-full border-2 border-[#E6B15C]/70 bg-[#2B1710] shadow-[0_18px_40px_rgba(0,0,0,0.5)] sm:block"
            >
              <FoodImage
                src="/src/assets/images/hero_spice_stone_grind_1796827591276.jpg"
                alt=""
                className="h-full w-full object-cover"
              />
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 5: RESERVATION CTA (Interactive Seating Zone Showcase & Concierge Banner) */}
      <ReservationCtaBanner onNavigate={onNavigate} prefersReduced={Boolean(prefersReduced)} />
    </>
  );
}

const HOME_RESERVATION_ZONES = [
  {
    name: 'Main Dining Hall',
    label: 'Main Hall',
    note: 'Carved teakwood colonnades & warm evening brass lighting.',
    image: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
  },
  {
    name: 'Candlelight Hearth View',
    label: 'Hearth View',
    note: 'Front-row seats to our glowing copper tandoor & open kitchen theater.',
    image: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
  },
  {
    name: 'Rooftop Garden Terrace',
    label: 'Rooftop Terrace',
    note: 'Jasmine-scented open sky seating beneath glowing amber lanterns.',
    image: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
  },
  {
    name: 'Private Alcove Lounge',
    label: 'Private Alcove',
    note: 'Velvet privacy salon with dedicated service & bespoke pairings.',
    image: '/src/assets/images/auth_private_salon_1797519719742.jpg',
  },
];

function ReservationCtaBanner({
  onNavigate,
  prefersReduced,
}: {
  onNavigate: (path: string) => void;
  prefersReduced: boolean;
}) {
  const [activeZoneIdx, setActiveZoneIdx] = useState(0);
  const currentZone = HOME_RESERVATION_ZONES[activeZoneIdx] || HOME_RESERVATION_ZONES[0];

  return (
    <section
      id="reservations-cta"
      aria-labelledby="reserve-cta-heading"
      className="bg-[#F6EFE4] px-5 py-20 text-[#2B1710] sm:px-8 lg:px-10 lg:py-24"
    >
      <motion.div
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative mx-auto max-w-6xl overflow-hidden rounded-[34px] border border-[#E6B15C]/30 bg-[#2B1710] text-[#F6EFE4] shadow-[0_28px_64px_rgba(43,23,16,0.24)]"
      >
        {/* Inner Hairline Gold Architectural Frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 z-10 rounded-[26px] border border-[#E6B15C]/20"
        />

        <AnimatePresence mode="wait">
          <motion.div
            key={currentZone.image}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0.35, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.35 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <FoodImage
              src={currentZone.image}
              alt={`${currentZone.name} at ÉLÉGANCE`}
              className="h-full w-full object-cover opacity-48"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#2B1710]/96 via-[#2B1710]/84 to-[#2B1710]/58"
            />
          </motion.div>
        </AnimatePresence>

        <div className="relative z-20 flex flex-col justify-between gap-8 px-8 py-14 sm:px-14 sm:py-16 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#E6B15C]">
                Table Reservations · NH-19, Chaumuhan, Mathura
              </p>
              <h2
                id="reserve-cta-heading"
                className="font-luxury text-3xl font-semibold leading-tight text-[#F6EFE4] text-balance sm:text-5xl"
              >
                Your Table{' '}
                <span className="italic font-normal text-[#E6B15C]">Is Waiting.</span>
              </h2>
              <p className="text-sm text-[#F6EFE4]/84 sm:text-base">{currentZone.note}</p>
            </div>

            {/* Interactive Zone Switcher */}
            <div className="flex flex-wrap gap-2 pt-1" role="tablist" aria-label="Preview seating zones">
              {HOME_RESERVATION_ZONES.map((zone, idx) => {
                const isSelected = idx === activeZoneIdx;
                return (
                  <button
                    key={zone.name}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveZoneIdx(idx)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#E6B15C] bg-[#E6B15C] text-[#2B1710] shadow-sm'
                        : 'border-[#F6EFE4]/20 bg-[#2B1710]/60 text-[#F6EFE4]/82 hover:border-[#E6B15C]/60 hover:text-[#F6EFE4]'
                    }`}
                  >
                    {zone.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <button
              type="button"
              onClick={() =>
                onNavigate(`/reservations?zone=${encodeURIComponent(currentZone.name)}`)
              }
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#B4532A] px-8 py-4 text-sm font-semibold text-[#F6EFE4] shadow-[0_14px_30px_rgba(180,83,42,0.42)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
              <span>Reserve {currentZone.label}</span>
              <ArrowRight className="h-4 w-4 text-[#E6B15C] transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

