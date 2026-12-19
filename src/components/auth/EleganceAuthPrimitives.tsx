import { useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  Loader2,
  type LucideIcon,
} from 'lucide-react';

export interface LuxuryInputFieldProps {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'tel';
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
  icon: LucideIcon;
  rightAction?: ReactNode;
  showPasswordToggle?: boolean;
  isPasswordVisible?: boolean;
  onTogglePasswordVisibility?: () => void;
  validationState?: 'idle' | 'valid' | 'error';
  errorText?: string;
  helperText?: string;
  mono?: boolean;
  disabled?: boolean;
}

export function LuxuryInputField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required,
  minLength,
  maxLength,
  autoComplete,
  icon: Icon,
  rightAction,
  showPasswordToggle,
  isPasswordVisible,
  onTogglePasswordVisibility,
  validationState = 'idle',
  errorText,
  helperText,
  mono = false,
  disabled = false,
}: LuxuryInputFieldProps) {
  const [focused, setFocused] = useState(false);

  const effectiveType =
    showPasswordToggle && type === 'password'
      ? isPasswordVisible
        ? 'text'
        : 'password'
      : type;

  const hasError = validationState === 'error' || Boolean(errorText);
  const isValid = validationState === 'valid' && !hasError;

  const borderClasses = hasError
    ? 'border-[#9E2A2B]/60 focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/14'
    : isValid
    ? 'border-emerald-700/45 focus:border-[#B4532A] focus:ring-2 focus:ring-[#B4532A]/14'
    : 'border-[#2B1710]/15 hover:border-[#B4532A]/45 focus:border-[#B4532A] focus:ring-2 focus:ring-[#B4532A]/14';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-xs font-semibold tracking-[0.01em] text-[#2B1710]"
        >
          {label}
        </label>
        {rightAction}
      </div>

      <div className="relative group">
        <Icon
          strokeWidth={1.75}
          aria-hidden="true"
          className={`pointer-events-none w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150 ${
            hasError
              ? 'text-[#9E2A2B]'
              : focused
              ? 'text-[#B4532A]'
              : 'text-[#6B4E42]/80'
          }`}
        />

        <input
          id={id}
          type={effectiveType}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={hasError ? true : undefined}
          aria-describedby={
            errorText ? `${id}-error` : helperText ? `${id}-hint` : undefined
          }
          className={`w-full h-12 rounded-xl border bg-[#F6EFE4]/55 pl-10 ${
            showPasswordToggle || isValid || hasError ? 'pr-11' : 'pr-4'
          } text-sm text-[#2B1710] placeholder:text-[#6B4E42]/55 transition-all duration-150 focus:bg-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
            mono ? 'font-mono text-xs tracking-wide' : ''
          } ${borderClasses}`}
        />

        {showPasswordToggle && onTogglePasswordVisibility ? (
          <button
            type="button"
            onClick={onTogglePasswordVisibility}
            aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B4E42] hover:text-[#2B1710] hover:bg-[#EFE5D5] transition-colors duration-150 cursor-pointer"
          >
            {isPasswordVisible ? (
              <EyeOff strokeWidth={1.75} className="w-4 h-4" />
            ) : (
              <Eye strokeWidth={1.75} className="w-4 h-4" />
            )}
          </button>
        ) : hasError ? (
          <CircleAlert
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none w-4 h-4 text-[#9E2A2B] absolute right-3.5 top-1/2 -translate-y-1/2"
          />
        ) : isValid ? (
          <CircleCheck
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none w-4 h-4 text-[#B4532A] absolute right-3.5 top-1/2 -translate-y-1/2"
          />
        ) : null}
      </div>

      {errorText ? (
        <p
          id={`${id}-error`}
          className="flex items-center gap-1.5 text-[11px] font-medium text-[#9E2A2B]"
        >
          <CircleAlert strokeWidth={1.75} className="w-3.5 h-3.5 shrink-0" />
          <span>{errorText}</span>
        </p>
      ) : helperText ? (
        <p id={`${id}-hint`} className="text-[11px] text-[#6B4E42]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export function LuxuryCheckbox({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={id}
      className="flex items-start gap-3 text-xs leading-relaxed text-[#44261B] cursor-pointer select-none group"
    >
      <span
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 ${
          checked
            ? 'border-[#2B1710] bg-[#2B1710] text-[#E6B15C]'
            : 'border-[#2B1710]/30 bg-[#F6EFE4]/70 text-transparent group-hover:border-[#B4532A]'
        }`}
      >
        <Check strokeWidth={2.4} className="w-3 h-3" />
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      <span className="pt-0.5">{children}</span>
    </label>
  );
}

export function LuxuryPasswordStrength({ password }: { password: string }) {
  if (!password) return null;

  const hasLength = password.length >= 8;
  const hasCase = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const score = [hasLength, hasCase, hasNumber, hasSpecial].filter(Boolean).length;

  const meta =
    score <= 1
      ? { label: 'Needs more depth', color: 'text-[#9E2A2B]', bar: 'bg-[#9E2A2B]' }
      : score === 2
      ? { label: 'Fair strength', color: 'text-[#B4532A]', bar: 'bg-[#E6B15C]' }
      : score === 3
      ? { label: 'Strong password', color: 'text-emerald-800', bar: 'bg-emerald-700' }
      : { label: 'Exceptional security', color: 'text-[#2B1710]', bar: 'bg-[#2B1710]' };

  return (
    <div className="space-y-2 pt-0.5">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1 rounded-full transition-colors duration-200 ${
              score >= step ? meta.bar : 'bg-[#2B1710]/12'
            }`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
        <span className="text-[#6B4E42]">
          {!hasLength
            ? 'Minimum 8 characters'
            : !hasNumber
            ? 'Add a number'
            : !hasSpecial
            ? 'Add a symbol for best security'
            : 'Ready'}
        </span>
      </div>
    </div>
  );
}

export function LuxuryAuthAlert({
  type,
  message,
}: {
  type: 'error' | 'success';
  message: string;
}) {
  if (!message) return null;

  if (type === 'error') {
    return (
      <div
        role="alert"
        className="mb-5 rounded-xl border border-[#9E2A2B]/30 bg-[#9E2A2B]/8 px-4 py-3 text-xs font-medium text-[#7D1D1E] flex items-start gap-2.5"
      >
        <CircleAlert strokeWidth={1.75} className="w-4 h-4 text-[#9E2A2B] shrink-0 mt-0.5" />
        <span className="leading-relaxed">{message}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="mb-5 rounded-xl border border-[#B4532A]/35 bg-[#EFE5D5] px-4 py-3 text-xs font-medium text-[#2B1710] flex items-start gap-2.5"
    >
      <CircleCheck strokeWidth={1.75} className="w-4 h-4 text-[#B4532A] shrink-0 mt-0.5" />
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}

export function LuxuryPrimaryButton({
  type = 'submit',
  busy = false,
  disabled = false,
  busyLabel,
  label,
  icon,
  onClick,
}: {
  type?: 'submit' | 'button';
  busy?: boolean;
  disabled?: boolean;
  busyLabel?: string;
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className="inline-flex w-full h-12 items-center justify-center gap-2.5 rounded-xl bg-[#2B1710] px-6 text-sm font-semibold tracking-[0.01em] text-[#F6EFE4] shadow-[0_14px_30px_-10px_rgba(43,23,16,0.45)] transition-all duration-150 hover:bg-[#B4532A] active:scale-[0.995] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
    >
      {busy ? (
        <>
          <Loader2 strokeWidth={1.75} className="w-4 h-4 text-[#E6B15C] animate-spin shrink-0" />
          <span>{busyLabel || 'Please wait...'}</span>
        </>
      ) : (
        <>
          <span>{label}</span>
          {icon}
        </>
      )}
    </button>
  );
}

export function LuxuryAuthDivider({ label = 'or' }: { label?: string }) {
  return (
    <div className="relative flex items-center py-1">
      <div className="flex-grow border-t border-[#2B1710]/12" />
      <span className="mx-3.5 shrink text-[11px] uppercase tracking-[0.2em] text-[#6B4E42] font-medium">
        {label}
      </span>
      <div className="flex-grow border-t border-[#2B1710]/12" />
    </div>
  );
}

export function SafeBrandImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        aria-label={alt}
        className={`flex items-center justify-center bg-[#22110C] text-[#E6B15C] font-luxury ${
          className || ''
        }`}
      >
        É
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
