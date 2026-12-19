import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  Phone,
  Sparkles,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { FoodImage } from '../components/FoodImage';
import { apiRequest } from '../lib/api';
import type { ReservationRecord } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

interface AvailabilitySlot {
  time: string;
  slotKey: string;
  bookedGuests: number;
  remainingSeats: number;
  available: boolean;
}

interface SeatingZoneMeta {
  name: string;
  shortLabel: string;
  subtitle: string;
  atmosphere: string;
  idealFor: string;
  image: string;
}

const SEATING_ZONES: SeatingZoneMeta[] = [
  {
    name: 'Main Dining Hall',
    shortLabel: 'Main Hall',
    subtitle: 'Carved teak arches & warm brass sconce lighting',
    atmosphere:
      'Anchored by hand-carved walnut colonnades, linen-draped tables, and subtle classical acoustics ideal for unhurried multi-course dining.',
    idealFor: '2 – 8 Guests · Classic Salon Seating',
    image: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
  },
  {
    name: 'Candlelight Hearth View',
    shortLabel: 'Hearth View',
    subtitle: 'Close to the glowing copper tandoor & aroma theater',
    atmosphere:
      'Watch Executive Chef Arjun’s team baste kebabs over charcoal embers and finish handi biryanis tableside in warm copper vessels.',
    idealFor: '2 – 4 Guests · Open Kitchen Glow',
    image: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
  },
  {
    name: 'Rooftop Garden Terrace',
    shortLabel: 'Rooftop Terrace',
    subtitle: 'Open-air jasmine planters & glowing brass lanterns',
    atmosphere:
      'Set beneath flickering amber lanterns and evening breeze overlooking our Chaumuhan Mathura-Delhi Road courtyard with artisanal tasting pairings.',
    idealFor: '2 – 6 Guests · Open Sky Twilight',
    image: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
  },
  {
    name: 'Private Alcove Lounge',
    shortLabel: 'Private Alcove',
    subtitle: 'Draped privacy salon with dedicated service steward',
    atmosphere:
      'Acoustic velvet drapery, bespoke brass tableware, and tailored sommelier progressions crafted for milestone celebrations and executive hosts.',
    idealFor: '4 – 16 Guests · Curated Privacy',
    image: '/src/assets/images/auth_private_salon_1797519719742.jpg',
  },
];

const OCCASIONS = [
  'Evening Dining',
  'Anniversary',
  'Birthday Celebration',
  'Business Dinner',
  'Family Gathering',
];

const QUICK_PARTY_SIZES = [2, 4, 6, 8];

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function nextWeekendIso(todayIso: string): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay(); // 0=Sun, 6=Sat
  const offset = day === 6 ? 0 : (6 - day + 7) % 7;
  return addDaysIso(todayIso, offset === 0 ? 0 : offset);
}

function formatReadableDate(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function TableReservationPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const tomorrowStr = useMemo(() => addDaysIso(todayStr, 1), [todayStr]);
  const weekendStr = useMemo(() => nextWeekendIso(todayStr), [todayStr]);

  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);

  const initialZone = useMemo(() => {
    const requested = initialQuery.get('zone') || '';
    const match = SEATING_ZONES.find(
      (z) => z.name.toLowerCase() === requested.toLowerCase() || z.shortLabel.toLowerCase() === requested.toLowerCase()
    );
    return match ? match.name : SEATING_ZONES[0].name;
  }, [initialQuery]);

  const initialGuests = useMemo(() => {
    const raw = Number(initialQuery.get('guests'));
    return Number.isFinite(raw) && raw >= 1 && raw <= 16 ? raw : 2;
  }, [initialQuery]);

  const [date, setDate] = useState(todayStr);
  const [partySize, setPartySize] = useState(initialGuests);
  const [selectedTime, setSelectedTime] = useState('07:30 PM');
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [customerName, setCustomerName] = useState(user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [seatingZone, setSeatingZone] = useState(initialZone);
  const [occasion, setOccasion] = useState(OCCASIONS[0]);
  const [specialRequests, setSpecialRequests] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<ReservationRecord | null>(null);

  const activeZoneMeta = useMemo(
    () => SEATING_ZONES.find((z) => z.name === seatingZone) || SEATING_ZONES[0],
    [seatingZone]
  );

  useEffect(() => {
    if (user) {
      setCustomerName((p) => p || user.full_name || '');
      setCustomerPhone((p) => p || user.phone || '');
      setCustomerEmail((p) => p || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    apiRequest<{ slots: AvailabilitySlot[] }>(
      `/api/reservations/availability?date=${encodeURIComponent(date)}&guests=${partySize}`
    )
      .then((res) => {
        if (!active) return;
        const incoming = res.slots || [];
        setSlots(incoming);
        const currentAvail = incoming.find((s) => s.time === selectedTime && s.available);
        if (!currentAvail) {
          const firstAvail = incoming.find((s) => s.available);
          if (firstAvail) setSelectedTime(firstAvail.time);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [date, partySize]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ reservation: ReservationRecord }>('/api/reservations', {
        method: 'POST',
        body: {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          date,
          time: selectedTime,
          partySize,
          seatingZone,
          occasion,
          specialRequests: specialRequests.trim() || undefined,
        },
      });
      setConfirmed(res.reservation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to book table.');
    } finally {
      setSubmitting(false);
    }
  }

  const allSlotsFull = slots.length > 0 && slots.every((s) => !s.available);

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <EleganceHeader currentPath="/reservations" user={user} onNavigate={onNavigate} />

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* LEFT COLUMN: Editorial Intro + Dynamic Seating Zone Showcase */}
          <div className="space-y-6 lg:sticky lg:top-24 lg:col-span-5">
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#B4532A]">
                ÉLÉGANCE Concierge Desk
              </p>
              <h1 className="font-luxury text-4xl font-semibold leading-[1.06] text-[#2B1710] text-balance sm:text-[46px]">
                Reserve Your{' '}
                <span className="italic font-normal text-[#B4532A]">Evening Table</span>
              </h1>
              <p className="text-sm leading-relaxed text-[#2B1710]/76">
                Real-time table availability across our teakwood dining hall, glowing hearth
                counter, rooftop jasmine terrace, and draped private alcoves.
              </p>
            </div>

            {/* Live Selected Seating Preview Card */}
            <div className="overflow-hidden rounded-[28px] border border-[#2B1710]/14 bg-[#2B1710] text-[#F6EFE4] shadow-[0_24px_56px_rgba(43,23,16,0.2)]">
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <FoodImage
                  key={activeZoneMeta.image}
                  src={activeZoneMeta.image}
                  alt={activeZoneMeta.name}
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#2B1710] via-[#2B1710]/35 to-transparent"
                />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                      Selected Ambiance
                    </p>
                    <h2 className="font-luxury text-2xl font-semibold text-[#F6EFE4]">
                      {activeZoneMeta.name}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-6">
                <p className="text-xs leading-relaxed text-[#F6EFE4]/84">
                  {activeZoneMeta.atmosphere}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#F6EFE4]/12 pt-3.5 text-[11px] font-medium text-[#E6B15C]">
                  <span>{activeZoneMeta.idealFor}</span>
                </div>

                {/* Live Selection Strip */}
                <div className="rounded-2xl border border-[#E6B15C]/20 bg-[#FAF5ED]/[0.06] px-4 py-3 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                    Your Current Table Brief
                  </div>
                  <div className="mt-1.5 font-medium text-[#F6EFE4] tabular-nums">
                    {formatReadableDate(date)} · {selectedTime} · {partySize}{' '}
                    {partySize === 1 ? 'Guest' : 'Guests'}
                  </div>
                </div>

                {/* Venue Hospitality Notes */}
                <div className="space-y-2 border-t border-[#F6EFE4]/12 pt-4 text-xs text-[#F6EFE4]/78">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6B15C]" />
                    <span>7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, UP 281406 · Complimentary Parking</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6B15C]" />
                    <span>Dinner Seating 6:30 PM – 11:30 PM · Smart Casual Attire</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6B15C]" />
                    <span>Concierge Direct · +91 96935 33817 for groups of 10+</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Reservation Form or Heirloom Confirmation Pass */}
          <div className="lg:col-span-7">
            {confirmed ? (
              <div className="overflow-hidden rounded-[30px] border border-[#2B1710]/14 bg-[#FAF5ED] shadow-[0_24px_60px_rgba(43,23,16,0.12)]">
                {/* Dark Pass Header */}
                <div className="bg-[#2B1710] px-7 py-7 text-[#F6EFE4] sm:px-9">
                  <div className="flex items-center justify-between gap-4">
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#E6B15C]/40 bg-[#E6B15C]/15 text-[#E6B15C]">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                      Status · {confirmed.status}
                    </span>
                  </div>
                  <h2 className="mt-4 font-luxury text-3xl font-semibold text-[#F6EFE4] sm:text-4xl">
                    We Look Forward to Hosting You, {confirmed.customer_name}
                  </h2>
                  <p className="mt-2 text-sm text-[#F6EFE4]/78">
                    Our floor maître d’ has logged your seating preference. Please quote reference{' '}
                    <span className="font-mono font-bold text-[#E6B15C]">{confirmed.id}</span> at
                    arrival.
                  </p>
                </div>

                {/* Confirmed Details Grid */}
                <div className="space-y-6 p-7 sm:p-9">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#2B1710]/55">
                        Date &amp; Seating Time
                      </div>
                      <div className="mt-1 text-base font-bold text-[#2B1710] tabular-nums">
                        {confirmed.reserved_for}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#2B1710]/55">
                        Party Size
                      </div>
                      <div className="mt-1 text-base font-bold text-[#2B1710] tabular-nums">
                        {confirmed.party_size} {confirmed.party_size === 1 ? 'Guest' : 'Guests'}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#2B1710]/55">
                        Dining Zone
                      </div>
                      <div className="mt-1 text-base font-bold text-[#2B1710]">
                        {confirmed.seating_zone || 'Main Dining Hall'}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#2B1710]/55">
                        Occasion
                      </div>
                      <div className="mt-1 text-base font-bold text-[#2B1710]">
                        {confirmed.occasion || 'Evening Dining'}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#B4532A]/20 bg-[#F6EFE4]/70 px-5 py-4 text-xs leading-relaxed text-[#2B1710]/80">
                    Tables are held for 15 minutes past your reserved time. Kindly let our desk
                    know in advance for dietary requests or candlelit cake arrangements.
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('/menu')}
                      className="rounded-full bg-[#B4532A] px-7 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-colors hover:bg-[#933F1D] cursor-pointer"
                    >
                      Preview Evening Menu
                    </button>
                    {user && (
                      <button
                        type="button"
                        onClick={() => onNavigate('/my-reservations')}
                        className="rounded-full border border-[#2B1710]/20 bg-[#F6EFE4] px-6 py-3.5 text-sm font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                      >
                        My Reservations
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmed(null)}
                      className="rounded-full border border-[#2B1710]/20 bg-transparent px-6 py-3.5 text-sm font-semibold text-[#2B1710] hover:bg-[#2B1710]/5 cursor-pointer"
                    >
                      Book Another Table
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-[30px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 shadow-[0_20px_50px_rgba(43,23,16,0.08)] sm:p-8 space-y-7"
              >
                {/* SECTION 1: DATE & PARTY SIZE */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      01 · Date &amp; Guests
                    </span>
                    <span className="text-xs text-[#2B1710]/60 tabular-nums">
                      {formatReadableDate(date)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {/* Dining Date */}
                    <div className="space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#2B1710]/85">
                        <CalendarDays className="h-3.5 w-3.5 text-[#B4532A]" />
                        <span>Dining Date</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Today', val: todayStr },
                          { label: 'Tomorrow', val: tomorrowStr },
                          { label: 'Saturday', val: weekendStr },
                        ].map((preset) => {
                          const isSelected = date === preset.val;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setDate(preset.val)}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#2B1710] bg-[#2B1710] text-[#F6EFE4]'
                                  : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710]/80 hover:border-[#B4532A]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="date"
                        required
                        min={todayStr}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        aria-label="Custom dining date"
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm font-medium text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>

                    {/* Number of Guests */}
                    <div className="space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#2B1710]/85">
                        <Users className="h-3.5 w-3.5 text-[#B4532A]" />
                        <span>Party Size</span>
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {QUICK_PARTY_SIZES.map((count) => {
                          const active = partySize === count;
                          return (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setPartySize(count)}
                              className={`rounded-xl border py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#2B1710] bg-[#2B1710] text-[#F6EFE4]'
                                  : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710]/80 hover:border-[#B4532A]'
                              }`}
                            >
                              {count}
                            </button>
                          );
                        })}
                      </div>
                      <select
                        value={partySize}
                        onChange={(e) => setPartySize(Number(e.target.value))}
                        aria-label="Select exact number of guests"
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm font-medium text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'Guest' : 'Guests'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: LIVE AVAILABILITY SLOTS */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-2.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>02 · Available Evening Slots</span>
                    </span>
                    <span className="text-xs text-[#2B1710]/60">
                      {loadingSlots ? 'Checking live tables...' : 'Instant confirmation'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {slots.map((slot) => {
                      const active = selectedTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          onClick={() => setSelectedTime(slot.time)}
                          className={`group relative rounded-2xl border px-3.5 py-3 text-left transition-all ${
                            !slot.available
                              ? 'border-[#2B1710]/10 bg-[#EFE5D5]/55 text-[#2B1710]/40 cursor-not-allowed'
                              : active
                              ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4] shadow-md cursor-pointer'
                              : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710] hover:border-[#B4532A] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold tabular-nums">{slot.time}</span>
                            {active && slot.available && (
                              <Check className="h-3.5 w-3.5 text-[#E6B15C]" />
                            )}
                          </div>
                          <div
                            className={`mt-1 text-[11px] tabular-nums ${
                              !slot.available
                                ? 'text-[#2B1710]/45'
                                : active
                                ? 'text-[#F6EFE4]/90'
                                : 'text-[#2B1710]/65'
                            }`}
                          >
                            {slot.available ? `${slot.remainingSeats} seats open` : 'Full'}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {allSlotsFull && (
                    <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
                      All seating windows are fully booked for {partySize} guests on{' '}
                      {formatReadableDate(date)}. Kindly select another date.
                    </p>
                  )}
                </div>

                {/* SECTION 3: INTERACTIVE SEATING ZONE PICKER */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-2.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      <Compass className="h-3.5 w-3.5" />
                      <span>03 · Choose Dining Zone</span>
                    </span>
                    <span className="text-xs text-[#2B1710]/60">Preview updates left</span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {SEATING_ZONES.map((zone) => {
                      const active = seatingZone === zone.name;
                      return (
                        <button
                          key={zone.name}
                          type="button"
                          onClick={() => setSeatingZone(zone.name)}
                          className={`flex items-center gap-3.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#B4532A] bg-[#F6EFE4] ring-1 ring-[#B4532A]/35 shadow-sm'
                              : 'border-[#2B1710]/12 bg-[#F6EFE4]/60 hover:border-[#B4532A]/60 hover:bg-[#F6EFE4]'
                          }`}
                        >
                          <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#2B1710]/10">
                            <FoodImage
                              src={zone.image}
                              alt={zone.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[#2B1710]">
                                {zone.name}
                              </span>
                              {active && (
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#B4532A] text-[#F6EFE4]">
                                  <Check className="h-2.5 w-2.5" />
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#2B1710]/68">
                              {zone.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION 4: OCCASION & GUEST DETAILS */}
                <div className="space-y-4">
                  <div className="border-b border-[#2B1710]/10 pb-2.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>04 · Occasion &amp; Guest Details</span>
                    </span>
                  </div>

                  {/* Interactive Occasion Buttons */}
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[#2B1710]/85">
                      Occasion
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {OCCASIONS.map((item) => {
                        const active = occasion === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setOccasion(item)}
                            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                              active
                                ? 'border-[#2B1710] bg-[#2B1710] text-[#F6EFE4]'
                                : 'border-[#2B1710]/15 bg-[#F6EFE4] text-[#2B1710]/80 hover:border-[#B4532A]'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#2B1710]/85">
                        Guest Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Aarav Malhotra"
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm text-[#2B1710] placeholder:text-[#2B1710]/40 focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#2B1710]/85">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 96935 33817"
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm text-[#2B1710] placeholder:text-[#2B1710]/40 focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#2B1710]/85">
                        Email Address (Optional)
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="guest@example.com"
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm text-[#2B1710] placeholder:text-[#2B1710]/40 focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#2B1710]/85">
                        <UtensilsCrossed className="h-3.5 w-3.5 text-[#B4532A]" />
                        <span>Dietary or Table Notes</span>
                      </label>
                      <input
                        type="text"
                        value={specialRequests}
                        onChange={(e) => setSpecialRequests(e.target.value)}
                        placeholder="Quiet corner, Jain menu, anniversary dessert..."
                        className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-2.5 text-sm text-[#2B1710] placeholder:text-[#2B1710]/40 focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {error}
                  </div>
                )}

                {/* Concise Summary + Primary CTA */}
                <div className="space-y-3 border-t border-[#2B1710]/10 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#2B1710]/75">
                    <span className="font-semibold text-[#2B1710]">
                      {seatingZone} · {occasion}
                    </span>
                    <span className="tabular-nums">
                      {formatReadableDate(date)} · {selectedTime} · {partySize}{' '}
                      {partySize === 1 ? 'Guest' : 'Guests'}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || allSlotsFull}
                    className="w-full rounded-full bg-[#B4532A] py-4 text-sm font-bold text-[#F6EFE4] shadow-[0_14px_28px_rgba(180,83,42,0.34)] transition-all hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? 'Confirming Live Seat Availability...'
                      : `Confirm Table · ${partySize} ${partySize === 1 ? 'Guest' : 'Guests'} at ${selectedTime}`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
