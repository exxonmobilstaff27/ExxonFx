import { useCallback, useEffect, useState } from 'react';

export type PriceAlertCondition = 'above' | 'below';
export type PriceAlertStatus = 'active' | 'triggered' | 'paused';

export interface PriceAlert {
  id: string;
  pair: string;
  symbol: string;
  condition: PriceAlertCondition;
  targetPrice: number;
  note: string;
  status: PriceAlertStatus;
  createdAt: number;
  triggeredAt?: number;
  triggeredPrice?: number;
}

export interface PriceAlertPreferences {
  browserNotifications: boolean;
  soundEnabled: boolean;
}

const ALERTS_EVENT = 'exxonfx_price_alerts_updated';
const PREFS_KEY = 'exxonfx_price_alert_prefs_v1';
const MAX_ALERTS = 30;

function getStorageKey(scopeId?: string | null): string {
  const safeScope = (scopeId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `exxonfx_price_alerts_v1_${safeScope}`;
}

export function loadPriceAlerts(scopeId?: string | null): PriceAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(scopeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PriceAlert =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.pair === 'string' &&
          typeof item.symbol === 'string' &&
          (item.condition === 'above' || item.condition === 'below') &&
          typeof item.targetPrice === 'number' &&
          Number.isFinite(item.targetPrice) &&
          item.targetPrice > 0 &&
          (item.status === 'active' || item.status === 'triggered' || item.status === 'paused') &&
          typeof item.createdAt === 'number'
      )
      .slice(0, MAX_ALERTS);
  } catch {
    return [];
  }
}

export function savePriceAlerts(scopeId: string | null | undefined, alerts: PriceAlert[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getStorageKey(scopeId),
      JSON.stringify(alerts.slice(0, MAX_ALERTS))
    );
    window.dispatchEvent(new CustomEvent(ALERTS_EVENT, { detail: { scopeId: scopeId || 'guest' } }));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAlertPreferences(): PriceAlertPreferences {
  if (typeof window === 'undefined') {
    return { browserNotifications: false, soundEnabled: true };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { browserNotifications: false, soundEnabled: true };
    const parsed = JSON.parse(raw) as Partial<PriceAlertPreferences>;
    return {
      browserNotifications: Boolean(parsed.browserNotifications),
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return { browserNotifications: false, soundEnabled: true };
  }
}

export function saveAlertPreferences(prefs: PriceAlertPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(ALERTS_EVENT, { detail: { prefs: true } }));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function fireBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, tag: `exxonfx-alert-${Date.now()}` });
  } catch {
    // Ignore environments that block direct Notification construction
  }
}

export function playAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.38);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Audio playback may be blocked prior to user gesture
  }
}

export function usePriceAlerts(scopeId?: string | null) {
  const normalizedScope = scopeId || 'guest';
  const [alerts, setAlerts] = useState<PriceAlert[]>(() => loadPriceAlerts(normalizedScope));
  const [prefs, setPrefs] = useState<PriceAlertPreferences>(() => loadAlertPreferences());

  useEffect(() => {
    setAlerts(loadPriceAlerts(normalizedScope));
  }, [normalizedScope]);

  useEffect(() => {
    const onUpdate = () => {
      setAlerts(loadPriceAlerts(normalizedScope));
      setPrefs(loadAlertPreferences());
    };
    window.addEventListener(ALERTS_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(ALERTS_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, [normalizedScope]);

  const addAlert = useCallback(
    (input: {
      pair: string;
      symbol: string;
      condition: PriceAlertCondition;
      targetPrice: number;
      note?: string;
    }): { ok: true; alert: PriceAlert } | { ok: false; error: string } => {
      const current = loadPriceAlerts(normalizedScope);
      if (current.length >= MAX_ALERTS) {
        return { ok: false, error: `Maximum ${MAX_ALERTS} price alerts reached. Remove old alerts first.` };
      }
      if (!Number.isFinite(input.targetPrice) || input.targetPrice <= 0) {
        return { ok: false, error: 'Enter a valid positive target price.' };
      }
      const nextAlert: PriceAlert = {
        id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        pair: input.pair,
        symbol: input.symbol,
        condition: input.condition,
        targetPrice: Number(input.targetPrice.toFixed(input.targetPrice < 10 ? 4 : 2)),
        note: (input.note ?? '').trim().slice(0, 120),
        status: 'active',
        createdAt: Date.now(),
      };
      const updated = [nextAlert, ...current];
      setAlerts(updated);
      savePriceAlerts(normalizedScope, updated);
      return { ok: true, alert: nextAlert };
    },
    [normalizedScope]
  );

  const removeAlert = useCallback(
    (id: string) => {
      const current = loadPriceAlerts(normalizedScope);
      const updated = current.filter((a) => a.id !== id);
      setAlerts(updated);
      savePriceAlerts(normalizedScope, updated);
    },
    [normalizedScope]
  );

  const togglePauseAlert = useCallback(
    (id: string) => {
      const current = loadPriceAlerts(normalizedScope);
      const updated = current.map((a) => {
        if (a.id !== id || a.status === 'triggered') return a;
        return { ...a, status: a.status === 'active' ? ('paused' as const) : ('active' as const) };
      });
      setAlerts(updated);
      savePriceAlerts(normalizedScope, updated);
    },
    [normalizedScope]
  );

  const rearmAlert = useCallback(
    (id: string) => {
      const current = loadPriceAlerts(normalizedScope);
      const updated = current.map((a) => {
        if (a.id !== id) return a;
        return {
          ...a,
          status: 'active' as const,
          triggeredAt: undefined,
          triggeredPrice: undefined,
        };
      });
      setAlerts(updated);
      savePriceAlerts(normalizedScope, updated);
    },
    [normalizedScope]
  );

  const clearTriggered = useCallback(() => {
    const current = loadPriceAlerts(normalizedScope);
    const updated = current.filter((a) => a.status !== 'triggered');
    setAlerts(updated);
    savePriceAlerts(normalizedScope, updated);
  }, [normalizedScope]);

  const updatePreferences = useCallback((next: Partial<PriceAlertPreferences>) => {
    const merged = { ...loadAlertPreferences(), ...next };
    setPrefs(merged);
    saveAlertPreferences(merged);
  }, []);

  return {
    alerts,
    prefs,
    addAlert,
    removeAlert,
    togglePauseAlert,
    rearmAlert,
    clearTriggered,
    updatePreferences,
  };
}
