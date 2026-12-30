import React, { useState } from 'react';
import { Bell, CheckCircle2, Fingerprint, Lock, Smartphone, Unlock } from 'lucide-react';
import type { MarketAsset, UserAccount } from '../types/broker';
import { formatUsd } from '../lib/marketData';
import mobileShowcaseImg from '../assets/images/mobile_app_showcase_1797455333132.jpg';

interface MobileAppSectionProps {
  profile: UserAccount | null;
  markets: MarketAsset[];
  onOpenTrading: () => void;
}

interface PushAlertItem {
  id: string;
  title: string;
  body: string;
  time: string;
}

export const MobileAppSection: React.FC<MobileAppSectionProps> = ({
  profile,
  markets,
  onOpenTrading,
}) => {
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [biometricUnlocked, setBiometricUnlocked] = useState<boolean>(false);
  const [alerts, setAlerts] = useState<PushAlertItem[]>([
    {
      id: '1',
      title: 'BTC/USD Price Alert',
      body: `Bitcoin crossed ${formatUsd(markets[0]?.price ?? 94280)} with +2.84% 24h momentum.`,
      time: 'Just now',
    },
    {
      id: '2',
      title: 'Hardware Vault Confirmed',
      body: 'Multi-factor signature approved for ExxonFx Cold Vault.',
      time: '12m ago',
    },
  ]);

  const handleTestPush = () => {
    const btc = markets[0];
    const nextAlert: PushAlertItem = {
      id: String(Date.now()),
      title: `${platform === 'ios' ? 'iOS' : 'Android'} Execution Fill`,
      body: `Limit Buy 0.25 ${btc?.symbol ?? 'BTC'} filled at ${formatUsd(btc?.price ?? 94280)}.`,
      time: 'Now',
    };
    setAlerts((prev) => [nextAlert, ...prev.slice(0, 3)]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left: Editorial Overview & Platform Specs */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              ExxonFx Mobile · iOS 18+ & Android 14+
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
              Dedicated mobile execution with biometric login and push alerts
            </h1>
            <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Manage live crypto positions, confirm hardware vault withdrawals, and receive sub-second execution push notifications on iOS and Android without sacrificing institutional custody controls.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                <Fingerprint className="w-4 h-4 text-amber-500" />
                <span>Biometric Enclave</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Face ID and Android BiometricPrompt hardware keys sign session tokens locally on-device.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                <Bell className="w-4 h-4 text-amber-500" />
                <span>Instant Push Routing</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Real-time APNs & FCM notifications for limit order fills, price targets, and MFA prompts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestPush}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4" />
              <span>Simulate Push Alert</span>
            </button>
            <button
              type="button"
              onClick={onOpenTrading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Sync with Web Terminal</span>
            </button>
          </div>

          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-56">
            <img
              src={mobileShowcaseImg}
              alt="Mobile application hardware showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Right: Interactive Mobile Terminal Simulator */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => setPlatform('ios')}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                platform === 'ios'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              iOS (Face ID)
            </button>
            <button
              type="button"
              onClick={() => setPlatform('android')}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                platform === 'android'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Android (Biometric)
            </button>
          </div>

          <div className="w-full max-w-[360px] rounded-[2rem] bg-[#0C0F14] border-4 border-slate-800 p-5 text-slate-100 shadow-2xl space-y-5">
            {/* Phone Status Header */}
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>ExxonFx {platform === 'ios' ? 'iOS' : 'Android'}</span>
              <span className="flex items-center gap-1">
                <Smartphone className="w-3 h-3" />
                <span>Secure Enclave</span>
              </span>
            </div>

            {!biometricUnlocked ? (
              <div className="py-12 text-center space-y-5">
                <div className="w-16 h-16 mx-auto rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
                  <Fingerprint className="w-8 h-8 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Biometric Verification</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-[240px] mx-auto">
                    {platform === 'ios'
                      ? 'Use Face ID to decrypt your ExxonFx mobile session.'
                      : 'Touch the biometric sensor to unlock your trading terminal.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBiometricUnlocked(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Authenticate with {platform === 'ios' ? 'Face ID' : 'Fingerprint'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-400">Available Buying Power</p>
                    <p className="font-mono text-xl font-semibold tabular-nums text-white">
                      {formatUsd(profile?.cashUsdBalance ?? 100000)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBiometricUnlocked(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-[11px] text-slate-300 hover:bg-slate-700"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock</span>
                  </button>
                </div>

                {/* Live Mobile Market Snapshot */}
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <p className="text-[11px] font-medium text-slate-400">Watchlist</p>
                  {markets.slice(0, 3).map((m) => (
                    <div
                      key={m.symbol}
                      className="flex items-center justify-between py-1.5 text-xs border-b border-slate-800/60 last:border-b-0"
                    >
                      <span className="font-semibold text-slate-100">{m.pair}</span>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-slate-100 mr-2">{formatUsd(m.price)}</span>
                        <span className={m.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {m.change24h >= 0 ? `+${m.change24h.toFixed(2)}%` : `${m.change24h.toFixed(2)}%`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Push Notification Center */}
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium text-slate-400">Push Notification Feed</p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Active</span>
                    </span>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {alerts.map((a) => (
                      <div
                        key={a.id}
                        className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs"
                      >
                        <div className="flex items-center justify-between text-[11px] text-amber-400 font-medium">
                          <span>{a.title}</span>
                          <span className="text-slate-500">{a.time}</span>
                        </div>
                        <p className="text-slate-300 mt-1 leading-snug">{a.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
