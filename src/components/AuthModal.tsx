import React, { useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resendVerificationEmail } from '../lib/firebase';
import { AccountHolderAuthForm } from './AccountHolderAuthForm';
import { ExxonFxLogo } from './ExxonFxLogo';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  onRefreshVerification: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onRefreshVerification,
}) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleResend = async () => {
    if (!currentUser) return;
    setBusy(true);
    setNotice(null);
    try {
      await resendVerificationEmail(currentUser);
      setNotice('Verification email resent. Check your inbox and spam folder.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to resend verification email right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <ExxonFxLogo size="sm" className="mb-1" />
            <p className="text-xs text-slate-500 dark:text-slate-400">Client Portal</p>
            <h2
              id="auth-modal-title"
              className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 mt-0.5"
            >
              Account Holder Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentUser && !currentUser.emailVerified && (
          <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Account active — email confirmation optional for trading</span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Signed in as <strong>{currentUser.email}</strong>. Confirm your inbox link anytime (required for administrator team seats).
            </p>
            {notice && <p className="text-emerald-700 dark:text-emerald-300">{notice}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onRefreshVerification();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400"
              >
                Continue to Dashboard
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleResend}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium"
              >
                Resend Confirmation
              </button>
            </div>
          </div>
        )}

        <AccountHolderAuthForm compact onSuccess={onClose} />
      </div>
    </div>
  );
};
