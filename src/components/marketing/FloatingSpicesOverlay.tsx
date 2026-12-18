import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';

function ChilliSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <defs>
        <linearGradient id="chilliGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DC2626" />
          <stop offset="55%" stopColor="#991B1B" />
          <stop offset="100%" stopColor="#5C0D0D" />
        </linearGradient>
      </defs>
      <path d="M22 16 C28 11, 35 12, 36 18" stroke="#3F6212" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path
        d="M32 18 C48 22, 62 39, 58 63 C57 68, 52 67, 50 61 C44 46, 36 35, 24 27 C20 24, 24 17, 32 18 Z"
        fill="url(#chilliGrad)"
      />
      <path d="M35 23 C45 28, 52 38, 52 52" stroke="#FCA5A5" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function StarAniseSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g transform="translate(40,40)">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path d="M0 0 C5 -10, 7 -22, 0 -30 C-7 -22, -5 -10, 0 0 Z" fill="#5C2D16" stroke="#2B1710" strokeWidth="1" />
            <ellipse cx="0" cy="-16" rx="2.5" ry="5" fill="#B4532A" opacity="0.7" />
          </g>
        ))}
        <circle r="6" fill="#3B1A0D" />
      </g>
    </svg>
  );
}

function CardamomSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g transform="rotate(-24 40 40)">
        <ellipse cx="40" cy="40" rx="14" ry="24" fill="#65A30D" stroke="#365314" strokeWidth="1.5" />
        <path d="M40 16 L40 64 M33 20 Q40 40 33 60 M47 20 Q40 40 47 60" stroke="#ECFCCB" strokeOpacity="0.45" strokeWidth="1.5" fill="none" />
      </g>
    </svg>
  );
}

function CinnamonSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g transform="rotate(28 40 40)">
        <rect x="26" y="14" width="14" height="52" rx="6" fill="#7C2D12" stroke="#431407" strokeWidth="1.5" />
        <rect x="38" y="16" width="12" height="48" rx="5" fill="#9A3412" stroke="#431407" strokeWidth="1.5" />
        <circle cx="33" cy="20" r="3" fill="#431407" />
        <circle cx="44" cy="21" r="2.5" fill="#431407" />
      </g>
    </svg>
  );
}

function BayLeafSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g transform="rotate(15 40 40)">
        <path d="M40 12 C56 26, 56 54, 40 68 C24 54, 24 26, 40 12 Z" fill="#4D7C0F" stroke="#365314" strokeWidth="1.5" />
        <path d="M40 15 L40 72 M40 30 L49 25 M40 42 L50 36 M40 53 L48 48 M40 33 L31 28 M40 45 L30 39" stroke="#D9F99D" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

function SaffronSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g strokeLinecap="round" fill="none">
        <path d="M24 58 C28 40, 38 28, 56 18" stroke="#D97706" strokeWidth="2.6" />
        <path d="M32 62 C36 45, 45 33, 62 25" stroke="#B91C1C" strokeWidth="2.8" />
        <path d="M18 52 C24 36, 33 24, 48 14" stroke="#E6B15C" strokeWidth="2.2" />
        <circle cx="56" cy="18" r="2.6" fill="#DC2626" />
        <circle cx="62" cy="25" r="2.6" fill="#991B1B" />
        <circle cx="48" cy="14" r="2.2" fill="#F59E0B" />
      </g>
    </svg>
  );
}

function CloveSvg() {
  return (
    <svg viewBox="0 0 80 80" className="h-full w-full drop-shadow-md" aria-hidden="true">
      <g transform="rotate(-32 40 40)">
        <rect x="36" y="34" width="8" height="30" rx="4" fill="#431407" />
        <circle cx="40" cy="27" r="9" fill="#7C2D12" stroke="#2B1710" strokeWidth="1.5" />
        <path d="M32 22 L40 14 L48 22" fill="#B4532A" opacity="0.85" />
      </g>
    </svg>
  );
}

interface SpiceItemConfig {
  id: string;
  Component: () => React.ReactElement;
  className: string;
  speedY: number;
  rotate: number;
  size: number;
  floatDuration: number;
  floatDelay: number;
}

const FLOATING_SPICES: SpiceItemConfig[] = [
  { id: 'sp-chilli-1', Component: ChilliSvg, className: 'top-[14%] left-[1.4%] opacity-80', speedY: -135, rotate: 24, size: 74, floatDuration: 5.2, floatDelay: 0 },
  { id: 'sp-saffron-1', Component: SaffronSvg, className: 'top-[20%] right-[1.8%] opacity-85', speedY: -95, rotate: -28, size: 68, floatDuration: 6.1, floatDelay: 0.4 },
  { id: 'sp-anise-1', Component: StarAniseSvg, className: 'top-[36%] right-[2.2%] opacity-80', speedY: -115, rotate: -38, size: 72, floatDuration: 5.8, floatDelay: 0.8 },
  { id: 'sp-cardamom-1', Component: CardamomSvg, className: 'top-[43%] left-[1.8%] opacity-75', speedY: -150, rotate: 20, size: 64, floatDuration: 4.9, floatDelay: 0.2 },
  { id: 'sp-cinnamon-1', Component: CinnamonSvg, className: 'top-[60%] right-[2%] opacity-75', speedY: -120, rotate: -22, size: 76, floatDuration: 6.4, floatDelay: 0.6 },
  { id: 'sp-leaf-1', Component: BayLeafSvg, className: 'top-[69%] left-[1.6%] opacity-75', speedY: -140, rotate: 30, size: 72, floatDuration: 5.5, floatDelay: 1.0 },
  { id: 'sp-clove-1', Component: CloveSvg, className: 'top-[83%] right-[2.8%] opacity-75', speedY: -100, rotate: 26, size: 62, floatDuration: 5.0, floatDelay: 0.3 },
];

function ParallaxSpice({ item }: { item: SpiceItemConfig }) {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 75, damping: 22, restDelta: 0.001 });
  const y = useTransform(smoothProgress, [0, 1], [0, prefersReduced ? 0 : item.speedY * 2.1]);
  const rotate = useTransform(smoothProgress, [0, 1], [0, prefersReduced ? 0 : item.rotate * 2]);

  const { Component } = item;

  return (
    <motion.div
      style={{ y, rotate, width: item.size, height: item.size }}
      className={`absolute will-change-transform ${item.className}`}
    >
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                y: [0, -10, 0],
                rotate: [0, 5, -3, 0],
              }
        }
        transition={{
          duration: item.floatDuration,
          delay: item.floatDelay,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="h-full w-full"
      >
        <Component />
      </motion.div>
    </motion.div>
  );
}

export function FloatingSpicesOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[25] hidden overflow-hidden select-none lg:block"
    >
      {FLOATING_SPICES.map((item) => (
        <ParallaxSpice key={item.id} item={item} />
      ))}
    </div>
  );
}
