import type { CandlePoint, MarketAsset, OrderBookLevel } from '../types/broker';

export const INITIAL_MARKETS: MarketAsset[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    pair: 'BTC/USD',
    price: 43978.73,
    change24h: -2.65,
    high24h: 45330.00,
    low24h: 42450.00,
    volume24hUsd: 939780000,
    marketCapUsd: 862000000000,
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    pair: 'ETH/USD',
    price: 2418.40,
    change24h: -1.42,
    high24h: 2495.00,
    low24h: 2345.00,
    volume24hUsd: 540200000,
    marketCapUsd: 290500000000,
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    pair: 'SOL/USD',
    price: 112.85,
    change24h: 3.18,
    high24h: 116.40,
    low24h: 106.20,
    volume24hUsd: 318400000,
    marketCapUsd: 49200000000,
  },
  {
    symbol: 'XRP',
    name: 'Ripple',
    pair: 'XRP/USD',
    price: 0.618,
    change24h: 1.14,
    high24h: 0.635,
    low24h: 0.598,
    volume24hUsd: 196500000,
    marketCapUsd: 33600000000,
  },
  {
    symbol: 'AVAX',
    name: 'Avalanche',
    pair: 'AVAX/USD',
    price: 36.42,
    change24h: -0.92,
    high24h: 38.10,
    low24h: 35.15,
    volume24hUsd: 112800000,
    marketCapUsd: 13400000000,
  },
  {
    symbol: 'ADA',
    name: 'Cardano',
    pair: 'ADA/USD',
    price: 0.542,
    change24h: 2.08,
    high24h: 0.561,
    low24h: 0.519,
    volume24hUsd: 98400000,
    marketCapUsd: 19100000000,
  },
  {
    symbol: 'LINK',
    name: 'Chainlink',
    pair: 'LINK/USD',
    price: 15.84,
    change24h: 4.12,
    high24h: 16.40,
    low24h: 14.95,
    volume24hUsd: 124600000,
    marketCapUsd: 9300000000,
  },
  {
    symbol: 'DOT',
    name: 'Polkadot',
    pair: 'DOT/USD',
    price: 7.46,
    change24h: -1.15,
    high24h: 7.78,
    low24h: 7.21,
    volume24hUsd: 64200000,
    marketCapUsd: 9800000000,
  },
];

export type TimeframeKey = '1m' | '15m' | '1h' | '4h' | '1d';

const TIMEFRAME_MS: Record<TimeframeKey, number> = {
  '1m': 60_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
};

export function generateCandleHistory(
  basePrice: number,
  timeframe: TimeframeKey,
  count = 64
): CandlePoint[] {
  const stepMs = TIMEFRAME_MS[timeframe];
  const now = Date.now();
  const volatility =
    timeframe === '1m'
      ? 0.0022
      : timeframe === '15m'
      ? 0.0045
      : timeframe === '1h'
      ? 0.008
      : timeframe === '4h'
      ? 0.014
      : 0.022;

  const candles: CandlePoint[] = [];
  let cursor = basePrice * 0.965;

  // Deterministic pseudo-random wave so chart stays realistic and smooth
  let seed = Math.round(basePrice * 100) % 9973;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = count - 1; i >= 0; i--) {
    const time = now - i * stepMs;
    const isLast = i === 0;
    const drift = (basePrice - cursor) * 0.07;
    const shock = (nextRand() - 0.48) * basePrice * volatility;
    const open = cursor;
    const close = isLast ? basePrice : Math.max(basePrice * 0.5, open + drift + shock);
    const wickUp = Math.abs(nextRand() * basePrice * volatility * 0.7);
    const wickDown = Math.abs(nextRand() * basePrice * volatility * 0.7);
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(0.0001, Math.min(open, close) - wickDown);
    const volume = Math.round((45 + nextRand() * 210) * (1 + Math.abs(close - open) / (basePrice * volatility + 0.0001)));

    candles.push({
      time,
      open,
      high,
      low,
      close,
      volume,
    });
    cursor = close;
  }

  return candles;
}

export function generateOrderBook(
  midPrice: number,
  bestBidHint?: number,
  bestAskHint?: number
): {
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  spreadUsd: number;
  spreadPct: number;
} {
  const tickStep = midPrice >= 10000 ? 8.5 : midPrice >= 1000 ? 1.1 : midPrice >= 50 ? 0.12 : 0.0025;
  const askBase = bestAskHint && bestAskHint > 0 ? bestAskHint : midPrice + tickStep * 0.5;
  const bidBase = bestBidHint && bestBidHint > 0 ? bestBidHint : Math.max(0.0001, midPrice - tickStep * 0.5);

  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];

  let askCum = 0;
  let bidCum = 0;

  for (let i = 0; i < 8; i++) {
    const askPrice = Number((askBase + i * tickStep).toFixed(midPrice < 10 ? 4 : 2));
    const bidPrice = Number(Math.max(0.0001, bidBase - i * tickStep).toFixed(midPrice < 10 ? 4 : 2));
    const askSize = Number(((0.4 + (((i + 1) * 37) % 19) * 0.18) * (1000 / Math.max(midPrice, 1))).toFixed(4));
    const bidSize = Number(((0.45 + (((i + 1) * 29) % 17) * 0.19) * (1000 / Math.max(midPrice, 1))).toFixed(4));
    askCum += askSize;
    bidCum += bidSize;

    asks.push({ price: askPrice, size: askSize, total: Number(askCum.toFixed(4)), depthPct: 0 });
    bids.push({ price: bidPrice, size: bidSize, total: Number(bidCum.toFixed(4)), depthPct: 0 });
  }

  const maxDepth = Math.max(askCum, bidCum, 0.0001);
  asks.forEach((a) => {
    a.depthPct = Math.round((a.total / maxDepth) * 100);
  });
  bids.forEach((b) => {
    b.depthPct = Math.round((b.total / maxDepth) * 100);
  });

  const bestAsk = asks[0]?.price ?? midPrice;
  const bestBid = bids[0]?.price ?? midPrice;
  const spreadUsd = Number(Math.max(0, bestAsk - bestBid).toFixed(midPrice < 10 ? 4 : 2));
  const spreadPct = Number(((spreadUsd / Math.max(midPrice, 0.0001)) * 100).toFixed(3));

  return {
    asks: asks.reverse(),
    bids,
    spreadUsd,
    spreadPct,
  };
}

export function formatUsd(value: number, compact = false): string {
  if (compact) {
    if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  }
  const decimals = value > 0 && value < 10 ? 4 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatAssetQty(qty: number): string {
  if (qty >= 1000) return qty.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (qty >= 1) return qty.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return qty.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export type PortfolioTimeframe = '1D' | '1W' | '1M' | '1Y' | 'ALL';

export interface PortfolioHistoryPoint {
  time: number;
  label: string;
  fullDate: string;
  value: number;
  benchmark: number;
}

export function generatePortfolioHistory(
  currentValue: number,
  costBasis: number,
  timeframe: PortfolioTimeframe
): {
  points: PortfolioHistoryPoint[];
  startValue: number;
  endValue: number;
  deltaUsd: number;
  deltaPct: number;
  periodHigh: number;
  periodLow: number;
} {
  const safeCurrent = Math.max(1000, currentValue);
  const safeBasis = costBasis > 0 ? costBasis : safeCurrent * 0.88;

  const config: Record<
    PortfolioTimeframe,
    { count: number; stepMs: number; startRatio: number; vol: number }
  > = {
    '1D': { count: 25, stepMs: 3_600_000, startRatio: 0.986, vol: 0.0045 },
    '1W': { count: 29, stepMs: 6 * 3_600_000, startRatio: 0.954, vol: 0.011 },
    '1M': { count: 31, stepMs: 86_400_000, startRatio: 0.912, vol: 0.017 },
    '1Y': { count: 53, stepMs: 7 * 86_400_000, startRatio: 0.725, vol: 0.032 },
    ALL: { count: 48, stepMs: 30 * 86_400_000, startRatio: 0.54, vol: 0.044 },
  };

  const { count, stepMs, startRatio, vol } = config[timeframe];
  const now = Date.now();
  const startTarget = safeCurrent * startRatio;

  // Deterministic seed tied to timeframe so toggling keeps smooth continuity
  let seed =
    timeframe === '1D'
      ? 1429
      : timeframe === '1W'
      ? 3187
      : timeframe === '1M'
      ? 5503
      : timeframe === '1Y'
      ? 7919
      : 9431;

  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Build Brownian bridge ending cleanly at safeCurrent
  const raw: number[] = [];
  let cursor = startTarget;
  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const bridgeTarget = startTarget + (safeCurrent - startTarget) * progress;
    const pull = (bridgeTarget - cursor) * 0.28;
    const noise = (nextRand() - 0.48) * safeCurrent * vol * (1 - progress * 0.65);
    cursor = i === count - 1 ? safeCurrent : Math.max(safeCurrent * 0.25, cursor + pull + noise);
    raw.push(cursor);
  }

  let periodHigh = -Infinity;
  let periodLow = Infinity;

  const points: PortfolioHistoryPoint[] = raw.map((val, idx) => {
    const t = now - (count - 1 - idx) * stepMs;
    const d = new Date(t);
    const label =
      timeframe === '1D'
        ? d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
        : timeframe === '1W' || timeframe === '1M'
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

    const fullDate =
      timeframe === '1D'
        ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    const roundedVal = Number(val.toFixed(2));
    if (roundedVal > periodHigh) periodHigh = roundedVal;
    if (roundedVal < periodLow) periodLow = roundedVal;

    const progress = idx / (count - 1);
    const benchDrift =
      safeBasis * (0.96 + progress * 0.08 + Math.sin(idx * 0.45) * 0.015);

    return {
      time: t,
      label,
      fullDate,
      value: roundedVal,
      benchmark: Number(benchDrift.toFixed(2)),
    };
  });

  const startValue = points[0]?.value ?? safeCurrent;
  const endValue = points[points.length - 1]?.value ?? safeCurrent;
  const deltaUsd = Number((endValue - startValue).toFixed(2));
  const deltaPct = startValue > 0 ? Number(((deltaUsd / startValue) * 100).toFixed(2)) : 0;

  return {
    points,
    startValue,
    endValue,
    deltaUsd,
    deltaPct,
    periodHigh,
    periodLow,
  };
}
