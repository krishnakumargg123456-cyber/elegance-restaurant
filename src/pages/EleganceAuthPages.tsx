import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  CircleCheck,
  Crown,
  KeyRound,
  Link2,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  UserRound,
  UtensilsCrossed,
} from 'lucide-react';
import { ClerkGoogleButton } from '../components/ClerkGoogleButton';
import {
  EleganceAuthLayout,
  type EditorialSideContent,
} from '../components/auth/EleganceAuthLayout';
import {
  LuxuryAuthAlert,
  LuxuryAuthDivider,
  LuxuryCheckbox,
  LuxuryInputField,
  LuxuryPasswordStrength,
  LuxuryPrimaryButton,
  SafeBrandImage,
} from '../components/auth/EleganceAuthPrimitives';
import { apiRequest, clearAuthToken, setAuthToken } from '../lib/api';
import {
  AVATAR_PRESETS,
  isPresetAvatarUrl,
  resizeImageFileToAvatarDataUrl,
} from '../lib/avatarUpload';
import type { UserProfile } from '../types/sanju';

export type EleganceAuthView =
  | 'login'
  | 'admin-login'
  | 'register'
  | 'forgot-password'
  | 'verify-email'
  | 'profile-setup'
  | 'invite'
  | 'owner-setup';

interface OwnerStatusResponse {
  ownerProvisioned: boolean;
  clerkConfigured: boolean;
  clerkPublishableKey?: string;
}

const CUISINE_CARDS = [
  { name: 'Indian', note: 'Tandoor & Dum' },
  { name: 'Italian', note: 'Wood-Fired' },
  { name: 'Chinese', note: 'High-Flame Wok' },
  { name: 'Continental', note: 'Modern Grill' },
  { name: 'Mexican', note: 'Artisan Masa' },
  { name: 'Desserts', note: 'Patisserie' },
  { name: 'Beverages', note: 'Botanical Bar' },
];

const QUICK_DELIVERY_AREAS = [
  '7km Stone, NH-19, Chaumuhan, Mathura 281406',
  'Chhatikara Road, Vrindavan, Mathura 281121',
  'Krishna Nagar, Mathura, Uttar Pradesh 281004',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EDITORIAL_BY_VIEW: Record<EleganceAuthView, EditorialSideContent> = {
  login: {
    kicker: 'Private Dining & Concierge',
    headline: 'Your Candlelit Table Awaits.',
    description:
      'Step back into personalised evening seating, live kitchen order tracking, saved signature dishes, and doorstep hospitality curated around your palate.',
    photoUrl: '/src/assets/images/auth_candlelit_table_1797519718293.jpg',
    photoAlt: 'Candlelit brass tableware inside ÉLÉGANCE dining hall',
    highlights: [
      { title: 'Priority Seating', detail: 'Instant confirmations & alcove preferences' },
      { title: 'Live Kitchen Track', detail: 'Real-time hearth-to-table status updates' },
      { title: 'Saved Favourites', detail: 'Your wishlist, addresses & past feasts' },
    ],
  },
  'admin-login': {
    kicker: 'Executive Hospitality Suite',
    headline: 'Command Every Service with Poise.',
    description:
      'Oversee floor reservations, live tandoor and kitchen inventory, dining room pace, and staff vaults with quiet executive clarity.',
    photoUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
    photoAlt: 'ÉLÉGANCE private salon and management lounge',
    highlights: [
      { title: 'Live Floor Control', detail: 'Real-time table bookings & guest notes' },
      { title: 'Kitchen Inventory', detail: 'Instant dish availability & pricing sync' },
      { title: 'Role Security', detail: 'Encrypted access logs & 2FA protection' },
    ],
  },
  register: {
    kicker: 'Guest Membership',
    headline: 'A Toast to Refined Dining.',
    description:
      'Create your guest profile for effortless table reservations, curated culinary stories, saved delivery addresses, and seasonal tasting invitations.',
    photoUrl: '/src/assets/images/auth_sommelier_pour_1797519722856.jpg',
    photoAlt: 'Amber saffron botanical spritz poured by sommelier at ÉLÉGANCE',
    highlights: [
      { title: 'Bespoke Palate', detail: 'Save preferred spice & cuisine notes' },
      { title: 'Express Checkout', detail: 'One-tap saved residential addresses' },
      { title: 'Seasonal Invites', detail: 'Early access to Chef Arjun tastings' },
    ],
  },
  'forgot-password': {
    kicker: 'Account Recovery',
    headline: 'Swift Return to Your Table.',
    description:
      'Verify your registered email to restore protected access to your table bookings, order history, and saved hospitality profile.',
    photoUrl: '/src/assets/images/auth_candlelit_table_1797519718293.jpg',
    photoAlt: 'ÉLÉGANCE warm evening dining table',
    highlights: [
      { title: 'Encrypted Token', detail: 'Single-use recovery delivered securely' },
      { title: 'Instant Restore', detail: 'All reservations & orders stay intact' },
      { title: '24/7 Concierge', detail: 'Protected by modern session hashing' },
    ],
  },
  'verify-email': {
    kicker: 'Email Verification',
    headline: 'Protecting Every Reservation.',
    description:
      'Confirm your email so table confirmations, live dispatch alerts, and heirloom tasting receipts arrive directly and safely.',
    photoUrl: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
    photoAlt: 'Chef plating saffron dishes beside clay tandoor fire at ÉLÉGANCE',
    highlights: [
      { title: 'Verified Receipts', detail: 'Instant order & booking confirmations' },
      { title: 'Protected Account', detail: 'Safeguard your saved dining details' },
      { title: 'One-Step Unlock', detail: 'Seamless entry to member benefits' },
    ],
  },
  'profile-setup': {
    kicker: 'Culinary Preferences',
    headline: 'Crafted Around Your Palate.',
    description:
      'Select your signature portrait, favourite regional cuisine, and doorstep landmark so every visit and delivery feels effortless.',
    photoUrl: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
    photoAlt: 'Open copper kitchen pass at ÉLÉGANCE',
    highlights: [
      { title: 'Regional Flavour', detail: 'Tailored Indian & global picks' },
      { title: 'Doorstep Ready', detail: 'Precision landmark saving for delivery' },
      { title: 'Custom Portrait', detail: 'Curated house avatars for your table' },
    ],
  },
  invite: {
    kicker: 'Invited Leadership',
    headline: 'Stewards of Fine Dining.',
    description:
      'Redeem your Owner-issued invitation code to activate credentials and step into your assigned ÉLÉGANCE culinary workspace.',
    photoUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
    photoAlt: 'Private dining salon at ÉLÉGANCE',
    highlights: [
      { title: 'Owner Verified', detail: 'Scoped permissions by role' },
      { title: 'Instant Onboarding', detail: 'Set credentials in under sixty seconds' },
      { title: 'Live Operations', detail: 'Direct POS, kitchen & manager sync' },
    ],
  },
  'owner-setup': {
    kicker: 'Proprietor Governance',
    headline: 'The House of ÉLÉGANCE.',
    description:
      'Establish the primary Proprietor vault with full authority over restaurant governance, seasonal pricing, staff permissions, and analytics.',
    photoUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
    photoAlt: 'Executive private salon at ÉLÉGANCE',
    highlights: [
      { title: 'Master Authority', detail: 'Unrestricted house & ledger access' },
      { title: 'Staff Provisioning', detail: 'Invite managers & kitchen stewards' },
      { title: 'One-Time Lock', detail: 'Hardened proprietor setup flow' },
    ],
  },
};

export function EleganceAuthPages({
  view,
  user,
  onUserChange,
  onNavigate,
  initialToken = '',
}: {
  view: EleganceAuthView;
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
  initialToken?: string;
}) {
  const [activeView, setActiveView] = useState<EleganceAuthView>(view);
  const [ownerStatus, setOwnerStatus] = useState<OwnerStatusResponse>({
    ownerProvisioned: true,
    clerkConfigured: false,
  });

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  // Register state (strictly CUSTOMER)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [showRegConfirmPwd, setShowRegConfirmPwd] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [registeredVerifyToken, setRegisteredVerifyToken] = useState('');

  // Forgot / Reset Password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetTokenInput, setResetTokenInput] = useState(initialToken);
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);
  const [sandboxResetHint, setSandboxResetHint] = useState('');

  // Verify Email state
  const [verifyTokenInput, setVerifyTokenInput] = useState(initialToken);
  const [verifyEmailHint, setVerifyEmailHint] = useState(user?.email || '');
  const [editingVerifyEmail, setEditingVerifyEmail] = useState(false);
  const [sandboxVerifyHint, setSandboxVerifyHint] = useState('');

  // Profile Setup state
  const [profName, setProfName] = useState(user?.full_name || '');
  const [profPhone, setProfPhone] = useState(user?.phone || '');
  const [profAddress, setProfAddress] = useState(user?.defaultAddress || '');
  const [profCuisine, setProfCuisine] = useState(user?.preferredCuisine || 'Indian');
  const [profAvatar, setProfAvatar] = useState(user?.avatarUrl || AVATAR_PRESETS[0].url);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(() => {
    if (user?.avatarUrl && !isPresetAvatarUrl(user.avatarUrl)) {
      return user.avatarUrl;
    }
    return null;
  });
  const [showPhotoUrlInput, setShowPhotoUrlInput] = useState(false);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // Staff Invitation Activation state
  const [inviteToken, setInviteToken] = useState(initialToken);
  const [invitePassword, setInvitePassword] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [showInvitePwd, setShowInvitePwd] = useState(false);

  // First-Run Owner Setup
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPwd, setShowOwnerPwd] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    setActiveView(view);
    setError('');
    setInfo('');
  }, [view]);

  useEffect(() => {
    if (user) {
      setProfName((prev) => prev || user.full_name);
      setProfPhone((prev) => prev || user.phone || '');
      setProfAddress((prev) => prev || user.defaultAddress || '');
      setProfCuisine((prev) => user.preferredCuisine || prev || 'Indian');
      if (user.avatarUrl) {
        setProfAvatar(user.avatarUrl);
        if (!isPresetAvatarUrl(user.avatarUrl)) {
          setCustomAvatarUrl(user.avatarUrl);
        }
      } else {
        setProfAvatar((prev) => prev || AVATAR_PRESETS[0].url);
      }
      setVerifyEmailHint((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    apiRequest<OwnerStatusResponse>('/api/elegance/auth/owner-status')
      .then(setOwnerStatus)
      .catch(() => {});
  }, []);

  // Auto-verify email if token arrives in URL on /verify-email
  useEffect(() => {
    if (activeView === 'verify-email' && initialToken && initialToken.length >= 10) {
      setVerifyTokenInput(initialToken);
      (async () => {
        setBusy(true);
        try {
          const res = await apiRequest<{ ok: boolean; user: UserProfile; message: string }>(
            '/api/elegance/auth/verify-email',
            {
              method: 'POST',
              body: { token: initialToken },
            }
          );
          if (res.user) onUserChange(res.user);
          setInfo(res.message || 'Your email has been verified.');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to verify token.');
        } finally {
          setBusy(false);
        }
      })();
    }
  }, [activeView, initialToken, onUserChange]);

  // Inline validation helpers
  const regEmailValid = regEmail.trim().length > 0 && EMAIL_REGEX.test(regEmail.trim());
  const regPhoneValid = regPhone.trim().replace(/\D/g, '').length >= 8;
  const regPwdMismatch =
    regConfirmPassword.length > 0 && regConfirmPassword !== regPassword;
  const regPwdMatch =
    regConfirmPassword.length >= 8 && regConfirmPassword === regPassword;

  function getSafeNextPath(): string {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('next') || '').trim();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '';
    if (['/login', '/register', '/signup', '/profile-setup', '/verify-email'].some((p) => raw === p || raw.startsWith(`${p}?`))) {
      return '';
    }
    return raw;
  }

  function buildAuthRouteWithNext(basePath: string): string {
    const nextPath = getSafeNextPath();
    if (!nextPath) return basePath;
    const sep = basePath.includes('?') ? '&' : '?';
    return `${basePath}${sep}next=${encodeURIComponent(nextPath)}`;
  }

  function handleSignedInRedirect(loggedUser: UserProfile, notice?: string) {
    onUserChange(loggedUser);
    if (notice) setInfo(notice);
    const nextPath = getSafeNextPath();
    if (loggedUser.role === 'CUSTOMER' && loggedUser.profileCompleted === false) {
      setProfName((prev) => prev || loggedUser.full_name || '');
      setProfPhone((prev) => prev || loggedUser.phone || '');
      setInfo('Welcome! Complete your dining profile to continue.');
      setActiveView('profile-setup');
      onNavigate(buildAuthRouteWithNext('/profile-setup'));
      return;
    }
    const target = nextPath || loggedUser.redirectTo || '/dashboard';
    onNavigate(target);
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        token?: string;
        user?: UserProfile;
        mfaRequired?: boolean;
        mfaToken?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: {
          identifier: loginEmail.trim(),
          password: loginPassword,
          rememberMe,
        },
      });
      if (res.mfaRequired && res.mfaToken) {
        setMfaRequired(true);
        setMfaToken(res.mfaToken);
        setInfo('Enter your 6-digit authenticator verification code.');
        return;
      }
      if (res.token && res.user) {
        setAuthToken(res.token);
        handleSignedInRedirect(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        token?: string;
        user?: UserProfile;
        redirectTo?: string;
        mfaRequired?: boolean;
        mfaToken?: string;
      }>('/api/elegance/auth/admin-login', {
        method: 'POST',
        body: {
          email: loginEmail.trim(),
          password: loginPassword,
          rememberMe,
        },
      });
      if (res.mfaRequired && res.mfaToken) {
        setMfaRequired(true);
        setMfaToken(res.mfaToken);
        setInfo('Enter your 6-digit authenticator verification code.');
        return;
      }
      if (res.token && res.user) {
        setAuthToken(res.token);
        onUserChange(res.user);
        if (!res.user.emailVerified) {
          setVerifyEmailHint(res.user.email || loginEmail.trim());
          setInfo('Please verify your email address before entering Admin controls.');
          setActiveView('verify-email');
          return;
        }
        onNavigate('/admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin portal authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/mfa/verify', {
        method: 'POST',
        body: { mfaToken, code: mfaCode.trim() },
      });
      setAuthToken(res.token);
      setMfaRequired(false);
      handleSignedInRedirect(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!EMAIL_REGEX.test(regEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!regPhoneValid) {
      setError('Please enter a valid mobile number with at least 8 digits.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must contain at least 8 characters.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the ÉLÉGANCE Terms and Privacy Policy to continue.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        sandboxVerificationToken?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: regName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
          password: regPassword,
          confirmPassword: regConfirmPassword,
          consentAccepted: true,
        },
      });
      setAuthToken(res.token);
      onUserChange(res.user);
      setVerifyEmailHint(res.user.email || regEmail.trim());
      if (res.sandboxVerificationToken) {
        setRegisteredVerifyToken(res.sandboxVerificationToken);
        setVerifyTokenInput(res.sandboxVerificationToken);
      }
      setProfName(res.user.full_name || regName.trim());
      setProfPhone(res.user.phone || regPhone.trim());
      setInfo('Account created! Now complete your dining profile to continue.');
      setActiveView('profile-setup');
      onNavigate(buildAuthRouteWithNext('/profile-setup'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!EMAIL_REGEX.test(forgotEmail.trim())) {
      setError('Please enter a valid registered email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        sandboxResetToken?: string;
      }>('/api/elegance/auth/forgot-password', {
        method: 'POST',
        body: { email: forgotEmail.trim() },
      });
      setResetSent(true);
      setInfo(res.message);
      if (res.sandboxResetToken) {
        setSandboxResetHint(res.sandboxResetToken);
        setResetTokenInput(res.sandboxResetToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password reset link.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (resetNewPwd !== resetConfirmPwd) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        '/api/elegance/auth/reset-password',
        {
          method: 'POST',
          body: {
            token: resetTokenInput.trim(),
            newPassword: resetNewPwd,
            confirmPassword: resetConfirmPwd,
          },
        }
      );
      setInfo(res.message);
      setResetSent(false);
      setResetNewPwd('');
      setResetConfirmPwd('');
      setActiveView('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; user: UserProfile; message: string }>(
        '/api/elegance/auth/verify-email',
        {
          method: 'POST',
          body: { token: verifyTokenInput.trim() },
        }
      );
      if (res.user) onUserChange(res.user);
      setInfo(res.message || 'Email verified successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        sandboxVerificationToken?: string;
      }>('/api/elegance/auth/resend-verification', {
        method: 'POST',
        body: { email: verifyEmailHint.trim() || user?.email || undefined },
      });
      setInfo(res.message);
      setEditingVerifyEmail(false);
      if (res.sandboxVerificationToken) {
        setSandboxVerifyHint(res.sandboxVerificationToken);
        setVerifyTokenInput(res.sandboxVerificationToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dispatch verification link.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAvatarFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageFileToAvatarDataUrl(file);
      setCustomAvatarUrl(dataUrl);
      setProfAvatar(dataUrl);
      setInfo('Your photo is ready — click Save Profile to apply.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process selected photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  function applyCustomPhotoUrl() {
    const trimmed = photoUrlDraft.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+/i.test(trimmed) && !trimmed.startsWith('/')) {
      setError('Please enter a valid image URL starting with https:// or http://');
      return;
    }
    setError('');
    setCustomAvatarUrl(trimmed);
    setProfAvatar(trimmed);
    setPhotoUrlDraft('');
    setShowPhotoUrlInput(false);
    setInfo('Custom photo URL selected.');
  }

  async function handleProfileSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; token?: string; user: UserProfile }>(
        '/api/elegance/auth/profile-setup',
        {
          method: 'PATCH',
          body: {
            fullName: profName.trim(),
            phone: profPhone.trim(),
            defaultAddress: profAddress.trim(),
            preferredCuisine: profCuisine,
            avatarUrl: profAvatar,
          },
        }
      );
      if (res.token) {
        setAuthToken(res.token);
      }
      handleSignedInRedirect(res.user, 'Profile preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptInvite(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; token: string; user: UserProfile }>(
        '/api/elegance/auth/accept-invitation',
        {
          method: 'POST',
          body: {
            token: inviteToken.trim(),
            password: invitePassword,
            phone: invitePhone.trim() || undefined,
          },
        }
      );
      setAuthToken(res.token);
      handleSignedInRedirect(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOwnerClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/elegance/auth/owner-claim',
        {
          method: 'POST',
          body: {
            fullName: ownerName.trim(),
            email: ownerEmail.trim(),
            phone: ownerPhone.trim() || undefined,
            password: ownerPassword,
          },
        }
      );
      setAuthToken(res.token);
      handleSignedInRedirect(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to provision Owner account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    onUserChange(null);
    setInfo('You have signed out cleanly.');
    onNavigate('/login');
  }

  const switchRoute = (nextView: EleganceAuthView, routePath?: string) => {
    setError('');
    setInfo('');
    setMfaRequired(false);
    setActiveView(nextView);
    if (routePath) onNavigate(buildAuthRouteWithNext(routePath));
  };

  const editorial = useMemo(() => EDITORIAL_BY_VIEW[activeView], [activeView]);

  return (
    <EleganceAuthLayout
      editorial={editorial}
      activeView={activeView}
      user={user}
      onNavigate={onNavigate}
      onSwitchView={(v, path) => switchRoute(v, path)}
      onLogout={handleLogout}
    >
      <LuxuryAuthAlert type="error" message={error} />
      <LuxuryAuthAlert type="success" message={info} />
      {getSafeNextPath() && !error && !info && (activeView === 'login' || activeView === 'register' || activeView === 'profile-setup') && (
        <div className="mb-4 rounded-xl border border-[#C6A15B]/45 bg-[#FAF5ED] px-4 py-2.5 text-xs text-[#2B1710]">
          {activeView === 'profile-setup'
            ? 'Complete your dining profile below to unlock your requested page.'
            : 'Sign in or create your guest account & profile to continue to your requested feature.'}
        </div>
      )}

      {/* VIEW 1: LOGIN */}
      {activeView === 'login' && (
        <div className="space-y-6">
          <div className="border-b border-[#2B1710]/10 pb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
              ÉLÉGANCE · Guest Concierge
            </p>
            <h1 className="font-luxury text-3xl sm:text-[36px] font-semibold text-[#2B1710] mt-1.5 leading-[1.12] [text-wrap:balance]">
              Sign In to Your Table
            </h1>
            <p className="text-sm text-[#6B4E42] mt-1.5 leading-relaxed">
              Access table reservations, saved signature dishes, and live kitchen updates.
            </p>
          </div>

          {!mfaRequired ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <LuxuryInputField
                id="login-email"
                label="Email Address"
                type="email"
                required
                value={loginEmail}
                onChange={setLoginEmail}
                placeholder="guest@domain.com"
                autoComplete="username"
                icon={Mail}
              />

              <LuxuryInputField
                id="login-password"
                label="Password"
                type="password"
                required
                value={loginPassword}
                onChange={setLoginPassword}
                placeholder="Enter your password"
                autoComplete="current-password"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showLoginPwd}
                onTogglePasswordVisibility={() => setShowLoginPwd((v) => !v)}
                rightAction={
                  <button
                    type="button"
                    onClick={() => switchRoute('forgot-password', '/forgot-password')}
                    className="text-xs font-semibold text-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                }
              />

              <div className="pt-0.5">
                <LuxuryCheckbox
                  id="login-remember"
                  checked={rememberMe}
                  onChange={setRememberMe}
                >
                  Remember me on this device
                </LuxuryCheckbox>
              </div>

              <div className="pt-1">
                <LuxuryPrimaryButton
                  busy={busy}
                  busyLabel="Signing In..."
                  label="Sign In & Enter Dining"
                  icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#E6B15C]" />}
                />
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaVerify} className="space-y-4 pt-2 border-t border-[#2B1710]/10">
              <div className="flex items-center gap-2.5 text-[#2B1710]">
                <ShieldCheck strokeWidth={1.75} className="w-5 h-5 text-[#B4532A]" />
                <h2 className="font-luxury text-lg font-semibold">Two-Factor Verification</h2>
              </div>
              <p className="text-xs text-[#6B4E42] leading-relaxed">
                Enter the 6-digit code from your authenticator app or a one-time backup code.
              </p>
              <input
                type="text"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="000000"
                className="w-full h-12 rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/55 px-4 text-center font-mono text-lg tracking-[0.3em] text-[#2B1710] focus:border-[#B4532A] focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMfaRequired(false)}
                  className="h-11 rounded-xl border border-[#2B1710]/15 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 rounded-xl bg-[#2B1710] text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer"
                >
                  {busy ? 'Verifying...' : 'Confirm & Enter'}
                </button>
              </div>
            </form>
          )}

          <LuxuryAuthDivider label="or continue with" />

          <ClerkGoogleButton
            clerkPublishableKey={ownerStatus.clerkPublishableKey}
            label="Continue with Google"
            variant="luxury"
            redirectPath="/login"
            onSignedIn={(u, msg) => handleSignedInRedirect(u, msg)}
            onError={setError}
          />

          <div className="pt-4 border-t border-[#2B1710]/10 space-y-3">
            <p className="text-center text-xs text-[#6B4E42]">
              New to ÉLÉGANCE?{' '}
              <button
                type="button"
                onClick={() => switchRoute('register', '/register')}
                className="font-semibold text-[#2B1710] underline decoration-[#B4532A] underline-offset-4 hover:text-[#B4532A] transition-colors cursor-pointer"
              >
                Create a Guest Account
              </button>
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#6B4E42]">
              <button
                type="button"
                onClick={() => switchRoute('invite')}
                className="inline-flex items-center gap-1 hover:text-[#2B1710] transition-colors cursor-pointer"
              >
                <KeyRound strokeWidth={1.75} className="w-3.5 h-3.5 text-[#B4532A]" />
                <span>Staff Invitation Code</span>
              </button>

              <button
                type="button"
                onClick={() => switchRoute('admin-login', '/admin/login')}
                className="inline-flex items-center gap-1 font-semibold text-[#2B1710] hover:text-[#B4532A] transition-colors cursor-pointer"
              >
                <ShieldCheck strokeWidth={1.75} className="w-3.5 h-3.5 text-[#B4532A]" />
                <span>Admin Portal</span>
              </button>

              {!ownerStatus.ownerProvisioned && (
                <button
                  type="button"
                  onClick={() => switchRoute('owner-setup')}
                  className="inline-flex items-center gap-1 text-[#B4532A] font-semibold hover:text-[#2B1710] transition-colors cursor-pointer"
                >
                  <Crown strokeWidth={1.75} className="w-3.5 h-3.5" />
                  <span>Initialize Owner</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 1B: DEDICATED ADMIN PORTAL LOGIN */}
      {activeView === 'admin-login' && (
        <div className="space-y-6">
          <div className="border-b border-[#2B1710]/10 pb-5">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
              <ShieldCheck strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>ÉLÉGANCE · Executive Suite</span>
            </div>
            <h1 className="font-luxury text-3xl sm:text-[36px] font-semibold text-[#2B1710] mt-2 leading-[1.12] [text-wrap:balance]">
              Management Sign In
            </h1>
            <p className="text-sm text-[#6B4E42] mt-1.5 leading-relaxed">
              Manage dining service, seasonal menus, live orders, and hospitality teams with clarity.
            </p>
          </div>

          {!mfaRequired ? (
            <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
              <LuxuryInputField
                id="admin-email"
                label="Email Address"
                type="email"
                required
                value={loginEmail}
                onChange={setLoginEmail}
                placeholder="admin@elegance.dining"
                autoComplete="username"
                icon={Mail}
              />

              <LuxuryInputField
                id="admin-password"
                label="Password"
                type="password"
                required
                value={loginPassword}
                onChange={setLoginPassword}
                placeholder="Enter admin password"
                autoComplete="current-password"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showLoginPwd}
                onTogglePasswordVisibility={() => setShowLoginPwd((v) => !v)}
                rightAction={
                  <button
                    type="button"
                    onClick={() => switchRoute('forgot-password', '/forgot-password')}
                    className="text-xs font-medium text-[#C6A15B] hover:text-[#111111] transition-colors cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                }
              />

              <div className="pt-0.5">
                <LuxuryCheckbox
                  id="admin-remember"
                  checked={rememberMe}
                  onChange={setRememberMe}
                >
                  Keep session active on this trusted workstation
                </LuxuryCheckbox>
              </div>

              <div className="pt-1">
                <LuxuryPrimaryButton
                  busy={busy}
                  busyLabel="Verifying Admin Access..."
                  label="Sign In to Admin Panel"
                  icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
                />
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaVerify} className="space-y-4 pt-2 border-t border-[#E7E0D3]">
              <div className="flex items-center gap-2.5 text-[#111111]">
                <ShieldCheck strokeWidth={1.75} className="w-5 h-5 text-[#C6A15B]" />
                <h2 className="font-luxury text-lg font-semibold">Admin Two-Factor Verification</h2>
              </div>
              <p className="text-xs text-[#8A867D]">
                Enter the 6-digit verification code or backup key to unlock the Admin Panel.
              </p>
              <input
                type="text"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="000000"
                className="w-full h-12 rounded-xl border border-[#E7E0D3] bg-[#FCFBF8] px-4 text-center font-mono text-lg tracking-[0.3em] text-[#111111] focus:border-[#C6A15B] focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMfaRequired(false)}
                  className="h-11 rounded-xl border border-[#E7E0D3] text-xs font-medium text-[#111111] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 rounded-xl bg-[#111111] text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  {busy ? 'Verifying...' : 'Confirm & Enter'}
                </button>
              </div>
            </form>
          )}

          <LuxuryAuthDivider label="or continue with Google" />

          <ClerkGoogleButton
            clerkPublishableKey={ownerStatus.clerkPublishableKey}
            label="Continue with Google (Invited Admins)"
            variant="luxury"
            redirectPath="/admin/login"
            onSignedIn={(u) => {
              if (!['ADMIN', 'OWNER'].includes(u.role)) {
                clearAuthToken();
                onUserChange(null);
                setError('Access denied. This Google account does not hold Admin or Owner privileges.');
                return;
              }
              if (!u.isActive) {
                clearAuthToken();
                onUserChange(null);
                setError('Your Admin account is inactive. Contact the Restaurant Owner.');
                return;
              }
              onUserChange(u);
              onNavigate('/admin');
            }}
            onError={setError}
          />

          <div className="pt-4 border-t border-[#E7E0D3] space-y-2.5">
            <p className="text-xs text-[#8A867D] leading-relaxed">
              Admin access is granted solely by invitation from the Restaurant Owner.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => switchRoute('invite')}
                className="font-semibold text-[#111111] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#C6A15B] cursor-pointer"
              >
                Redeem Invitation Code
              </button>
              <button
                type="button"
                onClick={() => switchRoute('login', '/login')}
                className="inline-flex items-center gap-1 text-[#8A867D] hover:text-[#111111] cursor-pointer"
              >
                <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5" />
                <span>Guest Sign In</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: CREATE ACCOUNT (Strictly CUSTOMER) */}
      {activeView === 'register' && (
        <div className="space-y-5">
          <div className="border-b border-[#2B1710]/10 pb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
              ÉLÉGANCE · Guest Membership
            </p>
            <h1 className="font-luxury text-3xl sm:text-[36px] font-semibold text-[#2B1710] mt-1.5 leading-[1.12] [text-wrap:balance]">
              Begin Your Dining Profile
            </h1>
            <p className="text-sm text-[#6B4E42] mt-1.5 leading-relaxed">
              Join our dining house for bespoke table preferences, express ordering, and curated perks.
            </p>
          </div>

          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <LuxuryInputField
              id="reg-name"
              label="Full Name"
              type="text"
              required
              minLength={2}
              value={regName}
              onChange={setRegName}
              placeholder="Aarav Sharma"
              autoComplete="name"
              icon={UserRound}
              validationState={regName.trim().length >= 2 ? 'valid' : 'idle'}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <LuxuryInputField
                id="reg-email"
                label="Email Address"
                type="email"
                required
                value={regEmail}
                onChange={setRegEmail}
                placeholder="you@domain.com"
                autoComplete="email"
                icon={Mail}
                validationState={
                  regEmail.trim().length === 0
                    ? 'idle'
                    : regEmailValid
                    ? 'valid'
                    : 'error'
                }
                errorText={
                  regEmail.trim().length > 4 && !regEmailValid
                    ? 'Enter a valid email'
                    : undefined
                }
              />

              <LuxuryInputField
                id="reg-phone"
                label="Mobile Number"
                type="tel"
                required
                minLength={8}
                value={regPhone}
                onChange={setRegPhone}
                placeholder="+91 98765 43210"
                autoComplete="tel"
                icon={Phone}
                validationState={
                  regPhone.trim().length === 0
                    ? 'idle'
                    : regPhoneValid
                    ? 'valid'
                    : 'idle'
                }
              />
            </div>

            <div className="space-y-3">
              <LuxuryInputField
                id="reg-password"
                label="Password"
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={setRegPassword}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showRegPwd}
                onTogglePasswordVisibility={() => setShowRegPwd((v) => !v)}
              />

              <LuxuryPasswordStrength password={regPassword} />

              <LuxuryInputField
                id="reg-confirm-password"
                label="Confirm Password"
                type="password"
                required
                minLength={8}
                value={regConfirmPassword}
                onChange={setRegConfirmPassword}
                placeholder="Re-enter your password"
                autoComplete="new-password"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showRegConfirmPwd}
                onTogglePasswordVisibility={() => setShowRegConfirmPwd((v) => !v)}
                validationState={
                  regPwdMismatch ? 'error' : regPwdMatch ? 'valid' : 'idle'
                }
                errorText={regPwdMismatch ? 'Passwords do not match' : undefined}
              />
            </div>

            <div className="pt-1">
              <LuxuryCheckbox
                id="reg-terms"
                checked={acceptTerms}
                onChange={setAcceptTerms}
              >
                I agree to the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/legal/customer-terms')}
                  className="font-medium text-[#111111] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#C6A15B] cursor-pointer"
                >
                  Terms
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/legal/privacy')}
                  className="font-medium text-[#111111] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#C6A15B] cursor-pointer"
                >
                  Privacy Policy
                </button>
                .
              </LuxuryCheckbox>
            </div>

            <div className="pt-1">
              <LuxuryPrimaryButton
                busy={busy}
                busyLabel="Creating Account..."
                label="Create Account"
                icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
              />
            </div>
          </form>

          <LuxuryAuthDivider label="or sign up with" />

          <ClerkGoogleButton
            clerkPublishableKey={ownerStatus.clerkPublishableKey}
            label="Continue with Google"
            isSignUp
            variant="luxury"
            redirectPath="/register"
            onSignedIn={(u, msg) => handleSignedInRedirect(u, msg)}
            onError={setError}
          />

          <div className="pt-4 border-t border-[#E7E0D3] text-center text-xs text-[#8A867D]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchRoute('login', '/login')}
              className="font-semibold text-[#111111] underline decoration-[#C6A15B] underline-offset-4 hover:text-[#C6A15B] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      )}

      {/* VIEW 3: FORGOT PASSWORD */}
      {activeView === 'forgot-password' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6A15B]">
              <KeyRound strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>Password Recovery</span>
            </div>
            <h1 className="font-luxury text-3xl sm:text-[34px] font-semibold text-[#111111] mt-2 [text-wrap:balance]">
              A Fresh Start
            </h1>
            <p className="text-sm text-[#8A867D] mt-1.5 leading-relaxed">
              Enter your registered email to receive a secure password reset link.
            </p>
          </div>

          {!resetSent ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <LuxuryInputField
                id="forgot-email"
                label="Email Address"
                type="email"
                required
                value={forgotEmail}
                onChange={setForgotEmail}
                placeholder="you@domain.com"
                autoComplete="email"
                icon={Mail}
                validationState={
                  forgotEmail.trim().length > 0 && EMAIL_REGEX.test(forgotEmail.trim())
                    ? 'valid'
                    : 'idle'
                }
              />

              <LuxuryPrimaryButton
                busy={busy}
                busyLabel="Sending Link..."
                label="Send Reset Link"
                icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
              />
            </form>
          ) : (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4 pt-2 border-t border-[#E7E0D3]">
              {sandboxResetHint && (
                <div className="rounded-xl border border-[#E7E0D3] bg-[#F8F5EF] px-3.5 py-2.5 text-xs text-[#242424]">
                  Recovery Code:{' '}
                  <span className="font-mono font-semibold text-[#111111] select-all">
                    {sandboxResetHint}
                  </span>
                </div>
              )}

              <LuxuryInputField
                id="reset-token"
                label="Reset Token"
                type="text"
                required
                mono
                value={resetTokenInput}
                onChange={setResetTokenInput}
                placeholder="Paste your recovery token"
                icon={KeyRound}
              />

              <LuxuryInputField
                id="reset-new-pwd"
                label="New Password"
                type="password"
                required
                minLength={8}
                value={resetNewPwd}
                onChange={setResetNewPwd}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showResetPwd}
                onTogglePasswordVisibility={() => setShowResetPwd((v) => !v)}
              />

              <LuxuryPasswordStrength password={resetNewPwd} />

              <LuxuryInputField
                id="reset-confirm-pwd"
                label="Confirm New Password"
                type="password"
                required
                minLength={8}
                value={resetConfirmPwd}
                onChange={setResetConfirmPwd}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                icon={LockKeyhole}
                validationState={
                  resetConfirmPwd.length > 0
                    ? resetConfirmPwd === resetNewPwd
                      ? 'valid'
                      : 'error'
                    : 'idle'
                }
                errorText={
                  resetConfirmPwd.length > 0 && resetConfirmPwd !== resetNewPwd
                    ? 'Passwords do not match'
                    : undefined
                }
              />

              <LuxuryPrimaryButton
                busy={busy}
                busyLabel="Updating Password..."
                label="Confirm Password Reset"
                icon={<CircleCheck strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
              />
            </form>
          )}

          <div className="pt-4 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={() => switchRoute('login', '/login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A867D] hover:text-[#111111] transition-colors cursor-pointer"
            >
              <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5 text-[#C6A15B]" />
              <span>Back to Sign In</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 4: EMAIL VERIFICATION */}
      {activeView === 'verify-email' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6A15B]">
              <BadgeCheck strokeWidth={1.75} className="w-4 h-4" />
              <span>Email Verification</span>
            </div>
            <h1 className="font-luxury text-3xl sm:text-[34px] font-semibold text-[#111111] mt-2 [text-wrap:balance]">
              One Last Step
            </h1>
            <p className="text-sm text-[#8A867D] mt-1.5 leading-relaxed">
              Verify your email to complete your ÉLÉGANCE account setup.
            </p>
          </div>

          <div className="pt-4 border-t border-[#E7E0D3] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs text-[#8A867D]">Registered Email</p>
                <p className="text-sm font-semibold text-[#111111] truncate">
                  {user?.email || verifyEmailHint || 'No email selected'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-medium shrink-0 pt-0.5">
                {user?.emailVerified ? (
                  <>
                    <CircleCheck strokeWidth={1.75} className="w-4 h-4 text-[#74785A]" />
                    <span className="text-[#5F6644]">Verified</span>
                  </>
                ) : (
                  <>
                    <BadgeCheck strokeWidth={1.75} className="w-4 h-4 text-[#C6A15B]" />
                    <span className="text-[#9C7632]">Awaiting Verification</span>
                  </>
                )}
              </div>
            </div>

            {!user?.emailVerified && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setEditingVerifyEmail((v) => !v)}
                  className="text-[#8A867D] hover:text-[#111111] underline decoration-[#E7E0D3] underline-offset-4 cursor-pointer"
                >
                  {editingVerifyEmail ? 'Cancel email change' : 'Change email address'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerification}
                  className="font-medium text-[#C6A15B] hover:text-[#111111] transition-colors cursor-pointer"
                >
                  Resend verification
                </button>
              </div>
            )}

            {editingVerifyEmail && !user?.emailVerified && (
              <div className="space-y-2.5 pt-2 border-t border-[#E7E0D3]">
                <LuxuryInputField
                  id="verify-change-email"
                  label="Send Verification to Email"
                  type="email"
                  value={verifyEmailHint}
                  onChange={setVerifyEmailHint}
                  placeholder="correct.email@domain.com"
                  icon={Mail}
                />
                <button
                  type="button"
                  disabled={busy || !EMAIL_REGEX.test(verifyEmailHint.trim())}
                  onClick={handleResendVerification}
                  className="w-full h-10 rounded-xl border border-[#C6A15B] text-xs font-medium text-[#111111] hover:bg-[#F8F5EF] disabled:opacity-50 cursor-pointer"
                >
                  Send Code to Updated Email
                </button>
              </div>
            )}

            {(registeredVerifyToken || sandboxVerifyHint) && !user?.emailVerified && (
              <div className="rounded-xl border border-[#E7E0D3] bg-[#F8F5EF] px-3.5 py-2.5 text-xs text-[#242424]">
                Verification Code:{' '}
                <span className="font-mono font-semibold text-[#111111] select-all">
                  {registeredVerifyToken || sandboxVerifyHint}
                </span>
              </div>
            )}

            {!user?.emailVerified && (
              <form onSubmit={handleVerifyEmailSubmit} className="space-y-3.5 pt-2">
                <LuxuryInputField
                  id="verify-token-input"
                  label="Verification Code"
                  type="text"
                  required
                  mono
                  value={verifyTokenInput}
                  onChange={setVerifyTokenInput}
                  placeholder="evf_..."
                  icon={BadgeCheck}
                />

                <LuxuryPrimaryButton
                  busy={busy}
                  busyLabel="Verifying Email..."
                  label="Verify Email Address"
                  icon={<CircleCheck strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
                />
              </form>
            )}

            {user?.emailVerified && (
              <div className="rounded-xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-4 flex items-start gap-3">
                <CircleCheck strokeWidth={1.75} className="w-5 h-5 text-[#C6A15B] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#111111]">Email Confirmed</p>
                  <p className="text-xs text-[#8A867D] leading-relaxed">
                    Your account is protected and ready for reservations and dining orders.
                  </p>
                </div>
              </div>
            )}

            {user && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E7E0D3]">
                <button
                  type="button"
                  onClick={() => switchRoute('profile-setup', '/profile-setup')}
                  className="h-11 rounded-xl border border-[#E7E0D3] px-4 text-xs font-medium text-[#111111] hover:border-[#C6A15B] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Complete Profile
                </button>
                <button
                  type="button"
                  onClick={() => handleSignedInRedirect(user)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-4 text-xs font-medium text-[#F8F5EF] hover:bg-[#171713] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Continue to Account</span>
                  <ArrowRight strokeWidth={1.75} className="w-3.5 h-3.5 text-[#D9BD80]" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 5: COMPLETE PROFILE */}
      {activeView === 'profile-setup' && (() => {
        const nextDest = getSafeNextPath();
        const initials = (profName || user?.full_name || 'Guest')
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('');
        const avatarChoices = [
          ...(customAvatarUrl
            ? [
                {
                  label: customAvatarUrl.startsWith('data:') ? 'Your Photo' : 'Custom / Google',
                  url: customAvatarUrl,
                },
              ]
            : []),
          ...AVATAR_PRESETS,
        ];
        const cleanPhoneDigits = profPhone.trim().replace(/\D/g, '');
        const phoneState: 'idle' | 'valid' | 'error' =
          profPhone.trim().length === 0
            ? 'idle'
            : cleanPhoneDigits.length >= 8
              ? 'valid'
              : 'error';
        const ctaText = nextDest
          ? `Save Profile & Continue`
          : `Save Profile & Enter Dining`;

        return (
          <div className="space-y-5">
            <div className="border-b border-[#2B1710]/10 pb-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                Personal Hospitality · Member Pass
              </p>
              <h1 className="font-luxury text-3xl sm:text-[34px] font-semibold text-[#2B1710] mt-1.5 leading-[1.12] [text-wrap:balance]">
                Make It Personal
              </h1>
              <p className="text-sm text-[#6B4E42] mt-1.5 leading-relaxed">
                Curate your guest pass, preferred cuisine, and doorstep address for seamless dining.
              </p>
            </div>

            {!user ? (
              <div className="pt-2 space-y-4">
                <p className="text-sm text-[#6B4E42] leading-relaxed">
                  Sign in or create an account to personalize your profile image, preferred cuisine, and delivery address.
                </p>
                <LuxuryPrimaryButton
                  type="button"
                  onClick={() => switchRoute('login', '/login')}
                  label="Sign In to Continue"
                  icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#E6B15C]" />}
                />
              </div>
            ) : (
              <form onSubmit={handleProfileSetupSubmit} className="space-y-5">
                {/* Live ÉLÉGANCE Member Pass Preview */}
                <div className="relative overflow-hidden rounded-2xl border border-[#E6B15C]/40 bg-gradient-to-br from-[#2B1710] via-[#22120C] to-[#160B07] p-4 sm:p-5 text-[#F6EFE4] shadow-[0_14px_34px_rgba(43,23,16,0.22)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#E6B15C]/15 blur-2xl"
                  />
                  <div className="relative flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => avatarFileInputRef.current?.click()}
                      title="Upload your own photo"
                      className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-[#E6B15C]/70 bg-[#120A07] shadow-md cursor-pointer"
                    >
                      {profAvatar ? (
                        <SafeBrandImage
                          src={profAvatar}
                          alt={profName || 'Guest avatar'}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-luxury text-lg font-semibold text-[#E6B15C]">
                          {initials || 'G'}
                        </div>
                      )}
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/65 py-0.5 text-[9px] font-semibold text-[#E6B15C] opacity-90 group-hover:opacity-100">
                        <Camera className="mr-1 h-2.5 w-2.5" />
                        Edit
                      </span>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-luxury text-lg font-semibold text-[#F6EFE4]">
                          {profName.trim() || user.full_name || 'Honored Guest'}
                        </p>
                        {user.emailVerified && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                            <BadgeCheck className="h-3 w-3" />
                            <span>Verified</span>
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#F6EFE4]/70">
                        {user.email || 'Member Account'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-medium text-[#E6B15C]">
                        <span className="rounded-md border border-[#E6B15C]/30 bg-[#E6B15C]/10 px-2 py-0.5">
                          Palate: {profCuisine}
                        </span>
                        {profPhone.trim() && (
                          <span className="rounded-md border border-[#F6EFE4]/15 bg-[#F6EFE4]/8 px-2 py-0.5 text-[#F6EFE4]/85">
                            {profPhone.trim()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Portrait Selector + Upload Your Own Photo */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#2B1710]">
                      Profile Photo
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileSelected}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => avatarFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#B4532A]/45 bg-white px-3 py-1 text-[11px] font-semibold text-[#B4532A] hover:bg-[#B4532A] hover:text-[#F6EFE4] transition-colors cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        <span>{uploadingPhoto ? 'Uploading...' : 'Upload Own Photo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPhotoUrlInput((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-2.5 py-1 text-[11px] font-medium text-[#6B4E42] hover:border-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>Paste URL</span>
                      </button>
                    </div>
                  </div>

                  {showPhotoUrlInput && (
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={photoUrlDraft}
                        onChange={(e) => setPhotoUrlDraft(e.target.value)}
                        placeholder="https://example.com/my-photo.jpg"
                        className="flex-1 h-9 rounded-xl border border-[#2B1710]/15 bg-white px-3 text-xs text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={applyCustomPhotoUrl}
                        className="rounded-xl bg-[#2B1710] px-3.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] cursor-pointer"
                      >
                        Use Photo
                      </button>
                    </div>
                  )}

                  <div className={`grid gap-2.5 ${avatarChoices.length >= 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
                    {avatarChoices.map((preset) => {
                      const selected = profAvatar === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setProfAvatar(preset.url)}
                          className={`group flex flex-col items-center gap-1.5 rounded-2xl border p-1.5 text-center transition-all duration-150 cursor-pointer ${
                            selected
                              ? 'border-[#B4532A] bg-white shadow-sm ring-2 ring-[#B4532A]/20'
                              : 'border-[#2B1710]/12 bg-[#F6EFE4]/60 hover:border-[#B4532A]/50 hover:bg-white'
                          }`}
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#2B1710]">
                            <SafeBrandImage
                              src={preset.url}
                              alt={preset.label}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            {selected && (
                              <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#2B1710] text-[#E6B15C] shadow">
                                <Check strokeWidth={2.4} className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <span
                            className={`line-clamp-1 text-[10px] font-semibold ${
                              selected ? 'text-[#B4532A]' : 'text-[#6B4E42]'
                            }`}
                          >
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Guest Identity & Contact */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <LuxuryInputField
                    id="prof-name"
                    label="Full Name"
                    type="text"
                    required
                    minLength={2}
                    value={profName}
                    onChange={setProfName}
                    placeholder="Your full name"
                    icon={UserRound}
                    validationState={profName.trim().length >= 2 ? 'valid' : 'idle'}
                  />

                  <LuxuryInputField
                    id="prof-phone"
                    label="Mobile Number"
                    type="tel"
                    value={profPhone}
                    onChange={setProfPhone}
                    placeholder="+91 98765 43210"
                    icon={Phone}
                    validationState={phoneState}
                    errorText={phoneState === 'error' ? 'Enter at least 8 digits' : undefined}
                    helperText="For table SMS & live delivery rider updates"
                  />
                </div>

                {/* Preferred Cuisine Cards */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#2B1710]">
                      Preferred Cuisine
                    </label>
                    <span className="text-[11px] text-[#6B4E42]">Personalizes menu highlights</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CUISINE_CARDS.map((c) => {
                      const active = profCuisine === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setProfCuisine(c.name)}
                          className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all duration-150 cursor-pointer ${
                            active
                              ? 'border-[#2B1710] bg-[#2B1710] text-[#F6EFE4] shadow-sm'
                              : 'border-[#2B1710]/12 bg-[#F6EFE4]/55 text-[#2B1710] hover:border-[#B4532A]/50 hover:bg-white'
                          }`}
                        >
                          <span className="flex w-full items-center justify-between text-xs font-semibold">
                            <span>{c.name}</span>
                            {active && <Check className="h-3.5 w-3.5 text-[#E6B15C]" />}
                          </span>
                          <span
                            className={`text-[10px] ${
                              active ? 'text-[#E6B15C]/90' : 'text-[#6B4E42]'
                            }`}
                          >
                            {c.note}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Default Delivery Address + Quick Mathura Area Chips */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="prof-address"
                      className="text-xs font-semibold text-[#2B1710]"
                    >
                      Default Delivery Address
                    </label>
                    <span className="text-[11px] text-[#6B4E42]">Auto-fills at checkout</span>
                  </div>
                  <div className="relative group">
                    <MapPin
                      strokeWidth={1.75}
                      className="w-4 h-4 text-[#6B4E42]/80 group-focus-within:text-[#B4532A] transition-colors absolute left-3.5 top-3.5"
                    />
                    <textarea
                      id="prof-address"
                      rows={2}
                      value={profAddress}
                      onChange={(e) => setProfAddress(e.target.value)}
                      placeholder="Apartment / Wing, Street, Landmark & PIN Code"
                      className="w-full rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/55 pl-10 pr-3.5 py-2.5 text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 hover:border-[#B4532A]/45 focus:border-[#B4532A] focus:bg-white focus:ring-2 focus:ring-[#B4532A]/14 focus:outline-none transition-all duration-150"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium text-[#6B4E42]">Quick fill:</span>
                    {QUICK_DELIVERY_AREAS.map((area) => (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setProfAddress(area)}
                        className="rounded-full border border-[#2B1710]/12 bg-white/80 px-2.5 py-1 text-[10px] font-medium text-[#44261B] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
                      >
                        {area.split(',')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-1">
                  <LuxuryPrimaryButton
                    busy={busy}
                    busyLabel="Saving Your Dining Profile..."
                    label={ctaText}
                    icon={<UtensilsCrossed strokeWidth={1.75} className="w-4 h-4 text-[#E6B15C]" />}
                  />
                </div>
              </form>
            )}
          </div>
        );
      })()}

      {/* VIEW 6: STAFF INVITATION ACTIVATION */}
      {activeView === 'invite' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6A15B]">
              <KeyRound strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>Team Activation</span>
            </div>
            <h1 className="font-luxury text-3xl sm:text-[34px] font-semibold text-[#111111] mt-2 [text-wrap:balance]">
              Accept Your Invitation
            </h1>
            <p className="text-sm text-[#8A867D] mt-1.5 leading-relaxed">
              Activate your Owner-issued staff invitation to access your assigned workspace.
            </p>
          </div>

          <form onSubmit={handleAcceptInvite} className="space-y-4">
            <LuxuryInputField
              id="invite-token"
              label="Invitation Code"
              type="text"
              required
              mono
              value={inviteToken}
              onChange={setInviteToken}
              placeholder="inv_..."
              icon={KeyRound}
            />

            <LuxuryInputField
              id="invite-phone"
              label="Mobile Number (Optional)"
              type="tel"
              value={invitePhone}
              onChange={setInvitePhone}
              placeholder="+91 98765 43210"
              icon={Phone}
            />

            <LuxuryInputField
              id="invite-password"
              label="Create Workspace Password"
              type="password"
              required
              minLength={8}
              value={invitePassword}
              onChange={setInvitePassword}
              placeholder="Minimum 8 characters"
              icon={LockKeyhole}
              showPasswordToggle
              isPasswordVisible={showInvitePwd}
              onTogglePasswordVisibility={() => setShowInvitePwd((v) => !v)}
            />

            <LuxuryPasswordStrength password={invitePassword} />

            <LuxuryPrimaryButton
              busy={busy}
              busyLabel="Activating Workspace..."
              label="Activate & Enter Workspace"
              icon={<ArrowRight strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
            />
          </form>

          <div className="pt-4 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={() => switchRoute('login', '/login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A867D] hover:text-[#111111] cursor-pointer"
            >
              <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5 text-[#C6A15B]" />
              <span>Back to Sign In</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 7: FIRST-RUN OWNER INITIALIZATION */}
      {activeView === 'owner-setup' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6A15B]">
              <Crown strokeWidth={1.75} className="w-3.5 h-3.5" />
              <span>First-Run Setup</span>
            </div>
            <h1 className="font-luxury text-3xl sm:text-[34px] font-semibold text-[#111111] mt-2 [text-wrap:balance]">
              Initialize Owner Account
            </h1>
            <p className="text-sm text-[#8A867D] mt-1.5 leading-relaxed">
              Establish the primary Restaurant Owner credentials. This setup locks once completed.
            </p>
          </div>

          {ownerStatus.ownerProvisioned ? (
            <div className="pt-4 border-t border-[#E7E0D3] space-y-3 text-sm text-[#242424]">
              <p>An Owner account is already active for ÉLÉGANCE.</p>
              <button
                type="button"
                onClick={() => switchRoute('login', '/login')}
                className="font-semibold text-[#111111] underline decoration-[#C6A15B] underline-offset-4 cursor-pointer"
              >
                Sign in with Owner credentials
              </button>
            </div>
          ) : (
            <form onSubmit={handleOwnerClaimSubmit} className="space-y-4">
              <LuxuryInputField
                id="owner-name"
                label="Full Name"
                type="text"
                required
                minLength={2}
                value={ownerName}
                onChange={setOwnerName}
                placeholder="Vikramaditya Mehta"
                icon={UserRound}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <LuxuryInputField
                  id="owner-email"
                  label="Owner Email"
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={setOwnerEmail}
                  placeholder="owner@elegance.dining"
                  icon={Mail}
                />

                <LuxuryInputField
                  id="owner-phone"
                  label="Mobile Number"
                  type="tel"
                  value={ownerPhone}
                  onChange={setOwnerPhone}
                  placeholder="+91 96935 33817"
                  icon={Phone}
                />
              </div>

              <LuxuryInputField
                id="owner-password"
                label="Master Password"
                type="password"
                required
                minLength={8}
                value={ownerPassword}
                onChange={setOwnerPassword}
                placeholder="Minimum 8 characters"
                icon={LockKeyhole}
                showPasswordToggle
                isPasswordVisible={showOwnerPwd}
                onTogglePasswordVisibility={() => setShowOwnerPwd((v) => !v)}
              />

              <LuxuryPasswordStrength password={ownerPassword} />

              <LuxuryPrimaryButton
                busy={busy}
                busyLabel="Provisioning Owner..."
                label="Provision Owner Workspace"
                icon={<Crown strokeWidth={1.75} className="w-4 h-4 text-[#D9BD80]" />}
              />
            </form>
          )}

          <div className="pt-4 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={() => switchRoute('login', '/login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A867D] hover:text-[#111111] cursor-pointer"
            >
              <ArrowLeft strokeWidth={1.75} className="w-3.5 h-3.5 text-[#C6A15B]" />
              <span>Back to Sign In</span>
            </button>
          </div>
        </div>
      )}
    </EleganceAuthLayout>
  );
}
