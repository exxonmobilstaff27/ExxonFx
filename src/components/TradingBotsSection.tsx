import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  Bot,
  CheckCircle2,
  Pause,
  Play,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';
import { buildFirestoreErrorInfo, db, OperationType } from '../lib/firebase';
import { formatUsd } from '../lib/marketData';
import type { MarketAsset, UserAccount } from '../types/broker';
import { MarketSignalBar } from './MarketSignalBar';
import { AutonomousBotConsole } from './AutonomousBotConsole';

export interface TradingBotSpec {
  id: string;
  name: string;
  priceUsd: number;
  billingLabel: string;
  strategyType: string;
  pairs: string[];
  riskLevel: 'Conservative' | 'Moderate' | 'Active';
  description: string;
  safeguardRule: string;
}

export const TRADING_BOTS_CATALOG: TradingBotSpec[] = [
  {
    id: 'dca_accumulator',
    name: 'DCA Accumulator Bot',
    priceUsd: 149,
    billingLabel: 'One-time license',
    strategyType: 'Scheduled Buying',
    pairs: ['BTC/USD', 'ETH/USD', 'SOL/USD'],
    riskLevel: 'Conservative',
    description:
      'Automates recurring fixed-USD spot buys at user-defined intervals to average entry cost over time without chasing sudden spikes.',
    safeguardRule: 'Daily spend cap & pause toggle',
  },
  {
    id: 'stop_guard',
    name: 'Stop-Guard Execution Bot',
    priceUsd: 129,
    billingLabel: 'One-time license',
    strategyType: 'Risk Protection',
    pairs: ['BTC/USD', 'ETH/USD', 'SOL/USD', 'XRP/USD'],
    riskLevel: 'Conservative',
    description:
      'Places trailing stop-limit orders automatically to help protect open holdings when market prices drop below your threshold.',
    safeguardRule: 'Strict max drawdown exit rule',
  },
  {
    id: 'gridline_spot',
    name: 'Gridline Spot Bot',
    priceUsd: 199,
    billingLabel: 'One-time license',
    strategyType: 'Range Grid',
    pairs: ['BTC/USD', 'ETH/USD'],
    riskLevel: 'Moderate',
    description:
      'Staggers buy-low and sell-high limit orders evenly inside your chosen price band to capture sideways volatility.',
    safeguardRule: 'Upper & lower price band shutoff',
  },
  {
    id: 'balanced_index',
    name: 'Balanced Index Bot',
    priceUsd: 249,
    billingLabel: 'One-time license',
    strategyType: 'Portfolio Rebalance',
    pairs: ['BTC/USD', 'ETH/USD', 'SOL/USD', 'LINK/USD'],
    riskLevel: 'Moderate',
    description:
      'Monitors portfolio allocation percentages and automatically rebalances back to your target weights on threshold drift.',
    safeguardRule: 'Minimum order threshold & fee guard',
  },
  {
    id: 'momentum_breakout',
    name: 'Momentum Range Bot',
    priceUsd: 299,
    billingLabel: 'One-time license',
    strategyType: 'High / Low Signal Rules',
    pairs: ['ETH/USD', 'SOL/USD', 'AVAX/USD'],
    riskLevel: 'Active',
    description:
      'Triggers limit entries or exits when assets cross your configured High or Low range signal levels with volume confirmation.',
    safeguardRule: 'Hard stop-loss & position sizing limit',
  },
  {
    id: 'spread_capture',
    name: 'Spread Capture Bot',
    priceUsd: 349,
    billingLabel: 'One-time license',
    strategyType: 'Maker Limit Orders',
    pairs: ['BTC/USD', 'ETH/USD'],
    riskLevel: 'Active',
    description:
      'Posts passive bid and ask limit orders near the order book midpoint to manage entry slippage on liquid trading pairs.',
    safeguardRule: 'Spread width check & inventory cap',
  },
];

interface OwnedBotState {
  botId: string;
  active: boolean;
  purchasedAt: string;
}

interface TradingBotsSectionProps {
  user: User | null;
  profile: UserAccount | null;
  markets: MarketAsset[];
  previewOnly?: boolean;
  onRequireSignIn: () => void;
  onNavigate: (view: 'trading' | 'wallet' | 'bots', pair?: string) => void;
}

function getStorageKey(uid: string | null): string {
  return `jp_owned_bots_${uid ?? 'guest'}`;
}

export const TradingBotsSection: React.FC<TradingBotsSectionProps> = ({
  user,
  profile,
  markets,
  previewOnly = false,
  onRequireSignIn,
  onNavigate,
}) => {
  const [selectedPair, setSelectedPair] = useState<string>(markets[0]?.pair ?? 'BTC/USD');
  const [riskFilter, setRiskFilter] = useState<'all' | 'Conservative' | 'Moderate' | 'Active'>('all');
  const [ownedBots, setOwnedBots] = useState<OwnedBotState[]>([]);
  const [confirmBot, setConfirmBot] = useState<TradingBotSpec | null>(null);
  const [riskAccepted, setRiskAccepted] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getStorageKey(user?.uid ?? null));
      if (raw) {
        const parsed = JSON.parse(raw) as OwnedBotState[];
        if (Array.isArray(parsed)) setOwnedBots(parsed);
      } else {
        setOwnedBots([]);
      }
    } catch {
      setOwnedBots([]);
    }
  }, [user?.uid]);

  const persistOwnedBots = (next: OwnedBotState[]) => {
    setOwnedBots(next);
    try {
      window.localStorage.setItem(getStorageKey(user?.uid ?? null), JSON.stringify(next));
    } catch {
      // Storage unavailable
    }
  };

  const filteredBots = useMemo(() => {
    if (riskFilter === 'all') return TRADING_BOTS_CATALOG;
    return TRADING_BOTS_CATALOG.filter((b) => b.riskLevel === riskFilter);
  }, [riskFilter]);

  const isOwned = (botId: string) => ownedBots.find((b) => b.botId === botId);

  const handleBuyClick = (bot: TradingBotSpec) => {
    setFeedback(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }
    if (isOwned(bot.id)) {
      onNavigate('trading', bot.pairs[0]);
      return;
    }
    setRiskAccepted(false);
    setConfirmBot(bot);
  };

  const handleConfirmPurchase = async () => {
    if (!confirmBot || !user || !profile) return;
    if (!riskAccepted) {
      setFeedback({
        type: 'error',
        text: 'Please acknowledge the automated trading risk disclosure before purchasing.',
      });
      return;
    }
    if (profile.status !== 'active') {
      setFeedback({
        type: 'error',
        text: `Your account status is ${profile.status}. Contact 24/7 support before purchasing a bot.`,
      });
      return;
    }
    if (profile.cashUsdBalance < confirmBot.priceUsd) {
      setFeedback({
        type: 'error',
        text: `Insufficient USD balance (${formatUsd(profile.cashUsdBalance)}). Deposit at least ${formatUsd(confirmBot.priceUsd)} in Wallet & MFA.`,
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      const nextCash = Number((profile.cashUsdBalance - confirmBot.priceUsd).toFixed(2));

      batch.update(doc(db, 'users', user.uid), {
        cashUsdBalance: Math.max(0, nextCash),
        updatedAt: serverTimestamp(),
      });

      const txRef = doc(collection(db, 'users', user.uid, 'transactions'));
      batch.set(txRef, {
        userId: user.uid,
        type: 'withdrawal',
        title: `Bot License: ${confirmBot.name}`,
        detail: `${confirmBot.strategyType} (${confirmBot.pairs.join(', ')}). Automated rule-based execution license activated.`,
        amountUsd: confirmBot.priceUsd,
        status: 'completed',
        performedBy: (profile.email || user.email || 'client').slice(0, 200),
        performedByRole: 'client',
        readByUser: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const nextOwned: OwnedBotState[] = [
        ...ownedBots.filter((b) => b.botId !== confirmBot.id),
        {
          botId: confirmBot.id,
          active: true,
          purchasedAt: new Date().toISOString(),
        },
      ];
      persistOwnedBots(nextOwned);

      setFeedback({
        type: 'success',
        text: `${confirmBot.name} purchased for ${formatUsd(confirmBot.priceUsd)} and logged to your Confirmed History.`,
      });
      setConfirmBot(null);
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.WRITE, `users/${user.uid}/transactions`);
      console.error('Firestore Error:', JSON.stringify(info));
      setFeedback({
        type: 'error',
        text: 'Unable to complete purchase right now. Confirm your balance and try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBot = (botId: string) => {
    const next = ownedBots.map((b) => (b.botId === botId ? { ...b, active: !b.active } : b));
    persistOwnedBots(next);
  };

  if (previewOnly) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-1">
              Autonomous Algorithmic Engine · Transparent Pricing
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Trading Bots &amp; Live Strategy Engine
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Watch our self-running algorithmic strategy console evaluate live markets continuously below, or select a bot license with built-in risk limits.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bots')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Browse All 6 Bots</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <AutonomousBotConsole markets={markets} />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TRADING_BOTS_CATALOG.map((bot) => {
            const owned = isOwned(bot.id);
            return (
              <div
                key={bot.id}
                className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {bot.strategyType} · {bot.riskLevel}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {bot.name}
                      </h3>
                    </div>
                    <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatUsd(bot.priceUsd)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {bot.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {bot.pairs.join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('bots', bot.pairs[0])}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      owned
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:opacity-90'
                    }`}
                  >
                    {owned ? 'Manage Bot' : 'Buy Bot'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            ExxonFx Execution Store
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Trading Bots & Signal Controls
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
            One-time rule-based execution bots with transparent pricing, stop-loss limits, and live High / Low range signal monitoring.
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">Available USD Balance</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {user && profile ? formatUsd(profile.cashUsdBalance) : 'Sign in to buy'}
          </p>
        </div>
      </div>

      {/* Live High / Low Signal Bar */}
      <MarketSignalBar
        markets={markets}
        selectedPair={selectedPair}
        onSelectPair={setSelectedPair}
      />

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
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

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {(['all', 'Conservative', 'Moderate', 'Active'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setRiskFilter(level)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                riskFilter === level
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {level === 'all' ? 'All Bots (6)' : level}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          Owned Licenses: <strong className="font-mono text-slate-900 dark:text-slate-100">{ownedBots.length}</strong>
        </span>
      </div>

      {/* Bot Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredBots.map((bot) => {
          const owned = isOwned(bot.id);
          return (
            <div
              key={bot.id}
              className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bot.strategyType} · {bot.riskLevel} Risk
                    </p>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-2">
                      <Bot className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>{bot.name}</span>
                    </h2>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatUsd(bot.priceUsd)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {bot.billingLabel}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {bot.description}
                </p>

                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Supported Pairs</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                      {bot.pairs.join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Risk Control</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                      {bot.safeguardRule}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {owned ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleBot(bot.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                        owned.active
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {owned.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{owned.active ? 'Active — Pause' : 'Paused — Resume'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('trading', bot.pairs[0])}
                      aria-label={`Open ${bot.name} pair in terminal`}
                      className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBuyClick(bot)}
                    className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 transition-colors"
                  >
                    Buy {bot.name} — {formatUsd(bot.priceUsd)}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Risk Disclosure Banner */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151C] flex flex-wrap items-start justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-start gap-3 max-w-3xl">
          <ShieldCheck className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-900 dark:text-slate-100">Automated Trading Disclosure:</strong>{' '}
            ExxonFx bots execute strictly according to your configured price bands, order sizing, and stop-loss rules. No bot guarantees profit or eliminates market volatility risk.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Manage USD Balance
        </button>
      </div>

      {/* Purchase Confirmation Modal */}
      {confirmBot && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 shadow-2xl">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Confirm Bot License Purchase</p>
              <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {confirmBot.name}
              </h3>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">One-Time Price</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatUsd(confirmBot.priceUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Your Current Balance</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {formatUsd(profile?.cashUsdBalance ?? 0)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Remaining Balance</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatUsd(Math.max(0, (profile?.cashUsdBalance ?? 0) - confirmBot.priceUsd))}
                </span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={riskAccepted}
                onChange={(e) => setRiskAccepted(e.target.checked)}
                className="mt-0.5 rounded border-slate-400"
              />
              <span>
                I understand digital asset trading carries risk of loss and automated bots do not guarantee profits.
              </span>
            </label>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmBot(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmPurchase}
                className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
              >
                {busy ? 'Processing...' : `Confirm & Pay ${formatUsd(confirmBot.priceUsd)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
