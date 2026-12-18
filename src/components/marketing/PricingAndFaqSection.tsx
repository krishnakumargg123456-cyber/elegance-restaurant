import { useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Flame,
  MapPin,
  Send,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';

export interface PlanRecord {
  code: string;
  name: string;
  monthly_price_paise: number;
  max_branches: number;
  max_staff: number;
  features: string[];
}

const PLAN_DESCRIPTIONS: Record<string, { displayName: string; summary: string }> = {
  STARTER: {
    displayName: 'Starter',
    summary: 'For independent restaurants launching digital QR menus and table ordering.',
  },
  GROWTH: {
    displayName: 'Professional',
    summary: 'For busy dining rooms needing live KDS, manager delegation & POS sync.',
  },
  ENTERPRISE: {
    displayName: 'Enterprise',
    summary: 'For hospitality groups operating multiple branches with central analytics.',
  },
};

const FEATURE_LABELS: Record<string, string> = {
  qr_menu: 'Digital QR Menu Ordering',
  basic_orders: 'Order Management',
  table_management: 'Table & Floor Management',
  basic_reports: 'Operational Reports',
  kds: 'Kitchen Display System (KDS)',
  staff_management: 'Role-Based Staff Management',
  payments: 'Payment & POS Billing Support',
  analytics: 'Sales & Revenue Analytics',
  customer_engagement: 'Feedback & Customer Tools',
  inventory: 'Inventory Management',
  loyalty: 'Loyalty & Rewards',
  multi_branch: 'Multi-Branch Control',
  custom_domain: 'Custom Restaurant Branding',
  advanced_reports: 'Advanced Analytics',
  dedicated_support: 'Dedicated Platform Support',
};

const FAQS = [
  {
    q: 'What is SANJU?',
    a: 'SANJU is a multi-restaurant SaaS platform uniting interactive table QR ordering, Kitchen Display Systems, POS billing, manager governance, staff permissions, and restaurant analytics.',
  },
  {
    q: 'Can guests browse dishes and order without downloading an app?',
    a: 'Yes. Guests scan a table QR token in any mobile browser to view dish imagery, pick portions or spice notes, build an order tray, call a waiter, and complete payment seamlessly.',
  },
  {
    q: 'How does the Kitchen Display System stay synchronized?',
    a: 'Every confirmed table or POS order routes straight to Kitchen Display queues across New, Preparing, and Ready states with live prep timers and automatic waiter alerts.',
  },
  {
    q: 'Can owners restrict what branch managers see or approve?',
    a: 'Yes. Every Restaurant Owner has full control inside the Owner Dashboard to invite managers, scope module permissions, cap refund approvals, and revoke sessions instantly.',
  },
  {
    q: 'How are new restaurants provisioned on SANJU?',
    a: 'Use the Book a Demo / Onboarding inquiry form below or click Book a Demo in the header. SANJU Super Admin provisions each restaurant tenant with isolated data.',
  },
];

const HOUSE_CLASSICS = [
  { name: 'Paneer Tikka', price: 289 },
  { name: 'Butter Chicken', price: 429 },
  { name: 'Dal Makhani', price: 319 },
  { name: 'Dum Biryani', price: 379 },
  { name: 'Saffron Rasmalai', price: 179 },
];

export function PricingAndFaqSection({
  plans,
  plansLoaded,
  cartCount,
  contactModalOpen,
  initialPlanInterest,
  onOpenContact,
  onCloseContact,
  onOpenCart,
  onOwnerLogin,
  onScrollToSection,
  onNavigate,
}: {
  plans: PlanRecord[];
  plansLoaded: boolean;
  cartCount: number;
  contactModalOpen: boolean;
  initialPlanInterest: string;
  onOpenContact: (planName?: string) => void;
  onCloseContact: () => void;
  onOpenCart: () => void;
  onOwnerLogin: () => void;
  onScrollToSection: (id: string) => void;
  onNavigate: (path: string) => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [branchCount, setBranchCount] = useState('1');
  const [planInterest, setPlanInterest] = useState(initialPlanInterest || '');
  const [preferredDate, setPreferredDate] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  async function submitContactForm(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: {
          name,
          email,
          restaurantName,
          branchCount,
          planInterest: planInterest || initialPlanInterest || undefined,
          message: preferredDate ? `Preferred Demo Date: ${preferredDate}. ${message}` : message,
        },
      });
      setSubmitSuccess(res.message);
      setName('');
      setEmail('');
      setRestaurantName('');
      setPreferredDate('');
      setMessage('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* 1. Pricing Plans Section — Cream Soft Surface */}
      <section
        id="pricing"
        aria-labelledby="pricing-heading"
        className="relative z-20 bg-[#FAF5ED]/80 px-4 py-16 text-[#2B1710] sm:px-6 md:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Subscription Plans
            </p>
            <h2
              id="pricing-heading"
              className="mt-3 font-editorial text-3xl text-[#2B1710] sm:text-5xl"
            >
              Plans that scale with your dining room
            </h2>
            <p className="mt-3 text-base text-[#2B1710]/75">
              Transparent multi-restaurant tiers provisioned directly by the SANJU platform desk.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {plans.length > 0 ? (
              plans.map((p) => {
                const meta = PLAN_DESCRIPTIONS[p.code] || {
                  displayName: p.name,
                  summary: 'Configured platform plan.',
                };
                const isFeatured = p.code === 'GROWTH';
                const hasConfiguredPrice =
                  typeof p.monthly_price_paise === 'number' && p.monthly_price_paise > 0;
                return (
                  <div
                    key={p.code}
                    className={`rounded-3xl p-7 flex flex-col justify-between transition-all ${
                      isFeatured
                        ? 'bg-[#2B1710] text-[#F6EFE4] border border-[#E6B15C]/40 shadow-[0_24px_64px_rgba(43,23,16,0.22)]'
                        : 'soft-card bg-[#F6EFE4] text-[#2B1710] border border-[#2B1710]/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-2xl">{meta.displayName}</h3>
                        {isFeatured && (
                          <span className="rounded-full border border-[#E6B15C]/40 bg-[#E6B15C]/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#F4D08A]">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-2 text-sm leading-relaxed ${
                          isFeatured ? 'text-[#F6EFE4]/75' : 'text-[#2B1710]/75'
                        }`}
                      >
                        {meta.summary}
                      </p>

                      <div className="mt-5 pb-5 border-b border-current/12">
                        {hasConfiguredPrice ? (
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-editorial text-3xl tabular-nums text-[#B4532A]">
                              {formatPaise(p.monthly_price_paise)}
                            </span>
                            <span
                              className={`text-xs ${
                                isFeatured ? 'text-[#F6EFE4]/60' : 'text-[#2B1710]/60'
                              }`}
                            >
                              / month
                            </span>
                          </div>
                        ) : (
                          <div className="text-base font-bold">Contact SANJU for pricing</div>
                        )}
                        <div
                          className={`mt-2 text-xs font-medium ${
                            isFeatured ? 'text-[#F6EFE4]/80' : 'text-[#2B1710]/70'
                          }`}
                        >
                          Up to {p.max_branches} branch(es) · {p.max_staff} staff accounts
                        </div>
                      </div>

                      <ul className="mt-5 space-y-2.5 text-sm">
                        {p.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check
                              className={`h-4 w-4 shrink-0 mt-0.5 ${
                                isFeatured ? 'text-[#E6B15C]' : 'text-emerald-700'
                              }`}
                            />
                            <span>{FEATURE_LABELS[feat] || feat.replace(/_/g, ' ')}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenContact(meta.displayName)}
                      className={`mt-8 w-full rounded-full py-3 text-sm font-semibold transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                        isFeatured
                          ? 'bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4]'
                          : 'bg-[#2B1710] hover:bg-[#44261B] text-[#F6EFE4]'
                      }`}
                    >
                      Book {meta.displayName} Demo
                    </button>
                  </div>
                );
              })
            ) : (
              ['STARTER', 'GROWTH', 'ENTERPRISE'].map((code) => {
                const meta = PLAN_DESCRIPTIONS[code];
                return (
                  <div
                    key={code}
                    className="soft-card rounded-3xl bg-[#F6EFE4] border border-[#2B1710]/10 p-7 flex flex-col justify-between"
                  >
                    <div>
                      <h3 className="font-editorial text-2xl text-[#2B1710]">{meta.displayName}</h3>
                      <p className="mt-2 text-sm text-[#2B1710]/75">{meta.summary}</p>
                      <div className="mt-5 text-sm font-semibold text-[#B4532A]">
                        {plansLoaded ? 'Contact SANJU for custom pricing' : 'Loading plan details...'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenContact(meta.displayName)}
                      className="mt-8 w-full rounded-full bg-[#2B1710] py-3 text-sm font-semibold text-[#F6EFE4] cursor-pointer"
                    >
                      Book Demo
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* 2. FAQ + Book a Demo / Table Consultation Form (#contact) */}
      <section
        id="contact"
        aria-labelledby="booking-heading"
        className="relative z-20 bg-[#F6EFE4] px-4 py-16 text-[#2B1710] sm:px-6 md:py-24"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Left: Accessible FAQ Accordion */}
          <div id="faq" className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                Questions &amp; Answers
              </p>
              <h2
                id="booking-heading"
                className="mt-3 font-editorial text-3xl text-[#2B1710] sm:text-4xl"
              >
                Everything about your table &amp; platform setup
              </h2>
            </div>

            <div className="divide-y divide-[#2B1710]/12 border-t border-b border-[#2B1710]/12">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-4 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B4532A]"
                    >
                      <span className="text-sm font-bold text-[#2B1710] sm:text-base">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#B4532A] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="pb-4 text-sm leading-relaxed text-[#2B1710]/75">{item.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Masala Theory Rounded Cream Form Card */}
          <div id="book" className="lg:col-span-6">
            <form
              onSubmit={submitContactForm}
              className="soft-card rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-6 sm:p-9 space-y-5"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                  Onboarding &amp; Tasting Consultation
                </p>
                <h3 className="mt-1 font-editorial text-2xl text-[#2B1710]">
                  Book a SANJU Demo
                </h3>
                <p className="mt-1 text-sm text-[#2B1710]/70">
                  Send your restaurant details straight to our platform provisioning team.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-semibold text-[#2B1710]">
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="mt-1.5 w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-sm font-semibold text-[#2B1710]">
                    Work Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@restaurant.com"
                    className="mt-1.5 w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-restaurant" className="block text-sm font-semibold text-[#2B1710]">
                    Restaurant Name
                  </label>
                  <input
                    id="contact-restaurant"
                    type="text"
                    required
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="Masala Craft Kitchen"
                    className="mt-1.5 w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-date" className="flex items-center gap-1.5 text-sm font-semibold text-[#2B1710]">
                    <Calendar className="h-4 w-4 text-[#B4532A]" />
                    <span>Preferred Date</span>
                  </label>
                  <input
                    id="contact-date"
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-sm font-semibold text-[#2B1710]">
                  Operational Notes
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share table count, kitchen stations, or branch onboarding goals..."
                  className="mt-1.5 w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                />
              </div>

              {submitError && (
                <div className="rounded-2xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                  {submitError}
                </div>
              )}
              {submitSuccess && (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                  {submitSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-colors hover:bg-[#933F1D] disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Sending Details...' : 'Request Onboarding Consultation'}</span>
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 3. Rich Espresso Footer (Exact Masala Theory Footer Aesthetic) */}
      <footer className="relative z-20 overflow-hidden bg-[#2B1710] px-4 pb-24 pt-16 text-[#F6EFE4] sm:px-6 sm:pt-20 md:px-8 md:pb-14 md:pt-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-80 w-[760px] -translate-x-1/2 rounded-full bg-[#B4532A]/18 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl">
          {/* Upper Editorial Banner */}
          <div className="flex flex-col justify-between gap-8 border-b border-[#F6EFE4]/15 pb-12 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                <Flame className="h-3.5 w-3.5 text-[#B4532A]" />
                <span>SANJU · Smart Restaurant Platform</span>
              </p>
              <h2 className="mt-4 font-editorial text-3xl leading-[1.08] text-[#F6EFE4] sm:text-5xl lg:text-6xl">
                Whole spices, slow embers, modern hospitality.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenContact()}
                className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-lg transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer"
              >
                <span>Book a Demo</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOwnerLogin}
                className="inline-flex items-center gap-2 rounded-full border border-[#F6EFE4]/25 bg-[#F6EFE4]/10 px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] transition-colors hover:bg-[#F6EFE4]/20 cursor-pointer"
              >
                <span>Owner Login</span>
              </button>
            </div>
          </div>

          {/* 4-Column Footer Grid */}
          <div className="grid grid-cols-1 gap-10 border-b border-[#F6EFE4]/15 py-12 md:grid-cols-2 lg:grid-cols-12">
            {/* Brand Column */}
            <div className="lg:col-span-4 space-y-4">
              <img
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE RESTAURANT — Official Crest"
                className="w-44 aspect-[3/2] rounded-2xl object-cover border border-[#E6B15C]/50 shadow-lg bg-[#110D0A]"
              />
              <p className="text-sm leading-relaxed text-[#F6EFE4]/75">
                Whole spices, ground fresh every morning — paired with connected QR menus, live KDS,
                POS billing, and multi-restaurant governance.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F6EFE4]/15 bg-[#F6EFE4]/5 px-3.5 py-1.5 text-xs font-medium text-[#F6EFE4]/90">
                  <Clock className="h-3.5 w-3.5 text-[#E6B15C]" />
                  <span>Open 12 pm – 11 pm Dining Sync</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F6EFE4]/15 bg-[#F6EFE4]/5 px-3.5 py-1.5 text-xs font-medium text-[#F6EFE4]/90">
                  <MapPin className="h-3.5 w-3.5 text-[#E6B15C]" />
                  <span>Multi-Branch Ready</span>
                </span>
              </div>
            </div>

            {/* Explore Links */}
            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  { id: 'home', label: 'Home' },
                  { id: 'menu', label: 'Interactive Menu' },
                  { id: 'reviews', label: 'Reviews' },
                  { id: 'about', label: 'Our Story' },
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'pricing', label: 'Plans' },
                ].map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => onScrollToSection(l.id)}
                      className="text-[#F6EFE4]/75 transition-colors hover:text-[#E6B15C] cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* House Classics */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                House Classics
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {HOUSE_CLASSICS.map((dish) => (
                  <li key={dish.name}>
                    <button
                      type="button"
                      onClick={() => onScrollToSection('menu')}
                      className="flex w-full items-center justify-between gap-3 py-0.5 text-[#F6EFE4]/80 transition-colors hover:text-[#E6B15C] cursor-pointer"
                    >
                      <span>{dish.name}</span>
                      <span className="font-mono font-semibold text-[#B4532A] tabular-nums">
                        ₹{dish.price}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Workspaces & Legal */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                Portals &amp; Legal
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/q/rb-t12-royal')}
                    className="text-[#F6EFE4]/80 hover:text-[#E6B15C] cursor-pointer"
                  >
                    Live Table QR Demo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/kitchen')}
                    className="text-[#F6EFE4]/80 hover:text-[#E6B15C] cursor-pointer"
                  >
                    Kitchen Display (KDS)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/pos')}
                    className="text-[#F6EFE4]/80 hover:text-[#E6B15C] cursor-pointer"
                  >
                    POS Billing
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/seoul-street')}
                    className="text-[#E6B15C] hover:underline cursor-pointer"
                  >
                    Seoul Street · Drop Menu
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/legal/privacy')}
                    className="text-[#F6EFE4]/70 hover:text-[#E6B15C] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/legal/terms')}
                    className="text-[#F6EFE4]/70 hover:text-[#E6B15C] cursor-pointer"
                  >
                    Terms of Service
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#F6EFE4]/60">
            <span>© SANJU Hospitality Platform. All rights reserved.</span>
            <span>One Platform. Every Restaurant Operation.</span>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom App Navigation (Exact Masala Theory pattern) */}
      <nav
        aria-label="Mobile app navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2B1710]/12 bg-[#F6EFE4]/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => onScrollToSection('home')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <Flame className="h-4 w-4" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('menu')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <span className="relative">
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] rounded-full bg-[#B4532A] text-[9px] text-[#F6EFE4] flex items-center justify-center font-bold">
                  {cartCount}
                </span>
              )}
            </span>
            <span>Tray</span>
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('platform')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>Portals</span>
          </button>
        </div>
      </nav>

      {/* Contact / Book Demo Modal (Warm Cream Card) */}
      <AnimatePresence>
        {contactModalOpen && (
          <div className="fixed inset-0 z-50 bg-[#2B1710]/70 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className="w-full max-w-lg rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] text-[#2B1710] p-6 sm:p-8 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                    SANJU Onboarding Desk
                  </p>
                  <h3 className="mt-1 font-editorial text-2xl text-[#2B1710]">
                    {initialPlanInterest
                      ? `Inquire About ${initialPlanInterest}`
                      : 'Book Your Restaurant Demo'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onCloseContact}
                  aria-label="Close contact dialog"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={submitContactForm} className="space-y-3.5">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Work Email"
                  className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="Restaurant / Group"
                    className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={planInterest || initialPlanInterest}
                    onChange={(e) => setPlanInterest(e.target.value)}
                    placeholder="Plan (e.g. Professional)"
                    className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share branch count, floor workflow, or questions..."
                  className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                />

                {submitError && (
                  <div className="rounded-2xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                    {submitError}
                  </div>
                )}
                {submitSuccess && (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    {submitSuccess}
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onCloseContact}
                    className="rounded-full border border-[#2B1710]/20 bg-[#F6EFE4] px-5 py-2.5 text-xs font-semibold text-[#2B1710] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-full bg-[#B4532A] px-6 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                  >
                    {submitting ? 'Sending...' : 'Send Inquiry'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
