import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BellOff,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MarketAsset } from '../types/broker';
import { formatUsd } from '../lib/marketData';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  usePriceAlerts,
  type PriceAlertCondition,
  type PriceAlertStatus,
} from '../lib/priceAlerts';
import { LivePrice } from './LivePrice';

interface PriceAlertsWidgetProps {
  scopeId?: string | null;
  markets: MarketAsset[];
  defaultPair?: string;
  compact?: boolean;
  onTradePair?: (pair: string) => void;
}

export const PriceAlertsWidget: React.FC<PriceAlertsWidgetProps> = ({
  scopeId,
  markets,
  defaultPair,
  compact = false,
  onTradePair,
}) => {
  const {
    alerts,
    prefs,
    addAlert,
    removeAlert,
    togglePauseAlert,
    rearmAlert,
    clearTriggered,
    updatePreferences,
  } = usePriceAlerts(scopeId);

  const initialPair = defaultPair || markets[0]?.pair || 'BTC/USD';
  const [selectedPair, setSelectedPair] = useState<string>(initialPair);
  const [condition, setCondition] = useState<PriceAlertCondition>('above');
  const [targetInput, setTargetInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | PriceAlertStatus>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );

  useEffect(() => {
    if (defaultPair && markets.some((m) => m.pair === defaultPair)) {
      setSelectedPair(defaultPair);
      setTargetInput('');
    }
  }, [defaultPair, markets]);

  const activeMarket = useMemo(
    () => markets.find((m) => m.pair === selectedPair) ?? markets[0],
    [markets, selectedPair]
  );

  const counts = useMemo(
    () => ({
      all: alerts.length,
      active: alerts.filter((a) => a.status === 'active').length,
      triggered: alerts.filter((a) => a.status === 'triggered').length,
      paused: alerts.filter((a) => a.status === 'paused').length,
    }),
    [alerts]
  );

  const visibleAlerts = useMemo(() => {
    if (filterStatus === 'all') return alerts;
    return alerts.filter((a) => a.status === filterStatus);
  }, [alerts, filterStatus]);

  const applyOffsetPreset = (pctDelta: number) => {
    if (!activeMarket) return;
    const raw = activeMarket.price * (1 + pctDelta / 100);
    const rounded = raw < 10 ? raw.toFixed(4) : raw.toFixed(2);
    setTargetInput(rounded);
    setCondition(pctDelta >= 0 ? 'above' : 'below');
    setFeedback(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!activeMarket) return;

    const numericTarget = Number(targetInput);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid target price greater than 0.' });
      return;
    }

    const res = addAlert({
      pair: activeMarket.pair,
      symbol: activeMarket.symbol,
      condition,
      targetPrice: numericTarget,
      note: noteInput,
    });

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error });
      return;
    }

    setTargetInput('');
    setNoteInput('');
    setFeedback({
      type: 'success',
      text: `Alert armed for ${activeMarket.symbol} ${condition === 'above' ? 'above' : 'below'} ${formatUsd(
        res.alert.targetPrice
      )}.`,
    });
  };

  const handleToggleBrowserNotifications = async () => {
    if (browserPerm === 'unsupported') {
      setFeedback({
        type: 'error',
        text: 'Browser notifications are unavailable here. In-app alert banners remain active.',
      });
      return;
    }
    if (prefs.browserNotifications) {
      updatePreferences({ browserNotifications: false });
      return;
    }
    if (browserPerm === 'granted') {
      updatePreferences({ browserNotifications: true });
      return;
    }
    const nextPerm = await requestBrowserNotificationPermission();
    setBrowserPerm(nextPerm);
    if (nextPerm === 'granted') {
      updatePreferences({ browserNotifications: true });
      setFeedback({ type: 'success', text: 'Desktop notifications enabled for triggered price alerts.' });
    } else {
      updatePreferences({ browserNotifications: false });
      setFeedback({
        type: 'error',
        text: 'Notification permission was blocked. In-app alerts will still notify you live.',
      });
    }
  };

  return (
    <section className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Price Alert Manager
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {counts.active} active · {counts.triggered} triggered · Monitored continuously on live quotes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updatePreferences({ soundEnabled: !prefs.soundEnabled })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              prefs.soundEnabled
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
            aria-label="Toggle alert sound"
          >
            {prefs.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{prefs.soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleBrowserNotifications()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              prefs.browserNotifications && browserPerm === 'granted'
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {prefs.browserNotifications && browserPerm === 'granted' ? (
              <Bell className="w-3.5 h-3.5" />
            ) : (
              <BellOff className="w-3.5 h-3.5" />
            )}
            <span>
              {prefs.browserNotifications && browserPerm === 'granted'
                ? 'Browser Alerts On'
                : 'Enable Push'}
            </span>
          </button>
        </div>
      </div>

      {/* Create Alert Form */}
      <form
        onSubmit={handleSubmit}
        className={`p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1016]/70 space-y-4`}
      >
        <div
          className={`grid gap-3 ${
            compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 md:grid-cols-12'
          } items-end`}
        >
          <div className={compact ? '' : 'md:col-span-3'}>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Asset Pair
            </label>
            <select
              value={selectedPair}
              onChange={(e) => {
                setSelectedPair(e.target.value);
                setTargetInput('');
                setFeedback(null);
              }}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {markets.map((m) => (
                <option key={m.pair} value={m.pair}>
                  {m.pair} — {formatUsd(m.price)}
                </option>
              ))}
            </select>
          </div>

          <div className={compact ? '' : 'md:col-span-3'}>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Trigger Condition
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setCondition('above')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  condition === 'above'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Above</span>
              </button>
              <button
                type="button"
                onClick={() => setCondition('below')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  condition === 'below'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <ArrowDownRight className="w-3.5 h-3.5" />
                <span>Below</span>
              </button>
            </div>
          </div>

          <div className={compact ? '' : 'md:col-span-3'}>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Target Price (USD)
              </label>
              {activeMarket && (
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Now {formatUsd(activeMarket.price)}
                </span>
              )}
            </div>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder={activeMarket ? String(Number((activeMarket.price * 1.02).toFixed(activeMarket.price < 10 ? 4 : 2))) : '0.00'}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className={compact ? '' : 'md:col-span-3'}>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Alert</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Quick target:</span>
            {[-5, -2, -0.5, 0.5, 2, 5].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => applyOffsetPreset(pct)}
                className={`px-2 py-1 rounded-md border text-[11px] font-mono tabular-nums transition-colors ${
                  pct >= 0
                    ? 'border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                    : 'border-rose-500/25 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10'
                }`}
              >
                {pct > 0 ? `+${pct}%` : `${pct}%`}
              </button>
            ))}
          </div>

          {!compact && (
            <input
              type="text"
              maxLength={120}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Optional note (e.g., breakout entry, take-profit)"
              className="flex-1 min-w-[220px] max-w-sm px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
            />
          )}
        </div>

        {feedback && (
          <div
            className={`px-3 py-2 rounded-lg text-xs border flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {/* Filter Bar */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'active', label: `Active (${counts.active})` },
              { id: 'triggered', label: `Triggered (${counts.triggered})` },
              { id: 'paused', label: `Paused (${counts.paused})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterStatus === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {counts.triggered > 0 && (
          <button
            type="button"
            onClick={clearTriggered}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            Clear Triggered
          </button>
        )}
      </div>

      {/* Alerts List */}
      {visibleAlerts.length === 0 ? (
        <div className="p-8 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No price alerts {filterStatus === 'all' ? 'configured yet' : `in ${filterStatus}`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Set an above or below threshold for any live crypto pair to get notified automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5 font-medium">Pair &amp; Rule</th>
                <th className="py-3 px-5 font-medium text-right">Target</th>
                <th className="py-3 px-5 font-medium text-right">Live Price</th>
                <th className="py-3 px-5 font-medium hidden sm:table-cell">Distance / Status</th>
                <th className="py-3 px-5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
              {visibleAlerts.map((alert) => {
                const live = markets.find((m) => m.pair === alert.pair);
                const livePrice = live?.price ?? alert.targetPrice;
                const diffPct =
                  livePrice > 0 ? ((alert.targetPrice - livePrice) / livePrice) * 100 : 0;
                const absDiffPct = Math.abs(diffPct);
                // Proximity bar fills closer to 100% as live price nears target within a 10% window
                const proximityPct =
                  alert.status === 'triggered'
                    ? 100
                    : Math.max(4, Math.min(100, Math.round(100 - (absDiffPct / 10) * 100)));

                return (
                  <tr
                    key={alert.id}
                    className={`transition-colors ${
                      alert.status === 'triggered'
                        ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-5">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {alert.pair}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 font-medium ${
                              alert.condition === 'above'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {alert.condition === 'above' ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : (
                              <ArrowDownRight className="w-3 h-3" />
                            )}
                            {alert.condition === 'above' ? 'Rises above' : 'Drops below'}
                          </span>
                        </div>
                        {alert.note && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {alert.note}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatUsd(alert.targetPrice)}
                    </td>

                    <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <LivePrice price={livePrice} resetKey={alert.pair} />
                    </td>

                    <td className="py-3 px-5 hidden sm:table-cell">
                      {alert.status === 'triggered' ? (
                        <div className="space-y-0.5">
                          <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Met at {formatUsd(alert.triggeredPrice ?? livePrice)}
                          </p>
                          {alert.triggeredAt && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {new Date(alert.triggeredAt).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </p>
                          )}
                        </div>
                      ) : alert.status === 'paused' ? (
                        <span className="text-slate-500 dark:text-slate-400 font-medium">Paused</span>
                      ) : (
                        <div className="space-y-1 max-w-[160px]">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            <span>{diffPct >= 0 ? `+${diffPct.toFixed(2)}%` : `${diffPct.toFixed(2)}%`}</span>
                            <span>to target</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                alert.condition === 'above' ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${proximityPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        {onTradePair && (
                          <button
                            type="button"
                            onClick={() => onTradePair(alert.pair)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-amber-500 hover:text-slate-950 hover:border-amber-500 transition-colors"
                          >
                            Trade
                          </button>
                        )}
                        {alert.status === 'triggered' ? (
                          <button
                            type="button"
                            onClick={() => rearmAlert(alert.id)}
                            title="Re-arm alert"
                            aria-label={`Re-arm ${alert.pair} alert`}
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:border-amber-500/50 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => togglePauseAlert(alert.id)}
                            title={alert.status === 'active' ? 'Pause alert' : 'Resume alert'}
                            aria-label={`${alert.status === 'active' ? 'Pause' : 'Resume'} ${alert.pair} alert`}
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:border-amber-500/50 transition-colors"
                          >
                            {alert.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeAlert(alert.id)}
                          title="Delete alert"
                          aria-label={`Delete ${alert.pair} alert`}
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-500 hover:border-rose-500/50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
