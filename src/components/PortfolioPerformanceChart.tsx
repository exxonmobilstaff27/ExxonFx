import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import {
  formatUsd,
  generatePortfolioHistory,
  type PortfolioTimeframe,
} from '../lib/marketData';

interface PortfolioPerformanceChartProps {
  totalEquityUsd: number;
  cashUsdBalance: number;
  costBasisUsd: number;
  isSignedIn: boolean;
  subtitle?: string;
}

const TIMEFRAMES: PortfolioTimeframe[] = ['1D', '1W', '1M', '1Y', 'ALL'];

const TIMEFRAME_LABELS: Record<PortfolioTimeframe, string> = {
  '1D': 'Past 24 Hours',
  '1W': 'Past 7 Days',
  '1M': 'Past 30 Days',
  '1Y': 'Past 12 Months',
  ALL: 'Since Inception',
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    dataKey?: string;
    payload?: {
      fullDate: string;
      value: number;
      benchmark: number;
    };
  }>;
  showBenchmark: boolean;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, showBenchmark }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg bg-white dark:bg-[#0D1016] border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 shadow-lg text-xs">
      <p className="text-slate-500 dark:text-slate-400 mb-1.5">{point.fullDate}</p>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-300 font-sans">Portfolio Value</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatUsd(point.value)}
          </span>
        </div>
        {showBenchmark && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400 font-sans">Cost Baseline</span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              {formatUsd(point.benchmark)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const PortfolioPerformanceChart: React.FC<PortfolioPerformanceChartProps> = ({
  totalEquityUsd,
  cashUsdBalance,
  costBasisUsd,
  isSignedIn,
  subtitle,
}) => {
  const [timeframe, setTimeframe] = useState<PortfolioTimeframe>('1M');
  const [showBenchmark, setShowBenchmark] = useState<boolean>(true);

  const chartData = useMemo(
    () => generatePortfolioHistory(totalEquityUsd, costBasisUsd, timeframe),
    [totalEquityUsd, costBasisUsd, timeframe]
  );

  const isPositive = chartData.deltaUsd >= 0;
  const strokeColor = isPositive ? '#10B981' : '#F43F5E';

  const yDomain = useMemo(() => {
    const minVal = Math.min(
      chartData.periodLow,
      showBenchmark ? Math.min(...chartData.points.map((p) => p.benchmark)) : chartData.periodLow
    );
    const maxVal = Math.max(
      chartData.periodHigh,
      showBenchmark ? Math.max(...chartData.points.map((p) => p.benchmark)) : chartData.periodHigh
    );
    const pad = (maxVal - minVal) * 0.12 || maxVal * 0.02;
    return [Math.max(0, Math.floor(minVal - pad)), Math.ceil(maxVal + pad)];
  }, [chartData, showBenchmark]);

  return (
    <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Historical Portfolio Performance
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {subtitle ??
                (isSignedIn
                  ? 'Live Net Liquidation Value'
                  : 'Reference Institutional Model Account')}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-4">
            <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {formatUsd(chartData.endValue)}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-mono text-xs sm:text-sm font-medium tabular-nums ${
                isPositive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isPositive ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownRight className="w-4 h-4" />
              )}
              <span>
                {isPositive ? '+' : ''}
                {formatUsd(chartData.deltaUsd)} ({isPositive ? '+' : ''}
                {chartData.deltaPct.toFixed(2)}%)
              </span>
              <span className="font-sans text-slate-500 dark:text-slate-400 ml-1">
                · {TIMEFRAME_LABELS[timeframe]}
              </span>
            </span>
          </div>
        </div>

        {/* Timeframe & Baseline Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowBenchmark((b) => !b)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showBenchmark
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Cost Baseline
          </button>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            role="group"
            aria-label="Portfolio Performance Timeframe"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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

      {/* Recharts Area Chart */}
      <div className="h-64 sm:h-72 w-full mt-5">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData.points} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id="portfolioAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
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
              minTickGap={32}
              tick={{ fontSize: 11, fill: '#94A3B8' }}
            />
            <YAxis
              domain={yDomain}
              axisLine={false}
              tickLine={false}
              width={66}
              orientation="right"
              tickFormatter={(val: number) =>
                val >= 1000 ? `$${(val / 1000).toFixed(0)}k` : `$${val}`
              }
              tick={{ fontSize: 11, fill: '#94A3B8' }}
            />
            <Tooltip
              content={<CustomTooltip showBenchmark={showBenchmark} />}
              cursor={{ stroke: '#94A3B8', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            {showBenchmark && (
              <Area
                type="monotone"
                dataKey="benchmark"
                stroke="#F59E0B"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            <Area
              type="monotone"
              dataKey="value"
              stroke={strokeColor}
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#portfolioAreaFill)"
              activeDot={{ r: 4, strokeWidth: 0, fill: strokeColor }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Period Summary Strip */}
      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <p className="text-slate-500 dark:text-slate-400">Period High</p>
          <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(chartData.periodHigh)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Period Low</p>
          <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(chartData.periodLow)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Cost Baseline</p>
          <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(costBasisUsd > 0 ? costBasisUsd : chartData.startValue)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">USD Cash Reserve</p>
          <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(cashUsdBalance)}
          </p>
        </div>
      </div>
    </div>
  );
};
