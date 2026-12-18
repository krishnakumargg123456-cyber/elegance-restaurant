import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChefHat,
  CreditCard,
  LayoutGrid,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Star,
  Store,
  Users,
} from 'lucide-react';
import { FoodImage } from '../FoodImage';

export interface WorkspaceTab {
  id: string;
  indexLabel: string;
  label: string;
  shortLabel: string;
  headline: string;
  description: string;
  points: string[];
  route: string;
  ctaLabel: string;
  image: string;
  imageAlt: string;
  sceneCaption: string;
  icon: typeof Store;
}

export const WORKSPACE_TABS: WorkspaceTab[] = [
  {
    id: 'owner',
    indexLabel: '01',
    label: 'Restaurant Owner',
    shortLabel: 'Owner',
    headline: 'Every branch, menu, and manager under your command.',
    description:
      'Set dining hours, update dishes and prices, review daily GST sales, and decide exactly which tools each branch manager can open.',
    points: [
      'Update menus, categories, and dish pricing across branches',
      'Set up dining floors, table numbers, and printable QR codes',
      'Invite managers with tailored screen and refund permissions',
    ],
    route: '/owner',
    ctaLabel: 'Open Owner Dashboard',
    image: '/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg',
    imageAlt: 'Sunlit Indian hospitality dining table with clay handi curries, brass serverware, and warm wood seating',
    sceneCaption: 'Multi-branch menus, floor setups, and daily GST reports in one calm command room.',
    icon: Store,
  },
  {
    id: 'manager',
    indexLabel: '02',
    label: 'Floor Manager',
    shortLabel: 'Manager',
    headline: 'Keep the dinner rush flowing without losing sight of a single table.',
    description:
      'Supervise incoming orders, seat reservations smoothly, respond to guest table requests, and keep dining shifts coordinated.',
    points: [
      'Monitor active tables and order turnaround across sections',
      'Manage guest bookings, walk-in waitlists, and shift rosters',
      'Approve order updates and refunds within owner-set limits',
    ],
    route: '/manager',
    ctaLabel: 'Open Manager Console',
    image: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
    imageAlt: 'Dining table spread coordinated by floor managers',
    sceneCaption: 'Live dining floor visibility strictly guided by permissions approved by the owner.',
    icon: LayoutGrid,
  },
  {
    id: 'kitchen',
    indexLabel: '03',
    label: 'Kitchen Display',
    shortLabel: 'Kitchen',
    headline: 'Every ticket reaches the tandoor and pass right on time.',
    description:
      'Orders from guest table QR scans and the front desk arrive straight on screen with clear portion sizes, spice notes, and prep timers.',
    points: [
      'Track incoming, cooking, and plated courses in one queue',
      'Watch live elapsed timers so no dining table waits unnoticed',
      'Mark dishes ready to alert floor stewards instantly at the pass',
    ],
    route: '/kitchen',
    ctaLabel: 'Open Kitchen Display',
    image: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg',
    imageAlt: 'Charred paneer tikka hot from the tandoor pass',
    sceneCaption: 'Direct digital kitchen queues with instant paper KOT printing whenever needed.',
    icon: ChefHat,
  },
  {
    id: 'waiter',
    indexLabel: '04',
    label: 'Table Service',
    shortLabel: 'Waiter',
    headline: 'Stay one step ahead of every guest at your tables.',
    description:
      'See water requests, table calls, and freshly plated courses waiting at the kitchen pass on a clear handheld queue.',
    points: [
      'Get notified the moment a table taps for water or assistance',
      'Know immediately when dishes are plated and ready for pickup',
      'Update table status cleanly from seated to served',
    ],
    route: '/staff',
    ctaLabel: 'Open Waiter Interface',
    image: '/src/assets/images/dish_butter_chicken_plate_1796827591142.jpg',
    imageAlt: 'Freshly plated butter chicken ready for dining room service',
    sceneCaption: 'Guest requests and ready kitchen pickups synchronized for attentive service.',
    icon: Smartphone,
  },
  {
    id: 'pos',
    indexLabel: '05',
    label: 'POS Billing',
    shortLabel: 'POS Billing',
    headline: 'Clean bills, accurate GST, and quick checkout at the desk.',
    description:
      'Review table QR orders alongside walk-in punches, calculate CGST and SGST automatically, and print crisp guest invoices.',
    points: [
      'Combine table orders and manual front-desk punches effortlessly',
      'Automatic itemized CGST and SGST billing breakdown',
      'Accept UPI, card, or cash and print GST receipts in one tap',
    ],
    route: '/pos',
    ctaLabel: 'Open POS Terminal',
    image: '/src/assets/images/dish_dal_makhani_plate_1796827589944.jpg',
    imageAlt: 'Warm copper handi dining presentation paired with front-desk hospitality',
    sceneCaption: 'Fast table billing with automatic tax calculations and printable receipts.',
    icon: Receipt,
  },
  {
    id: 'customer',
    indexLabel: '06',
    label: 'Guest Table QR',
    shortLabel: 'Table QR',
    headline: 'Scan at the table, customize every dish, savour slowly.',
    description:
      'Guests browse your photo menu directly in their browser without installing an app — picking portions, spice notes, and tracking prep live.',
    points: [
      'Rich dish photos with Half/Full choices and dietary tags',
      'Send custom spice or allergy notes straight to the chef',
      'Follow kitchen progress live or call a steward in one tap',
    ],
    route: '/q/rb-t12-royal',
    ctaLabel: 'Try Live Table QR',
    image: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
    imageAlt: 'Earthen dum biryani served directly through table QR ordering',
    sceneCaption: 'Open the live Royal Bites Table T-12 digital menu experience right now.',
    icon: QrCode,
  },
  {
    id: 'super-admin',
    indexLabel: '07',
    label: 'Platform Control',
    shortLabel: 'Super Admin',
    headline: 'Central governance across every hospitality brand on SANJU.',
    description:
      'Onboard new restaurants cleanly, generate secure owner activation links, oversee subscription plans, and keep every brand’s data separate.',
    points: [
      'Provision independent restaurant spaces and owner accounts cleanly',
      'Manage platform subscription tiers, renewals, and support requests',
      'Maintain security audits and active session controls in one place',
    ],
    route: '/super-admin',
    ctaLabel: 'Open Super Admin',
    image: '/src/assets/images/hero_spice_stone_grind_1796827591276.jpg',
    imageAlt: 'Stone-ground spices representing SANJU foundational platform craft',
    sceneCaption: 'Platform-wide restaurant onboarding, security, and subscription oversight.',
    icon: ShieldCheck,
  },
];

const REVIEWS_ROW_ONE = [
  {
    quote:
      'Our tandoor pass and dining floor stay completely in sync even during Friday dinner rush.',
    author: 'Chef Aarav Mehta',
    role: 'Executive Kitchen Partner',
  },
  {
    quote:
      'Guests scan the table QR, customize spice levels themselves, and pay their split bill in seconds.',
    author: 'Rohan Kulkarni',
    role: 'Hospitality Director',
  },
  {
    quote:
      'Replacing three fragmented tools with SANJU gave our managers live shift visibility across two floors.',
    author: 'Ananya Deshmukh',
    role: 'Multi-Outlet Owner',
  },
];

const REVIEWS_ROW_TWO = [
  {
    quote:
      'The Butter Chicken and Dum Biryani look irresistible in the photo menu, lifting dessert add-ons naturally.',
    author: 'Kabir Sethi',
    role: 'Dining Room Manager',
  },
  {
    quote:
      'Granular owner permissions mean branch managers see daily operations while financial exports stay protected.',
    author: 'Meera Nair',
    role: 'Operations Lead',
  },
  {
    quote:
      'Clean GST invoicing and split UPI checkout cut end-of-night register reconciliation down to five minutes.',
    author: 'Vikramaditya Rao',
    role: 'Front Desk & POS Lead',
  },
];

const SERVICE_STEPS = [
  { num: '01', roleId: 'customer', label: 'Guest orders at table', icon: QrCode },
  { num: '02', roleId: 'kitchen', label: 'Kitchen fires the pass', icon: ChefHat },
  { num: '03', roleId: 'waiter', label: 'Steward serves hot', icon: Users },
  { num: '04', roleId: 'pos', label: 'Desk closes GST bill', icon: CreditCard },
];

export function WorkflowAndShowcaseSection({
  activeTabId,
  onTabChange,
  onNavigate,
}: {
  activeTabId: string;
  onTabChange: (id: string) => void;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const activeTab = WORKSPACE_TABS.find((t) => t.id === activeTabId) || WORKSPACE_TABS[0];
  const ActiveIcon = activeTab.icon;

  return (
    <>
      {/* 1. Dark Espresso Ratings & Reviews Section (Exact Masala Theory #reviews block) */}
      <section
        id="reviews"
        aria-labelledby="ratings-reviews-heading"
        className="relative z-20 overflow-hidden bg-[#2B1710] py-16 text-[#F6EFE4] sm:py-20 md:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[720px] -translate-x-1/2 rounded-full bg-[#B4532A]/18 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-5 md:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left 6 Cols: Summary Card */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                  Ratings &amp; Reviews
                </p>
                <span className="rounded-full border border-[#E6B15C]/40 bg-[#E6B15C]/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#F4D08A]">
                  Dining &amp; Kitchen Proof
                </span>
              </div>

              <h2
                id="ratings-reviews-heading"
                className="mt-3 font-editorial text-4xl leading-tight text-[#F6EFE4] sm:text-5xl"
              >
                Loved at every table
              </h2>

              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#F6EFE4]/75">
                Slow-simmered sauces, hand-ground masalas, and seamless kitchen-to-table coordination
                remembered long after the final course.
              </p>

              {/* 4.8 / 5 Gold Rating Summary Box */}
              <div className="mt-8 flex flex-wrap items-center gap-6 rounded-3xl border border-[#F6EFE4]/12 bg-[#F6EFE4]/[0.04] p-6 backdrop-blur-sm">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-editorial text-6xl leading-none text-[#E6B15C] sm:text-7xl tabular-nums">
                    4.8
                  </span>
                  <span className="text-lg font-medium text-[#F6EFE4]/55">/ 5</span>
                </div>

                <div>
                  <div className="flex items-center gap-1.5" aria-label="4.8 out of 5 stars">
                    {[1, 2, 3, 4, 5].map((n, idx) => (
                      <motion.div
                        key={n}
                        initial={prefersReduced ? { scale: 1 } : { scale: 0.4, opacity: 0 }}
                        whileInView={{ scale: 1, opacity: 1 }}
                        viewport={{ once: true, amount: 0.6 }}
                        transition={{ duration: 0.35, delay: idx * 0.08 }}
                      >
                        <Star
                          className="h-5 w-5 fill-[#E6B15C] text-[#E6B15C]"
                          aria-hidden="true"
                        />
                      </motion.div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#F6EFE4]/75">
                    Guest hospitality &amp; service speed across partner dining rooms
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Right 6 Cols: Dual Marquee Review Streams */}
            <div className="lg:col-span-6 space-y-4 overflow-hidden">
              <div className="marquee-row overflow-hidden">
                <div className="animate-marquee-left flex w-max gap-4">
                  {[...REVIEWS_ROW_ONE, ...REVIEWS_ROW_ONE].map((rev, i) => (
                    <div
                      key={`${rev.author}-${i}`}
                      className="w-72 shrink-0 rounded-3xl border border-[#F6EFE4]/12 bg-[#F6EFE4]/[0.05] p-5"
                    >
                      <div className="flex gap-1 text-[#E6B15C] mb-2">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} className="h-3.5 w-3.5 fill-[#E6B15C]" aria-hidden="true" />
                        ))}
                      </div>
                      <p className="text-xs leading-relaxed text-[#F6EFE4]/85">&ldquo;{rev.quote}&rdquo;</p>
                      <div className="mt-3 text-xs font-semibold text-[#F4D08A]">{rev.author}</div>
                      <div className="text-[11px] text-[#F6EFE4]/55">{rev.role}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="marquee-row overflow-hidden">
                <div className="animate-marquee-right flex w-max gap-4">
                  {[...REVIEWS_ROW_TWO, ...REVIEWS_ROW_TWO].map((rev, i) => (
                    <div
                      key={`${rev.author}-b-${i}`}
                      className="w-72 shrink-0 rounded-3xl border border-[#F6EFE4]/12 bg-[#F6EFE4]/[0.05] p-5"
                    >
                      <div className="flex gap-1 text-[#E6B15C] mb-2">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} className="h-3.5 w-3.5 fill-[#E6B15C]" aria-hidden="true" />
                        ))}
                      </div>
                      <p className="text-xs leading-relaxed text-[#F6EFE4]/85">&ldquo;{rev.quote}&rdquo;</p>
                      <div className="mt-3 text-xs font-semibold text-[#F4D08A]">{rev.author}</div>
                      <div className="text-[11px] text-[#F6EFE4]/55">{rev.role}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SANJU Platform Workspaces Showcase (#platform — Clean Editorial Masala Theory Spread) */}
      <section
        id="platform"
        aria-labelledby="platform-heading"
        className="relative z-20 bg-[#F6EFE4] px-4 py-16 text-[#2B1710] sm:px-6 md:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5 }}
            className="mx-auto max-w-2xl text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Built for Hospitality Teams
            </p>
            <h2
              id="platform-heading"
              className="mt-3 font-editorial text-3xl text-[#2B1710] text-balance sm:text-5xl"
            >
              One House. Every Role in Sync.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#44261B]">
              From a guest scanning at their table to the chef at the tandoor pass and the owner closing the night — everyone works from the same live screen.
            </p>
          </motion.div>

          {/* Clean Editorial Underline Role Tabs */}
          <div className="mt-10 border-b border-[#2B1710]/12">
            <div
              role="tablist"
              aria-label="SANJU Workspaces"
              className="flex items-center justify-start gap-2 overflow-x-auto pb-0.5 sm:justify-center sm:gap-6"
            >
              {WORKSPACE_TABS.map((tab) => {
                const isActive = tab.id === activeTab.id;
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => onTabChange(tab.id)}
                    className={`relative flex items-center gap-2 px-3 py-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:text-sm ${
                      isActive ? 'text-[#B4532A]' : 'text-[#6B4E42] hover:text-[#2B1710]'
                    }`}
                  >
                    <TabIcon className="h-4 w-4 shrink-0" />
                    <span>{tab.shortLabel}</span>
                    {isActive && (
                      <motion.span
                        layoutId="sanjuWorkspaceUnderline"
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 34 }
                        }
                        className="absolute inset-x-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#B4532A]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editorial 2-Column Role Spread: Left Copy Brief + Right Culinary Photography */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab.id}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="mt-10 grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10"
            >
              {/* Left 6 Cols: Editorial Card */}
              <div className="soft-card flex flex-col justify-between rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-7 sm:p-10 lg:col-span-6">
                <div className="space-y-5">
                  <div className="text-xs font-semibold tracking-wide text-[#B4532A]">
                    {activeTab.indexLabel} · {activeTab.label}
                  </div>

                  <div>
                    <h3 className="font-editorial text-2xl leading-[1.18] text-[#2B1710] sm:text-3xl">
                      {activeTab.headline}
                    </h3>
                    <p className="mt-3.5 text-sm leading-relaxed text-[#44261B] sm:text-base">
                      {activeTab.description}
                    </p>
                  </div>

                  <ul className="divide-y divide-[#2B1710]/8 border-y border-[#2B1710]/10">
                    {activeTab.points.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-3 py-3.5 text-sm font-medium text-[#2B1710]"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#B4532A]" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-7">
                  <button
                    type="button"
                    onClick={() => onNavigate(activeTab.route)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-sm font-semibold text-[#F6EFE4] shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
                  >
                    <span>{activeTab.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Right 6 Cols: Atmospheric Photography Stage with Measured Scrim */}
              <div className="relative aspect-[4/3] min-h-[320px] overflow-hidden rounded-3xl border border-[#2B1710]/10 bg-[#2B1710] shadow-[0_24px_60px_rgba(43,23,16,0.12)] lg:col-span-6 lg:aspect-auto lg:min-h-[450px]">
                <FoodImage
                  src={activeTab.image}
                  alt={activeTab.imageAlt}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1C0E09]/95 via-[#1C0E09]/30 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 text-[#F6EFE4]">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-[#E6B15C]">
                    <ActiveIcon className="h-4 w-4 shrink-0" />
                    <span>{activeTab.label}</span>
                  </div>
                  <p className="mt-2 font-editorial text-lg leading-snug text-[#F6EFE4] sm:text-xl">
                    {activeTab.sceneCaption}
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Clickable 4-Step Dining Service Flow */}
          <div className="mt-10 grid grid-cols-2 gap-3 border-t border-[#2B1710]/10 pt-8 sm:grid-cols-4 sm:gap-5">
            {SERVICE_STEPS.map((step) => {
              const StepIcon = step.icon;
              const isStepActive = activeTab.id === step.roleId;
              return (
                <button
                  key={step.roleId}
                  type="button"
                  onClick={() => onTabChange(step.roleId)}
                  className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                    isStepActive
                      ? 'border-[#B4532A]/40 bg-[#FAF5ED]'
                      : 'border-transparent hover:border-[#2B1710]/10 hover:bg-[#FAF5ED]/60'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isStepActive
                        ? 'bg-[#B4532A] text-[#F6EFE4]'
                        : 'bg-[#EFE5D5] text-[#2B1710] group-hover:bg-[#E6B15C]/30'
                    }`}
                  >
                    <StepIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#B4532A] tabular-nums">
                      Step {step.num}
                    </div>
                    <div className="truncate text-xs font-semibold text-[#2B1710] sm:text-sm">
                      {step.label}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
