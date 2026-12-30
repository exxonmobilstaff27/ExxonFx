import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  Bell,
  CheckCircle2,
  FileBadge2,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import {
  buildFirestoreErrorInfo,
  db,
  OperationType,
  resetPasswordWithEmail,
  signOutUser,
} from '../lib/firebase';
import { useSupportSettings } from '../lib/supportSettings';
import { FIELD_LIMITS, type UserAccount } from '../types/broker';

interface CustomerSettingsPanelProps {
  user: User;
  profile: UserAccount | null;
  onNavigate: (view: 'wallet' | 'support') => void;
}

interface StoredCustomerSettings {
  phone: string;
  country: string;
  dob: string;
  address: string;
  idType: 'Not Provided' | 'Passport' | "Driver's License" | 'National ID Card';
  idNumber: string;
  idIssuingCountry: string;
  idExpiry: string;
  idFileName: string;
  emailTradeAlerts: boolean;
  emailTransferAlerts: boolean;
  emailSecurityAlerts: boolean;
  baseCurrency: 'USD' | 'EUR' | 'GBP';
  defaultOrderType: 'market' | 'limit';
}

const DEFAULT_SETTINGS: StoredCustomerSettings = {
  phone: '',
  country: 'United States',
  dob: '',
  address: '',
  idType: 'Not Provided',
  idNumber: '',
  idIssuingCountry: 'United States',
  idExpiry: '',
  idFileName: '',
  emailTradeAlerts: true,
  emailTransferAlerts: true,
  emailSecurityAlerts: true,
  baseCurrency: 'USD',
  defaultOrderType: 'market',
};

function getSettingsKey(uid: string): string {
  return `exxonfx_customer_settings_${uid}`;
}

export const CustomerSettingsPanel: React.FC<CustomerSettingsPanelProps> = ({
  user,
  profile,
  onNavigate,
}) => {
  const supportSettings = useSupportSettings();
  const [displayNameDraft, setDisplayNameDraft] = useState(profile?.displayName ?? user.displayName ?? '');
  const [settings, setSettings] = useState<StoredCustomerSettings>(DEFAULT_SETTINGS);
  const [idPreviewUrl, setIdPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDisplayNameDraft(profile?.displayName ?? user.displayName ?? '');
  }, [profile?.displayName, user.displayName]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getSettingsKey(user.uid));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredCustomerSettings>;
        setSettings({ ...DEFAULT_SETTINGS, ...parsed });
      }
    } catch {
      // Ignore parse failures
    }
  }, [user.uid]);

  useEffect(() => {
    return () => {
      if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    };
  }, [idPreviewUrl]);

  const persistLocalSettings = (next: StoredCustomerSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(getSettingsKey(user.uid), JSON.stringify(next));
    } catch {
      // Storage unavailable
    }
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const cleanName = displayNameDraft.trim().slice(0, FIELD_LIMITS.displayNameMax);
      if (cleanName && cleanName !== (profile?.displayName ?? '')) {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      persistLocalSettings(settings);
      setFeedback({ type: 'success', text: 'Your account settings and preferences have been saved.' });
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `users/${user.uid}`);
      console.error('Firestore Error:', JSON.stringify(info));
      persistLocalSettings(settings);
      setFeedback({
        type: 'error',
        text: 'Local preferences saved, but your legal name could not be updated right now.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    if (file.type.startsWith('image/')) {
      setIdPreviewUrl(URL.createObjectURL(file));
    } else {
      setIdPreviewUrl(null);
    }
    persistLocalSettings({ ...settings, idFileName: file.name });
  };

  const handleSubmitVerificationToDesk = async () => {
    setFeedback(null);
    if (settings.idType === 'Not Provided') {
      setFeedback({
        type: 'error',
        text: "Select Passport, Driver's License, or National ID Card before submitting.",
      });
      return;
    }
    setBusy(true);
    try {
      const maskedNum =
        settings.idNumber.trim().length > 4
          ? `***${settings.idNumber.trim().slice(-4)}`
          : settings.idNumber.trim() || 'Provided upon desk request';

      const body = [
        `Verification Request: ${settings.idType}`,
        `Full Legal Name: ${displayNameDraft.trim() || profile?.displayName || user.email}`,
        `Email: ${user.email}`,
        `Phone: ${settings.phone || 'Not provided'}`,
        `Country: ${settings.country}`,
        settings.dob ? `Date of Birth: ${settings.dob}` : null,
        settings.address ? `Mailing Address: ${settings.address}` : null,
        `Document Issuing Country: ${settings.idIssuingCountry}`,
        `Document Reference (masked): ${maskedNum}`,
        settings.idExpiry ? `Expiration Date: ${settings.idExpiry}` : null,
        settings.idFileName ? `Selected File Reference: ${settings.idFileName}` : null,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 990);

      await addDoc(collection(db, 'supportTickets'), {
        userId: user.uid,
        userEmail: (user.email ?? profile?.email ?? '').slice(0, 200),
        subject: `KYC Verification — ${settings.idType} (${displayNameDraft.trim() || user.email})`.slice(
          0,
          FIELD_LIMITS.ticketSubjectMax
        ),
        category: 'Account & KYC',
        priority: 'normal',
        status: 'open',
        lastMessage: body,
        assignedDesk: 'Client Onboarding Desk',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      persistLocalSettings(settings);
      setFeedback({
        type: 'success',
        text: 'Your optional verification details have been sent to the ExxonFx compliance desk for review.',
      });
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.CREATE, 'supportTickets');
      console.error('Firestore Error:', JSON.stringify(info));
      setFeedback({
        type: 'error',
        text: 'Unable to submit verification enquiry right now. Try again shortly.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user.email) return;
    setFeedback(null);
    setBusy(true);
    try {
      await resetPasswordWithEmail(user.email);
      setFeedback({
        type: 'success',
        text: `Password reset email sent to ${user.email}. Follow the link in your inbox to change your password.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Could not send password reset email right now. If you signed in with Google, manage your password through your Google account.',
      });
    } finally {
      setBusy(false);
    }
  };

  const providerNames = user.providerData.map((p) => p.providerId);
  const usesPassword = providerNames.includes('password');
  const usesGoogle = providerNames.includes('google.com');

  return (
    <form onSubmit={handleSaveAllSettings} className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. Profile & Contact */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <UserIcon className="w-4 h-4 text-amber-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Profile &amp; Contact Information
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optional details can be updated anytime
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Legal / Display Name
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayNameDraft}
                onChange={(e) => setDisplayNameDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Registered Gmail / Email Address
              </label>
              <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                <span className="truncate">{user.email}</span>
                <span
                  className={`text-[11px] font-semibold shrink-0 ${
                    user.emailVerified
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {user.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Phone Number (optional)
              </label>
              <input
                type="tel"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                placeholder="+1 212 555 0198"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Country of Residence
              </label>
              <input
                type="text"
                value={settings.country}
                onChange={(e) => setSettings({ ...settings, country: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Date of Birth (optional)
              </label>
              <input
                type="date"
                value={settings.dob}
                onChange={(e) => setSettings({ ...settings, dob: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Mailing Address (optional)
              </label>
              <input
                type="text"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                placeholder="Street, City, State, ZIP"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* 2. Optional Identity Verification (Passport / Driver's License) */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <FileBadge2 className="w-4 h-4 text-amber-500" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Identity Documents (Optional)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add Passport, Driver&apos;s License, or National ID anytime after sign-up
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
              {profile?.kycTier ?? 'Tier 1'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Document Type
              </label>
              <select
                value={settings.idType}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    idType: e.target.value as StoredCustomerSettings['idType'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="Not Provided">Not Provided Yet</option>
                <option value="Passport">Passport</option>
                <option value="Driver's License">Driver&apos;s License</option>
                <option value="National ID Card">National ID Card</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Issuing Country
              </label>
              <input
                type="text"
                value={settings.idIssuingCountry}
                onChange={(e) => setSettings({ ...settings, idIssuingCountry: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Document Number (masked to desk)
              </label>
              <input
                type="password"
                value={settings.idNumber}
                onChange={(e) => setSettings({ ...settings, idNumber: e.target.value })}
                placeholder="Stored privately on this device"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Expiration Date
              </label>
              <input
                type="date"
                value={settings.idExpiry}
                onChange={(e) => setSettings({ ...settings, idExpiry: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 cursor-pointer hover:border-amber-500 transition-colors">
                <Upload className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                  {settings.idFileName
                    ? `Selected: ${settings.idFileName}`
                    : "Attach Passport or Driver's License copy (preview stored locally)"}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {idPreviewUrl && (
                <div className="mt-2.5 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 max-h-36">
                  <img
                    src={idPreviewUrl}
                    alt="Selected ID document preview"
                    className="w-full h-36 object-cover"
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleSubmitVerificationToDesk}
            className="w-full py-2.5 px-4 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
          >
            Submit Verification Details to Compliance Desk
          </button>
        </div>

        {/* 3. Security & Login Credentials */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <KeyRound className="w-4 h-4 text-amber-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Security &amp; Sign-In Credentials
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage password, MFA, and authentication methods
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <span className="text-slate-600 dark:text-slate-300">Active Sign-In Methods</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {[usesPassword ? 'Email & Password' : null, usesGoogle ? 'Google' : null]
                  .filter(Boolean)
                  .join(' · ') || 'Firebase Auth'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <span className="text-slate-600 dark:text-slate-300">Multi-Factor Authentication</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {profile?.mfaEnabled ? `${profile.mfaMethod.toUpperCase()} On` : 'Off'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-200/70 dark:border-slate-800/70">
              <span className="text-slate-600 dark:text-slate-300">Biometric Mobile Access</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {profile?.biometricEnrolled ? 'Enrolled' : 'Not Enrolled'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handlePasswordReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>Send Password Reset Link</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Wallet className="w-3.5 h-3.5 text-amber-500" />
              <span>Manage MFA &amp; Wallets</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* 4. Notifications & Trading Preferences */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <SlidersHorizontal className="w-4 h-4 text-amber-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Alerts &amp; Trading Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize display currency, order defaults, and notifications
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Display Currency
              </label>
              <select
                value={settings.baseCurrency}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    baseCurrency: e.target.value as 'USD' | 'EUR' | 'GBP',
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Default Order Type
              </label>
              <select
                value={settings.defaultOrderType}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultOrderType: e.target.value as 'market' | 'limit',
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="market">Market Order</option>
                <option value="limit">Limit Order</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 text-xs pt-1">
            {[
              {
                key: 'emailTradeAlerts' as const,
                label: 'Email confirmations for executed trades',
              },
              {
                key: 'emailTransferAlerts' as const,
                label: 'Alerts for deposits, pending reviews & withdrawals',
              },
              {
                key: 'emailSecurityAlerts' as const,
                label: 'Security sign-in & password change alerts',
              },
            ].map((pref) => (
              <label
                key={pref.key}
                className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Bell className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{pref.label}</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings[pref.key]}
                  onChange={(e) => setSettings({ ...settings, [pref.key]: e.target.checked })}
                  className="rounded border-slate-400 text-amber-500 focus:ring-amber-500"
                />
              </label>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <a
              href={`mailto:${supportSettings.supportEmail}`}
              className="inline-flex items-center gap-1 hover:text-amber-500"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Support: {supportSettings.supportEmail}</span>
            </a>
            <span>{supportSettings.supportHours}</span>
          </div>
        </div>
      </div>

      {/* Save All Bar */}
      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={busy}
          className="px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors"
        >
          {busy ? 'Saving Settings...' : 'Save All Settings'}
        </button>
      </div>
    </form>
  );
};
