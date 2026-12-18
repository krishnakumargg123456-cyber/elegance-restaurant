import { useEffect, useState } from 'react';
import { AuthenticateWithRedirectCallback, ClerkProvider, useAuth, useSignIn } from '@clerk/clerk-react';
import { ArrowRight, Check } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types/sanju';

function GoogleLogoSvg() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.22 1.15-3.24 0-5.98-2.19-6.96-5.13H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.04 14.01c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.29H1.03A11.98 11.98 0 0 0 0 11.72c0 1.93.46 3.76 1.03 5.43l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.29l4.01 3.14c.98-2.94 3.72-5.13 6.96-5.13Z"
      />
    </svg>
  );
}

function ClerkOAuthInner({
  label,
  variant = 'cream',
  redirectPath = '/login',
  onSignedIn,
  onError,
}: {
  label: string;
  variant?: 'cream' | 'luxury';
  redirectPath?: string;
  onSignedIn: (user: UserProfile, msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { isLoaded: signInLoaded, signIn } = useSignIn();
  const { isSignedIn, getToken } = useAuth();
  const [busy, setBusy] = useState(false);

  const isCallback =
    typeof window !== 'undefined' && window.location.search.includes('clerk_callback=1');

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const clerkToken = await getToken();
        if (!clerkToken || cancelled) return;
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/clerk/exchange', {
          method: 'POST',
          body: { clerkToken },
        });
        if (cancelled) return;
        setAuthToken(res.token);
        onSignedIn(res.user, 'Signed in via Google.');
      } catch (err) {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : 'Unable to complete Clerk Google sign-in.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, getToken, onSignedIn, onError]);

  async function triggerGoogleOAuth() {
    if (!signInLoaded || !signIn) return;
    setBusy(true);
    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: `${redirectPath}?clerk_callback=1`,
        redirectUrlComplete: redirectPath,
      });
    } catch (err) {
      setBusy(false);
      onError(err instanceof Error ? err.message : 'Google OAuth redirect failed.');
    }
  }

  const buttonClass =
    variant === 'luxury'
      ? 'inline-flex w-full h-12 items-center justify-center gap-3 rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/70 px-5 text-sm font-semibold text-[#2B1710] transition-all duration-150 hover:border-[#B4532A] hover:bg-white disabled:opacity-60 cursor-pointer whitespace-nowrap'
      : 'inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-[#2B1710]/18 bg-white px-5 py-3 text-sm font-semibold text-[#2B1710] shadow-xs transition-colors hover:border-[#B4532A]/45 hover:bg-[#FDF8EF] disabled:opacity-60 cursor-pointer';

  return (
    <>
      {isCallback && (
        <div className="mb-3 rounded-xl border border-[#C6A15B]/30 bg-[#F8F5EF] px-3 py-2 text-xs text-[#242424]">
          Completing Google verification...
          <AuthenticateWithRedirectCallback
            signInFallbackRedirectUrl={redirectPath}
            signUpFallbackRedirectUrl={redirectPath}
          />
        </div>
      )}
      <button
        type="button"
        disabled={!signInLoaded || busy}
        onClick={triggerGoogleOAuth}
        className={buttonClass}
      >
        <GoogleLogoSvg />
        <span>{busy ? 'Connecting to Google...' : label}</span>
      </button>
    </>
  );
}

export function ClerkGoogleButton({
  clerkPublishableKey,
  label = 'Continue with Google',
  isSignUp = false,
  variant = 'cream',
  redirectPath = '/login',
  onSignedIn,
  onError,
}: {
  clerkPublishableKey?: string;
  label?: string;
  isSignUp?: boolean;
  variant?: 'cream' | 'luxury';
  redirectPath?: string;
  onSignedIn: (user: UserProfile, msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [googleName, setGoogleName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [busy, setBusy] = useState(false);

  const resolvedKey =
    clerkPublishableKey ||
    (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
    '';

  if (resolvedKey && (resolvedKey.startsWith('pk_test_') || resolvedKey.startsWith('pk_live_'))) {
    return (
      <ClerkProvider publishableKey={resolvedKey} afterSignOutUrl={redirectPath}>
        <ClerkOAuthInner
          label={label}
          variant={variant}
          redirectPath={redirectPath}
          onSignedIn={onSignedIn}
          onError={onError}
        />
      </ClerkProvider>
    );
  }

  async function handleFallbackGoogleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        body: {
          email: googleEmail.trim(),
          fullName: googleName.trim(),
          consentAccepted,
        },
      });
      setAuthToken(res.token);
      onSignedIn(
        res.user,
        isSignUp ? 'Google account connected to ÉLÉGANCE.' : 'Signed in with Google.'
      );
      setFallbackOpen(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to connect Google account.');
    } finally {
      setBusy(false);
    }
  }

  const buttonClass =
    variant === 'luxury'
      ? 'inline-flex w-full h-12 items-center justify-center gap-3 rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/70 px-5 text-sm font-semibold text-[#2B1710] transition-all duration-150 hover:border-[#B4532A] hover:bg-white cursor-pointer whitespace-nowrap'
      : 'inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-[#2B1710]/18 bg-white px-5 py-3 text-sm font-semibold text-[#2B1710] shadow-xs transition-colors hover:border-[#B4532A]/45 hover:bg-[#FDF8EF] cursor-pointer';

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => {
          onError('');
          setFallbackOpen((v) => !v);
        }}
        className={buttonClass}
      >
        <GoogleLogoSvg />
        <span>{label}</span>
      </button>

      {fallbackOpen && (
        <form
          onSubmit={handleFallbackGoogleSubmit}
          className={
            variant === 'luxury'
              ? 'rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4] p-4 space-y-3 text-[#2B1710]'
              : 'rounded-2xl border border-[#2B1710]/12 bg-[#F6EFE4] p-4 space-y-3'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#2B1710]">
              Google Account Details
            </span>
            <button
              type="button"
              onClick={() => setFallbackOpen(false)}
              className="text-[11px] font-medium text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              minLength={2}
              value={googleName}
              onChange={(e) => setGoogleName(e.target.value)}
              placeholder="Your Full Name"
              className="w-full rounded-xl border border-[#2B1710]/15 bg-white px-3.5 py-2.5 text-xs text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
            />
            <input
              type="email"
              required
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="w-full rounded-xl border border-[#2B1710]/15 bg-white px-3.5 py-2.5 text-xs text-[#2B1710] placeholder:text-[#6B4E42]/60 focus:border-[#B4532A] focus:outline-none"
            />
          </div>
          <label className="flex items-start gap-2 text-[11px] text-[#44261B] cursor-pointer">
            <span
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                consentAccepted
                  ? 'border-[#2B1710] bg-[#2B1710] text-[#E6B15C]'
                  : 'border-[#2B1710]/30 bg-white text-transparent'
              }`}
            >
              <Check className="h-3 w-3" />
            </span>
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="sr-only"
              required
            />
            <span>
              I agree to {variant === 'luxury' ? 'ÉLÉGANCE' : 'SANJU'} Terms &amp; Privacy Notice for account access.
            </span>
          </label>
          <button
            type="submit"
            disabled={busy || !consentAccepted}
            className={
              variant === 'luxury'
                ? 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B1710] px-4 py-2.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:bg-[#B4532A] disabled:opacity-55 cursor-pointer'
                : 'inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2B1710] px-4 py-2.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:bg-[#44261B] disabled:opacity-55 cursor-pointer'
            }
          >
            <span>{busy ? 'Connecting...' : 'Continue with Google Account'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
