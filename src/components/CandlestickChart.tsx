import React, { useMemo, useState } from 'react';
import type { CandlePoint } from '../types/broker';
import type { TimeframeKey } from '../lib/marketData';
import { formatUsd } from '../lib/marketData';
import { LivePrice } from './LivePrice';

interface CandlestickChartProps {
  pair: string;
  candles: CandlePoint[];
  timeframe: TimeframeKey;
  onTimeframeChange: (tf: TimeframeKey) => void;
  livePrice: number;
  change24h: number;
  high24h?: number;
  low24h?: number;
  volume24hUsd?: number;
  bestBid?: number;
  bestAsk?: number;
}

const TIMEFRAMES: TimeframeKey[] = ['1m', '15m', '1h', '4h', '1d'];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  pair,
  candles,
  timeframe,
  onTimeframeChange,
  livePrice,
  change24h,
  high24h,
  low24h,
  volume24hUsd,
  bestBid,
  bestAsk,
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [showEma, setShowEma] = useState<boolean>(true);

  const width = 920;
  const height = 390;
  const padLeft = 14;
  const padRight = 78;
  const padTop = 20;
  const padBottom = 64;
  const chartW = width - padLeft - padRight;
  const priceH = height - padTop - padBottom - 54;
  const volTop = padTop + priceH + 14;
  const volH = 40;

  const { minPrice, maxPrice, maxVol, emaPoints } = useMemo(() => {
    if (candles.length === 0) {
      return { minPrice: 0, maxPrice: 1, maxVol: 1, emaPoints: [] as number[] };
    }
    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    const ema: number[] = [];
    const k = 2 / (9 + 1);
    let prevEma = candles[0].close;

    candles.forEach((c, idx) => {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxV) maxV = c.volume;
      const val = idx === 0 ? c.close : c.close * k + prevEma * (1 - k);
      ema.push(val);
      prevEma = val;
    });

    const padding = (maxP - minP) * 0.08 || maxP * 0.01;
    return {
      minPrice: minP - padding,
      maxPrice: maxP + padding,
      maxVol: maxV,
      emaPoints: ema,
    };
  }, [candles]);

  const priceRange = maxPrice - minPrice || 1;
  const stepX = candles.length > 0 ? chartW / candles.length : 10;
  const candleW = Math.max(3, Math.min(11, stepX * 0.62));

  const yForPrice = (price: number) =>
    padTop + ((maxPrice - price) / priceRange) * priceH;

  const activeCandle =
    hoverIndex !== null && candles[hoverIndex]
      ? candles[hoverIndex]
      : candles[candles.length - 1];

  const emaPolyline = useMemo(() => {
    if (emaPoints.length === 0) return '';
    return emaPoints
      .map((val, idx) => {
        const x = padLeft + idx * stepX + stepX / 2;
        const y = yForPrice(val);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [emaPoints, stepX, minPrice, maxPrice]);

  const gridLevels = 5;
  const yTicks = Array.from({ length: gridLevels }, (_, i) => {
    const ratio = i / (gridLevels - 1);
    const val = maxPrice - ratio * priceRange;
    return { val, y: padTop + ratio * priceH };
  });

  const liveY = yForPrice(livePrice);
  const clampedLiveY = Math.max(padTop + 8, Math.min(padTop + priceH - 8, liveY));

  const rangePositionPct = useMemo(() => {
    if (!high24h || !low24h || high24h <= low24h) return 50;
    return Math.max(0, Math.min(100, ((livePrice - low24h) / (high24h - low24h)) * 100));
  }, [livePrice, high24h, low24h]);

  const formatTimeLabel = (ms: number) => {
    const d = new Date(ms);
    if (timeframe === '1d') {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  };

  return (
    <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800/90 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex flex-wrap items-baseline gap-4">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {pair}
          </h2>
          <LivePrice
            price={livePrice}
            resetKey={pair}
            showArrow
            className="text-xl font-semibold text-slate-900 dark:text-slate-100"
          />
          <span
            className={`font-mono text-xs font-medium tabular-nums ${
              change24h >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {change24h >= 0 ? `+${change24h.toFixed(2)}%` : `${change24h.toFixed(2)}%`} (24h)
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showEma
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            EMA (9)
          </button>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800"
            role="group"
            aria-label="Chart Timeframe"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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

      {/* 24h Trading Range & Bid/Ask Strip */}
      {(high24h !== undefined && low24h !== undefined) && (
        <div className="py-3 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3 flex-1 min-w-[230px] max-w-md">
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">24h Range</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatUsd(low24h)}
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 relative">
              <div
                className="absolute top-0 bottom-0 left-0 rounded-full bg-amber-500/40"
                style={{ width: `${rangePositionPct}%` }}
              />
              <span
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white dark:border-slate-950 animate-ticker-dot transition-all duration-300"
                style={{ left: `${rangePositionPct}%` }}
              />
            </div>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatUsd(high24h)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {bestBid && bestAsk && (
              <span>
                Bid <strong className="text-emerald-600 dark:text-emerald-400">{formatUsd(bestBid)}</strong>
                {' / '}
                Ask <strong className="text-rose-600 dark:text-rose-400">{formatUsd(bestAsk)}</strong>
              </span>
            )}
            {volume24hUsd !== undefined && (
              <span>
                24h Vol <strong className="text-slate-900 dark:text-slate-200">{formatUsd(volume24hUsd, true)}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {activeCandle && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <span>
            T <strong className="text-slate-900 dark:text-slate-200">{formatTimeLabel(activeCandle.time)}</strong>
          </span>
          <span>
            O <strong className="text-slate-900 dark:text-slate-200">{formatUsd(activeCandle.open)}</strong>
          </span>
          <span>
            H <strong className="text-slate-900 dark:text-slate-200">{formatUsd(activeCandle.high)}</strong>
          </span>
          <span>
            L <strong className="text-slate-900 dark:text-slate-200">{formatUsd(activeCandle.low)}</strong>
          </span>
          <span>
            C{' '}
            <strong
              className={
                activeCandle.close >= activeCandle.open
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {formatUsd(activeCandle.close)}
            </strong>
          </span>
          <span>
            Vol <strong className="text-slate-900 dark:text-slate-200">{activeCandle.volume.toLocaleString()}</strong>
          </span>
        </div>
      )}

      <div className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block"
          onMouseLeave={() => setHoverIndex(null)}
        >
          {/* Horizontal Price Grid */}
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800/80"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
              <text
                x={width - padRight + 8}
                y={tick.y + 4}
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {tick.val >= 1000
                  ? tick.val.toLocaleString('en-US', { maximumFractionDigits: 0 })
                  : tick.val.toFixed(tick.val < 10 ? 3 : 2)}
              </text>
            </g>
          ))}

          {/* Volume Baseline */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={volTop}
            y2={volTop}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="1"
          />

          {/* Candlesticks & Volume Bars */}
          {candles.map((c, idx) => {
            const cx = padLeft + idx * stepX + stepX / 2;
            const isUp = c.close >= c.open;
            const topBody = yForPrice(Math.max(c.open, c.close));
            const botBody = yForPrice(Math.min(c.open, c.close));
            const bodyH = Math.max(1.5, botBody - topBody);
            const highY = yForPrice(c.high);
            const lowY = yForPrice(c.low);
            const vBarH = Math.max(2, (c.volume / maxVol) * volH);
            const fillClass = isUp
              ? 'fill-emerald-500 dark:fill-emerald-400'
              : 'fill-rose-500 dark:fill-rose-400';
            const strokeClass = isUp
              ? 'stroke-emerald-500 dark:stroke-emerald-400'
              : 'stroke-rose-500 dark:stroke-rose-400';

            return (
              <g
                key={c.time}
                onMouseEnter={() => setHoverIndex(idx)}
                className="cursor-crosshair"
              >
                {/* Invisible hit column for smooth hover */}
                <rect
                  x={padLeft + idx * stepX}
                  y={padTop}
                  width={stepX}
                  height={priceH + volH + 20}
                  fill="transparent"
                />
                {/* Wick */}
                <line
                  x1={cx}
                  x2={cx}
                  y1={highY}
                  y2={lowY}
                  strokeWidth="1.2"
                  className={strokeClass}
                />
                {/* Body */}
                <rect
                  x={cx - candleW / 2}
                  y={topBody}
                  width={candleW}
                  height={bodyH}
                  rx="1"
                  className={fillClass}
                />
                {/* Volume Bar */}
                <rect
                  x={cx - candleW / 2}
                  y={volTop + volH - vBarH}
                  width={candleW}
                  height={vBarH}
                  rx="1"
                  className={
                    isUp
                      ? 'fill-emerald-500/30 dark:fill-emerald-400/25'
                      : 'fill-rose-500/30 dark:fill-rose-400/25'
                  }
                />
              </g>
            );
          })}

          {/* EMA Line */}
          {showEma && emaPolyline && (
            <polyline
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.6"
              strokeLinejoin="round"
              points={emaPolyline}
            />
          )}

          {/* Crosshair Vertical Guide */}
          {hoverIndex !== null && candles[hoverIndex] && (
            <line
              x1={padLeft + hoverIndex * stepX + stepX / 2}
              x2={padLeft + hoverIndex * stepX + stepX / 2}
              y1={padTop}
              y2={volTop + volH}
              stroke="currentColor"
              className="text-slate-400 dark:text-slate-500"
              strokeWidth="1"
              strokeDasharray="2 3"
              pointerEvents="none"
            />
          )}

          {/* Live Price Tag Line */}
          <g pointerEvents="none">
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={clampedLiveY}
              y2={clampedLiveY}
              stroke="#F59E0B"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            <rect
              x={width - padRight + 2}
              y={clampedLiveY - 10}
              width={padRight - 6}
              height={20}
              rx="4"
              fill="#F59E0B"
            />
            <text
              x={width - padRight + 8}
              y={clampedLiveY + 3.5}
              className="fill-slate-950 text-[10px] font-mono font-semibold tabular-nums"
            >
              {livePrice >= 1000
                ? livePrice.toLocaleString('en-US', { maximumFractionDigits: 0 })
                : livePrice.toFixed(livePrice < 10 ? 3 : 2)}
            </text>
          </g>

          {/* X-axis Time Labels */}
          {candles.length > 10 &&
            [0, 15, 31, 47, candles.length - 1].map((idx) => {
              const c = candles[idx];
              if (!c) return null;
              const x = padLeft + idx * stepX + stepX / 2;
              return (
                <text
                  key={idx}
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {formatTimeLabel(c.time)}
                </text>
              );
            })}
        </svg>
      </div>
    </div>
  );
};
