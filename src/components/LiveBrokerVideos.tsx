import React, { useEffect, useRef, useState } from 'react';
import type { MarketAsset } from '../types/broker';
import { formatUsd } from '../lib/marketData';
import brokerOverviewImg from '../assets/images/broker_showcase_overview_1798582015174.jpg';
import tradersGrowthImg from '../assets/images/traders_project_growth_1798582014808.jpg';
import traderMilestoneImg from '../assets/images/trader_milestone_studio_1798582015223.jpg';
import heroExchangeImg from '../assets/images/hero_panama_exchange_1797455333226.jpg';
import vaultCustodyImg from '../assets/images/hardware_vault_custody_1797455333867.jpg';
import mobileShowcaseImg from '../assets/images/mobile_app_showcase_1797455333132.jpg';

interface LiveBrokerVideosProps {
  markets: MarketAsset[];
  onNavigate: (view: 'trading' | 'wallet' | 'mobile' | 'support') => void;
}

interface VideoChapter {
  timeSec: number;
  label: string;
  caption?: string;
}

interface VideoChannel {
  id: string;
  index: string;
  category: 'Broker Showcase' | 'Project Growth Story' | 'Platform Briefing';
  title: string;
  subtitle: string;
  durationSec: number;
  imagePath: string;
  sceneImages?: string[];
  targetView: 'trading' | 'wallet' | 'mobile' | 'support';
  ctaLabel: string;
  chapters: VideoChapter[];
}

const CHANNEL_PLAY_DURATION_SEC = 16;

const VIDEO_CHANNELS: VideoChannel[] = [
  {
    id: 'broker_showcase',
    index: '01',
    category: 'Broker Showcase',
    title: 'Inside ExxonFx: Complete Brokerage Showcase',
    subtitle: 'Full tour of our trading floor, segregated cold vaults, and private client operations',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: brokerOverviewImg,
    sceneImages: [brokerOverviewImg, heroExchangeImg, vaultCustodyImg],
    targetView: 'trading',
    ctaLabel: 'Open Trading Terminal',
    chapters: [
      { timeSec: 0, label: 'ExxonFx Headquarters', caption: 'Institutional brokerage built for clarity and speed' },
      { timeSec: 5.3, label: 'Multi-Venue Liquidity', caption: 'Live spot and limit routing across deep global books' },
      { timeSec: 10.6, label: 'Custody & Security', caption: 'Segregated cold vaults and multi-factor protection' },
    ],
  },
  {
    id: 'trader_projects',
    index: '02',
    category: 'Project Growth Story',
    title: 'People Building Real Projects Through Trade',
    subtitle: 'How independent teams turn disciplined trading plans into capital for real-world ventures',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: tradersGrowthImg,
    sceneImages: [tradersGrowthImg, traderMilestoneImg, brokerOverviewImg],
    targetView: 'trading',
    ctaLabel: 'Explore Spot Markets',
    chapters: [
      { timeSec: 0, label: 'Elena · Coastal Architecture', caption: 'Accumulating reserve capital through staged BTC limit entries' },
      { timeSec: 5.3, label: 'David · Solar Hardware Studio', caption: 'Using disciplined ETH portfolio gains to fund prototype builds' },
      { timeSec: 10.6, label: 'Private Account Ledger', caption: 'Track your personal settlements securely inside your dashboard' },
    ],
  },
  {
    id: 'founder_launch',
    index: '03',
    category: 'Project Growth Story',
    title: 'From Portfolio Gains to Product Launch',
    subtitle: 'Spotlight on founders scaling hardware and community projects with structured trade discipline',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: traderMilestoneImg,
    sceneImages: [traderMilestoneImg, tradersGrowthImg],
    targetView: 'wallet',
    ctaLabel: 'Fund Your Account',
    chapters: [
      { timeSec: 0, label: 'Milestone Planning', caption: 'Setting clear profit-taking rules before entering volatile pairs' },
      { timeSec: 5.3, label: 'Treasury Allocation', caption: 'Moving realized gains into USD settlement reserves' },
      { timeSec: 10.6, label: 'Project Execution', caption: 'Confirming withdrawals to fund real studio and equipment costs' },
    ],
  },
  {
    id: 'desk',
    index: '04',
    category: 'Platform Briefing',
    title: 'ExxonFx Trading Floor & Liquidity Routing',
    subtitle: 'Sub-20ms smart order execution across tier-one spot venues',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: heroExchangeImg,
    targetView: 'trading',
    ctaLabel: 'Open Trading Terminal',
    chapters: [
      { timeSec: 0, label: 'Trading Floor Open' },
      { timeSec: 5.3, label: 'Order Book Aggregation' },
      { timeSec: 10.6, label: 'Instant Settlement' },
    ],
  },
  {
    id: 'custody',
    index: '05',
    category: 'Platform Briefing',
    title: 'Sovereign Cold-Vault & Hardware Custody',
    subtitle: 'Multi-signature hardware authorization and MFA enforcement',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: vaultCustodyImg,
    targetView: 'wallet',
    ctaLabel: 'Manage Wallets & MFA',
    chapters: [
      { timeSec: 0, label: 'Titanium Key Pairing' },
      { timeSec: 5.3, label: 'Cold Vault Quorum' },
      { timeSec: 10.6, label: 'Address Whitelisting' },
    ],
  },
  {
    id: 'mobile',
    index: '06',
    category: 'Platform Briefing',
    title: 'iOS & Android Biometric Mobile Terminal',
    subtitle: 'Face ID & Fingerprint authentication with fill push alerts',
    durationSec: CHANNEL_PLAY_DURATION_SEC,
    imagePath: mobileShowcaseImg,
    targetView: 'mobile',
    ctaLabel: 'Explore Mobile App',
    chapters: [
      { timeSec: 0, label: 'Biometric Enclave' },
      { timeSec: 5.3, label: 'Live Charting' },
      { timeSec: 10.6, label: 'Push Execution Alerts' },
    ],
  },
];

export const LiveBrokerVideos: React.FC<LiveBrokerVideosProps> = ({ markets, onNavigate }) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardImgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const totalElapsedRef = useRef<number>(0);
  const activeIdxRef = useRef<number>(0);
  const marketsRef = useRef<MarketAsset[]>(markets);
  marketsRef.current = markets;

  const activeChannel = VIDEO_CHANNELS[activeIndex] ?? VIDEO_CHANNELS[0];

  // Preload all unique showcase photographic frames
  useEffect(() => {
    const allPaths = new Set<string>();
    VIDEO_CHANNELS.forEach((ch) => {
      allPaths.add(ch.imagePath);
      ch.sceneImages?.forEach((p) => allPaths.add(p));
    });
    allPaths.forEach((path) => {
      if (!loadedImagesRef.current[path]) {
        const img = new Image();
        img.src = path;
        loadedImagesRef.current[path] = img;
      }
    });
  }, []);

  const getActiveChapter = (channel: VideoChannel, timeSec: number): VideoChapter => {
    let current = channel.chapters[0];
    for (const ch of channel.chapters) {
      if (timeSec >= ch.timeSec) current = ch;
    }
    return current;
  };

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const totalCycleSec = CHANNEL_PLAY_DURATION_SEC * VIDEO_CHANNELS.length;

    const renderFrame = (globalSec: number) => {
      const cyclePos = globalSec % totalCycleSec;
      const channelIdx = Math.floor(cyclePos / CHANNEL_PLAY_DURATION_SEC);
      const localSec = cyclePos % CHANNEL_PLAY_DURATION_SEC;
      const channel = VIDEO_CHANNELS[channelIdx] ?? VIDEO_CHANNELS[0];

      if (activeIdxRef.current !== channelIdx) {
        activeIdxRef.current = channelIdx;
        setActiveIndex(channelIdx);
      }

      // Gently animate ALL 6 showcase preview cards continuously in parallel
      cardImgRefs.current.forEach((el, idx) => {
        if (!el) return;
        const phase = globalSec * 0.45 + idx * 1.1;
        const scale = 1.04 + Math.sin(phase) * 0.05;
        const tx = Math.cos(phase * 0.7) * 6;
        const ty = Math.sin(phase * 0.6) * 3;
        el.style.transform = `scale(${scale.toFixed(4)}) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      });

      const canvas = mainCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const progress = localSec / channel.durationSec;
      const scenes = channel.sceneImages ?? [channel.imagePath];
      const sceneIdx = Math.min(scenes.length - 1, Math.floor(progress * scenes.length));
      const currentScenePath = scenes[sceneIdx];
      const img =
        loadedImagesRef.current[currentScenePath] ?? loadedImagesRef.current[channel.imagePath];

      // 1. Background photo with smooth continuous camera motion
      const sceneProgress = (progress * scenes.length) % 1;
      const scale = 1.02 + Math.sin(sceneProgress * Math.PI) * 0.08;
      const panX = Math.cos(progress * Math.PI * 2) * 18;
      const panY = Math.sin(progress * Math.PI * 2) * 8;

      if (img && img.complete && img.naturalWidth > 0) {
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const canvasAspect = w / h;
        let drawW = w * scale;
        let drawH = h * scale;
        if (imgAspect > canvasAspect) {
          drawH = h * scale;
          drawW = drawH * imgAspect;
        } else {
          drawW = w * scale;
          drawH = drawW / imgAspect;
        }
        const dx = (w - drawW) / 2 + panX;
        const dy = (h - drawH) / 2 + panY;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        ctx.fillStyle = '#0B0E14';
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Contrast gradient scrim
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(9, 11, 14, 0.56)');
      grad.addColorStop(0.45, 'rgba(9, 11, 14, 0.14)');
      grad.addColorStop(1, 'rgba(9, 11, 14, 0.90)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 3. Channel-specific animated overlay graphics
      const phase = progress * Math.PI * 4;
      if (channel.id === 'broker_showcase') {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let x = 48; x <= w - 48; x += 14) {
          const norm = (x - 48) / (w - 96);
          const y =
            h * 0.58 +
            Math.sin(norm * 7 + phase) * 18 +
            Math.cos(norm * 13 - phase * 0.6) * 8;
          if (x === 48) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        const labels = ['Spot & Limit Desk', 'Cold-Vault Custody', 'Private Ledger'];
        labels.forEach((lbl, idx) => {
          const isCurrent = idx === sceneIdx;
          ctx.fillStyle = isCurrent ? 'rgba(245, 158, 11, 0.95)' : 'rgba(226, 232, 240, 0.55)';
          ctx.font = `${isCurrent ? '700' : '500'} 13px "JetBrains Mono", monospace`;
          ctx.fillText(`0${idx + 1} ${lbl}`, 28 + idx * 210, h - 106);
        });
      } else if (channel.id === 'trader_projects' || channel.id === 'founder_launch') {
        const startX = w * 0.58;
        const endX = w - 48;
        const baseY = h * 0.64;
        const peakY = h * 0.34;
        const drawnPct = Math.min(1, 0.25 + progress * 0.9);

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const steps = 28;
        for (let i = 0; i <= Math.floor(steps * drawnPct); i++) {
          const t = i / steps;
          const x = startX + (endX - startX) * t;
          const curve = Math.pow(t, 1.35) + Math.sin(t * Math.PI * 3 + phase * 0.3) * 0.04;
          const y = baseY - (baseY - peakY) * Math.max(0, Math.min(1.05, curve));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        const milestones = [
          { t: 0.15, lbl: 'Entry' },
          { t: 0.55, lbl: 'Reserve' },
          { t: 0.92, lbl: 'Project Funded' },
        ];
        milestones.forEach((ms) => {
          if (drawnPct >= ms.t) {
            const x = startX + (endX - startX) * ms.t;
            const curve = Math.pow(ms.t, 1.35);
            const y = baseY - (baseY - peakY) * curve;
            ctx.fillStyle = '#10B981';
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.font = '600 12px "JetBrains Mono", monospace';
            ctx.fillText(ms.lbl, x - 20, y - 12);
          }
        });
      } else if (channel.id === 'desk') {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let x = 40; x <= w - 40; x += 14) {
          const norm = (x - 40) / (w - 80);
          const y =
            h * 0.56 +
            Math.sin(norm * 8 + phase) * 20 +
            Math.cos(norm * 14 - phase * 0.7) * 10;
          if (x === 40) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (channel.id === 'custody') {
        const cx = w * 0.82;
        const cy = h * 0.36;
        [44, 64, 84].forEach((r, idx) => {
          ctx.strokeStyle =
            idx === 0 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            r,
            phase * (idx % 2 === 0 ? 1 : -1),
            phase * (idx % 2 === 0 ? 1 : -1) + Math.PI * 1.3
          );
          ctx.stroke();
        });
      } else {
        const scanY = h * 0.25 + ((Math.sin(phase) + 1) / 2) * (h * 0.45);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.65, scanY);
        ctx.lineTo(w * 0.92, scanY);
        ctx.stroke();
      }

      // 4. Clean Top Frame Bar & Live Prices (no timecodes or transport controls)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(`EXXONFX  ·  ${channel.category.toUpperCase()}`, 28, 36);

      const btc = marketsRef.current[0];
      const eth = marketsRef.current[1];
      if (btc && eth) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
        ctx.fillText(`BTC ${formatUsd(btc.price)}   ETH ${formatUsd(eth.price)}`, w - 28, 36);
        ctx.textAlign = 'left';
      }

      // 5. Bottom Caption & Current Chapter Line
      const chapter = getActiveChapter(channel, localSec);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 26px "Outfit", sans-serif';
      ctx.fillText(channel.title, 28, h - 62);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
      ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(chapter.caption ?? channel.subtitle, 28, h - 32);
    };

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      totalElapsedRef.current += dt;
      renderFrame(totalElapsedRef.current);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Brokerage Overview &amp; Trader Project Stories
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Showcase Videos
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Continuous showcase across ExxonFx trading operations, custody vaults, and trader project stories.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(activeChannel.targetView)}
          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          {activeChannel.ctaLabel}
        </button>
      </div>

      {/* Continuous Auto-Cycling Cinema Display (Zero Controls) */}
      <div className="bg-[#090B0E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="relative aspect-video w-full bg-[#090B0E]">
          <canvas
            ref={mainCanvasRef}
            width={1280}
            height={720}
            className="w-full h-full block object-cover pointer-events-none select-none"
          />
        </div>
      </div>

      {/* All 6 Showcases Playing Continuously in Motion (Zero Controls / Non-Interactive) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {VIDEO_CHANNELS.map((ch, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <div
              key={ch.id}
              className={`rounded-xl border overflow-hidden transition-colors duration-500 bg-white dark:bg-[#11151C] pointer-events-none select-none ${
                isCurrent
                  ? 'border-amber-500 ring-1 ring-amber-500/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="relative h-40 overflow-hidden bg-slate-900">
                <img
                  ref={(el) => {
                    cardImgRefs.current[idx] = el;
                  }}
                  src={ch.imagePath}
                  alt={ch.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover will-change-transform"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex items-end p-3.5">
                  <span className="font-mono text-[11px] font-medium text-amber-400">
                    {ch.index} · {ch.category}
                  </span>
                </div>
              </div>
              <div className="p-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {ch.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {ch.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quiet Editorial Disclaimer */}
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Project growth showcase stories illustrate disciplined capital management workflows. Digital asset trading carries market risk and outcomes vary.
      </p>
    </section>
  );
};
