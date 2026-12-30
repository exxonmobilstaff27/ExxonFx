import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { buildFirestoreErrorInfo, db, OperationType } from '../lib/firebase';
import { formatAssetQty, formatUsd } from '../lib/marketData';
import type {
  CustomerTransaction,
  TradeOrder,
  UserAccount,
} from '../types/broker';

interface SettlementHistoryBoardProps {
  user: User | null;
  profile: UserAccount | null;
  trades: TradeOrder[];
  transactions: CustomerTransaction[];
  onRequireSignIn: () => void;
  onNavigate: (
    view: 'trading' | 'wallet' | 'mobile' | 'support' | 'admin' | 'advertising' | 'account_holders',
    pair?: string
  ) => void;
  embedded?: boolean;
}

type HistoryFilter = 'all' | 'pending' | 'successful' | 'confirmed' | 'attention';

type HistoryBucket = 'pending' | 'successful' | 'confirmed' | 'attention';

interface UnifiedHistoryRow {
  id: string;
  source: 'transaction' | 'trade';
  refCode: string;
  title: string;
  detail: string;
  category: string;
  amountUsd: number;
  amountSignedPrefix: '' | '+' | '-';
  timestampSec: number;
  rawStatus: string;
  bucket: HistoryBucket;
  isConfirmed: boolean;
  canConfirm: boolean;
  pair?: string;
}

function getSeconds(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds);
  }
  return 0;
}

function formatDateTime(sec: number): string {
  if (!sec) return 'Just now';
  return new Date(sec * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SettlementHistoryBoard: React.FC<SettlementHistoryBoardProps> = ({
  user,
  profile,
  trades,
  transactions,
  onRequireSignIn,
  onNavigate,
  embedded = false,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const unifiedRows = useMemo<UnifiedHistoryRow[]>(() => {
    const txRows: UnifiedHistoryRow[] = transactions.map((tx) => {
      const isPending = tx.status === 'pending';
      const isAttention = tx.status === 'flagged' || tx.status === 'rejected';
      const isConfirmed =
        !isPending &&
        !isAttention &&
        (tx.readByUser || tx.status === 'info');
      const bucket: HistoryBucket = isPending
        ? 'pending'
        : isAttention
        ? 'attention'
        : isConfirmed
        ? 'confirmed'
        : 'successful';

      const prefix: '' | '+' | '-' =
        tx.amountUsd <= 0
          ? ''
          : tx.type === 'deposit' || tx.type === 'admin_credit'
          ? '+'
          : tx.type === 'withdrawal' || tx.type === 'admin_debit'
          ? '-'
          : '';

      return {
        id: `tx_${tx.id}`,
        source: 'transaction',
        refCode: tx.id.slice(0, 8).toUpperCase(),
        title: tx.title,
        detail: tx.detail,
        category: tx.type.replace('_', ' '),
        amountUsd: tx.amountUsd,
        amountSignedPrefix: prefix,
        timestampSec: getSeconds(tx.updatedAt) || getSeconds(tx.createdAt),
        rawStatus: tx.status,
        bucket,
        isConfirmed,
        canConfirm: !tx.readByUser && !isPending && !isAttention,
      };
    });

    const tradeRows: UnifiedHistoryRow[] = trades.map((tr) => {
      const isPending = tr.status === 'open' || tr.status === 'pending';
      const isAttention = tr.status === 'flagged' || tr.status === 'cancelled';
      const isSuccessful = tr.status === 'filled';
      const bucket: HistoryBucket = isPending
        ? 'pending'
        : isAttention
        ? 'attention'
        : 'successful';

      return {
        id: `tr_${tr.id}`,
        source: 'trade',
        refCode: tr.id.slice(0, 8).toUpperCase(),
        title: `${tr.side.toUpperCase()} ${formatAssetQty(tr.quantity)} ${tr.baseAsset}`,
        detail:
          tr.complianceNote ||
          `${tr.orderType.replace('_', '-').toUpperCase()} order on ${tr.pair} at ${formatUsd(tr.priceUsd)}`,
        category: `trade · ${tr.side}`,
        amountUsd: tr.totalUsd,
        amountSignedPrefix: tr.side === 'sell' ? '+' : '',
        timestampSec: getSeconds(tr.updatedAt) || getSeconds(tr.createdAt),
        rawStatus: tr.status,
        bucket,
        isConfirmed: isSuccessful,
        canConfirm: false,
        pair: tr.pair,
      };
    });

    return [...txRows, ...tradeRows].sort((a, b) => b.timestampSec - a.timestampSec);
  }, [transactions, trades]);

  const stats = useMemo(() => {
    const pendingItems = unifiedRows.filter((r) => r.bucket === 'pending');
    const successfulItems = unifiedRows.filter(
      (r) => r.rawStatus === 'completed' || r.rawStatus === 'filled'
    );
    const confirmedItems = unifiedRows.filter((r) => r.isConfirmed);

    return {
      pendingCount: pendingItems.length,
      pendingVolume: pendingItems.reduce((sum, r) => sum + r.amountUsd, 0),
      successfulCount: successfulItems.length,
      successfulVolume: successfulItems.reduce((sum, r) => sum + r.amountUsd, 0),
      confirmedCount: confirmedItems.length,
      confirmedVolume: confirmedItems.reduce((sum, r) => sum + r.amountUsd, 0),
      attentionCount: unifiedRows.filter((r) => r.bucket === 'attention').length,
    };
  }, [unifiedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRows.filter((r) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'pending'
          ? r.bucket === 'pending'
          : filter === 'successful'
          ? r.rawStatus === 'completed' || r.rawStatus === 'filled'
          : filter === 'confirmed'
          ? r.isConfirmed
          : r.bucket === 'attention';

      const matchesSearch =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q) ||
        r.refCode.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [unifiedRows, filter, searchQuery]);

  const handleConfirmEntry = async (row: UnifiedHistoryRow) => {
    if (!user || row.source !== 'transaction') return;
    const rawId = row.id.replace(/^tx_/, '');
    setConfirmingId(row.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'users', user.uid, 'transactions', rawId), {
        readByUser: true,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'success',
        text: `Reference ${row.refCode} confirmed and recorded in your history.`,
      });
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/transactions/${rawId}`
      );
      console.error('Firestore Error:', JSON.stringify(info));
      setFeedback({
        type: 'error',
        text: 'Could not confirm this entry right now. Please try again.',
      });
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <section className={embedded ? 'space-y-5' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6'}>
      {/* Page Lead */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            ExxonFx · Personal Settlement Ledger
          </p>
          {embedded ? (
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              My Pending, Successful &amp; Confirmed History
            </h2>
          ) : (
            <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Pending, Successful &amp; Confirmed History
            </h1>
          )}
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Private to your account — track your pending requests, settled trades and transfers, and confirmed desk updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!user ? (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Sign In to View History</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('trading')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Trade Markets</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Deposit / Withdraw
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3-Column Interactive Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`text-left p-6 transition-colors ${
            filter === 'pending'
              ? 'bg-amber-50 dark:bg-amber-500/10'
              : 'bg-white dark:bg-[#11151C] hover:bg-slate-50 dark:hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-amber-700 dark:text-amber-400">Pending</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {user ? stats.pendingCount : 0}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {user ? `${formatUsd(stats.pendingVolume)} awaiting settlement` : 'Awaiting approval or fill'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('successful')}
          className={`text-left p-6 transition-colors ${
            filter === 'successful'
              ? 'bg-emerald-50 dark:bg-emerald-500/10'
              : 'bg-white dark:bg-[#11151C] hover:bg-slate-50 dark:hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-emerald-700 dark:text-emerald-400">Successful</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {user ? stats.successfulCount : 0}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {user ? `${formatUsd(stats.successfulVolume)} completed & settled` : 'Completed trades & transfers'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('confirmed')}
          className={`text-left p-6 transition-colors ${
            filter === 'confirmed'
              ? 'bg-slate-100 dark:bg-slate-800/70'
              : 'bg-white dark:bg-[#11151C] hover:bg-slate-50 dark:hover:bg-slate-800/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-800 dark:text-slate-200">Confirmed</span>
            <ShieldCheck className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {user ? stats.confirmedCount : 0}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {user ? `${formatUsd(stats.confirmedVolume)} verified records` : 'Verified & acknowledged history'}
          </p>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filterable Settlement History Table */}
      <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            {(
              [
                { id: 'all', label: `All (${user ? unifiedRows.length : 0})` },
                { id: 'pending', label: `Pending (${user ? stats.pendingCount : 0})` },
                { id: 'successful', label: `Successful (${user ? stats.successfulCount : 0})` },
                { id: 'confirmed', label: `Confirmed (${user ? stats.confirmedCount : 0})` },
                ...(stats.attentionCount > 0
                  ? [{ id: 'attention' as const, label: `Flagged / Declined (${stats.attentionCount})` }]
                  : []),
              ] as Array<{ id: HistoryFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference or activity..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {!user ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Your personal settlement ledger is ready
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Sign in with Email or Gmail to view live pending requests, successful trades and transfers, and confirmed desk updates tied to your account.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onRequireSignIn}
                className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors"
              >
                Log In or Open Account
              </button>
            </div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No {filter === 'all' ? '' : `${filter} `}history records yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {profile?.status !== 'active'
                ? `Your account status is currently ${profile?.status}. Any desk updates will appear here immediately.`
                : 'Place a trade or submit a deposit/withdrawal request to populate your pending, successful, and confirmed history.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('trading')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
              >
                Place First Order
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Submit Deposit Request
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 font-medium">Reference</th>
                  <th className="py-3 px-5 font-medium">Activity</th>
                  <th className="py-3 px-5 font-medium hidden md:table-cell">Type</th>
                  <th className="py-3 px-5 font-medium text-right">Amount</th>
                  <th className="py-3 px-5 font-medium hidden sm:table-cell">Date</th>
                  <th className="py-3 px-5 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {filteredRows.slice(0, 25).map((row) => {
                  const statusLabel =
                    row.bucket === 'pending'
                      ? row.rawStatus === 'open'
                        ? 'Pending Fill'
                        : 'Pending'
                      : row.bucket === 'attention'
                      ? row.rawStatus
                      : row.isConfirmed
                      ? 'Confirmed'
                      : 'Successful';

                  return (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-5 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.refCode}
                      </td>
                      <td className="py-3 px-5 max-w-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {row.title}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {row.detail}
                        </p>
                      </td>
                      <td className="py-3 px-5 capitalize text-slate-600 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.amountUsd > 0
                          ? `${row.amountSignedPrefix}${formatUsd(row.amountUsd)}`
                          : '—'}
                      </td>
                      <td className="py-3 px-5 font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                        {formatDateTime(row.timestampSec)}
                      </td>
                      <td className="py-3 px-5 font-semibold capitalize whitespace-nowrap">
                        <span
                          className={
                            row.bucket === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : row.bucket === 'attention'
                              ? 'text-rose-600 dark:text-rose-400'
                              : row.isConfirmed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {row.canConfirm ? (
                          <button
                            type="button"
                            disabled={confirmingId === row.id}
                            onClick={() => handleConfirmEntry(row)}
                            className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-medium hover:opacity-90 disabled:opacity-50"
                          >
                            {confirmingId === row.id ? 'Confirming...' : 'Confirm'}
                          </button>
                        ) : row.pair ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('trading', row.pair)}
                            className="text-amber-600 dark:text-amber-400 font-medium hover:underline"
                          >
                            View Pair
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('account_holders')}
                            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium"
                          >
                            Details
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
