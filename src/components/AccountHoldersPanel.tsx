import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  ClipboardList,
  Fingerprint,
  HardDrive,
  KeyRound,
  Search,
  Send,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { AccountHolderAuthForm } from './AccountHolderAuthForm';
import { CustomerSettingsPanel } from './CustomerSettingsPanel';
import { SettlementHistoryBoard } from './SettlementHistoryBoard';
import { PortfolioAnalyticsTab } from './PortfolioAnalyticsTab';
import { GoogleDriveVault } from './GoogleDriveVault';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  buildFirestoreErrorInfo,
  db,
  OperationType,
} from '../lib/firebase';
import { useSupportSettings } from '../lib/supportSettings';
import { formatUsd } from '../lib/marketData';
import {
  emailToSeatKey,
  FIELD_LIMITS,
  MAX_ADMIN_SEATS,
  type AccountStatus,
  type ConnectedWallet,
  type CustomerTransaction,
  type KycTier,
  type MarketAsset,
  type PortfolioHolding,
  type SupportTicket,
  type TicketCategory,
  type TradeOrder,
  type UserAccount,
  type UserRole,
} from '../types/broker';

interface AccountHoldersPanelProps {
  user: User | null;
  profile: UserAccount | null;
  isAuthorizedAdmin: boolean;
  holdings: PortfolioHolding[];
  wallets: ConnectedWallet[];
  trades: TradeOrder[];
  transactions: CustomerTransaction[];
  tickets: SupportTicket[];
  markets: MarketAsset[];
  onRequireSignIn: () => void;
  onNavigate: (
    view: 'trading' | 'wallet' | 'mobile' | 'support' | 'admin' | 'advertising' | 'account_holders' | 'bots',
    pair?: string
  ) => void;
}

type EnquiryTopic =
  | 'Account Verification & KYC'
  | 'Deposit & Wire Transfer'
  | 'Withdrawal Release'
  | 'Trading Bot Setup'
  | 'Wallet & Cold Custody'
  | 'MFA & Security Reset'
  | 'Corporate / Institutional'
  | 'General Account Enquiry';

const ENQUIRY_TOPIC_CATEGORY: Record<EnquiryTopic, TicketCategory> = {
  'Account Verification & KYC': 'Account & KYC',
  'Deposit & Wire Transfer': 'Wallet & Custody',
  'Withdrawal Release': 'Wallet & Custody',
  'Trading Bot Setup': 'Trading & Execution',
  'Wallet & Cold Custody': 'Wallet & Custody',
  'MFA & Security Reset': 'MFA & Security',
  'Corporate / Institutional': 'Account & KYC',
  'General Account Enquiry': 'Account & KYC',
};

const getSeconds = (ts: unknown): number => {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds);
  }
  return 0;
};

const formatDateTime = (ts: unknown): string => {
  const sec = getSeconds(ts);
  if (!sec) return 'Just now';
  return new Date(sec * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

function getInitials(name?: string | null, email?: string | null): string {
  const base = (name || email || 'EX').trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

export const AccountHoldersPanel: React.FC<AccountHoldersPanelProps> = ({
  user,
  profile,
  isAuthorizedAdmin,
  holdings,
  wallets,
  trades,
  transactions,
  tickets,
  markets,
  onRequireSignIn,
  onNavigate,
}) => {
  const supportSettings = useSupportSettings();
  const [dashboardTab, setDashboardTab] = useState<'overview' | 'analytics' | 'drive' | 'enquiries' | 'settings' | 'history'>('overview');
  const [displayNameDraft, setDisplayNameDraft] = useState(profile?.displayName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modernized Client Enquiries Hub state
  const [enquiryTab, setEnquiryTab] = useState<'new' | 'submitted'>('new');
  const [enqTopic, setEnqTopic] = useState<EnquiryTopic>('Account Verification & KYC');
  const [enqPriority, setEnqPriority] = useState<'normal' | 'urgent'>('normal');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqCountry, setEnqCountry] = useState('United States');
  const [enqDob, setEnqDob] = useState('');
  const [enqAccountType, setEnqAccountType] = useState<
    'Individual' | 'Corporate / Institutional' | 'Portfolio Manager'
  >('Individual');
  const [enqFunding, setEnqFunding] = useState('$1,000 – $10,000');
  const [enqSourceOfFunds, setEnqSourceOfFunds] = useState('Employment / Salary');
  const [enqSubject, setEnqSubject] = useState('');
  const [enqNotes, setEnqNotes] = useState('');
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);

  const [holdersList, setHoldersList] = useState<UserAccount[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | KycTier>('all');

  useEffect(() => {
    if (profile?.displayName) {
      setDisplayNameDraft(profile.displayName);
    }
  }, [profile?.displayName]);

  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setHoldersList([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'users'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as UserAccount),
            uid: d.id,
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setHoldersList(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'users');
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );
    return unsub;
  }, [isAuthorizedAdmin]);

  const portfolioEquity = useMemo(() => {
    const cash = profile?.cashUsdBalance ?? 0;
    const cryptoVal = holdings.reduce((acc, h) => {
      const m = markets.find((mk) => mk.symbol === h.assetSymbol);
      return acc + h.quantity * (m?.price ?? h.avgCostUsd);
    }, 0);
    return cash + cryptoVal;
  }, [profile, holdings, markets]);

  const unreadCount = useMemo(
    () => transactions.filter((t) => t.performedByRole === 'admin' && !t.readByUser).length,
    [transactions]
  );

  const pendingCount = useMemo(
    () =>
      transactions.filter((t) => t.status === 'pending').length +
      trades.filter((t) => t.status === 'open' || t.status === 'pending').length,
    [transactions, trades]
  );

  const openEnquiryCount = useMemo(
    () => tickets.filter((t) => t.status !== 'resolved').length,
    [tickets]
  );

  const filteredHolders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return holdersList.filter((h) => {
      const matchesTier = tierFilter === 'all' || h.kycTier === tierFilter;
      const matchesQuery =
        !q ||
        h.displayName.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        h.uid.toLowerCase().includes(q);
      return matchesTier && matchesQuery;
    });
  }, [holdersList, searchTerm, tierFilter]);

  const directoryStats = useMemo(() => {
    const total = holdersList.length;
    const active = holdersList.filter((h) => h.status === 'active').length;
    const institutional = holdersList.filter((h) => h.kycTier === 'Institutional').length;
    const totalCustodyCash = holdersList.reduce((acc, h) => acc + h.cashUsdBalance, 0);
    return { total, active, institutional, totalCustodyCash };
  }, [holdersList]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    setErrorMessage(null);
    if (!user || !profile) return;
    const clean = displayNameDraft.trim().slice(0, FIELD_LIMITS.displayNameMax);
    if (!clean) return;
    setSavingProfile(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: clean,
        updatedAt: serverTimestamp(),
      });
      setSaveMessage('Account holder profile updated.');
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `users/${user.uid}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setErrorMessage('Unable to update profile name right now.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    const unread = transactions.filter((t) => !t.readByUser);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.slice(0, 40).forEach((tx) => {
        batch.update(doc(db, 'users', user.uid, 'transactions', tx.id), {
          readByUser: true,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setSaveMessage('All desk updates marked as read.');
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/transactions`
      );
      console.error('Firestore Error:', JSON.stringify(info));
    }
  };

  const handleAdminHolderUpdate = async (
    targetHolder: UserAccount,
    updates: Partial<{ status: AccountStatus; kycTier: KycTier; role: UserRole }>
  ) => {
    setSaveMessage(null);
    setErrorMessage(null);
    const emailLower = targetHolder.email.trim().toLowerCase();
    const isBootstrap = emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    if (updates.role === 'trader' && isBootstrap) {
      setErrorMessage('Primary owner admin cannot be demoted.');
      return;
    }

    const activeAdminCount = holdersList.filter((h) => h.role === 'admin').length;
    if (updates.role === 'admin' && targetHolder.role !== 'admin' && activeAdminCount >= MAX_ADMIN_SEATS) {
      setErrorMessage(`Maximum ${MAX_ADMIN_SEATS} admin accounts reached.`);
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', targetHolder.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });

      const seatKey = emailToSeatKey(emailLower);
      if (updates.role === 'admin') {
        batch.set(doc(db, 'admins', targetHolder.uid), {
          uid: targetHolder.uid,
          email: emailLower,
          displayName: targetHolder.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          seatKey,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'adminSeats', seatKey), {
          seatKey,
          email: emailLower,
          displayName: targetHolder.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          roleLabel: 'Operations Admin',
          status: 'active',
          addedBy: user?.email || 'admin',
          linkedUid: targetHolder.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (updates.role === 'trader') {
        batch.delete(doc(db, 'admins', targetHolder.uid));
      }

      const changeParts: string[] = [];
      if (updates.status) changeParts.push(`status ${updates.status}`);
      if (updates.kycTier) changeParts.push(`KYC ${updates.kycTier}`);
      if (updates.role) changeParts.push(`role ${updates.role}`);

      const txRef = doc(collection(db, 'users', targetHolder.uid, 'transactions'));
      batch.set(txRef, {
        userId: targetHolder.uid,
        type: 'account_update',
        title: `Account updated: ${changeParts.join(', ')}`,
        detail: `Updated by ${user?.email || 'administrator'} from Account Holders Directory.`,
        amountUsd: 0,
        status: updates.status === 'suspended' ? 'flagged' : updates.status === 'restricted' ? 'pending' : 'info',
        performedBy: (user?.email || 'admin').slice(0, 200),
        performedByRole: 'admin',
        readByUser: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setSaveMessage(`Updated ${targetHolder.displayName} (${changeParts.join(', ')}).`);
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `users/${targetHolder.uid}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setErrorMessage('Could not update account holder record.');
    }
  };

  const handleSubmitProfileEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaveMessage(null);
    setErrorMessage(null);
    if (enqPhone.trim().length < 6) {
      setErrorMessage('Enter a valid phone number including country code.');
      return;
    }
    if (!enqNotes.trim()) {
      setErrorMessage('Please enter details for your enquiry.');
      return;
    }
    setSubmittingEnquiry(true);
    try {
      const mappedCategory = ENQUIRY_TOPIC_CATEGORY[enqTopic];
      const finalSubject = (enqSubject.trim() || `${enqTopic} — ${profile.displayName}`).slice(
        0,
        FIELD_LIMITS.ticketSubjectMax
      );
      const messageBody = [
        `Topic: ${enqTopic}`,
        `Full Legal Name: ${profile.displayName}`,
        `Email: ${user.email ?? profile.email}`,
        `Phone: ${enqPhone.trim()}`,
        `Country / Tax Residency: ${enqCountry.trim() || 'Not specified'}`,
        enqDob ? `Date of Birth: ${enqDob}` : null,
        `Account Type: ${enqAccountType}`,
        `Funding Range: ${enqFunding}`,
        `Source of Funds: ${enqSourceOfFunds}`,
        `Details: ${enqNotes.trim()}`,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 990);

      await addDoc(collection(db, 'supportTickets'), {
        userId: user.uid,
        userEmail: (user.email ?? profile.email).slice(0, 200),
        subject: finalSubject,
        category: mappedCategory,
        priority: enqPriority,
        status: 'open',
        lastMessage: messageBody,
        assignedDesk:
          mappedCategory === 'Wallet & Custody'
            ? 'New York Custody Desk'
            : mappedCategory === 'Account & KYC'
            ? 'Client Onboarding Desk'
            : 'ExxonFx Specialist Desk',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSaveMessage('Your enquiry has been sent directly to the ExxonFx operations desk.');
      setEnqSubject('');
      setEnqNotes('');
      setEnquiryTab('submitted');
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.CREATE, 'supportTickets');
      console.error('Firestore Error:', JSON.stringify(info));
      setErrorMessage('Unable to submit enquiry right now.');
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-2">
                ExxonFx · Client Onboarding Portal
              </p>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-tight [text-wrap:balance]">
                Open your brokerage account or sign in securely
              </h1>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Complete the real client enquiry form to register your legal name, phone, country, account type, and funding range. Our compliance desk reviews every new enquiry in real time and notifies your Gmail directly when approved or updated.
              </p>
            </div>

            <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    1. Verified Client Enquiry
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Every account holder submits real contact, jurisdiction, and objective details directly to our New York, USA onboarding desk.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <KeyRound className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    2. Multi-Factor &amp; Cold-Vault Protection
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Protect withdrawals and wallet links with TOTP authenticators, hardware keys, and iOS/Android biometric login.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    3. Private Dashboard &amp; Direct Gmail Alerts
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Every deposit, pending review, trade confirmation, and KYC decision appears strictly on your own dashboard and can be sent to your inbox.
                  </p>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              Need assistance opening a corporate or institutional account?{' '}
              <button
                type="button"
                onClick={onRequireSignIn}
                className="font-medium text-amber-600 dark:text-amber-400 hover:underline"
              >
                Use Quick Sign-In
              </button>{' '}
              or contact{' '}
              <a
                href={`mailto:${supportSettings.supportEmail}`}
                className="font-medium text-slate-700 dark:text-slate-200 hover:underline"
              >
                {supportSettings.supportEmail}
              </a>
              .
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm">
            <AccountHolderAuthForm defaultMode="signup" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Modern Customer Hero Header */}
      <div className="rounded-2xl bg-[#0B0E14] border border-slate-800 p-6 sm:p-8 text-white">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center font-semibold text-lg text-amber-400 shrink-0">
              {getInitials(profile?.displayName ?? user.displayName, user.email)}
            </div>
            <div>
              <p className="text-xs font-medium text-amber-400">
                ExxonFx · Personal Client Dashboard
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-0.5">
                {profile?.displayName ?? user.displayName ?? user.email}
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {user.email} · ID <span className="font-mono">{user.uid.slice(0, 12)}</span> ·{' '}
                <span className="capitalize text-slate-200">{profile?.kycTier ?? 'Tier 1'}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('trading')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Trade Markets</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-900/70 text-slate-100 text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-amber-400" />
              <span>Deposit / Withdraw</span>
            </button>
          </div>
        </div>

        {/* 4-Column Quantitative Account Strip */}
        <div className="mt-6 pt-6 border-t border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-400">Net Account Valuation</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-white">
              {formatUsd(portfolioEquity)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Available USD Cash</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
              {formatUsd(profile?.cashUsdBalance ?? 0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Account Status</p>
            <p
              className={`mt-1.5 text-xl font-semibold capitalize ${
                profile?.status === 'suspended'
                  ? 'text-rose-400'
                  : profile?.status === 'restricted'
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {profile?.status ?? 'active'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Pending Items &amp; Enquiries</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-400">
              {pendingCount + openEnquiryCount}
            </p>
          </div>
        </div>
      </div>

      {saveMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMessage}
        </div>
      )}

      {/* Modern Customer Dashboard Tab Strip */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
        {(
          [
            { id: 'overview', label: 'Overview', icon: ShieldCheck },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'drive', label: 'Drive Vault', icon: HardDrive },
            { id: 'enquiries', label: `Enquiries (${tickets.length})`, icon: ClipboardList },
            { id: 'settings', label: 'Settings', icon: Settings },
            { id: 'history', label: `History (${transactions.length + trades.length})`, icon: Bell },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDashboardTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                dashboardTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Analytics Tab: Recharts ROI Charts, Allocation Donut & Price Alert Widget */}
      {dashboardTab === 'analytics' && (
        <PortfolioAnalyticsTab
          embedded
          user={user}
          profile={profile}
          holdings={holdings}
          markets={markets}
          trades={trades}
          onRequireSignIn={onRequireSignIn}
          onNavigateTrading={(pair) => onNavigate('trading', pair)}
        />
      )}

      {/* Drive Vault Tab: Real Google Drive integration for KYC docs & portfolio CSV exports */}
      {dashboardTab === 'drive' && (
        <GoogleDriveVault
          title="My Google Drive Document Vault"
          subtitle="Upload KYC documents, store statements, or export your portfolio snapshot straight to your Google Drive."
          exportCsvLabel="Export Portfolio CSV"
          buildExportCsv={() => {
            const rows: string[] = [
              'Type,Asset/Title,Quantity,Price/AmountUSD,Status',
              ...holdings.map((h) => {
                const live = markets.find((m) => m.symbol === h.assetSymbol)?.price ?? h.avgCostUsd;
                return `Holding,${h.assetSymbol},${h.quantity},${(h.quantity * live).toFixed(2)},Active`;
              }),
              ...transactions.slice(0, 50).map(
                (t) =>
                  `Transaction,"${t.title.replace(/"/g, '""')}",1,${t.amountUsd.toFixed(2)},${t.status}`
              ),
            ];
            return {
              filename: `${supportSettings.brokerName.replace(/\s+/g, '_')}_Portfolio_${new Date()
                .toISOString()
                .slice(0, 10)}.csv`,
              content: rows.join('\n'),
            };
          }}
        />
      )}

      {/* Settings Tab: Full Customer Settings + Optional Passport/Driver's License Upload */}
      {dashboardTab === 'settings' && (
        <CustomerSettingsPanel
          user={user}
          profile={profile}
          onNavigate={(v) => onNavigate(v)}
        />
      )}

      {/* Main 2-Column Modern Bento Grid: Profile & Security + All Enquiries Center */}
      {(dashboardTab === 'overview' || dashboardTab === 'enquiries') && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Profile, Security Posture & Quick Actions */}
        {dashboardTab === 'overview' && (
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Identity &amp; Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Keep your legal account name current
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  user.emailVerified
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {user.emailVerified ? 'Verified' : 'Standard'}
              </span>
            </div>

            <form onSubmit={handleSaveName} className="space-y-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Legal / Display Name
              </label>
              <div className="flex gap-2.5">
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.displayNameMax}
                  value={displayNameDraft}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {savingProfile ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>

            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <KeyRound className="w-4 h-4 text-amber-500" />
                  <span>Multi-Factor Auth</span>
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {profile?.mfaEnabled ? profile.mfaMethod.toUpperCase() : 'Off'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Fingerprint className="w-4 h-4 text-amber-500" />
                  <span>Biometric Mobile</span>
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {profile?.biometricEnrolled ? 'Enrolled' : 'Not Enrolled'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-amber-500" />
                  <span>Linked Wallets</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {wallets.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <TrendingUp className="w-4 h-4 text-amber-500" />
                  <span>Orders Placed</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {trades.length}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Account Actions Grid */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick Access
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Wallet & MFA', icon: Wallet, action: () => onNavigate('wallet') },
                { label: 'Trading Terminal', icon: TrendingUp, action: () => onNavigate('trading') },
                { label: 'Trading Bots', icon: Bot, action: () => onNavigate('bots') },
                { label: 'Account Settings', icon: Settings, action: () => setDashboardTab('settings') },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/60 transition-colors text-left"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                      <Icon className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Right Column: Complete Client Enquiries Center */}
        <div
          className={`${
            dashboardTab === 'enquiries' ? 'lg:col-span-12' : 'lg:col-span-7'
          } bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden`}
        >
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Client Enquiries Center
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  KYC upgrades, deposits, withdrawals, bot setup, security, and general enquiries
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
              <button
                type="button"
                onClick={() => setEnquiryTab('new')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  enquiryTab === 'new'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Submit Enquiry
              </button>
              <button
                type="button"
                onClick={() => setEnquiryTab('submitted')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  enquiryTab === 'submitted'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                My Enquiries ({tickets.length})
              </button>
            </div>
          </div>

          {enquiryTab === 'new' ? (
            <form onSubmit={handleSubmitProfileEnquiry} className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Enquiry Type *
                  </label>
                  <select
                    value={enqTopic}
                    onChange={(e) => setEnqTopic(e.target.value as EnquiryTopic)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(ENQUIRY_TOPIC_CATEGORY) as EnquiryTopic[]).map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={enqPriority}
                    onChange={(e) => setEnqPriority(e.target.value as 'normal' | 'urgent')}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="normal">Standard Review</option>
                    <option value="urgent">Urgent Priority</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Phone Number (with country code) *
                  </label>
                  <input
                    type="tel"
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value)}
                    placeholder="+1 212 555 0198"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Country / Tax Residency *
                  </label>
                  <input
                    type="text"
                    value={enqCountry}
                    onChange={(e) => setEnqCountry(e.target.value)}
                    placeholder="United States"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Date of Birth (for KYC enquiries)
                  </label>
                  <input
                    type="date"
                    value={enqDob}
                    onChange={(e) => setEnqDob(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Account Type
                  </label>
                  <select
                    value={enqAccountType}
                    onChange={(e) =>
                      setEnqAccountType(
                        e.target.value as 'Individual' | 'Corporate / Institutional' | 'Portfolio Manager'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Individual">Individual</option>
                    <option value="Corporate / Institutional">Corporate / Institutional</option>
                    <option value="Portfolio Manager">Portfolio Manager</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Expected Funding Range
                  </label>
                  <select
                    value={enqFunding}
                    onChange={(e) => setEnqFunding(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Under $1,000">Under $1,000</option>
                    <option value="$1,000 – $10,000">$1,000 – $10,000</option>
                    <option value="$10,000 – $50,000">$10,000 – $50,000</option>
                    <option value="$50,000 – $250,000">$50,000 – $250,000</option>
                    <option value="$250,000+">$250,000+</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Source of Funds
                  </label>
                  <select
                    value={enqSourceOfFunds}
                    onChange={(e) => setEnqSourceOfFunds(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Employment / Salary">Employment / Salary</option>
                    <option value="Business Revenue">Business Revenue</option>
                    <option value="Investment Returns">Investment Returns</option>
                    <option value="Savings / Treasury">Savings / Treasury</option>
                    <option value="Other Verified Source">Other Verified Source</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Enquiry Subject
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.ticketSubjectMax}
                  value={enqSubject}
                  onChange={(e) => setEnqSubject(e.target.value)}
                  placeholder="Optional concise summary..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Enquiry Details *
                </label>
                <textarea
                  rows={3}
                  maxLength={650}
                  value={enqNotes}
                  onChange={(e) => setEnqNotes(e.target.value)}
                  placeholder="Describe your request — verification upgrade, wire confirmation, withdrawal check, bot configuration, or wallet issue..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Direct desk email:{' '}
                  <a
                    href={`mailto:${supportSettings.supportEmail}`}
                    className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
                  >
                    {supportSettings.supportEmail}
                  </a>
                </p>
                <button
                  type="submit"
                  disabled={submittingEnquiry}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingEnquiry ? 'Submitting...' : 'Submit Enquiry to Desk'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="p-5 sm:p-6 space-y-3 max-h-[540px] overflow-y-auto">
              {tickets.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    No enquiries submitted yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Submit a KYC, deposit, withdrawal, bot, or support enquiry to track updates here.
                  </p>
                </div>
              ) : (
                tickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {t.subject}
                      </span>
                      <span
                        className={`font-semibold uppercase text-[10px] ${
                          t.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : t.status === 'in_progress'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.category} · {t.assignedDesk} · {formatDateTime(t.updatedAt || t.createdAt)}
                    </p>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                      {t.lastMessage}
                    </pre>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Personal Account History — Strictly Private to Signed-In Owner */}
      {(dashboardTab === 'overview' || dashboardTab === 'history') && (
      <div className="space-y-3">
        {unreadCount > 0 && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-amber-800 dark:text-amber-200">
              <Bell className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                You have {unreadCount} unread administrator update{unreadCount === 1 ? '' : 's'} in your personal history below.
              </span>
            </span>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              Mark All Read
            </button>
          </div>
        )}
        <SettlementHistoryBoard
          embedded
          user={user}
          profile={profile}
          trades={trades}
          transactions={transactions}
          onRequireSignIn={onRequireSignIn}
          onNavigate={onNavigate}
        />
      </div>
      )}

      {/* Admin-Only Live Account Holders Directory */}
      {isAuthorizedAdmin && (
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Account Holders Directory ({directoryStats.total})
                </h2>
              </div>
              <div className="flex flex-wrap gap-5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>Active: {directoryStats.active}</span>
                <span>Institutional: {directoryStats.institutional}</span>
                <span>USD Custody: {formatUsd(directoryStats.totalCustodyCash)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter account holders..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
                {(['all', 'Tier 1', 'Tier 2', 'Institutional'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      tierFilter === tier
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tier === 'all' ? 'All Tiers' : tier}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Holder</th>
                  <th className="py-3 px-4 font-medium">MFA / Bio</th>
                  <th className="py-3 px-4 font-medium text-right">Cash USD</th>
                  <th className="py-3 px-4 font-medium">KYC Tier</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {filteredHolders.map((h) => (
                  <tr key={h.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {h.displayName}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{h.email}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {h.mfaEnabled ? h.mfaMethod.toUpperCase() : 'No MFA'} ·{' '}
                      {h.biometricEnrolled ? 'Bio' : 'Standard'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatUsd(h.cashUsdBalance)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={h.kycTier}
                        onChange={(e) =>
                          handleAdminHolderUpdate(h, { kycTier: e.target.value as KycTier })
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Tier 1">Tier 1</option>
                        <option value="Tier 2">Tier 2</option>
                        <option value="Institutional">Institutional</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={h.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()}
                        value={h.role}
                        onChange={(e) =>
                          handleAdminHolderUpdate(h, { role: e.target.value as UserRole })
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="trader">Trader</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={h.status}
                        onChange={(e) =>
                          handleAdminHolderUpdate(h, { status: e.target.value as AccountStatus })
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="active">Active</option>
                        <option value="restricted">Restricted</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
