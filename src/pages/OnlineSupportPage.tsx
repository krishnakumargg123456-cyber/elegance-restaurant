import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  HelpCircle,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShoppingBag,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { apiRequest } from '../lib/api';
import type { UserProfile } from '../types/sanju';

interface TicketRow {
  id: string;
  type: string;
  subject: string;
  message: string;
  order_number?: string | null;
  status: string;
  resolution_note?: string | null;
  created_at: string;
}

const QUICK_TOPICS: Array<{
  label: string;
  type: 'REQUEST' | 'COMPLAINT';
  subject: string;
}> = [
  {
    label: 'Active Delivery Check',
    type: 'COMPLAINT',
    subject: 'Delivery status or landmark update for my active order',
  },
  {
    label: 'Modify Table Time',
    type: 'REQUEST',
    subject: 'Update guest count or arrival timing for table booking',
  },
  {
    label: 'Dietary / Allergy Note',
    type: 'REQUEST',
    subject: 'Special Jain, vegan, or allergen kitchen preparation note',
  },
  {
    label: 'Invoice / GST Copy',
    type: 'REQUEST',
    subject: 'Request itemized dining or delivery receipt copy',
  },
];

export function OnlineSupportPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [name, setName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [type, setType] = useState<'REQUEST' | 'COMPLAINT'>('REQUEST');
  const [orderNumber, setOrderNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [myTickets, setMyTickets] = useState<TicketRow[]>([]);

  useEffect(() => {
    if (!user) return;
    setName((p) => p || user.full_name || '');
    setPhone((p) => p || user.phone || '');
    setEmail((p) => p || user.email || '');
    apiRequest<{ requests: TicketRow[] }>('/api/elegance/customer/overview')
      .then((res) => setMyTickets(res.requests || []))
      .catch(() => {});
  }, [user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      const res = await apiRequest<{ message?: string; request?: TicketRow }>('/api/public/support', {
        method: 'POST',
        body: {
          customerName: name.trim(),
          customerPhone: phone.trim(),
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          type,
          orderNumber: orderNumber.trim() || undefined,
          subject: subject.trim(),
          message: message.trim(),
        },
      });
      setSuccessMsg(
        res.message ||
          'Thank you. Our duty concierge has received your inquiry and will respond shortly.',
      );
      setSubject('');
      setMessage('');
      setOrderNumber('');
      if (res.request && user) {
        setMyTickets((prev) => [res.request!, ...prev]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit support request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/support" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. CONCIERGE & ORDER DESK HERO */}
        <section className="bg-[#110D0A] pt-28 pb-14 text-[#F6EFE4] sm:pt-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="grid items-end gap-8 lg:grid-cols-12"
            >
              <div className="lg:col-span-7 space-y-4">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>Guest Concierge &amp; Order Desk</span>
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl">
                  Online Customer{' '}
                  <span className="italic font-normal text-[#E6B15C]">Support</span>
                </h1>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/78 sm:text-base max-w-2xl">
                  Need help with an active delivery, takeaway pickup, table reservation adjustment,
                  or receipt query? Our duty floor manager responds directly.
                </p>
              </div>

              <div className="lg:col-span-5 grid grid-cols-2 gap-4 border-t border-[#E6B15C]/20 pt-6 lg:border-t-0 lg:pt-0">
                <div className="rounded-2xl border border-[#E6B15C]/25 bg-[#1B1410] p-4">
                  <div className="font-luxury text-2xl text-[#E6B15C] tabular-nums">&lt; 15 min</div>
                  <div className="text-[11px] text-[#F6EFE4]/70 mt-1">Active Order Callback</div>
                </div>
                <div className="rounded-2xl border border-[#E6B15C]/25 bg-[#1B1410] p-4">
                  <div className="font-luxury text-2xl text-[#F6EFE4] tabular-nums">12 PM – 12 AM</div>
                  <div className="text-[11px] text-[#F6EFE4]/70 mt-1">Daily Duty Concierge</div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. SUPPORT TICKET DESK & QUICK SELF-SERVICE */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {/* Support Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 sm:p-8 space-y-5 shadow-[0_18px_42px_rgba(43,23,16,0.06)]"
            >
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                  Direct Floor Manager Ticket
                </p>
                <h2 className="font-luxury text-2xl sm:text-3xl text-[#2B1710]">
                  Send a Message to Our Desk
                </h2>
              </div>

              {/* Quick Topic Pre-fill Buttons */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#6B4E42]">Quick Select Topic:</div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_TOPICS.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => {
                        setType(t.type);
                        setSubject(t.subject);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        subject === t.subject
                          ? 'border-[#B4532A] bg-[#2B1710] text-[#E6B15C]'
                          : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#44261B] hover:border-[#B4532A]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Guest Name"
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 96935 33817"
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Inquiry Type
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'REQUEST' | 'COMPLAINT')}
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-3.5 py-3 text-xs font-semibold text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  >
                    <option value="REQUEST">Dining / Booking Help</option>
                    <option value="COMPLAINT">Order / Delivery Issue</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Order # (Optional)
                  </label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="EL-123456"
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm font-mono text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Update delivery landmark or request birthday dessert note"
                  className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                  Details *
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={8}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your order number, reservation time, or how we can help..."
                  className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                />
              </div>

              {successMsg && (
                <div className="flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{successMsg}</span>
                </div>
              )}
              {errorMsg && (
                <div className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs font-medium text-red-800">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-7 py-3.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Submitting...' : 'Submit Support Request'}</span>
              </button>
            </form>

            {/* Right Column: Self-Service Console + Active Tickets */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-[28px] bg-[#17110E] p-7 text-[#F6EFE4] space-y-5">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                    Instant Actions
                  </p>
                  <h2 className="font-luxury text-2xl text-[#F6EFE4]">Quick Self-Service</h2>
                  <p className="text-xs text-[#F6EFE4]/75 leading-relaxed">
                    Track live kitchen preparation, adjust table reservations, or browse hospitality
                    policies in seconds.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {[
                    {
                      icon: ShoppingBag,
                      label: 'Track Active Order Status',
                      path: '/track-order',
                    },
                    {
                      icon: CalendarDays,
                      label: 'Modify or Review Table Bookings',
                      path: '/my-reservations',
                    },
                    {
                      icon: HelpCircle,
                      label: 'Browse Frequently Asked Questions',
                      path: '/faqs',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => onNavigate(item.path)}
                        className="flex items-center justify-between rounded-2xl border border-white/15 bg-[#221914] px-4 py-3.5 text-left text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-[#E6B15C]" />
                          <span>{item.label}</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C]" />
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 border-t border-white/12 pt-5 text-xs text-[#F6EFE4]/80">
                  <div className="inline-flex items-center gap-2 font-semibold text-[#E6B15C]">
                    <Phone className="h-3.5 w-3.5" />
                    <a href="tel:+919693533817" className="hover:underline">
                      Direct Concierge: +91 96935 33817
                    </a>
                  </div>
                  <div className="text-[11px] text-[#F6EFE4]/75">
                    Email:{' '}
                    <a href="mailto:kumark04906@gmail.com" className="text-[#E6B15C] hover:underline">
                      kumark04906@gmail.com
                    </a>{' '}
                    · Website Created by Krishna Kumar
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-[#E6B15C]/80 shrink-0" />
                    <span>Daily Floor Desk: 12:00 PM – 12:00 AM IST</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 text-[#E6B15C]/80 shrink-0 mt-0.5" />
                    <span>7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406</span>
                  </div>
                </div>
              </div>

              {user && myTickets.length > 0 && (
                <div className="rounded-[24px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B4532A]">
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Your Recent Support Tickets</span>
                  </div>
                  <div className="space-y-2.5">
                    {myTickets.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-3.5 text-xs space-y-1"
                      >
                        <div className="flex justify-between gap-2">
                          <strong className="text-[#2B1710]">{t.subject}</strong>
                          <span className="font-semibold text-[#B4532A]">{t.status}</span>
                        </div>
                        <p className="text-[#6B4E42] line-clamp-2">{t.message}</p>
                        {t.resolution_note && (
                          <p className="text-emerald-800 font-medium">Reply: {t.resolution_note}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
