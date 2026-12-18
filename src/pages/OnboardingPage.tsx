import { useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, FileText, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest } from '../lib/api';
import type { UserProfile } from '../types/sanju';

export function OnboardingPage({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange: (u: UserProfile) => void;
  onNavigate: (path: string) => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [cuisine, setCuisine] = useState('Modern Indian & Kitchen');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [fssaiLicense, setFssaiLicense] = useState('');
  const [address, setAddress] = useState('');
  const [branchName, setBranchName] = useState('Main Branch');
  const [planCode, setPlanCode] = useState<'STARTER' | 'GROWTH' | 'ENTERPRISE'>('GROWTH');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleNameChange(val: string) {
    setName(val);
    setSlug(
      val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ restaurantId: string; user: UserProfile }>('/api/onboarding/restaurant', {
        method: 'POST',
        body: {
          name,
          slug,
          cuisine,
          legalName,
          gstin: gstin || undefined,
          fssaiLicense,
          address,
          branchName,
          planCode,
        },
      });
      onUserChange(res.user);
      onNavigate(`/owner?restaurantId=${res.restaurantId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onboarding failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <header className="sticky top-0 z-30 border-b border-[#2B1710]/10 bg-[#F6EFE4]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <SanjuLogo size={32} variant="cream" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FAF5ED] border border-[#2B1710]/15 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Workspace Portal
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10">
        {!user ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 sm:p-10 text-center space-y-5"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#2B1710] text-[#E6B15C] flex items-center justify-center mx-auto shadow-md">
              <Building2 className="w-7 h-7" />
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl text-[#2B1710]">
              Create an account to set up your restaurant
            </h1>
            <p className="text-sm text-[#6B4E42] max-w-md mx-auto leading-relaxed">
              Sign in or create your owner account first. Once signed in, you can configure your branches, dining tables, and digital menu in minutes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="px-7 py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-sm transition-colors cursor-pointer shadow-sm"
              >
                Create Owner Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/auth')}
                className="px-6 py-3.5 rounded-full border border-[#2B1710]/20 bg-[#F6EFE4] hover:border-[#B4532A] hover:text-[#B4532A] text-[#2B1710] font-semibold text-sm transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 sm:p-8 space-y-6"
          >
            <div>
              <div className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B4532A] mb-1">
                New Kitchen Tenant
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl text-[#2B1710]">
                Restaurant Self-Service Onboarding
              </h1>
              <p className="text-xs text-[#6B4E42] mt-1.5">
                Creates an isolated organization, initial branch, 14-day trial subscription, and statutory Indian tax profile.
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs font-medium text-[#991B1B]">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#44261B] mb-1.5">Restaurant Brand Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Spice & Cedar Kitchen"
                  className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44261B] mb-1.5">Menu URL Slug</label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="spice-cedar"
                  className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm font-mono text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#44261B] mb-1.5">Cuisine & Concept</label>
              <input
                type="text"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
              />
            </div>

            <div className="border-t border-[#2B1710]/10 pt-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#2B1710]">
                <FileText className="w-4 h-4 text-[#B4532A]" />
                Indian Statutory & Invoice Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#44261B] mb-1.5">Registered Legal Entity Name</label>
                  <input
                    type="text"
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Spice & Cedar Hospitality LLP"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44261B] mb-1.5">FSSAI License Number (14 digits)</label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    value={fssaiLicense}
                    onChange={(e) => setFssaiLicense(e.target.value)}
                    placeholder="11526001000999"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm font-mono text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#44261B] mb-1.5">GSTIN (Optional if exempt)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="27AABCS1234F1Z2"
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm font-mono text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44261B] mb-1.5">First Branch Name</label>
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44261B] mb-1.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#B4532A]" /> Branch Street Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Indiranagar 100 Feet Road, Bengaluru 560038"
                  className="w-full px-4 py-3 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-[#2B1710]/10 pt-5">
              <label className="block text-xs font-semibold text-[#44261B] mb-2">Select Trial Plan (14 Days Free)</label>
              <div className="grid grid-cols-3 gap-3">
                {(['STARTER', 'GROWTH', 'ENTERPRISE'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlanCode(p)}
                    className={`py-3 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      planCode === p
                        ? 'bg-[#2B1710] border-[#2B1710] text-[#E6B15C]'
                        : 'bg-[#F6EFE4] border-[#2B1710]/15 text-[#44261B] hover:border-[#B4532A]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              {loading ? 'Creating Isolated Tenant...' : 'Create Restaurant & Open Dashboard'}
            </button>
          </motion.form>
        )}
      </main>
    </div>
  );
}
