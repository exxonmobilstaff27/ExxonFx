import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
} from 'lucide-react';
import type {
  MarketAsset,
  PortfolioHolding,
  TradeOrder,
  UserAccount,
} from '../types/broker';
import {
  formatAssetQty,
  formatUsd,
  generatePortfolioHistory,
  type PortfolioTimeframe,
} from '../lib/marketData';
import { LivePrice } from './LivePrice';
import { PriceAlertsWidget } from './PriceAlertsWidget';

interface PortfolioAnalyticsTabProps {
  user: User | null;
  profile: UserAccount | null;
  holdings: PortfolioHolding[];
  markets: MarketAsset[];
  trades: TradeOrder[];
  embedded?: boolean;
  onRequireSignIn: () => void;
  onNavigateTrading: (pair?: string) => void;
}

const TIMEFRAMES: PortfolioTimeframe[] = ['1D', '1W', '1M', '1Y', 'ALL'];

const ALLOCATION_COLORS = [
  '#F59E0B', // BTC / Primary amber
  '#38BDF8', // ETH / Sky
  '#10B981', // SOL / Emerald
  '#A78BFA', // Violet
  '#FB7185', // Rose
  '#2DD4BF', // Teal
  '#F97316', // Orange
  '#64748B', // Cash / Slate
];

interface RoiTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: {
      fullDate: string;
      portfolioRoiPct: number;
      benchmarkRoiPct: number;
      equity: number;
      periodReturnPct: number;
    };
  }>;
}

const RoiTooltip: React.FC<RoiTooltipProps> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-lg bg-white dark:bg-[#0D1016] border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 shadow-lg text-xs">
      <p className="text-slate-500 dark:text-slate-400 mb-1.5">{pt.fullDate}</p>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-600 dark:text-slate-300">Portfolio ROI</span>
          <span
            className={`font-semibold ${
              pt.portfolioRoiPct >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {pt.portfolioRoiPct >= 0 ? '+' : ''}
            {pt.portfolioRoiPct.toFixed(2)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-500 dark:text-slate-400">BTC Benchmark</span>
          <span className="text-amber-600 dark:text-amber-400 font-medium">
            {pt.benchmarkRoiPct >= 0 ? '+' : ''}
            {pt.benchmarkRoiPct.toFixed(2)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 pt-1 border-t border-slate-200 dark:border-slate-800">
          <span className="font-sans text-slate-500 dark:text-slate-400">Equity</span>
          <span className="text-slate-900 dark:text-slate-100 font-semibold">
            {formatUsd(pt.equity)}
          </span>
        </div>
      </div>
    </div>
  );
};

interface AssetBarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: {
      symbol: string;
      name: string;
      roiPct: number;
      pnlUsd: number;
      marketValue: number;
    };
  }>;
}

const AssetBarTooltip: React.FC<AssetBarTooltipProps> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  return (
    <div className="rounded-lg bg-white dark:bg-[#0D1016] border border-slate-200 dark:border-slate-700 px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {pt.symbol} · {pt.name}
      </p>
      <div className="space-y-0.5 font-mono tabular-nums">
        <p className={pt.roiPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
          ROI: {pt.roiPct >= 0 ? '+' : ''}
          {pt.roiPct.toFixed(2)}%
        </p>
        <p className="text-slate-600 dark:text-slate-300">
          P&amp;L: {pt.pnlUsd >= 0 ? '+' : ''}
          {formatUsd(pt.pnlUsd)}
        </p>
        <p className="text-slate-500 dark:text-slate-400">Value: {formatUsd(pt.marketValue)}</p>
      </div>
    </div>
  );
};

interface PeriodBarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: {
      label: string;
      fullDate: string;
      returnPct: number;
    };
  }>;
}

const PeriodBarTooltip: React.FC<PeriodBarTooltipProps> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  return (
    <div className="rounded-lg bg-white dark:bg-[#0D1016] border border-slate-200 dark:border-slate-700 px-3 py-2 shadow-lg text-xs">
      <p className="text-slate-500 dark:text-slate-400 mb-0.5">{pt.fullDate}</p>
      <p
        className={`font-mono tabular-nums font-semibold ${
          pt.returnPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {pt.returnPct >= 0 ? '+' : ''}
        {pt.returnPct.toFixed(2)}% period return
      </p>
    </div>
  );
};

export const PortfolioAnalyticsTab: React.FC<PortfolioAnalyticsTabProps> = ({
  user,
  profile,
  holdings,
  markets,
  trades,
  embedded = false,
  onRequireSignIn,
  onNavigateTrading,
}) => {
  const [timeframe, setTimeframe] = useState<PortfolioTimeframe>('1M');
  const [showBenchmark, setShowBenchmark] = useState<boolean>(true);

  const isPreview = !user || !profile;

  const analytics = useMemo(() => {
    const effectiveHoldings: PortfolioHolding[] = isPreview
      ? [
          {
            id: 'preview-btc',
            assetSymbol: 'BTC',
            assetName: 'Bitcoin',
            quantity: 0.45,
            avgCostUsd: 43500,
          },
          {
            id: 'preview-eth',
            assetSymbol: 'ETH',
            assetName: 'Ethereum',
            quantity: 3.2,
            avgCostUsd: 2390,
          },
          {
            id: 'preview-sol',
            assetSymbol: 'SOL',
            assetName: 'Solana',
            quantity: 42,
            avgCostUsd: 104.5,
          },
        ]
      : holdings.filter((h) => h.quantity > 0);

    const cashUsd = isPreview ? 100000 : profile?.cashUsdBalance ?? 0;

    let cryptoValue = 0;
    let cryptoCostBasis = 0;

    const enrichedAssets = effectiveHoldings
      .map((h) => {
        const market = markets.find((m) => m.symbol === h.assetSymbol);
        const livePrice = market?.price ?? h.avgCostUsd;
        const marketValue = h.quantity * livePrice;
        const costUsd = h.quantity * h.avgCostUsd;
        const pnlUsd = marketValue - costUsd;
        const roiPct = costUsd > 0 ? (pnlUsd / costUsd) * 100 : 0;
        cryptoValue += marketValue;
        cryptoCostBasis += costUsd;
        return {
          symbol: h.assetSymbol,
          name: h.assetName || market?.name || h.assetSymbol,
          pair: market?.pair ?? `${h.assetSymbol}/USD`,
          quantity: h.quantity,
          avgCostUsd: h.avgCostUsd,
          livePrice,
          change24h: market?.change24h ?? 0,
          marketValue,
          costUsd,
          pnlUsd,
          roiPct,
          weightPct: 0,
        };
      })
      .sort((a, b) => b.marketValue - a.marketValue);

    const totalEquity = cashUsd + cryptoValue;
    const totalCostBasis = cashUsd + cryptoCostBasis;
    const totalPnlUsd = cryptoValue - cryptoCostBasis;
    const totalRoiPct = totalCostBasis > 0 ? (totalPnlUsd / totalCostBasis) * 100 : 0;
    const cryptoRoiPct = cryptoCostBasis > 0 ? (totalPnlUsd / cryptoCostBasis) * 100 : 0;

    enrichedAssets.forEach((a) => {
      a.weightPct = totalEquity > 0 ? (a.marketValue / totalEquity) * 100 : 0;
    });

    const allocationSlices = [
      ...enrichedAssets.map((a, idx) => ({
        name: a.symbol,
        fullName: a.name,
        pair: a.pair,
        value: Number(a.marketValue.toFixed(2)),
        weightPct: Number(a.weightPct.toFixed(2)),
        color: ALLOCATION_COLORS[idx % (ALLOCATION_COLORS.length - 1)],
      })),
      ...(cashUsd > 0
        ? [
            {
              name: 'USD Cash',
              fullName: 'Liquid USD Reserve',
              pair: '',
              value: Number(cashUsd.toFixed(2)),
              weightPct: Number(((cashUsd / Math.max(totalEquity, 1)) * 100).toFixed(2)),
              color: ALLOCATION_COLORS[ALLOCATION_COLORS.length - 1],
            },
          ]
        : []),
    ];

    const filledTrades = trades.filter((t) => t.status === 'filled');
    const tradingVolumeUsd = filledTrades.reduce((acc, t) => acc + t.totalUsd, 0);
    const totalFeesUsd = filledTrades.reduce((acc, t) => acc + t.feeUsd, 0);

    return {
      cashUsd,
      cryptoValue,
      cryptoCostBasis,
      totalEquity,
      totalCostBasis,
      totalPnlUsd,
      totalRoiPct,
      cryptoRoiPct,
      enrichedAssets,
      allocationSlices,
      filledCount: filledTrades.length,
      tradingVolumeUsd,
      totalFeesUsd,
    };
  }, [isPreview, holdings, markets, profile, trades]);

  const roiSeriesData = useMemo(() => {
    const history = generatePortfolioHistory(
      analytics.totalEquity,
      analytics.totalCostBasis,
      timeframe
    );
    const baseEquity = history.startValue > 0 ? history.startValue : analytics.totalEquity;
    const baseBench = history.points[0]?.benchmark || analytics.totalCostBasis || baseEquity;

    const points = history.points.map((pt, idx) => {
      const prev = idx > 0 ? history.points[idx - 1].value : pt.value;
      const portfolioRoiPct = Number((((pt.value - baseEquity) / baseEquity) * 100).toFixed(2));
      const benchmarkRoiPct = Number((((pt.benchmark - baseBench) / baseBench) * 100).toFixed(2));
      const periodReturnPct =
        idx === 0 || prev <= 0 ? 0 : Number((((pt.value - prev) / prev) * 100).toFixed(2));
      return {
        label: pt.label,
        fullDate: pt.fullDate,
        equity: pt.value,
        portfolioRoiPct,
        benchmarkRoiPct,
        periodReturnPct,
      };
    });

    // Compute peak-to-trough max drawdown & simple annualized volatility/sharpe estimate
    let peak = points[0]?.equity ?? 0;
    let maxDrawdownPct = 0;
    const returns: number[] = [];
    points.forEach((p, i) => {
      if (p.equity > peak) peak = p.equity;
      const dd = peak > 0 ? ((p.equity - peak) / peak) * 100 : 0;
      if (dd < maxDrawdownPct) maxDrawdownPct = dd;
      if (i > 0) returns.push(p.periodReturnPct);
    });

    const meanRet =
      returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const variance =
      returns.length > 1
        ? returns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) / (returns.length - 1)
        : 0;
    const stdDev = Math.sqrt(variance);
    const sharpeEstimate = stdDev > 0 ? Number(((meanRet / stdDev) * Math.sqrt(returns.length)).toFixed(2)) : 0;
    const alphaPct = Number(
      (
        (points[points.length - 1]?.portfolioRoiPct ?? 0) -
        (points[points.length - 1]?.benchmarkRoiPct ?? 0)
      ).toFixed(2)
    );

    const periodBars = points.slice(-Math.min(18, points.length)).map((p) => ({
      label: p.label,
      fullDate: p.fullDate,
      returnPct: p.periodReturnPct,
    }));

    return {
      points,
      periodBars,
      endRoiPct: points[points.length - 1]?.portfolioRoiPct ?? 0,
      alphaPct,
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
      sharpeEstimate,
      volatilityPct: Number(stdDev.toFixed(2)),
      positivePeriods: returns.filter((r) => r >= 0).length,
      totalPeriods: returns.length,
    };
  }, [analytics.totalEquity, analytics.totalCostBasis, timeframe]);

  const roiStroke = roiSeriesData.endRoiPct >= 0 ? '#10B981' : '#F43F5E';

  const containerClass = embedded
    ? 'space-y-6'
    : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6';

  return (
    <div className={containerClass}>
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-400 mb-1">
            <BarChart3 className="w-4 h-4" />
            <span>
              {isPreview ? 'Model Portfolio Analytics Preview' : 'Live Portfolio Analytics'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Advanced Portfolio Analytics &amp; ROI
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Cumulative ROI curves, asset allocation weights, risk metrics, and live threshold alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isPreview && (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              Sign In for Live Sync
            </button>
          )}
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            role="group"
            aria-label="Analytics Timeframe"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Column Quantitative ROI KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="bg-white dark:bg-[#11151C] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Portfolio Equity</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {formatUsd(analytics.totalEquity)}
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Cash {formatUsd(analytics.cashUsd)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#11151C] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {timeframe} Cumulative ROI
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums inline-flex items-center gap-1 ${
              roiSeriesData.endRoiPct >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {roiSeriesData.endRoiPct >= 0 ? (
              <ArrowUpRight className="w-5 h-5" />
            ) : (
              <ArrowDownRight className="w-5 h-5" />
            )}
            <span>
              {roiSeriesData.endRoiPct >= 0 ? '+' : ''}
              {roiSeriesData.endRoiPct.toFixed(2)}%
            </span>
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            vs. benchmark {roiSeriesData.alphaPct >= 0 ? '+' : ''}
            {roiSeriesData.alphaPct.toFixed(2)}%
          </p>
        </div>

        <div className="bg-white dark:bg-[#11151C] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Unrealized Crypto ROI</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              analytics.cryptoRoiPct >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {analytics.cryptoRoiPct >= 0 ? '+' : ''}
            {analytics.cryptoRoiPct.toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            P&amp;L {analytics.totalPnlUsd >= 0 ? '+' : ''}
            {formatUsd(analytics.totalPnlUsd)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#11151C] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Max Drawdown / Risk</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {roiSeriesData.maxDrawdownPct.toFixed(2)}%
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Sharpe {roiSeriesData.sharpeEstimate.toFixed(2)} · Vol {roiSeriesData.volatilityPct.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* Primary Cumulative ROI vs Benchmark Chart */}
      <section className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Cumulative ROI (%) vs. Cost Benchmark
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Percentage return trajectory anchored to start-of-period portfolio valuation ({timeframe})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBenchmark((prev) => !prev)}
            className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
              showBenchmark
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {showBenchmark ? 'Benchmark On' : 'Benchmark Off'}
          </button>
        </div>

        <div className="h-72 sm:h-80 w-full mt-5">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={roiSeriesData.points} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="roiAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={roiStroke} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={roiStroke} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800/80"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                minTickGap={34}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                orientation="right"
                width={56}
                tickFormatter={(v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
              />
              <ReferenceLine y={0} stroke="#64748B" strokeDasharray="3 3" strokeOpacity={0.6} />
              <Tooltip content={<RoiTooltip />} />
              <Area
                type="monotone"
                dataKey="portfolioRoiPct"
                stroke={roiStroke}
                strokeWidth={2.2}
                fill="url(#roiAreaGradient)"
                activeDot={{ r: 4, fill: roiStroke, strokeWidth: 0 }}
                isAnimationActive={false}
              />
              {showBenchmark && (
                <Line
                  type="monotone"
                  dataKey="benchmarkRoiPct"
                  stroke="#F59E0B"
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 3, fill: '#F59E0B' }}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Positive Intervals</p>
            <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {roiSeriesData.positivePeriods} / {roiSeriesData.totalPeriods}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Filled Orders</p>
            <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {analytics.filledCount}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Settled Trade Volume</p>
            <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatUsd(analytics.tradingVolumeUsd)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Total Fees Paid</p>
            <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatUsd(analytics.totalFeesUsd)}
            </p>
          </div>
        </div>
      </section>

      {/* 2-Column Allocation Donut + Per-Asset ROI Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Asset Allocation Donut */}
        <section className="lg:col-span-5 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Asset Allocation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Live capital distribution across crypto and USD
              </p>
            </div>
            <PieChartIcon className="w-4 h-4 text-amber-500" />
          </div>

          <div className="h-56 w-full my-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.allocationSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={90}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {analytics.allocationSlices.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => [formatUsd(Number(value) || 0), 'Value']}
                  contentStyle={{
                    backgroundColor: '#0D1016',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                  itemStyle={{ color: '#F1F5F9' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
            {analytics.allocationSlices.map((slice) => (
              <div
                key={slice.name}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {slice.name}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                    {slice.fullName}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                  <span className="text-slate-600 dark:text-slate-300">
                    {slice.weightPct.toFixed(1)}%
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 w-24 text-right">
                    {formatUsd(slice.value)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Per-Asset Unrealized ROI % Bar Chart + Period Returns */}
        <section className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col gap-6">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ROI Breakdown by Holding (%)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Unrealized return compared to your average entry cost
                </p>
              </div>
              <TrendingUp className="w-4 h-4 text-amber-500" />
            </div>

            {analytics.enrichedAssets.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                No active crypto holdings yet. Execute a trade to track per-asset ROI.
              </div>
            ) : (
              <div className="h-44 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.enrichedAssets}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 4"
                      horizontal={false}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800/80"
                    />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`}
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="symbol"
                      axisLine={false}
                      tickLine={false}
                      width={48}
                      tick={{ fontSize: 12, fill: '#64748B', fontWeight: 600 }}
                    />
                    <ReferenceLine x={0} stroke="#64748B" strokeOpacity={0.6} />
                    <Tooltip content={<AssetBarTooltip />} />
                    <Bar dataKey="roiPct" radius={[0, 4, 4, 0]} maxBarSize={26} isAnimationActive={false}>
                      {analytics.enrichedAssets.map((entry) => (
                        <Cell
                          key={entry.symbol}
                          fill={entry.roiPct >= 0 ? '#10B981' : '#F43F5E'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Interval Return Distribution ({timeframe})
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Green gain · Red pullback
              </span>
            </div>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={roiSeriesData.periodBars} margin={{ top: 4, right: 6, left: -12, bottom: 0 }}>
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    minTickGap={26}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v.toFixed(1)}%`}
                    tick={{ fontSize: 10, fill: '#94A3B8' }}
                  />
                  <ReferenceLine y={0} stroke="#64748B" strokeOpacity={0.5} />
                  <Tooltip content={<PeriodBarTooltip />} />
                  <Bar dataKey="returnPct" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                    {roiSeriesData.periodBars.map((entry, idx) => (
                      <Cell
                        key={`${entry.label}-${idx}`}
                        fill={entry.returnPct >= 0 ? '#10B981' : '#F43F5E'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>

      {/* Detailed Position ROI Table */}
      <section className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Position ROI Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live mark-to-market return per position. Select any asset to open its order ticket.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5 font-medium">Asset</th>
                <th className="py-3 px-5 font-medium text-right">Quantity</th>
                <th className="py-3 px-5 font-medium text-right">Avg Cost</th>
                <th className="py-3 px-5 font-medium text-right">Live Price</th>
                <th className="py-3 px-5 font-medium text-right">Market Value</th>
                <th className="py-3 px-5 font-medium text-right">Weight</th>
                <th className="py-3 px-5 font-medium text-right">ROI / P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
              {analytics.enrichedAssets.map((item) => (
                <tr
                  key={item.symbol}
                  onClick={() => onNavigateTrading(item.pair)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-5">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.symbol}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-slate-400">{item.name}</span>
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatAssetQty(item.quantity)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatUsd(item.avgCostUsd)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    <LivePrice price={item.livePrice} resetKey={item.pair} />
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatUsd(item.marketValue)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {item.weightPct.toFixed(1)}%
                  </td>
                  <td
                    className={`py-3 px-5 text-right font-mono tabular-nums font-semibold ${
                      item.pnlUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.roiPct >= 0 ? '+' : ''}
                    {item.roiPct.toFixed(2)}% ({item.pnlUsd >= 0 ? '+' : ''}
                    {formatUsd(item.pnlUsd)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Price Alert Management Widget */}
      <PriceAlertsWidget
        scopeId={user?.uid}
        markets={markets}
        onTradePair={onNavigateTrading}
      />
    </div>
  );
};
