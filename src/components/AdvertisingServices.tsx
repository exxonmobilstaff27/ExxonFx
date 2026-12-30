import React, { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { ArrowUpRight, Megaphone, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd } from '../lib/marketData';
import {
  FIELD_LIMITS,
  type AdCampaign,
  type AdPlacement,
  type AdTargetView,
  type UserAccount,
} from '../types/broker';

interface AdvertisingServicesProps {
  user: User | null;
  profile: UserAccount | null;
  myCampaigns: AdCampaign[];
  activeCampaigns: AdCampaign[];
  onRequireSignIn: () => void;
  onPreviewNavigate: (view: AdTargetView, pair?: string) => void;
}

const PLACEMENT_OPTIONS: Array<{ id: AdPlacement; label: string; rateNote: string }> = [
  { id: 'overview_spotlight', label: 'Overview Partner Spotlight', rateNote: '$250/day min' },
  { id: 'trading_banner', label: 'Trading Terminal Banner', rateNote: '$150/day min' },
  { id: 'market_feed', label: 'Market Feed Placement', rateNote: '$100/day min' },
];

const TARGET_PAIRS = ['BTC/USD', 'ETH/USD', 'SOL/USD', 'AVAX/USD', 'ADA/USD', 'XRP/USD'];

export const AdvertisingServices: React.FC<AdvertisingServicesProps> = ({
  user,
  profile,
  myCampaigns,
  activeCampaigns,
  onRequireSignIn,
  onPreviewNavigate,
}) => {
  const [advertiserName, setAdvertiserName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bodyCopy, setBodyCopy] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Trade Now');
  const [placement, setPlacement] = useState<AdPlacement>('overview_spotlight');
  const [targetView, setTargetView] = useState<AdTargetView>('trading');
  const [targetPair, setTargetPair] = useState('BTC/USD');
  const [dailyBudgetUsd, setDailyBudgetUsd] = useState('350');
  const [launchActive, setLaunchActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const summary = useMemo(() => {
    const totalBudget = activeCampaigns.reduce((acc, c) => acc + c.dailyBudgetUsd, 0);
    const totalClicks = myCampaigns.reduce((acc, c) => acc + c.clicks, 0);
    const totalImpressions = myCampaigns.reduce((acc, c) => acc + c.impressions, 0);
    return {
      liveCount: activeCampaigns.length,
      myCount: myCampaigns.length,
      totalBudget,
      totalClicks,
      totalImpressions,
    };
  }, [activeCampaigns, myCampaigns]);

  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }

    const cleanAdv = advertiserName.trim().slice(0, FIELD_LIMITS.adAdvertiserMax);
    const cleanHeadline = headline.trim().slice(0, FIELD_LIMITS.adHeadlineMax);
    const cleanBody = bodyCopy.trim().slice(0, FIELD_LIMITS.adBodyMax);
    const cleanCta = ctaLabel.trim().slice(0, FIELD_LIMITS.adCtaMax);
    const budget = Number(dailyBudgetUsd);

    if (cleanAdv.length < 2 || cleanHeadline.length < 4 || cleanBody.length < 8 || cleanCta.length < 2) {
      setFeedback({
        type: 'error',
        text: 'Complete advertiser name, headline (4+ chars), copy (8+ chars), and CTA label.',
      });
      return;
    }

    if (!Number.isFinite(budget) || budget < 25 || budget > 100000) {
      setFeedback({
        type: 'error',
        text: 'Daily budget must be between $25 and $100,000 USD.',
      });
      return;
    }

    setBusy(true);
    try {
      const ref = doc(collection(db, 'adCampaigns'));
      await setDoc(ref, {
        ownerId: user.uid,
        ownerEmail: profile.email,
        advertiserName: cleanAdv,
        headline: cleanHeadline,
        bodyCopy: cleanBody,
        ctaLabel: cleanCta,
        targetView,
        targetPair,
        placement,
        dailyBudgetUsd: Number(budget.toFixed(2)),
        impressions: 0,
        clicks: 0,
        status: launchActive ? 'active' : 'paused',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setAdvertiserName('');
      setHeadline('');
      setBodyCopy('');
      setFeedback({
        type: 'success',
        text: launchActive
          ? `Campaign published live to ${PLACEMENT_OPTIONS.find((p) => p.id === placement)?.label}.`
          : 'Campaign saved in paused state.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'adCampaigns');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (campaign: AdCampaign) => {
    if (!user) return;
    const nextStatus = campaign.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'adCampaigns', campaign.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${campaign.id}`);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'adCampaigns', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `adCampaigns/${id}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            ExxonFx Ad Network · Front Page Showcase Placements
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Live Advertising Services
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
            Launch real-time sponsored placements strictly on the ExxonFx Home Service front page — never inside customer or admin dashboards.
          </p>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Live Network Campaigns</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.liveCount}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Your Campaigns</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.myCount}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Daily Network Spend</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(summary.totalBudget)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Your Recorded Clicks</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.totalClicks.toLocaleString()}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Campaign Builder */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-5">
            <Megaphone className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Create Live Ad Campaign
            </h2>
          </div>

          <form onSubmit={handleLaunchCampaign} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Advertiser / Protocol Name
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.adAdvertiserMax}
                  value={advertiserName}
                  onChange={(e) => setAdvertiserName(e.target.value)}
                  placeholder="e.g. Arbitrum Liquidity Desk"
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Daily Budget (USD)
                </label>
                <input
                  type="number"
                  min={25}
                  max={100000}
                  step="25"
                  value={dailyBudgetUsd}
                  onChange={(e) => setDailyBudgetUsd(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Placement Slot
              </label>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              >
                {PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.rateNote})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Headline
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.adHeadlineMax}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Zero-maker-fee ETH/USD execution for institutional desks"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Supporting Copy
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.adBodyMax}
                value={bodyCopy}
                onChange={(e) => setBodyCopy(e.target.value)}
                placeholder="Concise institutional value proposition..."
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.adCtaMax}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Destination
                </label>
                <select
                  value={targetView}
                  onChange={(e) => setTargetView(e.target.value as AdTargetView)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="trading">Trading Terminal</option>
                  <option value="wallet">Wallet & MFA</option>
                  <option value="mobile">Mobile App</option>
                  <option value="support">24/7 Support</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Target Pair
                </label>
                <select
                  value={targetPair}
                  onChange={(e) => setTargetPair(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {TARGET_PAIRS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchActive}
                  onChange={(e) => setLaunchActive(e.target.checked)}
                  className="rounded border-slate-400"
                />
                <span>Publish campaign immediately to live placements</span>
              </label>
            </div>

            {user ? (
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{busy ? 'Publishing...' : 'Launch Live Campaign'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors"
              >
                Sign In to Launch Advertising
              </button>
            )}
          </form>
        </div>

        {/* Live Preview & Your Campaigns */}
        <div className="lg:col-span-6 space-y-6">
          {/* Real-Time Placement Preview */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Placement Preview
            </h2>
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#090B0E] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  Sponsored Placement
                </span>
                <span aria-hidden="true">·</span>
                <span>{advertiserName.trim() || 'Your Protocol Name'}</span>
              </div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {headline.trim() || 'Your headline appears here on the ExxonFx front page'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {bodyCopy.trim() ||
                  'Supporting campaign copy explains liquidity, custody, or institutional incentives to active traders.'}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onPreviewNavigate(targetView, targetPair)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                >
                  <span>{ctaLabel.trim() || 'Trade Now'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Your Campaigns Ledger */}
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Your Campaigns ({myCampaigns.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">Real-Time Delivery</span>
            </div>

            {!user ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                Sign in with Google to create, pause, and monitor your live advertising campaigns.
              </div>
            ) : myCampaigns.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                You have not launched any campaigns yet. Use the builder on the left to publish your first live placement.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {myCampaigns.map((camp) => (
                  <div key={camp.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {camp.advertiserName}
                        </span>
                        <span>·</span>
                        <span>{camp.placement.replace('_', ' ')}</span>
                        <span>·</span>
                        <span
                          className={
                            camp.status === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : camp.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400 font-medium'
                              : 'text-amber-600 dark:text-amber-400 font-medium'
                          }
                        >
                          {camp.status}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1 truncate">
                        {camp.headline}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                        Budget {formatUsd(camp.dailyBudgetUsd)}/day · {camp.clicks} clicks
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {camp.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(camp)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {camp.status === 'active' ? (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Resume</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteCampaign(camp.id)}
                        aria-label={`Delete ${camp.advertiserName}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
