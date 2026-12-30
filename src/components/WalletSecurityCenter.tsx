import React, { useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  Fingerprint,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  Wallet,
  Bell,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd } from '../lib/marketData';
import { useSupportSettings } from '../lib/supportSettings';
import {
  FIELD_LIMITS,
  type ConnectedWallet,
  type CustomerTransaction,
  type MfaMethod,
  type UserAccount,
  type WalletNetwork,
  type WalletProvider,
} from '../types/broker';

interface WalletSecurityCenterProps {
  user: User | null;
  profile: UserAccount | null;
  wallets: ConnectedWallet[];
  transactions: CustomerTransaction[];
  onRequireSignIn: () => void;
}

const PROVIDERS: WalletProvider[] = [
  'Panama Cold Vault',
  'Ledger Hardware',
  'MetaMask',
  'Phantom',
  'Coinbase Wallet',
];

const formatProviderLabel = (provider: WalletProvider): string =>
  provider === 'Panama Cold Vault' ? 'ExxonFx Cold Vault' : provider;

const NETWORKS: WalletNetwork[] = ['Bitcoin', 'Ethereum', 'Solana', 'Polygon', 'Arbitrum'];

export const WalletSecurityCenter: React.FC<WalletSecurityCenterProps> = ({
  user,
  profile,
  wallets,
  transactions,
  onRequireSignIn,
}) => {
  const { brokerName: brandBrokerName } = useSupportSettings();
  const [label, setLabel] = useState('Primary Treasury Vault');
  const [provider, setProvider] = useState<WalletProvider>('Ledger Hardware');
  const [network, setNetwork] = useState<WalletNetwork>('Ethereum');
  const [address, setAddress] = useState('');
  const [depositAmount, setDepositAmount] = useState('25000');
  const [settlementMode, setSettlementMode] = useState<'instant' | 'pending'>('instant');
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [selectedMfaMethod, setSelectedMfaMethod] = useState<MfaMethod>(
    profile?.mfaMethod && profile.mfaMethod !== 'none' ? profile.mfaMethod : 'totp'
  );
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  const handleLinkWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }

    const cleanLabel = label.trim().slice(0, FIELD_LIMITS.walletLabelMax);
    const cleanAddress = address.trim().slice(0, FIELD_LIMITS.walletAddressMax);

    if (!cleanLabel || cleanAddress.length < FIELD_LIMITS.walletAddressMin) {
      setStatusMessage({
        type: 'error',
        text: 'Enter a wallet label and a valid public address (at least 10 characters).',
      });
      return;
    }

    setBusy(true);
    try {
      const walletRef = doc(collection(db, 'users', user.uid, 'wallets'));
      await setDoc(walletRef, {
        ownerId: user.uid,
        label: cleanLabel,
        provider,
        network,
        address: cleanAddress,
        status: 'connected',
        createdAt: serverTimestamp(),
      });
      setAddress('');
      setStatusMessage({
        type: 'success',
        text: `${provider} (${network}) wallet linked to your ExxonFx custody profile.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/wallets`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleWalletStatus = async (wallet: ConnectedWallet) => {
    if (!user) return;
    const nextStatus = wallet.status === 'locked' ? 'verified' : wallet.status === 'connected' ? 'verified' : 'locked';
    try {
      await updateDoc(doc(db, 'users', user.uid, 'wallets', wallet.id), {
        status: nextStatus,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/wallets/${wallet.id}`);
    }
  };

  const handleRemoveWallet = async (walletId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'wallets', walletId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/wallets/${walletId}`);
    }
  };

  const handleFunding = async (direction: 'deposit' | 'withdraw') => {
    setStatusMessage(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }
    const amt = Number(depositAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 10000000) {
      setStatusMessage({ type: 'error', text: 'Enter a valid USD amount between $1 and $10,000,000.' });
      return;
    }
    if (settlementMode === 'instant' && direction === 'withdraw' && amt > profile.cashUsdBalance) {
      setStatusMessage({
        type: 'error',
        text: `Withdrawal exceeds available cash balance (${formatUsd(profile.cashUsdBalance)}).`,
      });
      return;
    }
    if (profile.status !== 'active' && settlementMode === 'instant') {
      setStatusMessage({
        type: 'error',
        text: `Account status is ${profile.status}. Submit as a pending request for desk review.`,
      });
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const isPending = settlementMode === 'pending';

      if (!isPending) {
        const nextCash =
          direction === 'deposit'
            ? Number((profile.cashUsdBalance + amt).toFixed(2))
            : Number((profile.cashUsdBalance - amt).toFixed(2));
        batch.update(doc(db, 'users', user.uid), {
          cashUsdBalance: Math.max(0, nextCash),
          updatedAt: serverTimestamp(),
        });
      }

      const txRef = doc(collection(db, 'users', user.uid, 'transactions'));
      batch.set(txRef, {
        userId: user.uid,
        type: direction === 'deposit' ? 'deposit' : 'withdrawal',
        title:
          direction === 'deposit'
            ? isPending
              ? 'Pending Deposit Request'
              : 'USD Deposit Settled'
            : isPending
            ? 'Pending Withdrawal Request'
            : 'USD Withdrawal Settled',
        detail: isPending
          ? `Pending from ${brandBrokerName} (${direction === 'deposit' ? 'incoming wire' : 'outgoing wire'} under verification).`
          : `Processed immediately via ${brandBrokerName} treasury settlement.`,
        amountUsd: Number(amt.toFixed(2)),
        status: isPending ? 'pending' : 'completed',
        performedBy: (profile.email || user.email || 'client').slice(0, 200),
        performedByRole: 'client',
        readByUser: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setStatusMessage({
        type: 'success',
        text: isPending
          ? `${formatUsd(amt)} ${direction} request submitted — Pending from ${brandBrokerName}.`
          : direction === 'deposit'
          ? `${formatUsd(amt)} settled into your USD buying power.`
          : `${formatUsd(amt)} wired out to your verified settlement account.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }
    if (!/^\d{6}$/.test(mfaCodeInput.trim())) {
      setStatusMessage({
        type: 'error',
        text: 'Enter a 6-digit verification code from your authenticator (e.g. 482910).',
      });
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        mfaEnabled: true,
        mfaMethod: selectedMfaMethod,
        biometricEnrolled: selectedMfaMethod === 'biometric' ? true : profile.biometricEnrolled,
        updatedAt: serverTimestamp(),
      });
      setMfaCodeInput('');
      setStatusMessage({
        type: 'success',
        text: `Multi-Factor Authentication enabled via ${selectedMfaMethod.replace('_', ' ').toUpperCase()}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSecurityFlag = async (
    field: 'biometricEnrolled' | 'pushNotificationsEnabled' | 'mfaEnabled',
    value: boolean
  ) => {
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }
    try {
      const payload: Record<string, unknown> = {
        [field]: value,
        updatedAt: serverTimestamp(),
      };
      if (field === 'mfaEnabled' && !value) {
        payload.mfaMethod = 'none';
      }
      await updateDoc(doc(db, 'users', user.uid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Wallet Integration & Multi-Factor Security
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
            Connect hardware and Web3 custody addresses, manage USD settlement funding, and enforce multi-factor and biometric verification.
          </p>
        </div>
        {profile && (
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">Available USD Settlement Balance</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatUsd(profile.cashUsdBalance)}
            </p>
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-xl border text-sm ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Wallet Integration & USD Funding */}
        <div className="lg:col-span-7 space-y-6">
          {/* USD Treasury Deposit / Withdraw */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1">
              USD Treasury Settlement
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Instant ACH / SWIFT settlement into your ExxonFx trading account.
            </p>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg w-fit mb-4 text-xs">
              <button
                type="button"
                onClick={() => setSettlementMode('instant')}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  settlementMode === 'instant'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Instant Settle
              </button>
              <button
                type="button"
                onClick={() => setSettlementMode('pending')}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  settlementMode === 'pending'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pending Wire Request
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                min="1"
                step="100"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => handleFunding('deposit')}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {settlementMode === 'pending' ? 'Request Deposit' : 'Deposit USD'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleFunding('withdraw')}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {settlementMode === 'pending' ? 'Request Withdrawal' : 'Withdraw USD'}
              </button>
            </div>
          </div>

          {/* Link New Hardware / Web3 Wallet */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2.5 mb-4">
              <Wallet className="w-5 h-5 text-amber-500" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Link External or Cold-Vault Wallet
              </h2>
            </div>

            <form onSubmit={handleLinkWallet} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Wallet Label
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.walletLabelMax}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Custody Provider
                </label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as WalletProvider)}
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {formatProviderLabel(p)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Network
                </label>
                <select
                  value={network}
                  onChange={(e) => setNetwork(e.target.value as WalletNetwork)}
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                >
                  {NETWORKS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Public Wallet Address
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.walletAddressMax}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="0x71C... or bc1q..."
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Connect & Verify Wallet</span>
                </button>
              </div>
            </form>
          </div>

          {/* Connected Wallets List */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Linked Wallets ({wallets.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Hardware & Web3 Whitelist
              </span>
            </div>

            {!user ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                Sign in with Email or Gmail to bind hardware and external wallets to your profile.
              </div>
            ) : wallets.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                No external wallets linked yet. Add a Ledger, MetaMask, Phantom, or ExxonFx Cold Vault address above.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {wallets.map((w) => (
                  <div
                    key={w.id}
                    className="p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {w.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {formatProviderLabel(w.provider)} · {w.network}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400 break-all">
                        {w.address}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-medium capitalize ${
                          w.status === 'verified'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : w.status === 'locked'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {w.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleWalletStatus(w)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {w.status === 'locked' ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Unlock</span>
                          </>
                        ) : w.status === 'connected' ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verify</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Lock</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveWallet(w.id)}
                        aria-label={`Remove ${w.label}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Multi-Factor Authentication & Biometrics */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Multi-Factor Authentication (MFA)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Required for institutional order sizes ($5,000+) and wallet withdrawals.
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  profile?.mfaEnabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {profile?.mfaEnabled ? 'Enrolled' : 'Action Recommended'}
              </span>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Authenticator Provisioning Key (TOTP)
              </p>
              <p className="font-mono text-xs tracking-wider text-slate-900 dark:text-slate-100 bg-white dark:bg-[#11151C] px-3 py-2 rounded border border-slate-200 dark:border-slate-800">
                EXXONFX-NY-7742-VAULT-994X
              </p>
            </div>

            <form onSubmit={handleEnableMfa} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Primary MFA Factor
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'totp', label: 'Authenticator' },
                      { id: 'biometric', label: 'Biometric' },
                      { id: 'hardware_key', label: 'FIDO2 Key' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMfaMethod(item.id)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        selectedMfaMethod === item.id
                          ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Enter 6-Digit Verification Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={mfaCodeInput}
                    onChange={(e) => setMfaCodeInput(e.target.value)}
                    placeholder="e.g. 482910"
                    className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{profile?.mfaEnabled ? 'Update MFA' : 'Verify & Enable'}</span>
                  </button>
                </div>
              </div>
            </form>

            {profile?.mfaEnabled && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Current factor: <strong className="text-slate-900 dark:text-slate-200">{profile.mfaMethod.toUpperCase()}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleSecurityFlag('mfaEnabled', false)}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-medium"
                >
                  Disable MFA
                </button>
              </div>
            )}
          </div>

          {/* Biometric & Push Notification Preferences */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Mobile Device & Alert Controls
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Fingerprint className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Biometric Login (Face ID / Fingerprint)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Authorize iOS & Android terminal sessions via hardware enclave.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleSecurityFlag('biometricEnrolled', !(profile?.biometricEnrolled ?? false))
                }
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  profile?.biometricEnrolled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {profile?.biometricEnrolled ? 'Enabled' : 'Enable'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <Bell className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Real-Time Push Notifications
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Order fills, BTC/ETH price breakouts, and security alerts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleSecurityFlag(
                    'pushNotificationsEnabled',
                    !(profile?.pushNotificationsEnabled ?? false)
                  )
                }
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  profile?.pushNotificationsEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {profile?.pushNotificationsEnabled ? 'Enabled' : 'Enable'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live USD Settlement & Admin Transaction History */}
      {user && (
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              USD Settlement & Transaction History ({transactions.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Includes pending requests & desk adjustments
            </span>
          </div>
          {transactions.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No USD deposits, withdrawals, or administrator adjustments recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Transaction</th>
                    <th className="py-3 px-5 font-medium">Source</th>
                    <th className="py-3 px-5 font-medium text-right">Amount</th>
                    <th className="py-3 px-5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {transactions.slice(0, 20).map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{tx.title}</p>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">{tx.detail}</p>
                      </td>
                      <td className="py-3 px-5 text-slate-600 dark:text-slate-300 capitalize">
                        {tx.performedByRole === 'admin' ? `Admin (${tx.performedBy})` : 'Client'}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {tx.amountUsd > 0
                          ? `${tx.type === 'withdrawal' || tx.type === 'admin_debit' ? '-' : ''}${formatUsd(tx.amountUsd)}`
                          : '—'}
                      </td>
                      <td className="py-3 px-5 text-right font-semibold uppercase text-[10px]">
                        <span
                          className={
                            tx.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : tx.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : tx.status === 'flagged' || tx.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }
                        >
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
