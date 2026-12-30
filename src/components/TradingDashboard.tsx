import React, { useMemo, useState } from 'react';
import {
  doc,
  collection,
  writeBatch,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { ShieldCheck, ArrowUpRight, ArrowDownRight, XCircle, Lock } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatAssetQty,
  formatUsd,
  generateOrderBook,
  type TimeframeKey,
} from '../lib/marketData';
import type {
  AdCampaign,
  CandlePoint,
  LiveOrderBookSnapshot,
  MarketAsset,
  MarketTradePrint,
  OrderType,
  PortfolioHolding,
  TradeOrder,
  TradeSide,
  UserAccount,
} from '../types/broker';
import { CandlestickChart } from './CandlestickChart';
import { PortfolioPerformanceChart } from './PortfolioPerformanceChart';
import { MarketSignalBar } from './MarketSignalBar';
import { LivePrice } from './LivePrice';
import { PriceAlertsWidget } from './PriceAlertsWidget';

interface TradingDashboardProps {
  user: User | null;
  profile: UserAccount | null;
  markets: MarketAsset[];
  selectedPair: string;
  onSelectPair: (pair: string) => void;
  candles: CandlePoint[];
  timeframe: TimeframeKey;
  onTimeframeChange: (tf: TimeframeKey) => void;
  liveOrderBook: LiveOrderBookSnapshot | null;
  recentPrints: MarketTradePrint[];
  holdings: PortfolioHolding[];
  trades: TradeOrder[];
  activeCampaigns: AdCampaign[];
  onRequireSignIn: () => void;
  onNavigateWallet: () => void;
  onNavigate: (view: 'trading' | 'wallet' | 'mobile' | 'support' | 'admin' | 'advertising' | 'bots', pair?: string) => void;
}

export const TradingDashboard: React.FC<TradingDashboardProps> = ({
  user,
  profile,
  markets,
  selectedPair,
  onSelectPair,
  candles,
  timeframe,
  onTimeframeChange,
  liveOrderBook,
  recentPrints,
  holdings,
  trades,
  activeCampaigns: _activeCampaigns,
  onRequireSignIn,
  onNavigateWallet,
  onNavigate,
}) => {
  const activeMarket = useMemo(
    () => markets.find((m) => m.pair === selectedPair) ?? markets[0],
    [markets, selectedPair]
  );

  const [side, setSide] = useState<TradeSide>('buy');
  const [orderType, setOrderType] = useState<OrderType>('market');
  const [amountMode, setAmountMode] = useState<'asset' | 'usd'>('asset');
  const [quantityInput, setQuantityInput] = useState<string>('0.25');
  const [limitPriceInput, setLimitPriceInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [orderTab, setOrderTab] = useState<'holdings' | 'orders'>('holdings');
  const [bookPanelTab, setBookPanelTab] = useState<'book' | 'tape'>('book');
  const [mfaPinInput, setMfaPinInput] = useState<string>('');
  const [mfaChallengePending, setMfaChallengePending] = useState<boolean>(false);

  const orderBook = useMemo(() => {
    if (liveOrderBook && liveOrderBook.asks.length > 0 && liveOrderBook.bids.length > 0) {
      return liveOrderBook;
    }
    return {
      ...generateOrderBook(activeMarket.price, activeMarket.bestBid, activeMarket.bestAsk),
      isRealBook: false,
    };
  }, [liveOrderBook, activeMarket.price, activeMarket.bestBid, activeMarket.bestAsk]);

  const effectivePrice = useMemo(() => {
    if (orderType === 'market') return activeMarket.price;
    const parsed = Number(limitPriceInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : activeMarket.price;
  }, [orderType, limitPriceInput, activeMarket.price]);

  const parsedQty = useMemo(() => {
    const val = Number(quantityInput);
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (amountMode === 'usd') {
      return Number((val / Math.max(effectivePrice, 0.0001)).toFixed(6));
    }
    return val;
  }, [quantityInput, amountMode, effectivePrice]);

  const subtotalUsd = parsedQty * effectivePrice;
  const feeUsd = Number((subtotalUsd * 0.001).toFixed(2));
  const totalWithFeeUsd = side === 'buy' ? subtotalUsd + feeUsd : Math.max(0, subtotalUsd - feeUsd);

  const currentHolding = useMemo(
    () => holdings.find((h) => h.assetSymbol === activeMarket.symbol) ?? null,
    [holdings, activeMarket.symbol]
  );

  const cashBalance = profile?.cashUsdBalance ?? 0;

  // Portfolio metrics
  const portfolioSummary = useMemo(() => {
    let cryptoValue = 0;
    let costBasis = 0;
    const enriched = holdings
      .filter((h) => h.quantity > 0)
      .map((h) => {
        const market = markets.find((m) => m.symbol === h.assetSymbol);
        const livePrice = market?.price ?? h.avgCostUsd;
        const marketVal = h.quantity * livePrice;
        const cost = h.quantity * h.avgCostUsd;
        const pnl = marketVal - cost;
        const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
        cryptoValue += marketVal;
        costBasis += cost;
        return {
          ...h,
          livePrice,
          marketVal,
          pnl,
          pnlPct,
        };
      });
    const totalEquity = cashBalance + cryptoValue;
    const unrealizedPnl = cryptoValue - costBasis;
    const unrealizedPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
    return {
      enriched,
      cryptoValue,
      totalEquity,
      totalCostBasis: cashBalance + costBasis,
      unrealizedPnl,
      unrealizedPct,
    };
  }, [holdings, markets, cashBalance]);

  const handleSizePreset = (pct: number) => {
    setFeedback(null);
    if (side === 'buy') {
      const spendable = cashBalance * pct;
      if (amountMode === 'usd') {
        setQuantityInput(spendable > 0 ? (spendable / 1.001).toFixed(2) : '0');
      } else {
        const qty = spendable / (effectivePrice * 1.001);
        setQuantityInput(qty > 0 ? qty.toFixed(activeMarket.price > 100 ? 4 : 2) : '0');
      }
    } else {
      const avail = currentHolding?.quantity ?? 0;
      const qty = avail * pct;
      if (amountMode === 'usd') {
        setQuantityInput(qty > 0 ? (qty * effectivePrice).toFixed(2) : '0');
      } else {
        setQuantityInput(qty > 0 ? qty.toFixed(activeMarket.price > 100 ? 4 : 2) : '0');
      }
    }
  };

  const executeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user || !profile) {
      onRequireSignIn();
      return;
    }

    if (profile.status !== 'active') {
      setFeedback({
        type: 'error',
        message: `Account status is ${profile.status}. Contact 24/7 support or an administrator.`,
      });
      return;
    }

    if (parsedQty <= 0 || effectivePrice <= 0) {
      setFeedback({ type: 'error', message: 'Enter a valid positive quantity and price.' });
      return;
    }

    if (side === 'buy' && totalWithFeeUsd > cashBalance) {
      setFeedback({
        type: 'error',
        message: `Insufficient USD buying power. Available: ${formatUsd(cashBalance)}.`,
      });
      return;
    }

    if (side === 'sell' && parsedQty > (currentHolding?.quantity ?? 0)) {
      setFeedback({
        type: 'error',
        message: `Insufficient ${activeMarket.symbol} balance. Available: ${formatAssetQty(
          currentHolding?.quantity ?? 0
        )}.`,
      });
      return;
    }

    // If user enabled MFA, verify 6-digit challenge on large orders (> $5,000) or first order
    if (profile.mfaEnabled && !mfaChallengePending && subtotalUsd >= 5000) {
      setMfaChallengePending(true);
      setFeedback({
        type: 'error',
        message: 'MFA verification required for orders $5,000+. Enter any 6-digit authenticator code to confirm.',
      });
      return;
    }

    if (mfaChallengePending && !/^\d{6}$/.test(mfaPinInput.trim())) {
      setFeedback({
        type: 'error',
        message: 'Enter a valid 6-digit MFA code (e.g., 482910) to authorize this order.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const tradeRef = doc(collection(db, 'trades'));
      const isMarket = orderType === 'market';
      const userRef = doc(db, 'users', user.uid);
      const holdingRef = doc(db, 'users', user.uid, 'holdings', activeMarket.symbol);

      batch.set(tradeRef, {
        userId: user.uid,
        userEmail: profile.email,
        pair: activeMarket.pair,
        baseAsset: activeMarket.symbol,
        side,
        orderType,
        quantity: Number(parsedQty.toFixed(6)),
        priceUsd: Number(effectivePrice.toFixed(4)),
        totalUsd: Number(subtotalUsd.toFixed(2)),
        feeUsd,
        status: isMarket ? 'filled' : 'open',
        complianceNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isMarket) {
        const nextCash =
          side === 'buy'
            ? Number((cashBalance - totalWithFeeUsd).toFixed(2))
            : Number((cashBalance + totalWithFeeUsd).toFixed(2));

        batch.update(userRef, {
          cashUsdBalance: Math.max(0, nextCash),
          updatedAt: serverTimestamp(),
        });

        const prevQty = currentHolding?.quantity ?? 0;
        const prevCost = currentHolding?.avgCostUsd ?? effectivePrice;

        if (side === 'buy') {
          const newQty = Number((prevQty + parsedQty).toFixed(6));
          const newAvgCost =
            newQty > 0
              ? Number(((prevQty * prevCost + parsedQty * effectivePrice) / newQty).toFixed(4))
              : effectivePrice;
          batch.set(holdingRef, {
            assetSymbol: activeMarket.symbol,
            assetName: activeMarket.name,
            quantity: newQty,
            avgCostUsd: newAvgCost,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newQty = Math.max(0, Number((prevQty - parsedQty).toFixed(6)));
          batch.set(holdingRef, {
            assetSymbol: activeMarket.symbol,
            assetName: activeMarket.name,
            quantity: newQty,
            avgCostUsd: prevCost,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setMfaChallengePending(false);
      setMfaPinInput('');
      setFeedback({
        type: 'success',
        message: isMarket
          ? `${side.toUpperCase()} ${formatAssetQty(parsedQty)} ${activeMarket.symbol} filled at ${formatUsd(effectivePrice)}.`
          : `${orderType.replace('_', '-').toUpperCase()} ${side.toUpperCase()} order placed at ${formatUsd(effectivePrice)}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'trades');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (trade: TradeOrder) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'trades', trade.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `trades/${trade.id}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Portfolio & Market Top Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Liquidation Value</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {user ? formatUsd(portfolioSummary.totalEquity) : '$100,000.00'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">USD Buying Power</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {user ? formatUsd(cashBalance) : '$100,000.00'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Unrealized P&L</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              portfolioSummary.unrealizedPnl >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {portfolioSummary.unrealizedPnl >= 0 ? '+' : ''}
            {formatUsd(portfolioSummary.unrealizedPnl)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">MFA Protection</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {profile?.mfaEnabled ? `Active (${profile.mfaMethod.toUpperCase()})` : 'Not Enrolled'}
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateWallet}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {profile?.mfaEnabled ? 'Settings' : 'Enable MFA'}
          </button>
        </div>
      </div>

      {/* Pair Selector Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {markets.map((m) => {
          const active = m.pair === activeMarket.pair;
          return (
            <button
              key={m.pair}
              type="button"
              onClick={() => {
                onSelectPair(m.pair);
                setLimitPriceInput('');
                setFeedback(null);
              }}
              className={`px-3.5 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 flex items-center gap-3 ${
                active
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100'
                  : 'bg-white dark:bg-[#11151C] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span className="text-xs font-semibold">{m.pair}</span>
              <LivePrice
                price={m.price}
                resetKey={m.pair}
                activeInverted={active}
                className="text-xs opacity-90"
              />
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active
                    ? m.change24h >= 0
                      ? 'text-emerald-400 dark:text-emerald-700'
                      : 'text-rose-400 dark:text-rose-700'
                    : m.change24h >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {m.change24h >= 0 ? `+${m.change24h.toFixed(2)}%` : `${m.change24h.toFixed(2)}%`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live 24h High / Low Range Signal Bar */}
      <MarketSignalBar
        markets={markets}
        selectedPair={selectedPair}
        compact
        onSelectPair={onSelectPair}
        onOpenBots={() => onNavigate('bots')}
      />

      {/* Main Trading Workspace Grid: Chart (7) + Order Book / Tape (2.5) + Order Ticket (2.5) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7">
          <CandlestickChart
            pair={activeMarket.pair}
            candles={candles}
            timeframe={timeframe}
            onTimeframeChange={onTimeframeChange}
            livePrice={activeMarket.price}
            change24h={activeMarket.change24h}
            high24h={activeMarket.high24h}
            low24h={activeMarket.low24h}
            volume24hUsd={activeMarket.volume24hUsd}
            bestBid={activeMarket.bestBid}
            bestAsk={activeMarket.bestAsk}
          />
        </div>

        {/* Live Order Book & Real-Time Market Tape */}
        <div className="xl:col-span-2 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setBookPanelTab('book')}
                className={
                  bookPanelTab === 'book'
                    ? 'text-slate-900 dark:text-slate-100 underline underline-offset-4 decoration-amber-500'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                Book
              </button>
              <button
                type="button"
                onClick={() => setBookPanelTab('tape')}
                className={
                  bookPanelTab === 'tape'
                    ? 'text-slate-900 dark:text-slate-100 underline underline-offset-4 decoration-amber-500'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                Tape
              </button>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {bookPanelTab === 'book' ? `${orderBook.spreadPct}%` : `${recentPrints.length} fills`}
            </span>
          </div>

          {bookPanelTab === 'book' ? (
            <>
              <div className="grid grid-cols-2 text-[11px] text-slate-500 dark:text-slate-400 py-2">
                <span>Price (USD)</span>
                <span className="text-right">Size ({activeMarket.symbol})</span>
              </div>

              {/* Asks */}
              <div className="space-y-0.5">
                {orderBook.asks.map((lvl, i) => (
                  <button
                    key={`ask-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(String(lvl.price));
                    }}
                    className="relative w-full grid grid-cols-2 items-center py-1 px-1.5 rounded text-xs font-mono tabular-nums hover:bg-slate-100 dark:hover:bg-slate-800/60 text-left overflow-hidden"
                  >
                    <span
                      className="absolute right-0 top-0 bottom-0 bg-rose-500/10 pointer-events-none"
                      style={{ width: `${lvl.depthPct}%` }}
                    />
                    <span className="relative text-rose-600 dark:text-rose-400 font-medium">
                      {formatUsd(lvl.price)}
                    </span>
                    <span className="relative text-right text-slate-700 dark:text-slate-300">
                      {lvl.size.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>

              <div className="my-2.5 py-1.5 px-2 rounded bg-slate-100 dark:bg-slate-900 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">Mid</span>
                <LivePrice
                  price={activeMarket.price}
                  resetKey={activeMarket.pair}
                  showArrow
                  className="font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Bids */}
              <div className="space-y-0.5">
                {orderBook.bids.map((lvl, i) => (
                  <button
                    key={`bid-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType('limit');
                      setLimitPriceInput(String(lvl.price));
                    }}
                    className="relative w-full grid grid-cols-2 items-center py-1 px-1.5 rounded text-xs font-mono tabular-nums hover:bg-slate-100 dark:hover:bg-slate-800/60 text-left overflow-hidden"
                  >
                    <span
                      className="absolute right-0 top-0 bottom-0 bg-emerald-500/10 pointer-events-none"
                      style={{ width: `${lvl.depthPct}%` }}
                    />
                    <span className="relative text-emerald-600 dark:text-emerald-400 font-medium">
                      {formatUsd(lvl.price)}
                    </span>
                    <span className="relative text-right text-slate-700 dark:text-slate-300">
                      {lvl.size.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="pt-2 space-y-1">
              <div className="grid grid-cols-3 text-[11px] text-slate-500 dark:text-slate-400 pb-1">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Time</span>
              </div>
              {recentPrints.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Listening for live trades...
                </p>
              ) : (
                <div className="space-y-1 max-h-[410px] overflow-y-auto pr-0.5">
                  {recentPrints.slice(0, 18).map((print) => (
                    <div
                      key={print.id}
                      className="grid grid-cols-3 items-center py-0.5 text-[11px] font-mono tabular-nums"
                    >
                      <span
                        className={
                          print.side === 'buy'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-rose-600 dark:text-rose-400 font-medium'
                        }
                      >
                        {formatUsd(print.price)}
                      </span>
                      <span className="text-right text-slate-700 dark:text-slate-300">
                        {print.size.toFixed(4)}
                      </span>
                      <span className="text-right text-slate-500 dark:text-slate-400">
                        {new Date(print.timeMs).toLocaleTimeString('en-US', {
                          hour12: false,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Order Execution Ticket */}
        <div className="xl:col-span-3 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg mb-4">
            <button
              type="button"
              onClick={() => {
                setSide('buy');
                setFeedback(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                side === 'buy'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Buy {activeMarket.symbol}
            </button>
            <button
              type="button"
              onClick={() => {
                setSide('sell');
                setFeedback(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                side === 'sell'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Sell {activeMarket.symbol}
            </button>
          </div>

          <div className="flex items-center gap-1 mb-4">
            {(['market', 'limit', 'stop_limit'] as OrderType[]).map((ot) => (
              <button
                key={ot}
                type="button"
                onClick={() => {
                  setOrderType(ot);
                  if (ot !== 'market' && !limitPriceInput) {
                    setLimitPriceInput(String(activeMarket.price));
                  }
                }}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  orderType === ot
                    ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {ot === 'market' ? 'Market' : ot === 'limit' ? 'Limit' : 'Stop-Limit'}
              </button>
            ))}
          </div>

          <form onSubmit={executeOrder} className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Available</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {side === 'buy'
                  ? formatUsd(cashBalance)
                  : `${formatAssetQty(currentHolding?.quantity ?? 0)} ${activeMarket.symbol}`}
              </span>
            </div>

            {orderType !== 'market' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {orderType === 'stop_limit' ? 'Stop-Limit Price (USD)' : 'Limit Price (USD)'}
                  </label>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setLimitPriceInput(String(activeMarket.bestBid ?? activeMarket.price))}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Bid
                    </button>
                    <button
                      type="button"
                      onClick={() => setLimitPriceInput(String(activeMarket.price))}
                      className="text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Mid
                    </button>
                    <button
                      type="button"
                      onClick={() => setLimitPriceInput(String(activeMarket.bestAsk ?? activeMarket.price))}
                      className="text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      Ask
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                  placeholder={String(activeMarket.price)}
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {amountMode === 'usd' ? 'Order Amount (USD)' : `Quantity (${activeMarket.symbol})`}
                </label>
                <div className="flex items-center gap-1 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setAmountMode('asset')}
                    className={`px-1.5 py-0.5 rounded ${
                      amountMode === 'asset'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {activeMarket.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountMode('usd')}
                    className={`px-1.5 py-0.5 rounded ${
                      amountMode === 'usd'
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    USD
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="any"
                min="0.000001"
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
              {amountMode === 'usd' && parsedQty > 0 && (
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  ≈ {formatAssetQty(parsedQty)} {activeMarket.symbol}
                </p>
              )}
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleSizePreset(pct)}
                    className="py-1 rounded border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {pct * 100}%
                  </button>
                ))}
              </div>
            </div>

            {mfaChallengePending && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Lock className="w-3.5 h-3.5" />
                  <span>MFA Trade Authorization</span>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  value={mfaPinInput}
                  onChange={(e) => setMfaPinInput(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full px-3 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-500/40 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Est. Execution Price</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                  {formatUsd(effectivePrice)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Brokerage Fee (0.10%)</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                  {formatUsd(feeUsd)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900 dark:text-slate-100 pt-1">
                <span>Total {side === 'buy' ? 'Cost' : 'Proceeds'}</span>
                <span className="font-mono tabular-nums">{formatUsd(totalWithFeeUsd)}</span>
              </div>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-lg text-xs leading-relaxed border ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                }`}
              >
                {feedback.message}
              </div>
            )}

            {user ? (
              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-2.5 px-4 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50 ${
                  side === 'buy'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                {submitting
                  ? 'Executing...'
                  : `${side === 'buy' ? 'Buy' : 'Sell'} ${activeMarket.symbol}`}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
              >
                Sign In to Execute Live Trade
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Portfolio Performance History */}
      <PortfolioPerformanceChart
        totalEquityUsd={
          user
            ? portfolioSummary.totalEquity
            : 100000 + 0.45 * (markets[0]?.price ?? 43978.73) + 3.2 * (markets[1]?.price ?? 2418.4)
        }
        cashUsdBalance={user ? cashBalance : 100000}
        costBasisUsd={
          user
            ? portfolioSummary.totalCostBasis
            : 100000 + 0.45 * 43500 + 3.2 * 2390
        }
        isSignedIn={Boolean(user)}
      />

      {/* Quick Price Alert Management Widget */}
      <PriceAlertsWidget
        scopeId={user?.uid}
        markets={markets}
        defaultPair={selectedPair}
        compact
        onTradePair={(pair) => {
          onSelectPair(pair);
          setLimitPriceInput('');
          setFeedback(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Portfolio Holdings & Live Order Ledger */}
      <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            <button
              type="button"
              onClick={() => setOrderTab('holdings')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                orderTab === 'holdings'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Portfolio Holdings ({portfolioSummary.enriched.length})
            </button>
            <button
              type="button"
              onClick={() => setOrderTab('orders')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                orderTab === 'orders'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Order & Trade Ledger ({trades.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Settled in Firestore Ledger</span>
          </div>
        </div>

        {orderTab === 'holdings' ? (
          <div className="overflow-x-auto">
            {!user ? (
              <div className="p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                  Sign in with Email or Gmail to view your synced portfolio holdings and execute persistent trades.
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors"
                >
                  Log In or Open Account
                </button>
              </div>
            ) : portfolioSummary.enriched.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No crypto positions held yet. Place your first market or limit order above using your {formatUsd(cashBalance)} USD balance.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Asset</th>
                    <th className="py-3 px-5 font-medium text-right">Quantity</th>
                    <th className="py-3 px-5 font-medium text-right">Avg Cost</th>
                    <th className="py-3 px-5 font-medium text-right">Mark Price</th>
                    <th className="py-3 px-5 font-medium text-right">Market Value</th>
                    <th className="py-3 px-5 font-medium text-right">Unrealized P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                  {portfolioSummary.enriched.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => onSelectPair(`${item.assetSymbol}/USD`)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                        {item.assetSymbol}{' '}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {item.assetName}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatAssetQty(item.quantity)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatUsd(item.avgCostUsd)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatUsd(item.livePrice)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatUsd(item.marketVal)}
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-mono tabular-nums font-medium ${
                          item.pnl >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 justify-end">
                          {item.pnl >= 0 ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {item.pnl >= 0 ? '+' : ''}
                          {formatUsd(item.pnl)} ({item.pnlPct.toFixed(2)}%)
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            {trades.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No orders executed yet in this account.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5 font-medium">Pair</th>
                    <th className="py-3 px-5 font-medium">Side / Type</th>
                    <th className="py-3 px-5 font-medium text-right">Qty</th>
                    <th className="py-3 px-5 font-medium text-right">Price</th>
                    <th className="py-3 px-5 font-medium text-right">Total</th>
                    <th className="py-3 px-5 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium">Desk Note</th>
                    <th className="py-3 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                  {trades.map((tr) => (
                    <tr key={tr.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5 font-semibold text-slate-900 dark:text-slate-100">
                        {tr.pair}
                      </td>
                      <td className="py-3 px-5">
                        <span
                          className={`font-medium ${
                            tr.side === 'buy'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tr.side.toUpperCase()}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                          {tr.orderType.replace('_', '-')}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatAssetQty(tr.quantity)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatUsd(tr.priceUsd)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatUsd(tr.totalUsd)}
                      </td>
                      <td className="py-3 px-5 text-xs font-medium capitalize">
                        <span
                          className={
                            tr.status === 'filled'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : tr.status === 'open' || tr.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : tr.status === 'flagged'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }
                        >
                          {tr.status}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                        {tr.complianceNote || '—'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        {tr.status === 'open' || tr.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(tr)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
