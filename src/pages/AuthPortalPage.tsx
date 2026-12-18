import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChefHat,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ClerkGoogleButton } from '../components/ClerkGoogleButton';
import { FoodImage } from '../components/FoodImage';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest, setAuthToken, setKitchenDeviceToken } from '../lib/api';
import type { UserProfile } from '../types/sanju';

interface BootstrapStatus {
  superAdminClaimed: boolean;
  pilotOwnerClaimed: boolean;
  clerkConfigured: boolean;
  clerkPublishableKey?: string;
}

export type AuthMode = 'login' | 'register' | 'activate' | 'device' | 'claim-pilot' | 'claim-admin';

export function AuthPortalPage({
  user,
  onUserChange,
  onNavigate,
  initialMode = 'login',
  initialActivationToken = '',
}: {
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
  initialMode?: AuthMode;
  initialActivationToken?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = useState<AuthMode>(
    initialActivationToken ? 'activate' : initialMode
  );
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);

  // Sign-In fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Create Account (Register) fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regConsent, setRegConsent] = useState(true);

  // First-time claim fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // Invite activation fields
  const [activationToken, setActivationToken] = useState(initialActivationToken);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // KDS device pairing fields
  const [deviceTokenInput, setDeviceTokenInput] = useState('');
  const [deviceRestId, setDeviceRestId] = useState('rest_royal_bites');

  // 2FA setup & QR state
  const [mfaSetup, setMfaSetup] = useState<{
    totpSecret: string;
    otpauthUri?: string;
    backupCodes: string[];
  } | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState('');
  const [showManualKey, setShowManualKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    apiRequest<BootstrapStatus>('/api/auth/bootstrap-status')
      .then(setBootstrap)
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!mfaSetup?.totpSecret) {
      setMfaQrDataUrl('');
      return;
    }
    const label = user?.email || user?.full_name || 'SANJU Account';
    const uri =
      mfaSetup.otpauthUri ||
      `otpauth://totp/SANJU:${encodeURIComponent(label)}?secret=${mfaSetup.totpSecret}&issuer=SANJU`;
    QRCode.toDataURL(uri, {
      width: 240,
      margin: 1,
      color: { dark: '#2B1710', light: '#FAF5ED' },
    })
      .then(setMfaQrDataUrl)
      .catch(() => setMfaQrDataUrl(''));
  }, [mfaSetup, user]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError('');
    setInfo('');
  }

  function handleGoogleAuthenticated(nextUser: UserProfile, message: string) {
    onUserChange(nextUser);
    setError('');
    setInfo(message);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { identifier, password },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setInfo('Welcome back — choose a workspace below to begin.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with those credentials.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        totpSecret: string;
        backupCodes: string[];
      }>('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: regName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim() || undefined,
          password: regPassword,
          consentAccepted: regConsent,
        },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setInfo('Account created. You can now register your restaurant or set up two-factor protection.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleActivateAccount(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/activate-token', {
        method: 'POST',
        body: { token: activationToken, newPassword: newPassword || undefined },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      const mfa = await apiRequest<{
        totpSecret: string;
        otpauthUri?: string;
        backupCodes: string[];
      }>('/api/auth/mfa/setup', {
        method: 'POST',
      });
      setMfaSetup(mfa);
      setInfo('Invitation verified. Complete two-factor verification below to unlock your workspace.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invitation code could not be verified.');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaim(type: 'pilot' | 'admin', e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const endpoint = type === 'pilot' ? '/api/auth/pilot-owner/claim' : '/api/auth/super-admin/claim';
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        totpSecret: string;
        backupCodes: string[];
      }>(endpoint, {
        method: 'POST',
        body: { fullName, email, password },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setMfaSetup({ totpSecret: res.totpSecret, backupCodes: res.backupCodes });
      setInfo('Account created. Scan the QR code or save your backup codes below to finish.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup could not be completed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStartMfaSetup() {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        totpSecret: string;
        otpauthUri?: string;
        backupCodes: string[];
      }>('/api/auth/mfa/setup', {
        method: 'POST',
      });
      setMfaSetup(res);
      setShowManualKey(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize verification.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/mfa/verify', {
        method: 'POST',
        body: { code: mfaCode },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setMfaSetup(null);
      setMfaCode('');
      setInfo('Two-factor security is verified — your workspaces are unlocked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification code did not match.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless of network response
    }
    setAuthToken(null);
    onUserChange(null);
    setMfaSetup(null);
    setInfo('');
    setError('');
  }

  function handlePairKitchenDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!deviceTokenInput.trim()) {
      setError('Enter the kitchen screen token generated inside your Owner dashboard.');
      return;
    }
    setKitchenDeviceToken(deviceTokenInput.trim());
    onNavigate(`/kitchen?restaurantId=${encodeURIComponent(deviceRestId.trim() || 'rest_royal_bites')}`);
  }

  async function copyText(text: string, type: 'key' | 'backup') {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'key') {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      } else {
        setCopiedBackup(true);
        setTimeout(() => setCopiedBackup(false), 2000);
      }
    } catch {
      // ignore clipboard errors
    }
  }

  const tabs: Array<{ id: AuthMode; label: string }> = [
    { id: 'login', label: 'Sign In' },
    { id: 'register', label: 'Create Account' },
    { id: 'activate', label: 'Activate Invite' },
    { id: 'device', label: 'Kitchen Display' },
    ...(bootstrap && !bootstrap.pilotOwnerClaimed ? [{ id: 'claim-pilot' as AuthMode, label: 'Setup Owner' }] : []),
    ...(bootstrap && !bootstrap.superAdminClaimed ? [{ id: 'claim-admin' as AuthMode, label: 'Setup Admin' }] : []),
  ];

  const isSuperAdmin = Boolean(user?.platformRoles.includes('SUPER_ADMIN'));
  const isOwnerMember = Boolean(user?.memberships.some((m) => m.role === 'OWNER'));
  const mfaRequiredForRole = isSuperAdmin || isOwnerMember;

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      {/* Clean Single-Row Header */}
      <header className="sticky top-0 z-30 border-b border-[#2B1710]/10 bg-[#F6EFE4]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 py-3.5 md:px-8">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer shrink-0">
            <SanjuLogo size={34} variant="cream" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      {/* Main Split Composition */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-stretch gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:py-12">
        {/* Left 5 Columns: Warm Espresso Brand & Hospitality Panel */}
        <motion.aside
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col justify-between overflow-hidden rounded-3xl bg-[#2B1710] text-[#F6EFE4] shadow-[0_24px_60px_rgba(43,23,16,0.16)] lg:col-span-5"
        >
          <div>
            <div className="relative h-52 w-full overflow-hidden sm:h-60">
              <FoodImage
                src="/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg"
                alt="Sunlit Indian dining table prepared for service on SANJU"
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2B1710] via-[#2B1710]/50 to-transparent"
              />
              <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between">
                <SanjuLogo size={28} variant="dark" />
                <span className="text-xs font-semibold text-[#E6B15C]">
                  Hospitality Access
                </span>
              </div>
            </div>

            <div className="px-6 pb-6 pt-5 sm:px-8">
              <h1 className="font-editorial text-3xl leading-[1.12] text-[#F6EFE4] text-balance sm:text-[2.15rem]">
                {user
                  ? `Welcome back, ${user.full_name.split(' ')[0]}.`
                  : mode === 'register'
                  ? 'Open your restaurant on SANJU.'
                  : 'Welcome back to your house.'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#D8C7B4]">
                {user
                  ? 'Verify your account security and step straight into your authorized dining, kitchen, or platform controls.'
                  : 'Create an owner account or sign in with Google to connect dining tables, kitchen passes, floor stewards, and GST billing.'}
              </p>

              <ul className="mt-6 divide-y divide-[#F6EFE4]/12 border-t border-[#F6EFE4]/12">
                <li className="flex items-start gap-3 py-3.5 text-xs leading-relaxed text-[#F6EFE4]/85">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E6B15C]" />
                  <span>
                    <strong className="font-semibold text-[#F6EFE4]">One-tap Google access:</strong> Connect quickly with Clerk Google sign-in or use your branch credentials.
                  </span>
                </li>
                <li className="flex items-start gap-3 py-3.5 text-xs leading-relaxed text-[#F6EFE4]/85">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E6B15C]" />
                  <span>
                    <strong className="font-semibold text-[#F6EFE4]">Role-scoped entry:</strong> Managers, chefs, stewards, and cashiers see only the workspaces assigned to their shift.
                  </span>
                </li>
                <li className="flex items-start gap-3 py-3.5 text-xs leading-relaxed text-[#F6EFE4]/85">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E6B15C]" />
                  <span>
                    <strong className="font-semibold text-[#F6EFE4]">Authenticator protection:</strong> Owners and administrators safeguard payouts and settings with 2-step verification.
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-[#F6EFE4]/12 bg-[#23120C] px-6 py-4 sm:px-8">
            <span className="text-xs text-[#D8C7B4]">Visiting as a diner?</span>
            <button
              type="button"
              onClick={() => onNavigate('/q/rb-t12-royal')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6B15C] transition-colors hover:text-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              <span>Preview Table QR Menu</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.aside>

        {/* Right 7 Columns: Clean Linen Authentication & Workspace Portal */}
        <motion.section
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="soft-card flex flex-col justify-between rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-6 sm:p-10 lg:col-span-7"
        >
          {!user ? (
            <div className="flex flex-1 flex-col justify-between">
              <div>
                {/* Editorial Underline Mode Tabs */}
                <div className="border-b border-[#2B1710]/12">
                  <div
                    role="tablist"
                    aria-label="Account access modes"
                    className="flex items-center gap-5 overflow-x-auto pb-0.5 sm:gap-6"
                  >
                    {tabs.map((tab) => {
                      const active = mode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          aria-selected={active}
                          type="button"
                          onClick={() => switchMode(tab.id)}
                          className={`relative whitespace-nowrap shrink-0 py-3 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                            active ? 'text-[#B4532A]' : 'text-[#6B4E42] hover:text-[#2B1710]'
                          }`}
                        >
                          <span>{tab.label}</span>
                          {active && (
                            <motion.span
                              layoutId="authModeUnderline"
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

                {error && (
                  <div
                    role="alert"
                    className="mt-5 rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]"
                  >
                    {error}
                  </div>
                )}

                {info && (
                  <div className="mt-5 rounded-2xl border border-[#16A34A]/25 bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#15803D]">
                    {info}
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {mode === 'login' && (
                    <motion.div
                      key="login"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="mt-6 space-y-5"
                    >
                      <div>
                        <h2 className="font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                          Sign in to your workspace
                        </h2>
                        <p className="mt-1 text-sm text-[#6B4E42]">
                          Continue with Google or use your email and staff username.
                        </p>
                      </div>

                      <ClerkGoogleButton
                        clerkPublishableKey={bootstrap?.clerkPublishableKey}
                        label="Continue with Google"
                        onSignedIn={handleGoogleAuthenticated}
                        onError={setError}
                      />

                      <div className="relative flex items-center py-1">
                        <div className="flex-1 border-t border-[#2B1710]/12" />
                        <span className="px-3 text-[11px] font-medium text-[#6B4E42]">
                          or sign in with password
                        </span>
                        <div className="flex-1 border-t border-[#2B1710]/12" />
                      </div>

                      <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                          <label
                            htmlFor="sanju-auth-identifier"
                            className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                          >
                            Email or Username
                          </label>
                          <div className="relative">
                            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                            <input
                              id="sanju-auth-identifier"
                              type="text"
                              required
                              autoComplete="username"
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                              placeholder="owner@restaurant.com or kitchen_main"
                              className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="sanju-auth-password"
                            className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                          >
                            Password
                          </label>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                            <input
                              id="sanju-auth-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-11 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-all hover:bg-[#933F1D] disabled:opacity-55 cursor-pointer"
                        >
                          <span>{loading ? 'Signing in...' : 'Sign In to Workspace'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {mode === 'register' && (
                    <motion.div
                      key="register"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="mt-6 space-y-5"
                    >
                      <div>
                        <h2 className="font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                          Create your owner account
                        </h2>
                        <p className="mt-1 text-sm text-[#6B4E42]">
                          Start quickly with Google or register with your work email to launch your restaurant.
                        </p>
                      </div>

                      <ClerkGoogleButton
                        clerkPublishableKey={bootstrap?.clerkPublishableKey}
                        label="Continue with Google"
                        isSignUp={true}
                        onSignedIn={handleGoogleAuthenticated}
                        onError={setError}
                      />

                      <div className="relative flex items-center py-1">
                        <div className="flex-1 border-t border-[#2B1710]/12" />
                        <span className="px-3 text-[11px] font-medium text-[#6B4E42]">
                          or create account with email
                        </span>
                        <div className="flex-1 border-t border-[#2B1710]/12" />
                      </div>

                      <form onSubmit={handleRegister} className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="sanju-reg-name"
                              className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                            >
                              Full Name
                            </label>
                            <div className="relative">
                              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                              <input
                                id="sanju-reg-name"
                                type="text"
                                required
                                minLength={2}
                                autoComplete="name"
                                value={regName}
                                onChange={(e) => setRegName(e.target.value)}
                                placeholder="Aarav Mehta"
                                className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label
                              htmlFor="sanju-reg-phone"
                              className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                            >
                              Mobile Number (Optional)
                            </label>
                            <div className="relative">
                              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                              <input
                                id="sanju-reg-phone"
                                type="tel"
                                autoComplete="tel"
                                value={regPhone}
                                onChange={(e) => setRegPhone(e.target.value)}
                                placeholder="+91 98765 43210"
                                className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="sanju-reg-email"
                            className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                          >
                            Work Email
                          </label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                            <input
                              id="sanju-reg-email"
                              type="email"
                              required
                              autoComplete="email"
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              placeholder="owner@yourrestaurant.in"
                              className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="sanju-reg-password"
                            className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                          >
                            Create Password (minimum 8 characters)
                          </label>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                            <input
                              id="sanju-reg-password"
                              type={showRegPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder="Create a strong password"
                              className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-11 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPassword((v) => !v)}
                              aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                            >
                              {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <label className="flex items-start gap-2.5 text-xs text-[#44261B] cursor-pointer">
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              regConsent
                                ? 'border-[#B4532A] bg-[#B4532A] text-white'
                                : 'border-[#2B1710]/30 bg-[#F6EFE4] text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                          <input
                            type="checkbox"
                            checked={regConsent}
                            onChange={(e) => setRegConsent(e.target.checked)}
                            className="sr-only"
                            required
                          />
                          <span className="leading-relaxed">
                            I agree to the{' '}
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.preventDefault();
                                onNavigate('/legal/terms');
                              }}
                              className="font-semibold text-[#B4532A] hover:underline cursor-pointer"
                            >
                              Terms of Service
                            </button>{' '}
                            and{' '}
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.preventDefault();
                                onNavigate('/legal/privacy');
                              }}
                              className="font-semibold text-[#B4532A] hover:underline cursor-pointer"
                            >
                              Privacy Notice
                            </button>
                            .
                          </span>
                        </label>

                        <button
                          type="submit"
                          disabled={loading || !regConsent}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-all hover:bg-[#933F1D] disabled:opacity-55 cursor-pointer"
                        >
                          <span>{loading ? 'Creating account...' : 'Create Owner Account'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {mode === 'activate' && (
                    <motion.form
                      key="activate"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handleActivateAccount}
                      className="mt-7 space-y-5"
                    >
                      <div>
                        <h2 className="font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                          Activate your invitation
                        </h2>
                        <p className="mt-1.5 text-sm text-[#6B4E42]">
                          Paste the one-time invite or reset code provided by your restaurant owner or platform administrator.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="sanju-invite-token"
                          className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                        >
                          Invitation or Reset Code
                        </label>
                        <div className="relative">
                          <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                          <input
                            id="sanju-invite-token"
                            type="text"
                            required
                            value={activationToken}
                            onChange={(e) => setActivationToken(e.target.value)}
                            placeholder="sanj_..."
                            className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm font-mono text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="sanju-invite-password"
                          className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                        >
                          Create Password (minimum 8 characters)
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                          <input
                            id="sanju-invite-password"
                            type={showNewPassword ? 'text' : 'password'}
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Choose a strong password"
                            className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-11 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((v) => !v)}
                            aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                          >
                            {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-all hover:bg-[#933F1D] disabled:opacity-55 cursor-pointer"
                      >
                        <span>{loading ? 'Activating account...' : 'Activate & Continue'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </motion.form>
                  )}

                  {mode === 'device' && (
                    <motion.form
                      key="device"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handlePairKitchenDevice}
                      className="mt-7 space-y-5"
                    >
                      <div>
                        <h2 className="font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                          Pair a kitchen screen
                        </h2>
                        <p className="mt-1.5 text-sm text-[#6B4E42]">
                          Connect a pass or tandoor tablet using the pairing token issued inside your Owner dashboard.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="sanju-device-rest"
                          className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                        >
                          Restaurant ID
                        </label>
                        <input
                          id="sanju-device-rest"
                          type="text"
                          required
                          value={deviceRestId}
                          onChange={(e) => setDeviceRestId(e.target.value)}
                          className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] px-4 py-3 text-sm font-mono text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="sanju-device-token"
                          className="mb-1.5 block text-xs font-semibold text-[#44261B]"
                        >
                          Kitchen Pairing Token
                        </label>
                        <div className="relative">
                          <Monitor className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                          <input
                            id="sanju-device-token"
                            type="text"
                            required
                            value={deviceTokenInput}
                            onChange={(e) => setDeviceTokenInput(e.target.value)}
                            placeholder="kdt_..."
                            className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-4 text-sm font-mono text-[#2B1710] placeholder:text-[#6B4E42]/55 focus:border-[#B4532A] focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2B1710] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-all hover:bg-[#44261B] cursor-pointer"
                      >
                        <span>Open Kitchen Display</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </motion.form>
                  )}

                  {(mode === 'claim-pilot' || mode === 'claim-admin') && (
                    <motion.form
                      key={mode}
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={(e) => handleClaim(mode === 'claim-pilot' ? 'pilot' : 'admin', e)}
                      className="mt-7 space-y-4"
                    >
                      <div>
                        <h2 className="font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                          {mode === 'claim-pilot' ? 'Set up restaurant owner' : 'Set up platform admin'}
                        </h2>
                        <p className="mt-1.5 text-sm text-[#6B4E42]">
                          {mode === 'claim-pilot'
                            ? 'One-time setup for the Royal Bites owner account with personal credentials and two-factor verification.'
                            : 'One-time initialization for the primary platform administrator seat.'}
                        </p>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#44261B]">Full Name</label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={mode === 'claim-pilot' ? 'Rahul Sharma' : 'Platform Administrator'}
                          className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#44261B]">Email Address</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={mode === 'claim-pilot' ? 'rahul@royalbites.in' : 'admin@sanju.in'}
                          className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#44261B]">
                          Password (minimum 8 characters)
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B4E42]" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] py-3 pl-10 pr-11 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-all hover:bg-[#933F1D] disabled:opacity-55 cursor-pointer"
                      >
                        <span>
                          {loading
                            ? 'Completing setup...'
                            : mode === 'claim-pilot'
                            ? 'Create Owner Account'
                            : 'Create Admin Account'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>

              {/* Clean Footer Guidance inside Card */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#2B1710]/10 pt-5 text-xs text-[#6B4E42]">
                <span>
                  {mode === 'login' ? 'New to SANJU?' : 'Already have an account?'}
                </span>
                <div className="flex items-center gap-4 font-semibold">
                  {mode !== 'register' && (
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="text-[#B4532A] hover:underline cursor-pointer"
                    >
                      Create Account
                    </button>
                  )}
                  {mode !== 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[#B4532A] hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                  {mode !== 'device' && (
                    <button
                      type="button"
                      onClick={() => switchMode('device')}
                      className="text-[#44261B] hover:text-[#B4532A] cursor-pointer"
                    >
                      Pair Kitchen Display
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Signed-In Session, Guided 2FA Setup & Role-Appropriate Workspaces */
            <div className="space-y-6">
              {/* Clean Account Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2B1710]/10 pb-5">
                <div>
                  <p className="text-xs font-semibold text-[#B4532A]">
                    {isSuperAdmin
                      ? 'Platform Administrator'
                      : isOwnerMember
                      ? 'Restaurant Owner'
                      : 'Signed In'}
                  </p>
                  <h2 className="mt-0.5 font-editorial text-2xl text-[#2B1710] sm:text-3xl">
                    {user.full_name}
                  </h2>
                  <p className="text-xs text-[#6B4E42]">
                    {user.email || user.phone || user.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/15 bg-[#EFE5D5] px-4 py-2 text-xs font-semibold text-[#2B1710] transition-colors hover:border-[#DC2626] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

              {info && (
                <div className="rounded-2xl border border-[#16A34A]/25 bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#15803D]">
                  {info}
                </div>
              )}
              {error && (
                <div className="rounded-2xl border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
                  {error}
                </div>
              )}

              {/* Step 1: Guided Two-Factor Security (QR Code + Clean Verification) */}
              {user.mfaEnabled && !mfaSetup ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#16A34A]/20 bg-[#ECFDF5]/60 px-4 py-3.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-[#15803D]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Two-factor security is active on your account</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartMfaSetup}
                    disabled={loading}
                    className="text-xs font-semibold text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                  >
                    Reconfigure
                  </button>
                </div>
              ) : mfaSetup ? (
                <form
                  onSubmit={handleVerifyMfa}
                  className="rounded-2xl border border-[#B4532A]/25 bg-[#F6EFE4] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#B4532A]">
                        Step 1 of 1 · Account Protection
                      </p>
                      <h3 className="mt-0.5 font-editorial text-xl text-[#2B1710]">
                        Connect your authenticator app
                      </h3>
                      <p className="mt-1 text-xs text-[#6B4E42]">
                        Scan this code with Google Authenticator or Authy, save a backup code, and enter your 6-digit code below.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 items-center gap-5 border-y border-[#2B1710]/10 py-5 sm:grid-cols-12">
                    {/* QR Code Column */}
                    <div className="flex flex-col items-center gap-2.5 sm:col-span-5">
                      {mfaQrDataUrl ? (
                        <div className="rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-3 shadow-xs">
                          <img
                            src={mfaQrDataUrl}
                            alt="Authenticator QR Code"
                            className="h-32 w-32 rounded-lg"
                          />
                        </div>
                      ) : (
                        <div className="flex h-36 w-36 items-center justify-center rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] text-xs text-[#6B4E42]">
                          Generating QR...
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowManualKey((v) => !v)}
                        className="text-[11px] font-semibold text-[#B4532A] hover:underline cursor-pointer"
                      >
                        {showManualKey ? 'Hide setup key' : "Can't scan? Use setup key"}
                      </button>
                    </div>

                    {/* Right Column: Copy Key / Backup Codes */}
                    <div className="space-y-3 sm:col-span-7">
                      {showManualKey && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2B1710]/12 bg-[#FAF5ED] px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B4E42]">
                              Setup Key
                            </div>
                            <div className="truncate font-mono text-xs font-bold text-[#2B1710] select-all">
                              {mfaSetup.totpSecret}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(mfaSetup.totpSecret, 'key')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#2B1710]/12 bg-[#F6EFE4] px-2.5 py-1.5 text-[11px] font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer shrink-0"
                          >
                            {copiedKey ? <Check className="h-3 w-3 text-[#15803D]" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#2B1710]/12 bg-[#FAF5ED] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#44261B]">
                            Emergency Backup Codes
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(mfaSetup.backupCodes.join('\n'), 'backup')}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B4532A] hover:underline cursor-pointer"
                          >
                            {copiedBackup ? <Check className="h-3 w-3 text-[#15803D]" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedBackup ? 'Copied all' : 'Copy codes'}</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] text-[#2B1710]">
                          {mfaSetup.backupCodes.map((c) => (
                            <span
                              key={c}
                              className="rounded-md bg-[#F6EFE4] px-2 py-1 text-center select-all"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-[#6B4E42]">
                          Save these somewhere safe — you can also enter one below if you don&apos;t have your phone handy.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="Enter 6-digit or backup code"
                      className="min-w-[200px] flex-1 rounded-xl border border-[#2B1710]/18 bg-[#FAF5ED] px-4 py-3 font-mono text-sm tracking-wider text-[#2B1710] placeholder:tracking-normal placeholder:font-sans focus:border-[#B4532A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] shadow-sm transition-colors hover:bg-[#933F1D] disabled:opacity-55 cursor-pointer whitespace-nowrap sm:text-sm"
                    >
                      <span>{loading ? 'Verifying...' : 'Verify & Unlock Workspace'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              ) : mfaRequiredForRole ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#B4532A]/25 bg-[#F6EFE4] p-4 sm:p-5">
                  <div>
                    <div className="text-sm font-semibold text-[#2B1710]">
                      Enable Two-Factor Security
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B4E42]">
                      Required before opening billing, team permissions, or platform controls.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartMfaSetup}
                    disabled={loading}
                    className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
                  >
                    Set Up Authenticator
                  </button>
                </div>
              ) : null}

              {/* Step 2: Role-Aware Authorized Workspaces */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B4E42]">
                  Your Workspaces
                </h3>

                <div className="space-y-3">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={!user.mfaEnabled}
                      onClick={() => onNavigate('/super-admin')}
                      className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-5 text-left transition-colors ${
                        user.mfaEnabled
                          ? 'border-[#E6B15C]/40 bg-[#2B1710] hover:bg-[#3A2118] cursor-pointer'
                          : 'border-[#2B1710]/12 bg-[#EFE5D5]/70 opacity-75 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            user.mfaEnabled
                              ? 'bg-[#E6B15C]/15 text-[#E6B15C]'
                              : 'bg-[#2B1710]/10 text-[#6B4E42]'
                          }`}
                        >
                          <Lock className="h-5 w-5" />
                        </div>
                        <div>
                          <div
                            className={`text-sm font-semibold ${
                              user.mfaEnabled ? 'text-[#F6EFE4]' : 'text-[#2B1710]'
                            }`}
                          >
                            Platform Command Center
                          </div>
                          <div
                            className={`text-xs ${
                              user.mfaEnabled ? 'text-[#D8C7B4]' : 'text-[#6B4E42]'
                            }`}
                          >
                            {user.mfaEnabled
                              ? 'Manage partner restaurants, subscriptions, and platform security'
                              : 'Complete authenticator verification above to unlock'}
                          </div>
                        </div>
                      </div>
                      {user.mfaEnabled && <ArrowRight className="h-4 w-4 shrink-0 text-[#E6B15C]" />}
                    </button>
                  )}

                  {user.memberships.map((m) => (
                    <div
                      key={m.restaurantId}
                      className="space-y-3.5 rounded-2xl border border-[#2B1710]/10 bg-[#F6EFE4] p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[#2B1710]">
                            {m.restaurantName}
                          </div>
                          <div className="text-xs text-[#6B4E42]">
                            {m.role.replace(/_/g, ' ')} · {m.restaurantStatus}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/menu/${m.restaurantSlug}`)}
                          className="text-xs font-semibold text-[#B4532A] hover:underline cursor-pointer"
                        >
                          Open Guest Menu
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {['OWNER', 'MANAGER'].includes(m.role) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/owner?restaurantId=${m.restaurantId}`)}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#2B1710] px-3 py-2.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:bg-[#B4532A] cursor-pointer whitespace-nowrap"
                          >
                            <LayoutDashboard className="h-3.5 w-3.5" />
                            <span>Owner</span>
                          </button>
                        )}
                        {['OWNER', 'MANAGER'].includes(m.role) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/manager?restaurantId=${m.restaurantId}`)}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2.5 text-xs font-semibold text-[#2B1710] transition-colors hover:bg-[#B4532A] hover:text-[#F6EFE4] cursor-pointer whitespace-nowrap"
                          >
                            <Users className="h-3.5 w-3.5" />
                            <span>Manager</span>
                          </button>
                        )}
                        {['OWNER', 'MANAGER', 'KITCHEN'].includes(m.role) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/kitchen?restaurantId=${m.restaurantId}`)}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2.5 text-xs font-semibold text-[#2B1710] transition-colors hover:bg-[#B4532A] hover:text-[#F6EFE4] cursor-pointer whitespace-nowrap"
                          >
                            <ChefHat className="h-3.5 w-3.5" />
                            <span>Kitchen</span>
                          </button>
                        )}
                        {['OWNER', 'MANAGER', 'WAITER'].includes(m.role) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/staff?restaurantId=${m.restaurantId}`)}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2.5 text-xs font-semibold text-[#2B1710] transition-colors hover:bg-[#B4532A] hover:text-[#F6EFE4] cursor-pointer whitespace-nowrap"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            <span>Waiter</span>
                          </button>
                        )}
                        {['OWNER', 'MANAGER', 'POS'].includes(m.role) && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/pos?restaurantId=${m.restaurantId}`)}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2.5 text-xs font-semibold text-[#2B1710] transition-colors hover:bg-[#B4532A] hover:text-[#F6EFE4] cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>POS</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Primary Onboarding Card for New Owners vs Quiet Link for Super Admin */}
                  {!isSuperAdmin && user.memberships.length === 0 ? (
                    <div className="rounded-2xl border border-[#B4532A]/25 bg-[#F6EFE4] p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#B4532A] text-[#F6EFE4]">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-[#2B1710]">
                            Launch Your First Restaurant
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#6B4E42]">
                            Add your restaurant name, first branch address, FSSAI details, and open your Owner Dashboard in under two minutes.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('/onboarding')}
                        className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:bg-[#933F1D] cursor-pointer"
                      >
                        <span>Register Your Restaurant</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between border-t border-[#2B1710]/10 pt-3 text-xs text-[#6B4E42]">
                      <span>Need to add a new restaurant brand?</span>
                      <button
                        type="button"
                        onClick={() => onNavigate('/onboarding')}
                        className="inline-flex items-center gap-1 font-semibold text-[#B4532A] hover:underline cursor-pointer"
                      >
                        <span>Register Restaurant</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </motion.section>
      </main>
    </div>
  );
}
