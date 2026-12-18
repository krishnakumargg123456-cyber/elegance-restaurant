import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flame, Maximize2, RotateCcw, ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

type BuildKind = 'video' | 'craft';

interface DropToken {
  label: string;
  tint: string;
  accent: string;
  delay: number;
  offsetX: number;
  rotate: number;
}

interface DropDish {
  id: string;
  origin: 'SANJU Kitchen' | 'Seoul Street';
  tab: string;
  titleLines: [string, string];
  description: string;
  sizeNote?: string;
  priceInr: number;
  revealAt: number;
  buildKind: BuildKind;
  hasQtyStepper?: boolean;
  startStill: string;
  video?: string;
  endPlate: string;
  endAlt: string;
  optionLabel?: string;
  options?: readonly string[];
  craftSteps?: readonly [string, string, string];
  craftDrops?: readonly DropToken[];
}

const DROP_BUILD_DISHES: DropDish[] = [
  {
    id: 'dum-biryani-handi',
    origin: 'SANJU Kitchen',
    tab: 'DUM BIRYANI',
    titleLines: ['Royal Dum', 'Handi'],
    description: 'Aged saffron basmati, charred spice masala, caramelized birista & fresh mint sealed in clay.',
    sizeNote: 'Clay handi with burhani raita',
    priceInr: 379,
    revealAt: 1.85,
    buildKind: 'craft',
    hasQtyStepper: true,
    startStill: '/src/assets/images/biryani_handi_start_1797182574846.jpg',
    endPlate: '/src/assets/images/biryani_handi_finish_1797182575847.jpg',
    endAlt: 'Royal saffron Dum Biryani served steaming in a terracotta clay handi',
    optionLabel: 'Spice profile',
    options: ['Mild Kesar', 'Hyderabadi', 'Nizami Hot'],
    craftSteps: ['Heating Clay Handi', 'Layering Saffron Rice & Spices', 'Charcoal Dum Seal'],
    craftDrops: [
      { label: 'Basmati', tint: '#F6EFE4', accent: '#E6B15C', delay: 0.15, offsetX: -36, rotate: -14 },
      { label: 'Saffron', tint: '#E6B15C', accent: '#B4532A', delay: 0.4, offsetX: 18, rotate: 12 },
      { label: 'Birista', tint: '#8A4824', accent: '#F6EFE4', delay: 0.65, offsetX: -14, rotate: 18 },
      { label: 'Cashew & Mint', tint: '#4D7C4F', accent: '#E6B15C', delay: 0.9, offsetX: 34, rotate: -10 },
    ],
  },
  {
    id: 'tandoor-flatbread',
    origin: 'SANJU Kitchen',
    tab: 'FLATBREAD',
    titleLines: ['Blistered Tandoor', 'Flatbread'],
    description: '48-hour sourdough blistered on cast iron with crushed San Marzano, melted burrata & basil.',
    sizeNote: '10-inch deck finish',
    priceInr: 349,
    revealAt: 1.85,
    buildKind: 'craft',
    hasQtyStepper: false,
    startStill: '/src/assets/images/flatbread_stone_start_1797182575495.jpg',
    endPlate: '/src/assets/images/flatbread_stone_finish_1797182576621.jpg',
    endAlt: 'Blistered artisan sourdough flatbread with melted burrata and basil on cast iron',
    optionLabel: 'Finish',
    options: ['Classic Burrata', 'Smoked Garlic', 'Truffle Chilli'],
    craftSteps: ['Dusted Cast-Iron Griddle', 'Layering Sauce & Burrata', 'Deck-Oven Blister'],
    craftDrops: [
      { label: 'Sourdough', tint: '#E7D4BA', accent: '#B4532A', delay: 0.15, offsetX: -28, rotate: -10 },
      { label: 'San Marzano', tint: '#B4532A', accent: '#F6EFE4', delay: 0.4, offsetX: 24, rotate: 14 },
      { label: 'Burrata', tint: '#FAF5ED', accent: '#E6B15C', delay: 0.65, offsetX: -8, rotate: -16 },
      { label: 'Fresh Basil', tint: '#4E7A48', accent: '#F6EFE4', delay: 0.9, offsetX: 32, rotate: 12 },
    ],
  },
  {
    id: 'ember-paneer-skillet',
    origin: 'SANJU Kitchen',
    tab: 'TIKKA SKILLET',
    titleLines: ['Ember Paneer', 'Sizzler'],
    description: 'Charred malai paneer & herb medallions seared in sizzling cast iron with Kashmiri butter glaze.',
    sizeNote: 'Cast-iron table sizzler',
    priceInr: 289,
    revealAt: 1.85,
    buildKind: 'craft',
    hasQtyStepper: true,
    startStill: '/src/assets/images/tikka_skillet_start_1797182577298.jpg',
    endPlate: '/src/assets/images/tikka_skillet_finish_1797182577728.jpg',
    endAlt: 'Sizzling cast-iron skillet with tandoor-charred paneer tikka and roasted peppers',
    optionLabel: 'Glaze',
    options: ['Makhani Glaze', 'Ajwain Char'],
    craftSteps: ['Smoking Cast-Iron Skillet', 'Dropping Paneer & Peppers', 'Kashmiri Butter Sizzle'],
    craftDrops: [
      { label: 'Malai Paneer', tint: '#F3DFC1', accent: '#B4532A', delay: 0.15, offsetX: -30, rotate: 12 },
      { label: 'Bell Peppers', tint: '#C24127', accent: '#E6B15C', delay: 0.4, offsetX: 26, rotate: -15 },
      { label: 'Butter Glaze', tint: '#E6B15C', accent: '#933F1D', delay: 0.65, offsetX: -10, rotate: 8 },
      { label: 'Cilantro', tint: '#4B7D4B', accent: '#F6EFE4', delay: 0.9, offsetX: 30, rotate: -12 },
    ],
  },
  {
    id: 'seoul-bibimbap',
    origin: 'Seoul Street',
    tab: 'BIBIMBAP',
    titleLines: ['The Stone', 'Bowl'],
    description: 'Sizzling white rice, glossy bulgogi beef, julienned vegetables & fiery gochujang.',
    priceInr: 690,
    revealAt: 2.0,
    buildKind: 'video',
    hasQtyStepper: true,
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
    origin: 'Seoul Street',
    tab: 'DUMPLINGS',
    titleLines: ['The', 'Steamer'],
    description: 'Hand-pleated pork & chive dumplings finished with roasted sesame chili soy.',
    sizeNote: 'Twelve pieces',
    priceInr: 540,
    revealAt: 2.2,
    buildKind: 'video',
    hasQtyStepper: false,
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
    origin: 'Seoul Street',
    tab: 'CHICKEN',
    titleLines: ['The Crunch', 'Bucket'],
    description: 'Double-fried Korean crispy chicken tossed over live skillet flames with sesame.',
    sizeNote: '8 pieces',
    priceInr: 790,
    revealAt: 1.9,
    buildKind: 'video',
    hasQtyStepper: false,
    startStill:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184626_0ba33727-a4ae-48c6-956b-b7b21f6a337d.png&w=1920&q=85',
    video:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261212_184718_b4dc50b9-9931-46a3-929a-765435f3cb91.mp4',
    endPlate:
      'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_184544_ef140212-c090-4256-a78a-b814a7214469.png&w=1920&q=85',
    endAlt: 'Korean fried chicken',
    optionLabel: 'Glaze sauce',
    options: ['Soy garlic', 'Yangnyeom', 'Honey butter'],
  },
];

function CraftBuildLayer({
  dish,
  state,
  stageStep,
  reduced,
}: {
  dish: DropDish;
  state: 'idle' | 'playing' | 'done';
  stageStep: number;
  reduced: boolean;
}) {
  if (reduced) return null;
  const isPlaying = state === 'playing';

  return (
    <AnimatePresence>
      {isPlaying && (
        <motion.div
          key={`craft-anim-${dish.id}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-15 overflow-hidden"
        >
          {/* Warm Ember / Tandoor Fire Surge centered on right vessel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{
              opacity: stageStep >= 2 ? [0.15, 0.85, 0.25] : [0.08, 0.3, 0.15],
              scale: stageStep >= 2 ? [0.85, 1.18, 1.0] : [0.85, 1.0, 0.92],
            }}
            transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-[4%] top-[18%] h-[340px] w-[340px] rounded-full bg-[radial-gradient(circle,rgba(230,177,92,0.52)_0%,rgba(180,83,42,0.34)_45%,transparent_72%)] blur-2xl sm:right-[10%] sm:h-[460px] sm:w-[460px]"
          />

          {/* Volumetric Steam Plumes Rising Above Vessel */}
          {[0, 1, 2].map((plume) => (
            <motion.div
              key={plume}
              initial={{ y: 40, opacity: 0, scale: 0.8 }}
              animate={{
                y: [-10, -110 - plume * 25],
                opacity: [0, 0.45, 0],
                scale: [0.85, 1.25 + plume * 0.12],
                x: [0, (plume % 2 === 0 ? 1 : -1) * 22],
              }}
              transition={{
                duration: 2.1,
                delay: 0.45 + plume * 0.28,
                ease: 'easeOut',
              }}
              className="absolute right-[18%] top-[36%] h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(246,239,228,0.22)_0%,transparent_70%)] blur-xl sm:right-[22%]"
            />
          ))}

          {/* Dropping Ingredient Garnish Tokens */}
          {(dish.craftDrops || []).map((drop) => (
            <motion.div
              key={drop.label}
              initial={{
                y: -210,
                x: drop.offsetX,
                opacity: 0,
                scale: 1.2,
                rotate: drop.rotate * 2,
              }}
              animate={{
                y: [-190, 18, 6],
                x: [drop.offsetX, drop.offsetX * 0.45, drop.offsetX * 0.2],
                opacity: [0, 1, 1, 0],
                scale: [1.15, 0.96, 0.72],
                rotate: [drop.rotate * 2, drop.rotate * 0.4, 0],
              }}
              transition={{
                duration: 1.35,
                delay: drop.delay,
                times: [0, 0.55, 0.8, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                borderColor: drop.accent,
                backgroundColor: drop.tint,
              }}
              className="absolute right-[20%] top-[44%] flex h-9 items-center gap-1.5 rounded-xl border px-3 shadow-[0_14px_30px_rgba(34,19,13,0.65)] sm:right-[23%]"
            >
              <span
                style={{ backgroundColor: drop.accent }}
                className="h-2 w-2 rounded-full"
              />
              <span className="text-[11px] font-bold tracking-wide text-[#2B1710] whitespace-nowrap">
                {drop.label}
              </span>
            </motion.div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SeoulStreetShowcaseSection({
  onAddSeoulDish,
  onOpenCart,
  onNavigate,
}: {
  onAddSeoulDish: (item: {
    dishId: string;
    name: string;
    portion: 'Half' | 'Full';
    unitPrice: number;
    quantity: number;
    image: string;
  }) => void;
  onOpenCart?: () => void;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const tabsWrapRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const timersRef = useRef<number[]>([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [inView, setInView] = useState(false);
  const [builtMap, setBuiltMap] = useState<Record<number, boolean>>({});
  const [mediaState, setMediaState] = useState<Record<number, 'idle' | 'playing' | 'done'>>({});
  const [craftStepMap, setCraftStepMap] = useState<Record<number, number>>({});
  const [copyShown, setCopyShown] = useState<Record<number, boolean>>({});
  const [lineStyle, setLineStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  const [qtyByDish, setQtyByDish] = useState<Record<string, number>>({});
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({
    'dum-biryani-handi': 'Mild Kesar',
    'tandoor-flatbread': 'Classic Burrata',
    'ember-paneer-skillet': 'Makhani Glaze',
    'seoul-chicken': 'Soy garlic',
  });
  const [addedFlash, setAddedFlash] = useState<number | null>(null);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => clearScheduledTimers, [clearScheduledTimers]);

  const updateLinePosition = useCallback(() => {
    const wrap = tabsWrapRef.current;
    const btn = tabBtnRefs.current[activeIdx];
    if (!wrap || !btn) return;
    const wrapRect = wrap.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    setLineStyle({
      left: btnRect.left - wrapRect.left,
      width: btnRect.width,
    });
  }, [activeIdx]);

  useLayoutEffect(() => {
    updateLinePosition();
  }, [updateLinePosition]);

  useEffect(() => {
    window.addEventListener('resize', updateLinePosition);
    if (document.fonts?.ready) {
      document.fonts.ready.then(updateLinePosition);
    }
    return () => window.removeEventListener('resize', updateLinePosition);
  }, [updateLinePosition]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
        }
      },
      { threshold: 0.18 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const triggerBuild = useCallback(
    (idx: number, forceReplay = false) => {
      const dish = DROP_BUILD_DISHES[idx];
      if (!dish) return;
      if (!forceReplay && builtMap[idx]) return;

      setBuiltMap((prev) => ({ ...prev, [idx]: true }));

      if (prefersReduced) {
        setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
        setCraftStepMap((prev) => ({ ...prev, [idx]: 2 }));
        setCopyShown((prev) => ({ ...prev, [idx]: true }));
        return;
      }

      if (forceReplay) {
        setMediaState((prev) => ({ ...prev, [idx]: 'idle' }));
        setCraftStepMap((prev) => ({ ...prev, [idx]: 0 }));
        setCopyShown((prev) => ({ ...prev, [idx]: false }));
      }

      // Choreographed multi-stage craft build (used for SANJU Handi Biryani, Flatbread, Paneer Sizzler)
      if (dish.buildKind === 'craft') {
        setMediaState((prev) => ({ ...prev, [idx]: 'playing' }));
        setCraftStepMap((prev) => ({ ...prev, [idx]: 0 }));

        const t1 = window.setTimeout(() => {
          setCraftStepMap((prev) => ({ ...prev, [idx]: 1 }));
        }, 420);
        const t2 = window.setTimeout(() => {
          setCraftStepMap((prev) => ({ ...prev, [idx]: 2 }));
        }, 1250);
        const tReveal = window.setTimeout(() => {
          setCopyShown((prev) => ({ ...prev, [idx]: true }));
        }, Math.round(dish.revealAt * 1000));
        const tDone = window.setTimeout(() => {
          setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
        }, 2350);

        timersRef.current.push(t1, t2, tReveal, tDone);
        return;
      }

      // Video drop-build (Seoul Street MAGI-2 dishes)
      const video = videoRefs.current[idx];
      if (!video) {
        setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
        setCopyShown((prev) => ({ ...prev, [idx]: true }));
        return;
      }

      let ended = false;
      let started = false;
      let rafId = 0;

      const failsafe = window.setTimeout(() => {
        if (!started && !ended) {
          cancelAnimationFrame(rafId);
          setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
          setCopyShown((prev) => ({ ...prev, [idx]: true }));
        }
      }, 9000);
      timersRef.current.push(failsafe);

      const tick = () => {
        if (ended) return;
        if (video.currentTime >= dish.revealAt) {
          setCopyShown((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }));
        }
        if (!video.paused && !video.ended) {
          rafId = requestAnimationFrame(tick);
        }
      };

      const onPlaying = () => {
        started = true;
        clearTimeout(failsafe);
        setMediaState((prev) => ({ ...prev, [idx]: 'playing' }));
        rafId = requestAnimationFrame(tick);
      };

      const onEnded = () => {
        ended = true;
        clearTimeout(failsafe);
        cancelAnimationFrame(rafId);
        setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
        setCopyShown((prev) => ({ ...prev, [idx]: true }));
      };

      video.addEventListener('playing', onPlaying, { once: true });
      video.addEventListener('ended', onEnded, { once: true });
      video.playbackRate = 1;
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          clearTimeout(failsafe);
          cancelAnimationFrame(rafId);
          setMediaState((prev) => ({ ...prev, [idx]: 'done' }));
          setCopyShown((prev) => ({ ...prev, [idx]: true }));
        });
      }
    },
    [builtMap, prefersReduced]
  );

  useEffect(() => {
    if (!inView) return;
    if (!builtMap[activeIdx]) {
      const timer = window.setTimeout(() => triggerBuild(activeIdx), 120);
      return () => window.clearTimeout(timer);
    }
  }, [inView, activeIdx, builtMap, triggerBuild]);

  function handleSelectTab(idx: number) {
    setActiveIdx(idx);
    if (inView && !builtMap[idx]) {
      const timer = window.setTimeout(() => triggerBuild(idx), 220);
      timersRef.current.push(timer);
    }
  }

  function handleAddToOrder(dishIdx: number) {
    const dish = DROP_BUILD_DISHES[dishIdx];
    const qty = dish.hasQtyStepper ? qtyByDish[dish.id] || 1 : 1;
    const chosenOpt = dish.options ? selectedOptions[dish.id] || dish.options[0] : undefined;
    const label = chosenOpt
      ? `${dish.titleLines.join(' ')} (${chosenOpt})`
      : dish.titleLines.join(' ');

    onAddSeoulDish({
      dishId: `drop_${dish.id}${chosenOpt ? `_${chosenOpt.toLowerCase().replace(/\s+/g, '_')}` : ''}`,
      name: label,
      portion: 'Full',
      unitPrice: dish.priceInr,
      quantity: qty,
      image: dish.endPlate,
    });
    setAddedFlash(dishIdx);
    const t = window.setTimeout(() => {
      setAddedFlash((cur) => (cur === dishIdx ? null : cur));
    }, 1600);
    timersRef.current.push(t);
  }

  const activeDish = DROP_BUILD_DISHES[activeIdx];

  return (
    <section
      id="drop-menu"
      ref={sectionRef}
      aria-label="Live Kitchen Drop Build Menu"
      className="relative z-20 overflow-hidden border-y border-[#B4532A]/25 bg-[#22130D] text-[#F6EFE4]"
    >
      {/* Warm Terracotta & Saffron Amber Corner Glow matching SANJU Palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(62%_70%_at_82%_14%,rgba(180,83,42,0.26),rgba(230,177,92,0.08)_45%,transparent_72%)]"
      />

      {/* Top Editorial Header + Dish Tabs matching SANJU Website Tokens */}
      <div className="relative z-20 mx-auto max-w-[1440px] px-5 pt-7 sm:px-9 sm:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F6EFE4]/18 pb-5">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span className="font-editorial text-xl tracking-[0.14em] text-[#F6EFE4] sm:text-2xl whitespace-nowrap">
              LIVE DROP KITCHEN
            </span>
            <span className="font-outfit text-xs font-semibold tracking-[0.16em] uppercase text-[#E6B15C] whitespace-nowrap">
              {activeDish.origin} · Watch Each Dish Build
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => triggerBuild(activeIdx, true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F6EFE4]/25 bg-[#2B1710]/90 px-4 py-2 text-xs font-semibold text-[#F6EFE4] transition-colors hover:border-[#E6B15C] hover:text-[#E6B15C] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay Build</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/seoul-street')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFE4] px-4 py-2 text-xs font-semibold text-[#2B1710] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FAF5ED] cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#B4532A]" />
              <span>Full-Screen Menu</span>
            </button>
          </div>
        </div>

        {/* Dish Selector Tabs with Single Sliding Saffron-Gold Underline */}
        <div className="overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            ref={tabsWrapRef}
            role="tablist"
            aria-label="Live Build Dishes"
            className="relative mx-auto mt-5 flex w-fit items-center justify-center gap-4 sm:gap-7 lg:gap-9"
          >
            {DROP_BUILD_DISHES.map((dish, idx) => {
              const isActive = idx === activeIdx;
              return (
                <div key={dish.id} className="contents">
                  {idx > 0 && (
                    <span aria-hidden="true" className="h-4 w-px shrink-0 bg-[#F6EFE4]/25" />
                  )}
                  <button
                    ref={(el) => {
                      tabBtnRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectTab(idx)}
                    className={`font-outfit shrink-0 whitespace-nowrap py-1.5 px-1 text-xs font-semibold tracking-[0.14em] transition-colors duration-200 cursor-pointer sm:text-[13px] ${
                      isActive ? 'text-[#F6EFE4]' : 'text-[#C8B4A0]/75 hover:text-[#F6EFE4]'
                    }`}
                  >
                    {dish.tab}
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
                  : 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1), width 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="pointer-events-none absolute -bottom-1 left-0 h-[2.5px] rounded-full bg-[#E6B15C]"
            />
          </div>
        </div>
      </div>

      {/* Main Culinary Stage (Empty Vessel -> Drop Build Animation/Video -> Finished Plate) */}
      <div className="relative mx-auto min-h-[620px] max-w-[1440px] sm:min-h-[650px] lg:min-h-[700px]">
        {DROP_BUILD_DISHES.map((dish, idx) => {
          const isCurrent = idx === activeIdx;
          const mState = mediaState[idx] || 'idle';
          const isShown = Boolean(copyShown[idx]) || prefersReduced;
          const stepIndex = craftStepMap[idx] ?? 0;
          const dishQty = qtyByDish[dish.id] || 1;
          const chosenOpt = dish.options ? selectedOptions[dish.id] || dish.options[0] : '';

          return (
            <div
              key={dish.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-500 ${
                isCurrent ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              {/* Three Stacked Media Layers + Choreographed Drops */}
              <div className="absolute inset-x-0 bottom-0 top-[42%] overflow-hidden sm:inset-0">
                <img
                  src={dish.startStill}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-[70%_50%] sm:object-center"
                />

                {dish.buildKind === 'video' && dish.video && (
                  <video
                    ref={(el) => {
                      videoRefs.current[idx] = el;
                    }}
                    muted
                    playsInline
                    preload="auto"
                    src={dish.video}
                    className={`absolute inset-0 h-full w-full object-cover object-[70%_50%] transition-opacity duration-200 sm:object-center ${
                      mState === 'playing' || mState === 'done' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                )}

                {dish.buildKind === 'craft' && (
                  <CraftBuildLayer
                    dish={dish}
                    state={mState}
                    stageStep={stepIndex}
                    reduced={prefersReduced}
                  />
                )}

                <img
                  src={dish.endPlate}
                  alt={dish.endAlt}
                  referrerPolicy="no-referrer"
                  className={`absolute inset-0 h-full w-full object-cover object-[70%_50%] transition-all duration-700 sm:object-center ${
                    mState === 'done' ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03]'
                  }`}
                />

                {/* Top Blend into Espresso Header & Mobile Text Fade */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#22130D] via-[#22130D]/80 to-transparent sm:h-40"
                />
                {/* Left Measured Espresso Contrast Scrim for Copy Readability */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 hidden sm:block bg-[linear-gradient(90deg,rgba(34,19,13,0.94)_0%,rgba(34,19,13,0.72)_36%,rgba(34,19,13,0.12)_58%,rgba(34,19,13,0)_75%)]"
                />
                {/* Subtle Warm Saffron/Terracotta Atmosphere Harmonizer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#2B1710]/12 mix-blend-multiply"
                />
              </div>

              {/* Left Editorial Copy & Action Column */}
              <div className="relative z-20 px-6 pt-8 sm:px-14 sm:pt-14 lg:max-w-[600px] lg:pl-20 lg:pt-16">
                <p
                  style={{
                    opacity: isShown ? 1 : 0.85,
                    transition: prefersReduced ? 'none' : 'opacity 0.3s ease-out',
                  }}
                  className="font-outfit text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]"
                >
                  {dish.origin} · Live Culinary Craft
                </p>

                <h2
                  style={{
                    opacity: isShown ? 1 : 0,
                    transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0s',
                  }}
                  className="font-editorial mt-3 text-4xl leading-[1.05] text-[#F6EFE4] text-balance sm:text-5xl lg:text-[62px]"
                >
                  {dish.titleLines[0]}
                  <br />
                  {dish.titleLines[1]}
                </h2>

                <p
                  style={{
                    opacity: isShown ? 1 : 0,
                    transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0.05s',
                  }}
                  className="mt-4 max-w-md text-sm leading-relaxed text-[#D8C5B3] sm:mt-5 sm:text-base"
                >
                  {dish.description}
                </p>

                {dish.sizeNote && (
                  <p
                    style={{
                      opacity: isShown ? 1 : 0,
                      transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0.08s',
                    }}
                    className="mt-2.5 text-xs font-medium text-[#E6B15C]/90 sm:text-sm"
                  >
                    {dish.sizeNote}
                  </p>
                )}

                <div
                  style={{
                    opacity: isShown ? 1 : 0,
                    transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0.08s',
                  }}
                  className="mt-4 flex items-baseline gap-3 sm:mt-6"
                >
                  <span className="font-editorial text-3xl text-[#F6EFE4] tabular-nums sm:text-5xl">
                    ₹{dish.priceInr}
                  </span>
                  <span className="text-xs font-medium text-[#C8B4A0]">incl. plating &amp; garnish</span>
                </div>

                {/* Variant / Spice / Glaze Segmented Selector */}
                {dish.options && (
                  <div
                    role="group"
                    aria-label={dish.optionLabel || 'Dish option'}
                    style={{
                      opacity: isShown ? 1 : 0,
                      transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0.09s',
                    }}
                    className="mt-5 inline-flex flex-wrap overflow-hidden rounded-xl border border-[#F6EFE4]/25 bg-[#2B1710]/80 sm:mt-7"
                  >
                    {dish.options.map((opt, oIdx) => {
                      const activeOpt = chosenOpt === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setSelectedOptions((prev) => ({ ...prev, [dish.id]: opt }))
                          }
                          className={`px-4 py-2.5 text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap sm:px-5 sm:text-sm ${
                            oIdx > 0 ? 'border-l border-[#F6EFE4]/20' : ''
                          } ${
                            activeOpt
                              ? 'bg-[#B4532A] text-[#F6EFE4]'
                              : 'text-[#D8C5B3] hover:bg-[#F6EFE4]/10 hover:text-[#F6EFE4]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Quantity Stepper + Primary SANJU Terracotta Add CTA */}
                <div
                  style={{
                    opacity: isShown ? 1 : 0,
                    transition: prefersReduced ? 'none' : 'opacity 0.35s ease-out 0.1s',
                  }}
                  className="mt-5 flex flex-wrap items-center gap-3.5 sm:mt-7"
                >
                  {dish.hasQtyStepper && (
                    <div className="flex h-12 items-center justify-between gap-4 rounded-full border border-[#F6EFE4]/25 bg-[#2B1710]/85 px-4 sm:h-13 sm:w-[148px]">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          setQtyByDish((prev) => ({
                            ...prev,
                            [dish.id]: Math.max(1, (prev[dish.id] || 1) - 1),
                          }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[#F6EFE4] transition-colors hover:bg-[#F6EFE4]/10 cursor-pointer"
                      >
                        <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M3 9h12" />
                        </svg>
                      </button>
                      <span className="font-editorial text-lg text-[#F6EFE4] tabular-nums sm:text-xl">
                        {dishQty}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          setQtyByDish((prev) => ({
                            ...prev,
                            [dish.id]: Math.min(9, (prev[dish.id] || 1) + 1),
                          }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[#F6EFE4] transition-colors hover:bg-[#F6EFE4]/10 cursor-pointer"
                      >
                        <svg viewBox="0 0 18 18" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M3 9h12M9 3v12" />
                        </svg>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleAddToOrder(idx)}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B4532A] px-7 text-sm font-semibold text-[#F6EFE4] shadow-[0_12px_28px_rgba(180,83,42,0.35)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#933F1D] active:scale-[0.98] cursor-pointer whitespace-nowrap sm:h-13 sm:px-8 sm:text-base"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{addedFlash === idx ? 'Added to Tray' : 'Add to Tray'}</span>
                  </button>

                  {addedFlash === idx && onOpenCart && (
                    <button
                      type="button"
                      onClick={onOpenCart}
                      className="text-xs font-semibold text-[#E6B15C] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Open Tray →
                    </button>
                  )}
                </div>

                {/* Live Culinary Build Sequence Steps while Animating */}
                {dish.craftSteps && (
                  <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-[#C8B4A0]">
                    <Flame className="h-3.5 w-3.5 text-[#E6B15C]" />
                    {dish.craftSteps.map((stepLabel, sIdx) => {
                      const reached = mState === 'done' || stepIndex >= sIdx;
                      return (
                        <span key={stepLabel} className="inline-flex items-center gap-2">
                          {sIdx > 0 && <span aria-hidden="true" className="text-[#F6EFE4]/25">·</span>}
                          <span className={reached ? 'text-[#F6EFE4] font-medium' : 'text-[#C8B4A0]/55'}>
                            0{sIdx + 1} {stepLabel}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Bottom Stepper Chevron */}
        <div className="absolute inset-x-0 bottom-5 z-20 flex justify-center sm:bottom-8">
          <button
            type="button"
            aria-label={
              activeIdx === DROP_BUILD_DISHES.length - 1 ? 'Back to top dish' : 'Next dish'
            }
            onClick={() => handleSelectTab((activeIdx + 1) % DROP_BUILD_DISHES.length)}
            className="flex flex-col items-center gap-1.5 opacity-90 transition-opacity hover:opacity-100 cursor-pointer"
          >
            <span className="font-outfit text-[11px] font-semibold tracking-[0.16em] uppercase text-[#E6B15C]">
              {activeIdx === DROP_BUILD_DISHES.length - 1
                ? `Back to ${DROP_BUILD_DISHES[0].tab}`
                : `Next: ${DROP_BUILD_DISHES[activeIdx + 1].tab}`}
            </span>
            <svg
              viewBox="0 0 34 20"
              className="h-4 w-7"
              fill="none"
              stroke="#F6EFE4"
              strokeWidth="2"
            >
              <path d="M2 2l15 15L32 2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Subtle Warm Espresso Footer Caption */}
      <div className="relative z-20 border-t border-[#F6EFE4]/12 bg-[#1B0F0A] px-5 py-3 text-center text-xs text-[#C8B4A0]">
        Showing <span className="font-semibold text-[#F6EFE4]">{activeDish.titleLines.join(' ')}</span> ({activeIdx + 1} of {DROP_BUILD_DISHES.length}) — prefer the locked full-viewport scroll experience?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/seoul-street')}
          className="font-semibold text-[#E6B15C] hover:underline cursor-pointer"
        >
          Launch Seoul Street Full-Screen
        </button>
      </div>
    </section>
  );
}
