import React, { useEffect, useMemo, useState } from 'react';
import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { ArrowUpRight, Megaphone } from 'lucide-react';
import { db } from '../lib/firebase';
import type { AdCampaign, AdPlacement, AdTargetView } from '../types/broker';
import heroExchangeImg from '../assets/images/hero_panama_exchange_1797455333226.jpg';
import vaultCustodyImg from '../assets/images/hardware_vault_custody_1797455333867.jpg';
import mobileShowcaseImg from '../assets/images/mobile_app_showcase_1797455333132.jpg';

interface LiveAdPlacementProps {
  placement: AdPlacement;
  campaigns: AdCampaign[];
  user: User | null;
  onNavigate: (view: AdTargetView | 'advertising', pair?: string) => void;
  compact?: boolean;
}

interface AdSlide {
  id: string;
  isLiveCampaign: boolean;
  advertiserName: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
  targetView: AdTargetView;
  targetPair: string;
  imagePath?: string;
}

const DEFAULT_PARTNER_SLIDES: Record<AdPlacement, AdSlide[]> = {
  overview_spotlight: [
    {
      id: 'default-overview-1',
      isLiveCampaign: false,
      advertiserName: 'Solana Institutional Desk',
      headline: 'Zero-fee SOL/USD block liquidity for verified Tier 2 & Institutional desks',
      bodyCopy:
        'Route high-volume Solana spot executions through ExxonFx with sub-20ms settlement and segregated cold-vault custody.',
      ctaLabel: 'Trade SOL/USD',
      targetView: 'trading',
      targetPair: 'SOL/USD',
      imagePath: heroExchangeImg,
    },
    {
      id: 'default-overview-2',
      isLiveCampaign: false,
      advertiserName: 'ExxonFx Cold-Vault Treasury',
      headline: 'Multi-signature hardware custody with 100% segregated client asset backing',
      bodyCopy:
        'Protect BTC, ETH, and USD reserves with titanium hardware key approvals and real-time withdrawal whitelisting.',
      ctaLabel: 'Explore Custody',
      targetView: 'wallet',
      targetPair: 'BTC/USD',
      imagePath: vaultCustodyImg,
    },
    {
      id: 'default-overview-3',
      isLiveCampaign: false,
      advertiserName: 'ExxonFx Mobile Terminal',
      headline: 'Trade anywhere on iOS & Android with biometric security and live alerts',
      bodyCopy:
        'Authenticate instantaneously with Face ID or fingerprint and monitor live fills directly from your mobile device.',
      ctaLabel: 'Open Mobile Terminal',
      targetView: 'mobile',
      targetPair: 'ETH/USD',
      imagePath: mobileShowcaseImg,
    },
  ],
  trading_banner: [
    {
      id: 'default-trading-1',
      isLiveCampaign: false,
      advertiserName: 'Ledger Enterprise Custody',
      headline: 'Hardware multi-signature settlement protection for BTC/USD & ETH/USD desks',
      bodyCopy:
        'Pair your hardware security module directly inside Wallet & MFA for instant withdrawal whitelisting.',
      ctaLabel: 'Connect Hardware',
      targetView: 'wallet',
      targetPair: 'BTC/USD',
    },
    {
      id: 'default-trading-2',
      isLiveCampaign: false,
      advertiserName: 'ExxonFx Liquidity Engine',
      headline: 'Direct spot & limit routing across deep global digital asset books',
      bodyCopy:
        'Experience tight institutional spreads with transparent execution fees around the clock.',
      ctaLabel: 'Open Markets',
      targetView: 'trading',
      targetPair: 'BTC/USD',
    },
  ],
  market_feed: [
    {
      id: 'default-market-1',
      isLiveCampaign: false,
      advertiserName: 'Ethereum Staking Vault',
      headline: 'Institutional ETH/USD liquidity paired with segregated cold custody',
      bodyCopy:
        'Trade Ethereum spot pairs with transparent 0.10% execution fees and 24/7 New York, USA desk coverage.',
      ctaLabel: 'Open ETH/USD',
      targetView: 'trading',
      targetPair: 'ETH/USD',
    },
    {
      id: 'default-market-2',
      isLiveCampaign: false,
      advertiserName: 'ExxonFx Private Client Desk',
      headline: 'Dedicated 24/7 onboarding & specialist coverage for verified accounts',
      bodyCopy:
        'Submit account enquiries anytime and receive direct updates straight to your inbox.',
      ctaLabel: 'Contact Support',
      targetView: 'support',
      targetPair: 'BTC/USD',
    },
  ],
};

const SLIDE_DURATION_MS = 6000;

export const LiveAdPlacement: React.FC<LiveAdPlacementProps> = ({
  placement,
  campaigns,
  user,
  onNavigate,
  compact = false,
}) => {
  const slides = useMemo<AdSlide[]>(() => {
    const liveSlides: AdSlide[] = campaigns
      .filter((c) => c.status === 'active' && c.placement === placement)
      .map((c) => ({
        id: c.id,
        isLiveCampaign: true,
        advertiserName: c.advertiserName,
        headline: c.headline,
        bodyCopy: c.bodyCopy,
        ctaLabel: c.ctaLabel,
        targetView: c.targetView,
        targetPair: c.targetPair,
      }));
    const defaults = DEFAULT_PARTNER_SLIDES[placement];
    return liveSlides.length > 0 ? [...liveSlides, ...defaults] : defaults;
  }, [campaigns, placement]);

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const initialDelay =
      placement === 'overview_spotlight' ? 0 : placement === 'trading_banner' ? 1800 : 3400;
    let intervalId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
      intervalId = window.setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % slides.length);
      }, SLIDE_DURATION_MS);
    }, SLIDE_DURATION_MS - initialDelay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [placement, slides.length]);

  const ad = slides[activeIndex % slides.length] ?? DEFAULT_PARTNER_SLIDES[placement][0];

  const handleClick = () => {
    if (ad.isLiveCampaign && user && user.emailVerified) {
      updateDoc(doc(db, 'adCampaigns', ad.id), {
        clicks: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Non-blocking telemetry click counter
      });
    }
    onNavigate(ad.targetView, ad.targetPair);
  };

  if (compact) {
    return (
      <div className="relative overflow-hidden bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div
          key={ad.id}
          className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 min-w-0 flex-1 transition-opacity duration-500"
        >
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
            Sponsored · {ad.advertiserName}
          </span>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 truncate">
            {ad.headline}
          </p>
        </div>

        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          <span>{ad.ctaLabel}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden bg-[#090B0E] border border-slate-200 dark:border-slate-800 rounded-xl min-h-[190px] flex items-center">
      {ad.imagePath && (
        <img
          key={`img_${ad.id}`}
          src={ad.imagePath}
          alt={ad.advertiserName}
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-35"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090B0E]/95 via-[#090B0E]/82 to-[#090B0E]/65" />

      <div
        key={ad.id}
        className="relative z-10 w-full p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-opacity duration-500"
      >
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-semibold text-amber-400">Sponsored Showcase</span>
            <span aria-hidden="true">·</span>
            <span>{ad.advertiserName}</span>
          </div>
          <h3 className="text-lg sm:text-xl font-semibold text-white">
            {ad.headline}
          </h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            {ad.bodyCopy}
          </p>
        </div>

        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          <span>{ad.ctaLabel}</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
