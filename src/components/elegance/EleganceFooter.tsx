import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  Clock,
  Flame,
  Instagram,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { needsCustomerAuthOrProfile, useAuthSession } from '../../lib/authContext';
import { useWebsiteSettings } from '../../lib/useWebsiteSettings';
import { useCart } from '../CartContext';

export function EleganceFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  const prefersReduced = useReducedMotion();
  const settings = useWebsiteSettings();
  const { totalCount, setCartOpen } = useCart();
  const authUser = useAuthSession();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subMessage, setSubMessage] = useState('');
  const [subError, setSubError] = useState('');

  async function handleNewsletterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmitting(true);
    setSubError('');
    setSubMessage('');
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: { email: newsletterEmail.trim() },
      });
      setSubMessage(res.message);
      setNewsletterEmail('');
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Unable to subscribe.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <footer className="relative overflow-hidden bg-[#2B1710] px-5 pb-20 pt-16 text-[#F6EFE4] sm:px-8 md:pb-12 md:pt-20 border-t border-[#E6B15C]/25">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[620px] -translate-x-1/2 rounded-full bg-[#E6B15C]/10 blur-3xl"
        />
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 mx-auto max-w-6xl"
        >
          <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 md:grid-cols-2 lg:grid-cols-12">
            {/* Brand + Newsletter */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_a56571b2.png"
                  alt="ÉLÉGANCE Official Crest"
                  className="h-16 w-24 rounded-xl object-cover border border-[#E6B15C]/50 bg-[#110D0A] shadow-lg shrink-0"
                />
                <div>
                  <div className="font-luxury text-xl font-semibold tracking-[0.12em] text-[#F6EFE4]">
                    ÉLÉGANCE
                  </div>
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#E6B15C]">
                    Est. 2016 · Mathura, UP
                  </div>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#F6EFE4]/72">
                Luxury multi-cuisine dining crafted with slow-roasted whole spices, wood-fired
                breads, and attentive evening hospitality.
              </p>

              <form onSubmit={handleNewsletterSubmit} className="pt-2 space-y-2">
                <label
                  htmlFor="elegance-newsletter"
                  className="block text-[11px] font-medium uppercase tracking-[0.18em] text-[#E6B15C]"
                >
                  Seasonal Menu &amp; Invitations
                </label>
                <div className="flex gap-2">
                  <input
                    id="elegance-newsletter"
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 min-w-0 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs text-[#F6EFE4] placeholder:text-[#F6EFE4]/45 focus:border-[#E6B15C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {submitting ? 'Joining...' : 'Subscribe'}
                  </button>
                </div>
                {subMessage && <p className="text-[11px] text-emerald-300">{subMessage}</p>}
                {subError && <p className="text-[11px] text-red-300">{subError}</p>}
              </form>
            </div>

            {/* Explore */}
            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6B15C]">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  { path: '/', label: 'Home' },
                  { path: '/about', label: 'Our Story' },
                  { path: '/experience', label: 'Experience' },
                  { path: '/chefs', label: 'Our Chefs' },
                  { path: '/gallery', label: 'Gallery' },
                  { path: '/reviews', label: 'Guest Reviews' },
                  { path: '/faqs', label: 'FAQs' },
                ].map((l) => (
                  <li key={l.path}>
                    <button
                      type="button"
                      onClick={() => onNavigate(l.path)}
                      className="text-[#F6EFE4]/75 transition-colors hover:text-[#E6B15C] cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Menu & Ordering */}
            <div className="lg:col-span-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6B15C]">
                Menu &amp; Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {[
                  { path: '/menu', label: 'Full Menu' },
                  { path: '/order-online', label: 'Order Online' },
                  { path: '/reservations', label: 'Reserve a Table' },
                  { path: '/offers', label: 'Special Offers' },
                  { path: '/track-order', label: 'Track Order' },
                  { path: '/support', label: 'Online Support' },
                  { path: '/dashboard', label: 'Customer Account' },
                ].map((l) => (
                  <li key={l.path}>
                    <button
                      type="button"
                      onClick={() => onNavigate(l.path)}
                      className="text-[#F6EFE4]/75 transition-colors hover:text-[#E6B15C] cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact, Address & Hours */}
            <div className="lg:col-span-3 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E6B15C]">
                Visit &amp; Contact
              </h3>
              <ul className="space-y-3 text-sm text-[#F6EFE4]/78">
                <li className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-[#E6B15C] shrink-0 mt-0.5" />
                  <span>{settings.address}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-[#E6B15C] shrink-0 mt-0.5" />
                  <div>
                    <div>Mon – Thu: {settings.openingHours.monThu}</div>
                    <div className="text-xs text-[#F6EFE4]/55">Fri – Sun: {settings.openingHours.friSun}</div>
                  </div>
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-[#E6B15C] shrink-0" />
                  <a
                    href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                    className="hover:text-[#E6B15C] transition-colors"
                  >
                    {settings.phone}
                  </a>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-[#E6B15C] shrink-0" />
                  <a
                    href={`mailto:${settings.email}`}
                    className="hover:text-[#E6B15C] transition-colors break-all"
                  >
                    {settings.email}
                  </a>
                </li>
              </ul>
              <div className="flex items-center gap-4 pt-1 text-xs text-[#F6EFE4]/70">
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="inline-flex items-center gap-1.5 hover:text-[#E6B15C] cursor-pointer"
                >
                  <Instagram className="h-3.5 w-3.5 text-[#E6B15C]" />
                  <span>@elegance.dining</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/login')}
                  className="hover:text-[#E6B15C] cursor-pointer"
                >
                  Staff &amp; Admin
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#F6EFE4]/55">
            <span>
              © {new Date().getFullYear()} ÉLÉGANCE RESTAURANT. All rights reserved. · Website Created by{' '}
              <strong className="font-semibold text-[#E6B15C]">Krishna Kumar</strong>
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/legal/privacy')}
                className="hover:text-[#E6B15C] cursor-pointer"
              >
                Privacy Policy
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/legal/terms')}
                className="hover:text-[#E6B15C] cursor-pointer"
              >
                Terms
              </button>
              <span aria-hidden="true">·</span>
              <span>{settings.tagline}</span>
            </div>
          </div>
        </motion.div>
      </footer>

      {/* Mobile Compact Bottom Quick Bar (<=15% viewport height) */}
      <nav
        aria-label="Mobile quick actions"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2B1710]/12 bg-[#F6EFE4]/95 px-3 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <Flame className="h-4 w-4" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/menu')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (needsCustomerAuthOrProfile(authUser)) {
                onNavigate('/cart');
                return;
              }
              setCartOpen(true);
            }}
            className="relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <span className="relative">
              <ShoppingBag className="h-4 w-4" />
              {totalCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] rounded-full bg-[#B4532A] text-[9px] text-[#F6EFE4] flex items-center justify-center font-bold">
                  {totalCount}
                </span>
              )}
            </span>
            <span>Cart</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/reservations')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-[#2B1710]/80 hover:text-[#B4532A] cursor-pointer"
          >
            <CalendarDays className="h-4 w-4" />
            <span>Reserve</span>
          </button>
        </div>
      </nav>
    </>
  );
}
