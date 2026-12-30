import React, { useEffect, useState } from 'react';
import { Mail, Send, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { CustomerGmailPayload } from '../lib/gmailService';
import { useSupportSettings } from '../lib/supportSettings';
import defaultLogoMark from '../assets/images/exxonfx_logo_mark_1798584547601.jpg';

interface GmailConfirmModalProps {
  draft: CustomerGmailPayload | null;
  gmailConnected: boolean;
  adminSenderEmail: string;
  onConnectGmail: () => Promise<boolean>;
  onConfirmSend: (finalDraft: CustomerGmailPayload) => Promise<void>;
  onClose: () => void;
}

export const GoogleSignInMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    className={`shrink-0 ${className}`}
    viewBox="0 0 48 48"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const GmailConfirmModal: React.FC<GmailConfirmModalProps> = ({
  draft,
  gmailConnected,
  adminSenderEmail,
  onConnectGmail,
  onConfirmSend,
  onClose,
}) => {
  const brandSettings = useSupportSettings();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (draft) {
      setSubject(draft.subject);
      setBody(draft.body);
      setErrorMsg(null);
      setSending(false);
    }
  }, [draft]);

  if (!draft) return null;

  const handleConnect = async () => {
    setErrorMsg(null);
    setConnecting(true);
    try {
      await onConnectGmail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect Gmail right now.');
    } finally {
      setConnecting(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!gmailConnected) {
      setErrorMsg('Please connect your Gmail account first before sending this message.');
      return;
    }

    if (!subject.trim() || !body.trim()) {
      setErrorMsg('Both subject and message body are required.');
      return;
    }

    setSending(true);
    try {
      await onConfirmSend({
        ...draft,
        subject: subject.trim(),
        body: body.trim(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send Gmail message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmail-confirm-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Confirm Direct Email · {draft.categoryLabel}
              </p>
              <h2
                id="gmail-confirm-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5"
              >
                Send Gmail update to {draft.recipientName}?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email confirmation"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="p-6 space-y-4">
          {/* Branded Email Header Preview (Logo + Broker & Institutional Name sent to client) */}
          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="bg-[#090B0E] px-4 py-3 border-b-2 border-amber-500 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={draft.logoSrc || defaultLogoMark}
                  alt={`${draft.brokerName || brandSettings.brokerName} logo`}
                  className="w-8 h-8 rounded-md object-cover border border-amber-500/40 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white leading-tight truncate">
                    {draft.brokerName || brandSettings.brokerName}
                  </p>
                  <p className="text-[11px] text-amber-400 truncate">
                    {draft.institutionalName || brandSettings.institutionalName}
                  </p>
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">
                Email Brand Header
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-900/70 p-3">
              <div>
                <p className="text-slate-500 dark:text-slate-400">From (Connected Gmail)</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                  {gmailConnected ? adminSenderEmail : 'Not connected yet'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">To (Customer Email)</p>
                <p className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                  {draft.to}
                </p>
              </div>
            </div>
          </div>

          {!gmailConnected && (
            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-700 dark:text-amber-300">
                  Gmail permission needed to send this alert
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  Connect your authorized Gmail account once per session (stored only in memory).
                </p>
              </div>
              <button
                type="button"
                disabled={connecting}
                onClick={handleConnect}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-900 border border-slate-300 font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <GoogleSignInMark className="w-4 h-4" />
                <span>{connecting ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            </div>
          )}

          {gmailConnected && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Gmail connected and ready to deliver</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Email Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Message Preview (sent directly to customer&apos;s inbox)
            </label>
            <textarea
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Skip Email
            </button>
            <button
              type="submit"
              disabled={sending || !gmailConnected}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending Gmail...' : 'Confirm & Send Gmail'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
