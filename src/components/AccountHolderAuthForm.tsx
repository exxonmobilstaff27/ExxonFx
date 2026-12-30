import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  db,
  resetPasswordWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { FIELD_LIMITS } from '../types/broker';
import { GoogleSignInMark } from './GmailConfirmModal';

export type AuthFormMode = 'login' | 'signup' | 'reset';

interface AccountHolderAuthFormProps {
  defaultMode?: AuthFormMode;
  compact?: boolean;
  onSuccess?: () => void;
}

const COUNTRY_OPTIONS = [
  'United States',
  'United Kingdom',
  'Switzerland',
  'Nigeria',
  'Ghana',
  'South Africa',
  'Kenya',
  'Canada',
  'Germany',
  'France',
  'Spain',
  'Singapore',
  'United Arab Emirates',
  'Brazil',
  'Mexico',
  'Colombia',
  'Other',
];

const LAST_EMAIL_KEY = 'exxonfx_last_email';

export const AccountHolderAuthForm: React.FC<AccountHolderAuthFormProps> = ({
  defaultMode = 'login',
  compact = false,
  onSuccess,
}) => {
  const [mode, setMode] = useState<AuthFormMode>(defaultMode);

  // Core credentials (saved securely in Firebase Authentication)
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(LAST_EMAIL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(true);

  // Optional onboarding / KYC enquiry fields (can be skipped and added later in Settings)
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('United States');
  const [accountType, setAccountType] = useState<
    'Individual' | 'Corporate / Institutional' | 'Portfolio Manager'
  >('Individual');
  const [objective, setObjective] = useState('Spot Crypto Trading');
  const [fundingRange, setFundingRange] = useState('$1,000 – $10,000');
  const [idDocType, setIdDocType] = useState<
    'Add Later' | 'Passport' | 'National ID Card' | "Driver's License"
  >('Add Later');
  const [enquiryNote, setEnquiryNote] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const persistEmailPreference = (cleanEmail: string) => {
    try {
      if (rememberEmail) {
        window.localStorage.setItem(LAST_EMAIL_KEY, cleanEmail);
      } else {
        window.localStorage.removeItem(LAST_EMAIL_KEY);
      }
    } catch {
      // Storage unavailable
    }
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Use Sign in with Google or enable Email/Password.';
    }
    if (
      raw.includes('auth/invalid-credential') ||
      raw.includes('auth/wrong-password') ||
      raw.includes('auth/user-not-found')
    ) {
      return 'Invalid email or password. Double-check your credentials or reset your password.';
    }
    if (raw.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign In.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (raw.includes('auth/account-exists-with-different-credential')) {
      return 'This email is already registered with Google. Please click Sign in with Google.';
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completing.';
    }
    if (raw.includes('auth/unauthorized-domain')) {
      return 'This domain is not listed under Firebase Authorized domains.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    if (raw.includes('auth/user-disabled')) {
      return 'This account has been disabled. Contact ExxonFx 24/7 Support.';
    }
    if (raw.includes('auth/network-request-failed')) {
      return 'Network error reached while authenticating. Check your connection and try again.';
    }
    return raw;
  };

  const handleGoogleContinue = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Enter your email or Gmail address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await resetPasswordWithEmail(cleanEmail);
        setInfoMsg('Password reset link sent. Check your inbox and spam folder.');
      } catch (err) {
        setErrorMsg(formatAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (displayName.trim().length < 2) {
        setErrorMsg('Enter your full name to create your account.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters long.');
        return;
      }
      if (!acceptedTerms) {
        setErrorMsg('Please confirm acceptance of the Terms of Service and Risk Disclosure.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
        persistEmailPreference(cleanEmail);
        onSuccess?.();
      } else {
        const cleanName = displayName.trim().slice(0, FIELD_LIMITS.displayNameMax);
        const { user, verificationSent } = await signUpWithEmail(cleanEmail, password, cleanName);
        persistEmailPreference(cleanEmail);

        // Save optional onboarding enquiry only if client provided details
        const hasOptionalEnquiry =
          Boolean(phone.trim()) ||
          idDocType !== 'Add Later' ||
          Boolean(enquiryNote.trim()) ||
          showOptionalDetails;

        if (hasOptionalEnquiry) {
          const summaryBody = [
            `Full Name: ${cleanName}`,
            `Email: ${cleanEmail}`,
            `Phone: ${phone.trim() || 'Not provided yet (can add in Settings)'}`,
            `Country of Residence: ${country}`,
            `Account Type: ${accountType}`,
            `Primary Objective: ${objective}`,
            `Estimated Initial Funding: ${fundingRange}`,
            `ID Document Type: ${idDocType}`,
            enquiryNote.trim() ? `Client Note: ${enquiryNote.trim()}` : 'Client Note: None provided',
          ]
            .join('\n')
            .slice(0, 990);

          try {
            await addDoc(collection(db, 'supportTickets'), {
              userId: user.uid,
              userEmail: cleanEmail.slice(0, 200),
              subject: `Account Opening Enquiry — ${cleanName}`.slice(0, FIELD_LIMITS.ticketSubjectMax),
              category: 'Account & KYC',
              priority:
                fundingRange === '$250,000+' || accountType === 'Corporate / Institutional'
                  ? 'urgent'
                  : 'normal',
              status: 'open',
              lastMessage: summaryBody,
              assignedDesk: 'Client Onboarding Desk',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (ticketErr) {
            console.error('Enquiry record notice:', ticketErr);
          }
        }

        setInfoMsg(
          verificationSent
            ? 'Account created! Your email and password are saved securely in Firebase Authentication for future sign-ins. You can add Passport, Driver\'s License, or enquiry details anytime in Settings.'
            : 'Account created! Your email and password are saved securely for future sign-ins. You can add ID or enquiry details anytime in Settings.'
        );
        if (onSuccess && compact) {
          onSuccess();
        }
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switch */}
      {mode !== 'reset' && (
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mode === 'signup'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {/* Official Google Sign-In Button */}
      {mode !== 'reset' && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleContinue}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-lg bg-white text-slate-900 border border-slate-300 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-60 shadow-sm"
          >
            <GoogleSignInMark className="w-4 h-4" />
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="shrink mx-3 text-[11px] text-slate-400">
              {mode === 'signup'
                ? 'or create account with Gmail & password'
                : 'or sign in with your saved Gmail & password'}
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'signup' && (
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Full Name *
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jordan Ellis"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 ${mode === 'signup' && !compact ? 'sm:grid-cols-2 gap-3.5' : 'gap-3.5'}`}>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Gmail / Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Password *
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}
        </div>

        {mode !== 'reset' && (
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberEmail}
              onChange={(e) => setRememberEmail(e.target.checked)}
              className="rounded border-slate-400 text-amber-500 focus:ring-amber-500"
            />
            <span>Remember my email on this device (passwords are saved securely by Firebase Auth)</span>
          </label>
        )}

        {mode === 'signup' && (
          <>
            {/* Optional KYC / Enquiry Section — Can Be Added Later in Settings */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOptionalDetails((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
              >
                <span>
                  Optional: Add Passport / Driver&apos;s License &amp; Enquiry Details Now{' '}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    (or add later in Settings)
                  </span>
                </span>
                {showOptionalDetails ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showOptionalDetails && (
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                  <div className={`grid grid-cols-1 ${compact ? 'gap-3' : 'sm:grid-cols-2 gap-3.5'}`}>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Phone Number (optional)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          maxLength={32}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+1 212 555 0198"
                          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Country of Residence (optional)
                      </label>
                      <div className="relative">
                        <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                        >
                          {COUNTRY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 ${compact ? 'gap-3' : 'sm:grid-cols-2 gap-3.5'}`}>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Account Type (optional)
                      </label>
                      <select
                        value={accountType}
                        onChange={(e) =>
                          setAccountType(
                            e.target.value as 'Individual' | 'Corporate / Institutional' | 'Portfolio Manager'
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Individual">Individual Account</option>
                        <option value="Corporate / Institutional">Corporate / Institutional</option>
                        <option value="Portfolio Manager">Portfolio Manager</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        ID Document Type (optional)
                      </label>
                      <select
                        value={idDocType}
                        onChange={(e) =>
                          setIdDocType(
                            e.target.value as 'Add Later' | 'Passport' | 'National ID Card' | "Driver's License"
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Add Later">Add Later in Settings</option>
                        <option value="Passport">Passport</option>
                        <option value="Driver's License">Driver&apos;s License</option>
                        <option value="National ID Card">National ID Card</option>
                      </select>
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 ${compact ? 'gap-3' : 'sm:grid-cols-2 gap-3.5'}`}>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Primary Objective (optional)
                      </label>
                      <select
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Spot Crypto Trading">Spot Crypto Trading</option>
                        <option value="Automated Trading Bots">Automated Trading Bots</option>
                        <option value="Cold-Vault Custody">Cold-Vault Custody</option>
                        <option value="OTC / Block Execution">OTC / Block Execution</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Expected Funding Range (optional)
                      </label>
                      <select
                        value={fundingRange}
                        onChange={(e) => setFundingRange(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Under $1,000">Under $1,000</option>
                        <option value="$1,000 – $10,000">$1,000 – $10,000</option>
                        <option value="$10,000 – $50,000">$10,000 – $50,000</option>
                        <option value="$50,000 – $250,000">$50,000 – $250,000</option>
                        <option value="$250,000+">$250,000+</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Enquiry Notes (optional)
                    </label>
                    <textarea
                      rows={compact ? 2 : 3}
                      maxLength={400}
                      value={enquiryNote}
                      onChange={(e) => setEnquiryNote(e.target.value)}
                      placeholder="Optional onboarding notes or questions for our compliance desk..."
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-slate-400 text-amber-500 focus:ring-amber-500"
              />
              <span className="leading-relaxed">
                I accept the ExxonFx Terms of Service, Privacy Policy, Legal Guidelines, and Digital Asset Risk Disclosure.
              </span>
            </label>
          </>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
            {infoMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
        >
          {mode === 'reset' ? (
            <>
              <KeyRound className="w-4 h-4" />
              <span>{busy ? 'Sending reset link...' : 'Send Reset Link'}</span>
            </>
          ) : mode === 'signup' ? (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>{busy ? 'Creating Account...' : 'Create Account'}</span>
            </>
          ) : (
            <>
              <span>{busy ? 'Signing in...' : 'Sign In to Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className="w-full py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            Back to Sign In
          </button>
        )}
      </form>
    </div>
  );
};
