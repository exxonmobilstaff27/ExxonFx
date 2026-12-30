import React, { useEffect, useRef, useState } from 'react';
import { formatUsd } from '../lib/marketData';

export type PriceFlashDirection = 'up' | 'down' | null;

export interface PriceFlashState {
  direction: PriceFlashDirection;
  flashKey: number;
}

/**
 * Tracks consecutive numeric price updates and returns a short-lived
 * directional flash state. Pass `resetKey` (e.g. pair symbol) so switching
 * instruments never triggers a false flash against the prior instrument.
 */
export function usePriceFlash(price: number, resetKey?: string, durationMs = 920): PriceFlashState {
  const prevPriceRef = useRef<number>(price);
  const prevKeyRef = useRef<string | undefined>(resetKey);
  const timerRef = useRef<number | null>(null);
  const [state, setState] = useState<PriceFlashState>({ direction: null, flashKey: 0 });

  useEffect(() => {
    if (prevKeyRef.current !== resetKey) {
      prevKeyRef.current = resetKey;
      prevPriceRef.current = price;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setState((prev) => (prev.direction === null ? prev : { direction: null, flashKey: prev.flashKey }));
      return;
    }

    const prevPrice = prevPriceRef.current;
    if (price !== prevPrice && Number.isFinite(price) && Number.isFinite(prevPrice)) {
      const direction: PriceFlashDirection = price > prevPrice ? 'up' : 'down';
      prevPriceRef.current = price;
      setState((prev) => ({ direction, flashKey: prev.flashKey + 1 }));

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setState((prev) => ({ ...prev, direction: null }));
        timerRef.current = null;
      }, durationMs);
    } else {
      prevPriceRef.current = price;
    }
  }, [price, resetKey, durationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return state;
}

interface LivePriceProps {
  price: number;
  resetKey?: string;
  compact?: boolean;
  showArrow?: boolean;
  className?: string;
  activeInverted?: boolean;
}

/**
 * Displays a live-updating USD price with smooth emerald/rose pulse and flash
 * feedback on every incoming tick, using tabular monospace digits to prevent
 * layout shift.
 */
export const LivePrice: React.FC<LivePriceProps> = ({
  price,
  resetKey,
  compact = false,
  showArrow = false,
  className = '',
  activeInverted = false,
}) => {
  const { direction, flashKey } = usePriceFlash(price, resetKey);

  const flashClass =
    direction === 'up'
      ? activeInverted
        ? 'animate-price-flash-up ring-1 ring-emerald-400/40'
        : 'animate-price-flash-up'
      : direction === 'down'
      ? activeInverted
        ? 'animate-price-flash-down ring-1 ring-rose-400/40'
        : 'animate-price-flash-down'
      : '';

  return (
    <span
      key={flashKey}
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 -mx-1.5 -my-0.5 font-mono tabular-nums transition-colors duration-300 will-change-transform ${flashClass} ${className}`}
    >
      {showArrow && direction && (
        <span
          aria-hidden="true"
          className={`text-[9px] leading-none ${
            direction === 'up' ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
          }`}
        >
          {direction === 'up' ? '▲' : '▼'}
        </span>
      )}
      <span>{formatUsd(price, compact)}</span>
    </span>
  );
};
