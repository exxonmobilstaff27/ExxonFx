import type {
  CandlePoint,
  LiveOrderBookSnapshot,
  MarketAsset,
  MarketTradePrint,
  OrderBookLevel,
} from '../types/broker';
import { generateCandleHistory, generateOrderBook, type TimeframeKey } from './marketData';

const COINBASE_REST = 'https://api.exchange.coinbase.com';
const COINBASE_WS = 'wss://ws-feed.exchange.coinbase.com';

const GRANULARITY_MAP: Record<TimeframeKey, number> = {
  '1m': 60,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

export function pairToProductId(pair: string): string {
  return pair.replace('/', '-').toUpperCase();
}

export function productIdToPair(productId: string): string {
  return productId.replace('-', '/').toUpperCase();
}

export async function fetchLiveMarketStats(markets: MarketAsset[]): Promise<MarketAsset[]> {
  const results = await Promise.allSettled(
    markets.map(async (m) => {
      const pid = pairToProductId(m.pair);
      const res = await fetch(`${COINBASE_REST}/products/${pid}/stats`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        open?: string;
        high?: string;
        low?: string;
        last?: string;
        volume?: string;
      };
      const last = Number(data.last);
      const open = Number(data.open);
      const high = Number(data.high);
      const low = Number(data.low);
      const volBase = Number(data.volume);
      if (!Number.isFinite(last) || last <= 0) return m;

      const change24h =
        Number.isFinite(open) && open > 0 ? Number((((last - open) / open) * 100).toFixed(2)) : m.change24h;

      return {
        ...m,
        price: last,
        open24h: Number.isFinite(open) && open > 0 ? open : m.open24h,
        high24h: Number.isFinite(high) && high > 0 ? high : m.high24h,
        low24h: Number.isFinite(low) && low > 0 ? low : m.low24h,
        change24h,
        volume24hUsd: Number.isFinite(volBase) && volBase > 0 ? Math.round(volBase * last) : m.volume24hUsd,
        lastUpdatedMs: Date.now(),
      };
    })
  );

  return results.map((r, idx) => (r.status === 'fulfilled' ? r.value : markets[idx]));
}

export async function fetchLiveCandles(
  pair: string,
  timeframe: TimeframeKey,
  fallbackPrice: number
): Promise<{ candles: CandlePoint[]; isRealFeed: boolean }> {
  try {
    const pid = pairToProductId(pair);
    const granularity = GRANULARITY_MAP[timeframe];
    const res = await fetch(
      `${COINBASE_REST}/products/${pid}/candles?granularity=${granularity}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.json()) as Array<[number, number, number, number, number, number]>;
    if (!Array.isArray(rows) || rows.length < 10) throw new Error('Empty candles');

    const sorted = rows
      .slice(0, 72)
      .reverse()
      .map(([tsSec, low, high, open, close, volume]) => ({
        time: tsSec * 1000,
        open: Number(open),
        high: Number(high),
        low: Number(low),
        close: Number(close),
        volume: Number(volume),
      }));

    return { candles: sorted, isRealFeed: true };
  } catch {
    return { candles: generateCandleHistory(fallbackPrice, timeframe, 64), isRealFeed: false };
  }
}

export async function fetchLiveOrderBook(
  pair: string,
  fallbackMid: number,
  bestBidHint?: number,
  bestAskHint?: number
): Promise<LiveOrderBookSnapshot> {
  try {
    const pid = pairToProductId(pair);
    const res = await fetch(`${COINBASE_REST}/products/${pid}/book?level=2`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = (await res.json()) as {
      bids?: Array<[string, string, number]>;
      asks?: Array<[string, string, number]>;
    };
    if (!raw.bids?.length || !raw.asks?.length) throw new Error('Empty book');

    let askCum = 0;
    const rawAsks = raw.asks.slice(0, 8).map(([p, s]) => {
      const price = Number(p);
      const size = Number(s);
      askCum += size;
      return { price, size, total: Number(askCum.toFixed(4)), depthPct: 0 };
    });

    let bidCum = 0;
    const rawBids = raw.bids.slice(0, 8).map(([p, s]) => {
      const price = Number(p);
      const size = Number(s);
      bidCum += size;
      return { price, size, total: Number(bidCum.toFixed(4)), depthPct: 0 };
    });

    const maxDepth = Math.max(askCum, bidCum, 0.0001);
    const asks: OrderBookLevel[] = rawAsks
      .map((a) => ({ ...a, depthPct: Math.round((a.total / maxDepth) * 100) }))
      .reverse();
    const bids: OrderBookLevel[] = rawBids.map((b) => ({
      ...b,
      depthPct: Math.round((b.total / maxDepth) * 100),
    }));

    const bestAsk = rawAsks[0]?.price ?? fallbackMid;
    const bestBid = rawBids[0]?.price ?? fallbackMid;
    const spreadUsd = Number(Math.max(0, bestAsk - bestBid).toFixed(fallbackMid < 10 ? 4 : 2));
    const spreadPct = Number(((spreadUsd / Math.max(fallbackMid, 0.0001)) * 100).toFixed(3));

    return { asks, bids, spreadUsd, spreadPct, isRealBook: true };
  } catch {
    const fallback = generateOrderBook(fallbackMid, bestBidHint, bestAskHint);
    return { ...fallback, isRealBook: false };
  }
}

export interface TickerStreamUpdate {
  pair: string;
  price: number;
  bestBid?: number;
  bestAsk?: number;
  open24h?: number;
  high24h?: number;
  low24h?: number;
  volume24hUsd?: number;
  change24h?: number;
  timeMs: number;
}

export type StreamConnectionState = 'connecting' | 'live' | 'fallback';

export function subscribeLiveMarketStream(
  pairs: string[],
  onTicker: (update: TickerStreamUpdate) => void,
  onTradePrint: (trade: MarketTradePrint) => void,
  onStatusChange: (status: StreamConnectionState) => void
): () => void {
  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let reconnectTimer: number | null = null;

  const productIds = pairs.map(pairToProductId);

  const connect = () => {
    if (closedByCaller) return;
    onStatusChange('connecting');
    try {
      ws = new WebSocket(COINBASE_WS);
    } catch {
      onStatusChange('fallback');
      return;
    }

    ws.onopen = () => {
      if (closedByCaller || !ws) return;
      onStatusChange('live');
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          product_ids: productIds,
          channels: ['ticker', 'matches'],
        })
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data as string) as {
          type?: string;
          product_id?: string;
          price?: string;
          size?: string;
          side?: string;
          trade_id?: number;
          time?: string;
          best_bid?: string;
          best_ask?: string;
          open_24h?: string;
          high_24h?: string;
          low_24h?: string;
          volume_24h?: string;
        };

        if (!msg.product_id || !msg.price) return;
        const pair = productIdToPair(msg.product_id);
        const price = Number(msg.price);
        if (!Number.isFinite(price) || price <= 0) return;

        const timeMs = msg.time ? Date.parse(msg.time) || Date.now() : Date.now();

        if (msg.type === 'ticker') {
          const open24h = msg.open_24h ? Number(msg.open_24h) : undefined;
          const high24h = msg.high_24h ? Number(msg.high_24h) : undefined;
          const low24h = msg.low_24h ? Number(msg.low_24h) : undefined;
          const volBase = msg.volume_24h ? Number(msg.volume_24h) : undefined;
          const bestBid = msg.best_bid ? Number(msg.best_bid) : undefined;
          const bestAsk = msg.best_ask ? Number(msg.best_ask) : undefined;

          const change24h =
            open24h && open24h > 0
              ? Number((((price - open24h) / open24h) * 100).toFixed(2))
              : undefined;

          onTicker({
            pair,
            price,
            bestBid: bestBid && bestBid > 0 ? bestBid : undefined,
            bestAsk: bestAsk && bestAsk > 0 ? bestAsk : undefined,
            open24h: open24h && open24h > 0 ? open24h : undefined,
            high24h: high24h && high24h > 0 ? high24h : undefined,
            low24h: low24h && low24h > 0 ? low24h : undefined,
            volume24hUsd: volBase && volBase > 0 ? Math.round(volBase * price) : undefined,
            change24h,
            timeMs,
          });
        } else if (msg.type === 'match' || msg.type === 'last_match') {
          const size = Number(msg.size ?? 0);
          if (size > 0) {
            onTradePrint({
              id: String(msg.trade_id ?? `${pair}-${timeMs}-${Math.random()}`),
              pair,
              price,
              size,
              side: msg.side === 'sell' ? 'sell' : 'buy',
              timeMs,
            });
          }
        }
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onerror = () => {
      onStatusChange('fallback');
    };

    ws.onclose = () => {
      if (closedByCaller) return;
      onStatusChange('fallback');
      reconnectTimer = window.setTimeout(connect, 6000);
    };
  };

  connect();

  return () => {
    closedByCaller = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (ws && ws.readyState <= WebSocket.OPEN) {
      ws.close();
    }
  };
}
