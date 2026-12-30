import React, { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Activity } from 'lucide-react';
import type { MarketAsset } from '../types/broker';
import { formatUsd } from '../lib/marketData';
import { LivePrice } from './LivePrice';

interface MarketSignalBarProps {
  markets: MarketAsset[];
  selectedPair?: string;
  compact?: boolean;
  onSelectPair?: (pair: string) => void;
  onOpenBots?: () => void;
}

export interface ComputedSignal {
  positionPct: number;
  zone: 'Low' | 'Near Low' | 'Neutral' | 'Near High' | 'High';
  summary: string;
  toneClass: string;
  markerClass: string;
}

export function computeRangeSignal(market: MarketAsset): ComputedSignal {
  const span = market.high24h - market.low24h;
  const rawPct = span > 0 ? ((market.price - market.low24h) / span) * 100 : 50;
  const positionPct = Math.max(0, Math.min(100, rawPct));

  if (positionPct <= 20) {
    return {
      positionPct,
      zone: 'Low',
      summary: 'Trading near 24h low support',
      toneClass: 'text-rose-600 dark:text-rose-400',
      markerClass: 'bg-rose-500 ring-rose-500/30',
    };
  }
  if (positionPct <= 38) {
    return {
      positionPct,
      zone: 'Near Low',
      summary: 'Lower half of 24h trading range',
      toneClass: 'text-amber-600 dark:text-amber-400',
      markerClass: 'bg-amber-500 ring-amber-500/30',
    };
  }
  if (positionPct < 62) {
    return {
      positionPct,
      zone: 'Neutral',
      summary: 'Balanced near 24h range midpoint',
      toneClass: 'text-slate-700 dark:text-slate-300',
      markerClass: 'bg-slate-600 dark:bg-slate-300 ring-slate-400/30',
    };
  }
  if (positionPct < 80) {
    return {
      positionPct,
      zone: 'Near High',
      summary: 'Upper half of 24h trading range',
      toneClass: 'text-emerald-600 dark:text-emerald-400',
      markerClass: 'bg-emerald-500 ring-emerald-500/30',
    };
  }
  return {
    positionPct,
    zone: 'High',
    summary: 'Trading near 24h high resistance',
    toneClass: 'text-emerald-700 dark:text-emerald-400',
    markerClass: 'bg-emerald-500 ring-emerald-500/30',
  };
}

export const MarketSignalBar: React.FC<MarketSignalBarProps> = ({
  markets,
  selectedPair,
  compact = false,
  onSelectPair,
  onOpenBots,
}) => {
  const activeMarket = useMemo(
    () => markets.find((m) => m.pair === selectedPair) ?? markets[0],
    [markets, selectedPair]
  );

  const activeSignal = useMemo(
    () => (activeMarket ? computeRangeSignal(activeMarket) : null),
    [activeMarket]
  );

  const marketBreadth = useMemo(() => {
    let lowCount = 0;
    let highCount = 0;
    markets.forEach((m) => {
      const s = computeRangeSignal(m);
      if (s.zone === 'Low' || s.zone === 'Near Low') lowCount += 1;
      else if (s.zone === 'High' || s.zone === 'Near High') highCount += 1;
    });
    return { lowCount, highCount, neutralCount: markets.length - lowCount - highCount };
  }, [markets]);

  if (!activeMarket || !activeSignal) return null;

  if (compact) {
    return (
      <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeMarket.pair} 24h Signal Bar
            </span>
            <span className="text-slate-400">·</span>
            <span className={`font-semibold ${activeSignal.toneClass}`}>
              {activeSignal.zone} ({activeSignal.positionPct.toFixed(0)}%)
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">{activeSignal.summary}</span>
        </div>

        <div className="space-y-1.5">
          <div className="relative h-2.5 rounded-full overflow-hidden bg-gradient-to-r from-rose-500/70 via-amber-400/70 to-emerald-500/75">
            <span
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white dark:border-slate-950 shadow ring-4 transition-all duration-300 ${activeSignal.markerClass}`}
              style={{ left: `${activeSignal.positionPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <ArrowDownRight className="w-3 h-3 text-rose-500" />
              Low {formatUsd(activeMarket.low24h)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-semibold">
              <span>Spot</span>
              <LivePrice price={activeMarket.price} resetKey={activeMarket.pair} showArrow />
            </span>
            <span className="inline-flex items-center gap-1">
              High {formatUsd(activeMarket.high24h)}
              <ArrowUpRight className="w-3 h-3 text-emerald-500" />
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Live 24-Hour High / Low Range Meter
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Market Signal Bar
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Tracks where each asset trades between its 24h low and 24h high.{' '}
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {marketBreadth.lowCount} Low · {marketBreadth.neutralCount} Neutral · {marketBreadth.highCount} High
            </span>
          </p>
        </div>

        {onOpenBots && (
          <button
            type="button"
            onClick={onOpenBots}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            View Trading Bots
          </button>
        )}
      </div>

      {/* Main Active Pair Signal Gauge */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {activeMarket.pair} — {activeMarket.name}
          </span>
          <span className={`font-semibold ${activeSignal.toneClass}`}>
            Signal: {activeSignal.zone} ({activeSignal.positionPct.toFixed(0)}% of 24h range)
          </span>
        </div>

        <div className="relative h-3 rounded-full bg-gradient-to-r from-rose-500/75 via-amber-400/75 to-emerald-500/80">
          <span
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full border-2 border-white dark:border-slate-950 shadow ring-4 transition-all duration-300 ${activeSignal.markerClass}`}
            style={{ left: `${activeSignal.positionPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>Low: {formatUsd(activeMarket.low24h)}</span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
            <span>Now:</span>
            <LivePrice price={activeMarket.price} resetKey={activeMarket.pair} showArrow />
          </span>
          <span>High: {formatUsd(activeMarket.high24h)}</span>
        </div>
      </div>

      {/* Multi-Pair High/Low Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
        {markets.slice(0, 8).map((m) => {
          const sig = computeRangeSignal(m);
          const isSelected = m.pair === activeMarket.pair;
          return (
            <button
              key={m.pair}
              type="button"
              onClick={() => onSelectPair?.(m.pair)}
              className={`text-left p-3 rounded-lg border transition-colors ${
                isSelected
                  ? 'border-amber-500 bg-amber-500/5'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{m.symbol}</span>
                <span className={`font-semibold ${sig.toneClass}`}>{sig.zone}</span>
              </div>
              <div className="mt-2 relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.max(6, sig.positionPct)}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <LivePrice price={m.price} resetKey={m.pair} />
                <span>{sig.positionPct.toFixed(0)}%</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
