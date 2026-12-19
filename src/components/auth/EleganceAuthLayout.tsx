import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { UserProfile } from '../../types/sanju';
import { SafeBrandImage } from './EleganceAuthPrimitives';

export interface EditorialHighlight {
  title: string;
  detail: string;
}

export interface EditorialSideContent {
  kicker: string;
  headline: string;
  description: string;
  photoUrl: string;
  photoAlt: string;
  highlights?: EditorialHighlight[];
}

export function EleganceAuthLayout({
  editorial,
  activeView,
  user,
  onNavigate,
  onSwitchView,
  onLogout,
  children,
}: {
  editorial: EditorialSideContent;
  activeView: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
  onSwitchView: (view: 'login' | 'admin-login' | 'register' | 'invite', routePath?: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const prefersReduced = Boolean(useReducedMotion());

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] font-elegance-body flex flex-col lg:flex-row">
      {/* Left Desktop Luxury Editorial Showcase — Edge-to-Edge Atmospheric Photography */}
      <aside className="relative hidden lg:flex lg:w-[49%] xl:w-[50%] flex-col justify-between p-11 xl:p-14 bg-[#180C08] text-[#F6EFE4] overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={editorial.photoUrl}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0.35, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.25 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <SafeBrandImage
              src={editorial.photoUrl}
              alt={editorial.photoAlt}
              className="h-full w-full object-cover object-center opacity-80"
            />
          </motion.div>
        </AnimatePresence>

        {/* Measured Chiaroscuro Scrim Ensuring High Contrast Copy Over Photography */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(230,177,92,0.12),transparent_48%),linear-gradient(180deg,rgba(20,10,6,0.72)_0%,rgba(20,10,6,0.28)_38%,rgba(20,10,6,0.86)_74%,rgba(16,8,5,0.97)_100%)]"
        />

        {/* Top Left Brand Wordmark & Return Navigation */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-3.5 text-left cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#E6B15C] rounded-lg"
          >
            <SafeBrandImage
              src="/assets/aistudio/image_a56571b2.png"
              alt="ÉLÉGANCE crest"
              className="h-12 w-[72px] rounded-xl object-cover border border-[#E6B15C]/55 bg-[#110D0A] shadow-md shrink-0"
            />
            <div>
              <span className="block font-luxury text-xl font-semibold tracking-[0.16em] text-[#F6EFE4] group-hover:text-[#E6B15C] transition-colors duration-150">
                ÉLÉGANCE
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.26em] text-[#E6B15C]">
                Fine World Cuisine · Est. 2016
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F6EFE4]/20 bg-[#1C0F0A]/55 px-4 py-2 text-xs font-medium text-[#F6EFE4]/90 backdrop-blur-md hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5" />
            <span>Back to Restaurant</span>
          </button>
        </div>

        {/* Bottom Left Editorial Hospitality Narrative & Privilege Columns */}
        <div className="relative z-10 max-w-xl space-y-6">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-px w-8 bg-[#E6B15C]" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E6B15C]">
              {editorial.kicker}
            </p>
          </div>

          <h2 className="font-luxury text-4xl xl:text-[48px] font-semibold leading-[1.08] text-[#F6EFE4] [text-wrap:balance]">
            {editorial.headline}
          </h2>

          <p className="text-sm sm:text-[15px] leading-relaxed text-[#F6EFE4]/84 max-w-md">
            {editorial.description}
          </p>

          {editorial.highlights && editorial.highlights.length > 0 && (
            <div className="grid grid-cols-3 gap-5 border-t border-[#E6B15C]/25 pt-5">
              {editorial.highlights.map((item) => (
                <div key={item.title} className="space-y-1">
                  <div className="text-xs font-semibold text-[#E6B15C]">{item.title}</div>
                  <p className="text-[11px] leading-relaxed text-[#F6EFE4]/72">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F6EFE4]/12 pt-4 text-[11px] text-[#F6EFE4]/68">
            <span className="font-luxury italic text-sm text-[#E6B15C]">
              Where Every Flavour Tells a Story.
            </span>
            <span>NH-19, Chaumuhan, Mathura · 12:00 PM – 11:30 PM</span>
          </div>
        </div>
      </aside>

      {/* Mobile Atmospheric Photo Header */}
      <header className="lg:hidden relative overflow-hidden bg-[#180C08] text-[#F6EFE4]">
        <div className="relative h-52 w-full">
          <SafeBrandImage
            src={editorial.photoUrl}
            alt={editorial.photoAlt}
            className="h-full w-full object-cover object-center opacity-75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#180C08] via-[#180C08]/55 to-[#180C08]/75"
          />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-5 py-4">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <SafeBrandImage
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE crest"
                className="h-9 w-[54px] rounded-lg object-cover border border-[#E6B15C]/55 bg-[#110D0A] shrink-0"
              />
              <div>
                <span className="block font-luxury text-base font-semibold tracking-[0.14em] text-[#F6EFE4]">
                  ÉLÉGANCE
                </span>
                <span className="block text-[9px] uppercase tracking-[0.22em] text-[#E6B15C]">
                  Mathura, UP
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F6EFE4]/25 bg-[#180C08]/65 px-3.5 py-1.5 text-xs font-medium text-[#F6EFE4] backdrop-blur-sm hover:border-[#E6B15C] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5 text-[#E6B15C]" />
              <span>Home</span>
            </button>
          </div>

          <div className="absolute inset-x-0 bottom-0 px-5 pb-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
              {editorial.kicker}
            </p>
            <h2 className="mt-1 font-luxury text-2xl font-semibold text-[#F6EFE4] leading-tight">
              {editorial.headline}
            </h2>
          </div>
        </div>
      </header>

      {/* Right Authentication Canvas */}
      <main className="flex-1 flex flex-col justify-between bg-[#F6EFE4] px-4 py-6 sm:px-8 sm:py-8 lg:px-12 xl:px-16 overflow-y-auto">
        {/* Top Utility Navigation */}
        <div
          className={`mx-auto w-full ${
            activeView === 'profile-setup' ? 'max-w-[540px]' : 'max-w-[470px]'
          } flex flex-wrap items-center justify-between lg:justify-end gap-3 pb-4`}
        >
          {user ? (
            <div className="flex flex-wrap items-center gap-2.5 w-full justify-between sm:justify-end">
              {activeView === 'profile-setup' && user.role === 'CUSTOMER' && user.profileCompleted === false ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B4532A]/30 bg-[#FAF5ED] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B4532A]">
                  <Sparkles strokeWidth={1.75} className="w-3.5 h-3.5" />
                  <span>Step 2 of 2 · Guest Profile</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      activeView === 'admin-login' && ['ADMIN', 'OWNER'].includes(user.role)
                        ? '/admin'
                        : user.redirectTo || '/dashboard'
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>
                    Open{' '}
                    {activeView === 'admin-login' && ['ADMIN', 'OWNER'].includes(user.role)
                      ? 'Admin Panel'
                      : `${user.role.charAt(0) + user.role.slice(1).toLowerCase()} Workspace`}
                  </span>
                  <ArrowRight strokeWidth={1.75} className="w-3.5 h-3.5 text-[#E6B15C]" />
                </button>
              )}

              {user.role === 'OWNER' && activeView !== 'admin-login' && (
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#B4532A]/40 bg-[#FAF5ED] px-3.5 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck strokeWidth={1.75} className="w-3.5 h-3.5 text-[#B4532A]" />
                  <span>Admin Panel</span>
                </button>
              )}

              <button
                type="button"
                onClick={onLogout}
                className="text-xs font-medium text-[#6B4E42] hover:text-[#2B1710] transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign Out
              </button>
            </div>
          ) : activeView === 'admin-login' ? (
            <div className="flex items-center gap-5 text-xs font-semibold text-[#6B4E42]">
              <button
                type="button"
                onClick={() => onSwitchView('login', '/login')}
                className="hover:text-[#2B1710] transition-colors cursor-pointer whitespace-nowrap"
              >
                Guest Sign In
              </button>
              <button
                type="button"
                onClick={() => onSwitchView('invite')}
                className="text-[#2B1710] border-b-2 border-[#B4532A] pb-0.5 cursor-pointer whitespace-nowrap"
              >
                Redeem Invitation
              </button>
            </div>
          ) : (
            <nav aria-label="Authentication portals" className="flex items-center gap-5 text-xs font-semibold text-[#6B4E42]">
              <button
                type="button"
                onClick={() => onSwitchView('login', '/login')}
                className={`pb-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'login'
                    ? 'text-[#2B1710] border-b-2 border-[#B4532A]'
                    : 'hover:text-[#2B1710]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onSwitchView('register', '/register')}
                className={`pb-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'register'
                    ? 'text-[#2B1710] border-b-2 border-[#B4532A]'
                    : 'hover:text-[#2B1710]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => onSwitchView('admin-login', '/admin/login')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-1.5 text-[11px] font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck strokeWidth={1.75} className="w-3.5 h-3.5 text-[#B4532A]" />
                <span>Admin Portal</span>
              </button>
            </nav>
          )}
        </div>

        {/* Sculpted Single-Elevation Luxury Card */}
        <motion.div
          key={activeView}
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={`mx-auto w-full ${
            activeView === 'profile-setup' ? 'max-w-[540px]' : 'max-w-[470px]'
          } my-auto`}
        >
          <div className="rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 sm:p-8 lg:p-9 shadow-[0_26px_68px_-28px_rgba(43,23,16,0.2)]">
            {children}
          </div>
        </motion.div>

        {/* Quiet Editorial Footer */}
        <footer
          className={`mx-auto w-full ${
            activeView === 'profile-setup' ? 'max-w-[540px]' : 'max-w-[470px]'
          } pt-6 mt-5 border-t border-[#2B1710]/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6B4E42]`}
        >
          <span className="font-medium">ÉLÉGANCE Restaurant</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/menu')}
              className="hover:text-[#2B1710] transition-colors cursor-pointer"
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/reservations')}
              className="hover:text-[#2B1710] transition-colors cursor-pointer"
            >
              Reservations
            </button>
            <button
              type="button"
              onClick={() => onSwitchView('admin-login', '/admin/login')}
              className="inline-flex items-center gap-1 text-[#2B1710] font-semibold hover:text-[#B4532A] transition-colors cursor-pointer"
            >
              <ShieldCheck strokeWidth={1.75} className="w-3 h-3 text-[#B4532A]" />
              <span>Admin Login</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/auth?mode=device')}
              className="inline-flex items-center gap-1 hover:text-[#2B1710] transition-colors cursor-pointer"
            >
              <Sparkles strokeWidth={1.75} className="w-3 h-3 text-[#B4532A]" />
              <span>Kitchen Pairing</span>
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
