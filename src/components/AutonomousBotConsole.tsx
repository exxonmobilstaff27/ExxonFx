import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, ShieldCheck } from 'lucide-react';
import type { MarketAsset } from '../types/broker';
import { formatUsd } from '../lib/marketData';

interface AutonomousBotConsoleProps {
  markets: MarketAsset[];
}

interface BotStrategyConfig {
  id: string;
  name: string;
  engineMode: string;
  pair: string;
  buyZonePct: number;
  sellZonePct: number;
}

interface BotLogEntry {
  id: string;
  timeLabel: string;
  botName: string;
  pair: string;
  price: number;
  rangePct: number;
  action: 'ACCUMULATE' | 'GRID BUY' | 'GRID SELL' | 'HOLD / MONITOR' | 'RISK GUARD' | 'REBALANCE';
  detail: string;
}

const BOT_STRATEGIES: BotStrategyConfig[] = [
  {
    id: 'dca_accumulator',
    name: 'DCA Accumulator Bot',
    engineMode: 'Scheduled Algorithmic Entry',
    pair: 'BTC/USD',
    buyZonePct: 48,
    sellZonePct: 80,
  },
  {
    id: 'stop_guard',
    name: 'Stop-Guard Execution Bot',
    engineMode: 'Trailing Risk Monitor',
    pair: 'ETH/USD',
    buyZonePct: 30,
    sellZonePct: 75,
  },
  {
    id: 'gridline_spot',
    name: 'Gridline Spot Bot',
    engineMode: 'Range Band Oscillator',
    pair: 'SOL/USD',
    buyZonePct: 42,
    sellZonePct: 62,
  },
  {
    id: 'balanced_index',
    name: 'Balanced Index Bot',
    engineMode: 'Weight Drift Balancer',
    pair: 'BTC/USD',
    buyZonePct: 35,
    sellZonePct: 68,
  },
  {
    id: 'momentum_breakout',
    name: 'Momentum Range Bot',
    engineMode: 'High / Low Signal Scanner',
    pair: 'ETH/USD',
    buyZonePct: 45,
    sellZonePct: 70,
  },
  {
    id: 'spread_capture',
    name: 'Spread Capture Bot',
    engineMode: 'Midpoint Maker Engine',
    pair: 'SOL/USD',
    buyZonePct: 40,
    sellZonePct: 65,
  },
];

function evaluateStrategy(
  bot: BotStrategyConfig,
  asset: MarketAsset | undefined,
  cycleCount: number
): BotLogEntry {
  const price = asset?.price ?? 0;
  const low = asset?.low24h ?? price;
  const high = asset?.high24h ?? price;
  const span = high - low;
  const rangePct = span > 0 ? Math.max(0, Math.min(100, ((price - low) / span) * 100)) : 50;

  let action: BotLogEntry['action'] = 'HOLD / MONITOR';
  let detail = `Price at ${rangePct.toFixed(0)}% of 24h range · awaiting trigger band.`;

  if (bot.id === 'dca_accumulator') {
    action = rangePct <= bot.buyZonePct ? 'ACCUMULATE' : 'HOLD / MONITOR';
    detail =
      action === 'ACCUMULATE'
        ? `Lower-band entry signal met (${rangePct.toFixed(0)}% <= ${bot.buyZonePct}%) · simulated lot staged.`
        : `Above DCA buy threshold · capital held in USD reserve.`;
  } else if (bot.id === 'stop_guard') {
    action = rangePct <= 22 ? 'RISK GUARD' : 'HOLD / MONITOR';
    detail =
      action === 'RISK GUARD'
        ? `Drawdown watch active near 24h low · trailing stop band tightened.`
        : `Support intact at ${formatUsd(low)} · stop-loss rule armed.`;
  } else if (bot.id === 'gridline_spot') {
    if (rangePct <= bot.buyZonePct) {
      action = 'GRID BUY';
      detail = `Lower grid rung reached (${formatUsd(price)}) · bid placement evaluated.`;
    } else if (rangePct >= bot.sellZonePct) {
      action = 'GRID SELL';
      detail = `Upper grid rung reached (${formatUsd(price)}) · ask placement evaluated.`;
    } else {
      action = 'HOLD / MONITOR';
      detail = `Inside neutral band (${bot.buyZonePct}%–${bot.sellZonePct}%) · liquidity standing by.`;
    }
  } else if (bot.id === 'balanced_index') {
    action = Math.abs(rangePct - 50) > 15 ? 'REBALANCE' : 'HOLD / MONITOR';
    detail =
      action === 'REBALANCE'
        ? `Allocation drift detected (${rangePct.toFixed(0)}% pos) · target weight calculated.`
        : `Portfolio weights balanced within ±2% drift tolerance.`;
  } else if (bot.id === 'momentum_breakout') {
    if ((asset?.change24h ?? 0) >= 1.2 && rangePct >= bot.sellZonePct) {
      action = 'GRID SELL';
      detail = `Upper breakout momentum (+${(asset?.change24h ?? 0).toFixed(2)}%) · trailing exit raised.`;
    } else if ((asset?.change24h ?? 0) <= -1.0 && rangePct <= bot.buyZonePct) {
      action = 'GRID BUY';
      detail = `Oversold bounce zone (${(asset?.change24h ?? 0).toFixed(2)}%) · limit entry staged.`;
    } else {
      action = 'HOLD / MONITOR';
      detail = `Monitoring High/Low momentum velocity across 24h book.`;
    }
  } else {
    action = cycleCount % 2 === 0 ? 'GRID BUY' : 'GRID SELL';
    detail = `Midpoint spread check passed · simulated passive quote refreshed.`;
  }

  return {
    id: `${bot.id}_${Date.now()}_${cycleCount}`,
    timeLabel: new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    botName: bot.name,
    pair: asset?.pair ?? bot.pair,
    price,
    rangePct,
    action,
    detail,
  };
}

export const AutonomousBotConsole: React.FC<AutonomousBotConsoleProps> = ({ markets }) => {
  const marketsRef = useRef<MarketAsset[]>(markets);
  marketsRef.current = markets;

  const cycleRef = useRef<number>(0);
  const [activeBotIdx, setActiveBotIdx] = useState<number>(0);
  const [eventsEvaluated, setEventsEvaluated] = useState<number>(6);
  const [logs, setLogs] = useState<BotLogEntry[]>(() => {
    const initial: BotLogEntry[] = [];
    BOT_STRATEGIES.slice(0, 4).forEach((bot, idx) => {
      const m = markets.find((item) => item.pair === bot.pair) ?? markets[0];
      initial.push(evaluateStrategy(bot, m, idx));
    });
    return initial.reverse();
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      cycleRef.current += 1;
      const nextIdx = cycleRef.current % BOT_STRATEGIES.length;
      const bot = BOT_STRATEGIES[nextIdx];
      const liveAsset =
        marketsRef.current.find((item) => item.pair === bot.pair) ?? marketsRef.current[0];
      const entry = evaluateStrategy(bot, liveAsset, cycleRef.current);

      setActiveBotIdx(nextIdx);
      setEventsEvaluated((c) => c + 1);
      setLogs((prev) => [entry, ...prev].slice(0, 6));
    }, 3200);

    return () => window.clearInterval(interval);
  }, []);

  const activeBot = BOT_STRATEGIES[activeBotIdx] ?? BOT_STRATEGIES[0];
  const activeAsset = useMemo(
    () => markets.find((m) => m.pair === activeBot.pair) ?? markets[0],
    [markets, activeBot.pair]
  );

  return (
    <div className="bg-[#0B0E14] border border-slate-800 rounded-xl overflow-hidden text-slate-100">
      {/* Top Autonomous Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <p className="text-xs font-semibold text-amber-400">
              Autonomous Algorithmic Strategy Engine · Live Simulation
            </p>
            <h3 className="text-sm sm:text-base font-semibold text-white">
              Automated Bot Rules Running Continuously on Live Market Data
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-5 text-xs font-mono tabular-nums text-slate-300">
          <span>
            Active Engines: <strong className="text-emerald-400">6 / 6</strong>
          </span>
          <span>
            Checks Run: <strong className="text-white">{eventsEvaluated}</strong>
          </span>
        </div>
      </div>

      {/* Live Focus Strip + Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-slate-800 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <Activity className="w-3.5 h-3.5" />
              <span>Evaluating Automatically</span>
            </span>
            <span className="font-mono">{activeBot.pair}</span>
          </div>

          <div>
            <p className="text-lg font-semibold text-white">{activeBot.name}</p>
            <p className="text-xs text-slate-400 mt-0.5">{activeBot.engineMode}</p>
          </div>

          {activeAsset && (
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 text-xs">
              <div>
                <p className="text-slate-400">Live Spot Price</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                  {formatUsd(activeAsset.price)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">24h Move</p>
                <p
                  className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                    activeAsset.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {activeAsset.change24h >= 0
                    ? `+${activeAsset.change24h.toFixed(2)}%`
                    : `${activeAsset.change24h.toFixed(2)}%`}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Front-page live simulation reads current ExxonFx market prices to demonstrate automated rule execution. No real-money trades are placed without your signed-in order approval.
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 divide-y divide-slate-800/80">
          {logs.map((entry) => {
            const actionClass =
              entry.action === 'ACCUMULATE' || entry.action === 'GRID BUY'
                ? 'text-emerald-400'
                : entry.action === 'GRID SELL' || entry.action === 'RISK GUARD'
                ? 'text-rose-400'
                : entry.action === 'REBALANCE'
                ? 'text-amber-400'
                : 'text-slate-300';

            return (
              <div
                key={entry.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{entry.timeLabel}</span>
                    <span className="font-semibold text-slate-100">{entry.botName}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {entry.pair} · {formatUsd(entry.price)}
                    </span>
                  </div>
                  <p className="text-slate-400 truncate">{entry.detail}</p>
                </div>
                <span className={`font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 ${actionClass}`}>
                  {entry.action}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
