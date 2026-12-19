import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Flame,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { FoodImage } from '../FoodImage';
import { useCart } from '../CartContext';
import { needsCustomerAuthOrProfile, useAuthSession } from '../../lib/authContext';
import { useWebsiteSettings } from '../../lib/useWebsiteSettings';
import type { EleganceDish } from '../../types/elegance';
import heroBackdropImg from '../../assets/images/elegance_hero_backdrop_1797425178956.jpg';

interface HeroDropDish {
  id: string;
  tab: string;
  category: string;
  name: string;
  description: string;
  sizeNote?: string;
  priceInr: number;
  revealAt: number;
  hasStepper?: boolean;
  glazes?: readonly string[];
  startStill: string;
  video: string;
  endPlate: string;
  endAlt: string;
}

const HERO_DROP_DISHES: readonly HeroDropDish[] = [
  {
    id: 'seoul-bibimbap',
    tab: 'Stone Bowl',
    category: 'Signature Bowl',
    name: 'The Stone Bowl',
    description: 'Sizzling rice, bulgogi beef & smoky gochujang.',
    priceInr: 690,
    revealAt: 2.0,
    hasStepper: true,
    startStill:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184622_013f0a17-3d41-49a1-882a-6078dee5193c.png&w=1920&q=85',
    video:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261212_184711_d059fa76-242b-4d56-897a-73776729d4f7.mp4',
    endPlate:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184531_4c1d66bb-d81d-4b3f-a4df-5b0837613dc9.png&w=1920&q=85',
    endAlt: 'Stone pot bibimbap',
  },
  {
    id: 'seoul-dumplings',
    tab: 'The Steamer',
    category: 'Dumplings',
    name: 'The Steamer',
    description: 'Hand-pleated pork & chive with chili soy.',
    sizeNote: 'Twelve pieces',
    priceInr: 540,
    revealAt: 2.2,
    startStill:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184624_3c9880c6-a7ed-4338-865e-1dee58fff0a8.png&w=1920&q=85',
    video:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261212_184714_1d925bed-7735-4b54-88fb-7e8dd1e6fd54.mp4',
    endPlate:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184537_8af92c4e-97aa-4845-a6ca-0ce8ff63b28f.png&w=1920&q=85',
    endAlt: 'Steamed dumplings',
  },
  {
    id: 'seoul-chicken',
    tab: 'Crunch Bucket',
    category: 'Wok & Fire',
    name: 'The Crunch Bucket',
    description: 'Double-fried crispy glaze tossed over skillet flames.',
    sizeNote: '8 pieces',
    priceInr: 790,
    revealAt: 1.9,
    glazes: ['Soy garlic', 'Yangnyeom', 'Honey butter'],
    startStill:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184626_0ba33727-a4ae-48c6-956b-b7b21f6a337d.png&w=1920&q=85',
    video:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261212_184718_b4dc50b9-9931-46a3-929a-765435f3cb91.mp4',
    endPlate:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184544_ef140212-c090-4256-a78a-b814a7214469.png&w=1920&q=85',
    endAlt: 'Korean fried chicken',
  },
];

const EMBER_SPARKS = [
  { left: '22%', bottom: '18%', size: 4, duration: 5.2, delay: 0 },
  { left: '34%', bottom: '24%', size: 3, duration: 6.4, delay: 0.9 },
  { left: '58%', bottom: '14%', size: 5, duration: 5.8, delay: 0.4 },
  { left: '71%', bottom: '22%', size: 3.5, duration: 6.8, delay: 1.4 },
  { left: '46%', bottom: '28%', size: 3, duration: 4.9, delay: 1.9 },
];

export function HeroSection({
  dishes = [],
  onExploreMenu,
  onReserveTable,
  onInspectDish,
}: {
  dishes?: EleganceDish[];
  onExploreMenu: () => void;
  onReserveTable: () => void;
  onInspectDish?: (dishId: string) => void;
}) {
  const prefersReduced = Boolean(useReducedMotion());
  const { addRawEntry } = useCart();
  const authUser = useAuthSession();
  const settings = useWebsiteSettings();
  const isCustomHeadline =
    settings.heroHeadline &&
    settings.heroHeadline.trim() !== 'Where Every Flavour Tells a Story.';
  const heroSubtext =
    settings.heroSubtext &&
    settings.heroSubtext.trim() !==
      'Discover an extraordinary dining experience with handcrafted dishes, exceptional ingredients and flavours from around the world.'
      ? settings.heroSubtext
      : 'Stone-ground whole spices, blazing clay tandoors, and live crafted bowls prepared fresh for your table or doorstep.';

  const [activeIdx, setActiveIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mediaState, setMediaState] = useState<Record<number, 'idle' | 'playing' | 'done'>>({});
  const [shownMap, setShownMap] = useState<Record<number, boolean>>({});
  const [qty, setQty] = useState(1);
  const [glaze, setGlaze] = useState('Soy garlic');
  const [addedIdx, setAddedIdx] = useState<number | null>(null);
  const [lineStyle, setLineStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const builtRef = useRef<Record<number, boolean>>({});
  const busyRef = useRef(false);
  const activeIdxRef = useRef(0);
  const hoveringControlsRef = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const tabsWrapRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<Record<number, number>>({});
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const updateUnderline = useCallback((idx: number) => {
    const wrap = tabsWrapRef.current;
    const btn = tabRefs.current[idx];
    if (!wrap || !btn) return;
    const wRect = wrap.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    setLineStyle({
      left: bRect.left - wRect.left,
      width: bRect.width,
    });
  }, []);

  useLayoutEffect(() => {
    updateUnderline(activeIdx);
  }, [activeIdx, updateUnderline]);

  useEffect(() => {
    const onResize = () => updateUnderline(activeIdxRef.current);
    window.addEventListener('resize', onResize);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => updateUnderline(activeIdxRef.current));
    }
    return () => window.removeEventListener('resize', onResize);
  }, [updateUnderline]);

  const scheduleNextCycleRef = useRef<(idx: number) => void>(() => {});

  const finishDish = useCallback((idx: number) => {
    if (rafsRef.current[idx]) {
      cancelAnimationFrame(rafsRef.current[idx]);
      delete rafsRef.current[idx];
    }
    setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
    setShownMap((prev) => ({ ...prev, [idx]: true }));
    if (idx === activeIdxRef.current) {
      scheduleNextCycleRef.current(idx);
    }
  }, []);

  const build = useCallback(
    (idx: number, force = false) => {
      const dish = HERO_DROP_DISHES[idx];
      if (!dish) return;
      if (!force && builtRef.current[idx]) return;
      builtRef.current[idx] = true;

      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }

      if (prefersReduced) {
        finishDish(idx);
        return;
      }

      if (force) {
        setMediaState((prev) => ({ ...prev, [idx]: 'idle' }));
      }

      const video = videoRefs.current[idx];
      if (!video) {
        finishDish(idx);
        return;
      }

      let started = false;
      let ended = false;

      const failsafe = window.setTimeout(() => {
        if (!started && !ended) finishDish(idx);
      }, 9000);
      timersRef.current.push(failsafe);

      const tick = () => {
        if (ended) return;
        if (video.currentTime >= dish.revealAt) {
          setShownMap((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }));
        }
        if (!video.paused && !video.ended) {
          rafsRef.current[idx] = requestAnimationFrame(tick);
        }
      };

      video.onplaying = () => {
        started = true;
        window.clearTimeout(failsafe);
        setMediaState((prev) => ({ ...prev, [idx]: 'playing' }));
        rafsRef.current[idx] = requestAnimationFrame(tick);
      };

      video.onended = () => {
        ended = true;
        window.clearTimeout(failsafe);
        finishDish(idx);
      };

      try {
        video.playbackRate = 1;
        video.currentTime = 0;
        const p = video.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            window.clearTimeout(failsafe);
            finishDish(idx);
          });
        }
      } catch {
        window.clearTimeout(failsafe);
        finishDish(idx);
      }
    },
    [finishDish, prefersReduced]
  );

  useEffect(() => {
    const v0 = videoRefs.current[0];
    if (!v0) {
      build(0);
      return;
    }
    if (prefersReduced || v0.readyState >= 4) {
      build(0);
      return;
    }
    const onReady = () => build(0);
    v0.addEventListener('canplaythrough', onReady, { once: true });
    const fallback = window.setTimeout(() => build(0), 3500);
    return () => {
      v0.removeEventListener('canplaythrough', onReady);
      window.clearTimeout(fallback);
    };
  }, [build, prefersReduced]);

  useEffect(() => {
    const timers = timersRef.current;
    const rafs = rafsRef.current;
    return () => {
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      timers.forEach((id) => window.clearTimeout(id));
      Object.values(rafs).forEach((id) => cancelAnimationFrame(id));
    };
  }, []);

  const goTo = useCallback(
    (next: number, forceRebuild = true) => {
      const target = Math.max(0, Math.min(HERO_DROP_DISHES.length - 1, next));
      if (target === activeIdxRef.current || busyRef.current) return;

      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }

      activeIdxRef.current = target;
      setActiveIdx(target);
      updateUnderline(target);

      if (prefersReduced) {
        build(target, forceRebuild);
        return;
      }

      busyRef.current = true;
      setBusy(true);
      const t = window.setTimeout(() => {
        busyRef.current = false;
        setBusy(false);
        build(target, forceRebuild);
      }, 750);
      timersRef.current.push(t);
    },
    [build, prefersReduced, updateUnderline]
  );

  useEffect(() => {
    scheduleNextCycleRef.current = (currentIdx: number) => {
      if (prefersReduced) return;
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
      }
      autoTimerRef.current = window.setTimeout(() => {
        if (activeIdxRef.current !== currentIdx) return;
        if (hoveringControlsRef.current) {
          build(currentIdx, true);
        } else {
          goTo((currentIdx + 1) % HERO_DROP_DISHES.length, true);
        }
      }, 3200);
    };
  }, [build, goTo, prefersReduced]);

  const step = useCallback(
    (dir: 1 | -1) => {
      const next = activeIdxRef.current + dir;
      if (next < 0 || next >= HERO_DROP_DISHES.length) return;
      goTo(next, true);
    },
    [goTo]
  );

  const getResolvedHeroDish = (idx: number) => {
    const base = HERO_DROP_DISHES[idx];
    const live = dishes.find((d) => d.id === base.id);
    if (!live) return base;
    return {
      ...base,
      name: live.name || base.name,
      description: live.description || base.description,
      priceInr: Math.round((live.pricePaise || base.priceInr * 100) / 100),
    };
  };

  function handleAddToBag(idx: number) {
    const dish = getResolvedHeroDish(idx);
    if (needsCustomerAuthOrProfile(authUser)) {
      if (onInspectDish) {
        onInspectDish(dish.id);
      } else {
        onExploreMenu();
      }
      return;
    }

    const quantity = dish.hasStepper ? qty : 1;
    const chosenVariant = dish.glazes ? glaze : dish.sizeNote || null;

    addRawEntry({
      key: `${dish.id}::${chosenVariant || ''}`,
      menuItemId: dish.id,
      name:
        chosenVariant && dish.glazes
          ? `${dish.name} (${chosenVariant})`
          : dish.name,
      imageUrl: dish.endPlate,
      isVeg: false,
      unitPricePaise: dish.priceInr * 100,
      addonsPricePaise: 0,
      quantity,
      variant: chosenVariant,
      spiceLevel: null,
      addons: [],
      instructions: null,
    });

    setAddedIdx(idx);
    const t = window.setTimeout(() => setAddedIdx((cur) => (cur === idx ? null : cur)), 1500);
    timersRef.current.push(t);
  }

  const activeDish = getResolvedHeroDish(activeIdx);
  const activeShown = Boolean(shownMap[activeIdx]) || prefersReduced;
  const activeAdded = addedIdx === activeIdx;

  return (
    <section
      id="home"
      aria-label="ÉLÉGANCE Fine Dining"
      className="relative flex min-h-[92vh] items-center overflow-hidden bg-[#0B0A0A] pt-24 pb-14 text-[#F6EFE4] lg:min-h-[95vh] lg:pt-28 lg:pb-16"
    >
      {/* Candlelit Slate & Whole-Spice Backdrop — Framed Left, Melts Smoothly into #0B0A0A Right */}
      <motion.div
        initial={prefersReduced ? { scale: 1 } : { scale: 1.07 }}
        animate={{ scale: 1 }}
        transition={{ duration: 15, ease: [0.22, 1, 0.36, 1] }}
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 56% 90% at 18% 56%, #000 18%, rgba(0,0,0,0.55) 45%, transparent 76%)',
          maskImage:
            'radial-gradient(ellipse 56% 90% at 18% 56%, #000 18%, rgba(0,0,0,0.55) 45%, transparent 76%)',
        }}
        className="absolute inset-0 z-0 will-change-transform"
      >
        <FoodImage
          src={heroBackdropImg}
          alt="Candlelit fine-dining slate table with whole Kashmiri saffron, star anise, and cardamom at ÉLÉGANCE"
          className="h-full w-full object-cover object-center opacity-90"
        />
      </motion.div>

      {/* Atmospheric Chiaroscuro Scrim — Crisp Readability Left, Pure Seamless #0B0A0A Dish Zone Right */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-10 bg-[radial-gradient(circle_at_24%_36%,rgba(230,177,92,0.12),transparent_46%),linear-gradient(95deg,rgba(11,10,10,0.78)_0%,rgba(11,10,10,0.48)_38%,#0B0A0A_60%,#0B0A0A_100%),linear-gradient(180deg,rgba(11,10,10,0.45)_0%,transparent_20%,transparent_78%,#22110C_100%)]"
      />

      <div className="relative z-20 mx-auto grid w-full max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-6 lg:px-10">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 space-y-6">
          <motion.p
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs font-semibold uppercase tracking-[0.26em] text-[#E6B15C]"
          >
            ÉLÉGANCE · Whole-Spice Kitchen · Mathura
          </motion.p>

          <motion.h1
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="font-luxury text-4xl font-semibold leading-[1.06] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[62px]"
          >
            {isCustomHeadline ? (
              settings.heroHeadline
            ) : (
              <>
                Where Every{' '}
                <span className="italic font-normal text-[#E6B15C]">Flavour</span>{' '}
                Tells a Story.
              </>
            )}
          </motion.h1>

          <motion.p
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-lg text-base leading-relaxed text-[#F6EFE4]/84 sm:text-lg"
          >
            {heroSubtext}
          </motion.p>

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center gap-3.5 pt-1"
          >
            <button
              type="button"
              onClick={onExploreMenu}
              className="inline-flex items-center gap-2.5 rounded-full bg-[#B4532A] px-7 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-[0_14px_30px_rgba(180,83,42,0.42)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
            >
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4 text-[#E6B15C]" />
            </button>

            <button
              type="button"
              onClick={onReserveTable}
              className="inline-flex items-center gap-2.5 rounded-full border border-[#E6B15C]/45 bg-[#2B1710]/65 px-7 py-3.5 text-sm font-semibold text-[#F6EFE4] backdrop-blur-sm transition-all duration-200 hover:border-[#E6B15C] hover:text-[#E6B15C] cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
              <span>Reserve a Table</span>
            </button>
          </motion.div>

          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.35 }}
            className="flex flex-wrap items-center gap-2.5 pt-2 text-xs text-[#E6B15C]/90"
          >
            <Flame className="h-3.5 w-3.5 text-[#B4532A]" />
            <span>Whole Kashmiri Saffron</span>
            <span aria-hidden="true">·</span>
            <span>Roasted Star Anise</span>
            <span aria-hidden="true">·</span>
            <span>18-Hour Slow Embers</span>
          </motion.div>
        </div>

        {/* Right Column: Seamless Borderless Live Drop-Build Dish Showcase */}
        <div
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'PageDown') {
              e.preventDefault();
              step(1);
            } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
              e.preventDefault();
              step(-1);
            }
          }}
          onTouchStart={(e) => {
            touchStartYRef.current = e.touches[0]?.clientY ?? null;
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartYRef.current === null || touchStartXRef.current === null) return;
            const dy = (e.changedTouches[0]?.clientY ?? 0) - touchStartYRef.current;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
            touchStartYRef.current = null;
            touchStartXRef.current = null;
            if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
              step(dy < 0 ? 1 : -1);
            }
          }}
          aria-label="Live Dish Drop Build Showcase"
          className="lg:col-span-7 flex flex-col items-center focus:outline-none"
        >
          {/* Seamless Studio-Matched Dish Stage (Pure #0B0A0A surround, zero square or seam) */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative flex w-full items-center justify-center"
          >
            {/* Gentle Floating Hearth Embers above & around dish */}
            {!prefersReduced && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                {EMBER_SPARKS.map((spark, i) => (
                  <motion.span
                    key={i}
                    style={{
                      left: spark.left,
                      bottom: spark.bottom,
                      width: spark.size,
                      height: spark.size,
                    }}
                    animate={{
                      y: [0, -70, -110],
                      opacity: [0, 0.7, 0],
                      scale: [0.8, 1.15, 0.6],
                    }}
                    transition={{
                      duration: spark.duration,
                      delay: spark.delay,
                      repeat: Infinity,
                      ease: 'easeOut',
                    }}
                    className="absolute rounded-full bg-[#E6B15C] shadow-[0_0_8px_rgba(230,177,92,0.8)]"
                  />
                ))}
              </div>
            )}

            <div
              style={{
                WebkitMaskImage:
                  'radial-gradient(ellipse 76% 74% at 50% 50%, #000 52%, rgba(0,0,0,0.8) 72%, rgba(0,0,0,0.18) 88%, transparent 100%)',
                maskImage:
                  'radial-gradient(ellipse 76% 74% at 50% 50%, #000 52%, rgba(0,0,0,0.8) 72%, rgba(0,0,0,0.18) 88%, transparent 100%)',
                transform: 'translateZ(0)',
              }}
              className="relative mx-auto h-[300px] sm:h-[370px] lg:h-[420px] w-full max-w-[600px] overflow-hidden"
            >
              {/* Stepped 0.8s Vertical Dish Track */}
              <div
                style={{
                  transform: `translateY(-${activeIdx * 100}%)`,
                  transition: prefersReduced
                    ? 'none'
                    : 'transform 0.8s cubic-bezier(0.65, 0, 0.35, 1)',
                }}
                className="relative h-full w-full will-change-transform"
              >
                {HERO_DROP_DISHES.map((dish, idx) => {
                  const mState = mediaState[idx] || 'idle';
                  const focusClass =
                    idx === 2
                      ? 'object-[64%_50%]'
                      : idx === 1
                        ? 'object-[58%_50%]'
                        : 'object-[62%_50%]';
                  return (
                    <div
                      key={dish.id}
                      aria-hidden={idx !== activeIdx}
                      style={{ top: `${idx * 100}%` }}
                      className="absolute inset-x-0 h-full overflow-hidden"
                    >
                      <img
                        src={dish.startStill}
                        alt=""
                        referrerPolicy="no-referrer"
                        className={`absolute inset-0 h-full w-full object-cover ${focusClass}`}
                      />
                      <video
                        ref={(el) => {
                          videoRefs.current[idx] = el;
                        }}
                        muted
                        playsInline
                        preload="auto"
                        src={dish.video}
                        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${focusClass} ${
                          mState === 'playing' || mState === 'done' ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                      <img
                        src={dish.endPlate}
                        alt={dish.endAlt}
                        referrerPolicy="no-referrer"
                        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${focusClass} ${
                          mState === 'done' ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>

          {/* Centered Native ÉLÉGANCE Dish Info, Options & Tabs Cleanly Below Vessel */}
          <div
            onMouseEnter={() => {
              hoveringControlsRef.current = true;
            }}
            onMouseLeave={() => {
              hoveringControlsRef.current = false;
            }}
            className="relative z-20 mx-auto mt-1 w-full max-w-lg text-center space-y-3 px-2"
          >
            {/* Timed Reveal Info & Controls */}
            <div
              style={{
                opacity: activeShown ? 1 : 0.35,
                transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out',
              }}
              className="space-y-1.5"
            >
              <div className="flex items-center justify-center gap-2 text-xs text-[#E6B15C]">
                <span>{activeDish.category}</span>
                {activeDish.sizeNote && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeDish.sizeNote}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold tabular-nums">₹{activeDish.priceInr}</span>
              </div>

              <h2 className="font-luxury text-2xl font-semibold text-[#F6EFE4] sm:text-3xl">
                <a
                  href={`/menu/item/${activeDish.id}`}
                  onClick={(e) => {
                    if (onInspectDish) {
                      e.preventDefault();
                      onInspectDish(activeDish.id);
                    }
                  }}
                  className="transition-colors hover:text-[#E6B15C]"
                >
                  {activeDish.name}
                </a>
              </h2>
              <p className="text-xs text-[#F6EFE4]/78 sm:text-sm">{activeDish.description}</p>

              {/* Glaze Segments (Chicken) or Stepper (Stone Bowl) + Add Button */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {activeDish.glazes && (
                  <div
                    role="group"
                    aria-label="Glaze sauce"
                    className="inline-flex overflow-hidden rounded-full border border-[#F6EFE4]/25 bg-[#2B1710]/75 p-0.5"
                  >
                    {activeDish.glazes.map((g) => {
                      const activeG = glaze === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGlaze(g)}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            activeG
                              ? 'bg-[#B4532A] text-[#F6EFE4]'
                              : 'text-[#F6EFE4]/80 hover:text-[#F6EFE4]'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeDish.hasStepper && (
                  <div className="inline-flex h-9 items-center gap-3 rounded-full border border-[#F6EFE4]/25 bg-[#2B1710]/75 px-3">
                    <button
                      type="button"
                      aria-label="Less"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="text-sm font-semibold text-[#F6EFE4] hover:text-[#E6B15C] cursor-pointer px-1"
                    >
                      −
                    </button>
                    <span className="font-mono text-xs font-bold text-[#F6EFE4] tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label="More"
                      onClick={() => setQty((q) => Math.min(9, q + 1))}
                      className="text-sm font-semibold text-[#F6EFE4] hover:text-[#E6B15C] cursor-pointer px-1"
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleAddToBag(activeIdx)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    activeAdded
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#E6B15C] text-[#2B1710] hover:bg-[#F6EFE4]'
                  }`}
                >
                  {activeAdded ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add to Order</span>
                    </>
                  )}
                </button>

                <a
                  href={`/menu/item/${activeDish.id}`}
                  onClick={(e) => {
                    if (onInspectDish) {
                      e.preventDefault();
                      onInspectDish(activeDish.id);
                    }
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#F6EFE4]/25 px-3.5 text-xs font-semibold text-[#F6EFE4]/88 transition-colors hover:border-[#E6B15C] hover:text-[#E6B15C] whitespace-nowrap"
                >
                  <span>Origin &amp; Story</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Clean Dish Tabs with Sliding Gold Underline + Replay & Next Controls */}
            <div className="flex items-center justify-center gap-3 pt-1">
              <div
                ref={tabsWrapRef}
                role="tablist"
                aria-label="Featured drop dishes"
                className="relative inline-flex items-center gap-4 sm:gap-6 pb-1.5"
              >
                {HERO_DROP_DISHES.map((d, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <div key={d.id} className="contents">
                      {idx > 0 && (
                        <span aria-hidden="true" className="h-3 w-px bg-[#F6EFE4]/25" />
                      )}
                      <button
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => goTo(idx)}
                        className={`text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                          active ? 'text-[#E6B15C]' : 'text-[#F6EFE4]/70 hover:text-[#F6EFE4]'
                        }`}
                      >
                        {d.tab}
                      </button>
                    </div>
                  );
                })}
                <span
                  aria-hidden="true"
                  style={{
                    width: `${lineStyle.width}px`,
                    transform: `translateX(${lineStyle.left}px)`,
                    transition: prefersReduced
                      ? 'none'
                      : 'transform 0.55s cubic-bezier(0.65, 0, 0.35, 1), width 0.55s cubic-bezier(0.65, 0, 0.35, 1)',
                  }}
                  className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-[#E6B15C]"
                />
              </div>

              <button
                type="button"
                onClick={() => build(activeIdx, true)}
                aria-label="Replay dish preparation"
                title="Replay preparation"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#F6EFE4]/20 text-[#F6EFE4]/75 hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>

              <button
                type="button"
                disabled={busy}
                aria-label={activeIdx === HERO_DROP_DISHES.length - 1 ? 'Back to first dish' : 'Next dish'}
                onClick={() => goTo((activeIdx + 1) % HERO_DROP_DISHES.length)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#F6EFE4]/20 text-[#F6EFE4]/80 hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-300 ${
                    activeIdx === HERO_DROP_DISHES.length - 1 ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Delicate Bottom Scroll Cue */}
      <motion.a
        href="#about-intro"
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: 0.75 }}
        transition={{ delay: 0.85, duration: 0.6 }}
        className="absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#E6B15C]/80 transition-opacity hover:opacity-100 lg:inline-flex"
      >
        <span>Scroll to savour</span>
        <motion.span
          aria-hidden="true"
          animate={prefersReduced ? undefined : { y: [0, 4, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-block h-3.5 w-[1px] bg-[#E6B15C]"
        />
      </motion.a>
    </section>
  );
}
