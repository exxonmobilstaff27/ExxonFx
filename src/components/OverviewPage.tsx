import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Shield,
  Smartphone,
  Headphones,
  Wallet,
  Megaphone,
  UserPlus,
  Bot,
  FileText,
  Scale,
  Building2,
} from 'lucide-react';
import type {
  AdCampaign,
  CustomerTransaction,
  MarketAsset,
  PortfolioHolding,
  TradeOrder,
  UserAccount,
} from '../types/broker';
import { formatUsd } from '../lib/marketData';
import { PortfolioPerformanceChart } from './PortfolioPerformanceChart';
import { LiveAdPlacement } from './LiveAdPlacement';
import { LiveBrokerVideos } from './LiveBrokerVideos';
import { MarketSignalBar } from './MarketSignalBar';
import { TradingBotsSection } from './TradingBotsSection';
import { BrokerReviewsSection } from './BrokerReviewsSection';
import {
  TrustComplianceModal,
  TrustTransparencySection,
  type LegalDocKey,
} from './TrustComplianceModal';
import { ExxonFxLogo } from './ExxonFxLogo';
import { useSupportSettings } from '../lib/supportSettings';
import { AiLiveSupportWidget } from './AiLiveSupportWidget';
import { LivePrice, usePriceFlash } from './LivePrice';
import { FrontPageDirectoryView, type FrontPageSection } from './FrontPageDirectoryView';
import heroExchangeImg from '../assets/images/hero_panama_exchange_1797455333226.jpg';
import vaultCustodyImg from '../assets/images/hardware_vault_custody_1797455333867.jpg';
import mobileShowcaseImg from '../assets/images/mobile_app_showcase_1797455333132.jpg';
import supportDeskImg from '../assets/images/support_concierge_desk_1797455335696.jpg';

interface LiveMarketRowProps {
  asset: MarketAsset;
  onSelect: (pair: string) => void;
}

const LiveMarketRow: React.FC<LiveMarketRowProps> = ({ asset, onSelect }) => {
  const { direction, flashKey } = usePriceFlash(asset.price, asset.pair);
  const span = asset.high24h - asset.low24h;
  const posPct =
    span > 0
      ? Math.max(0, Math.min(100, ((asset.price - asset.low24h) / span) * 100))
      : 50;
  const rowFlashClass =
    direction === 'up'
      ? flashKey % 2 === 0
        ? 'animate-price-row-up'
        : 'animate-price-row-up-alt'
      : direction === 'down'
      ? flashKey % 2 === 0
        ? 'animate-price-row-down'
        : 'animate-price-row-down-alt'
      : '';

  return (
    <tr
      onClick={() => onSelect(asset.pair)}
      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${rowFlashClass}`}
    >
      <td className="py-3.5 px-5">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {asset.symbol}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {asset.name}
          </span>
        </div>
      </td>
      <td className="py-3.5 px-5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
        <LivePrice price={asset.price} resetKey={asset.pair} showArrow />
      </td>
      <td
        className={`py-3.5 px-5 text-right font-mono tabular-nums font-medium ${
          asset.change24h >= 0
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {asset.change24h >= 0
          ? `+${asset.change24h.toFixed(2)}%`
          : `${asset.change24h.toFixed(2)}%`}
      </td>
      <td className="py-3.5 px-5 hidden sm:table-cell">
        <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{formatUsd(asset.low24h)}</span>
          <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 relative shrink-0">
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-amber-500 animate-ticker-dot transition-all duration-300"
              style={{ left: `${posPct}%` }}
            />
          </div>
          <span>{formatUsd(asset.high24h)}</span>
        </div>
      </td>
      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
        {formatUsd(asset.volume24hUsd, true)}
      </td>
      <td className="py-3.5 px-5 text-right">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(asset.pair);
          }}
          className="px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium hover:bg-amber-500 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
        >
          Trade
        </button>
      </td>
    </tr>
  );
};

interface OverviewPageProps {
  user: User | null;
  profile: UserAccount | null;
  holdings: PortfolioHolding[];
  markets: MarketAsset[];
  trades: TradeOrder[];
  transactions: CustomerTransaction[];
  activeCampaigns: AdCampaign[];
  onRequireSignIn: () => void;
  onNavigate: (
    view:
      | 'trading'
      | 'wallet'
      | 'mobile'
      | 'support'
      | 'admin'
      | 'advertising'
      | 'account_holders'
      | 'bots',
    pair?: string
  ) => void;
}

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}

const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={`bg-slate-900 flex flex-col items-center justify-center p-8 text-center ${className}`}>
        <Shield className="w-8 h-8 text-amber-500 mb-3" />
        <p className="text-sm font-medium text-slate-200">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  user,
  profile,
  holdings,
  markets,
  transactions,
  activeCampaigns,
  onRequireSignIn,
  onNavigate,
}) => {
  const supportSettings = useSupportSettings();
  const [signalPair, setSignalPair] = useState<string>(markets[0]?.pair ?? 'BTC/USD');
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKey | null>(null);
  const [aiSupportOpen, setAiSupportOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<FrontPageSection>('home');

  const selectSection = (section: FrontPageSection) => {
    setActiveSection(section);
    if (section === 'ai_support') {
      setAiSupportOpen(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const unreadAdminTx = useMemo(
    () => transactions.filter((t) => t.performedByRole === 'admin' && !t.readByUser),
    [transactions]
  );
  const pendingTxCount = useMemo(
    () => transactions.filter((t) => t.status === 'pending').length,
    [transactions]
  );
  const { totalEquity, costBasis, cashUsdBalance } = useMemo(() => {
    if (!user || !profile) {
      const btcPrice = markets[0]?.price ?? 43978.73;
      const ethPrice = markets[1]?.price ?? 2418.4;
      return {
        totalEquity: 100000 + 0.45 * btcPrice + 3.2 * ethPrice,
        costBasis: 100000 + 0.45 * 43500 + 3.2 * 2390,
        cashUsdBalance: 100000,
      };
    }
    let cryptoVal = 0;
    let basis = 0;
    holdings
      .filter((h) => h.quantity > 0)
      .forEach((h) => {
        const market = markets.find((m) => m.symbol === h.assetSymbol);
        cryptoVal += h.quantity * (market?.price ?? h.avgCostUsd);
        basis += h.quantity * h.avgCostUsd;
      });
    const cash = profile.cashUsdBalance ?? 0;
    return {
      totalEquity: cash + cryptoVal,
      costBasis: cash + basis,
      cashUsdBalance: cash,
    };
  }, [user, profile, holdings, markets]);

  return (
    <div id="home" className="space-y-16 pb-16">
      {/* Front-Page Directory Bar: Home, About, Service Terms, Legal Guidelines, Support, 24/7 AI Live Support */}
      <nav
        aria-label="Front page sections"
        className="border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1117]/90 backdrop-blur-sm sticky top-16 z-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-5 text-xs font-medium whitespace-nowrap h-full">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'about', label: 'About' },
                { id: 'service_terms', label: 'Service Terms' },
                { id: 'legal_guidelines', label: 'Legal Guidelines' },
                { id: 'support', label: 'Support' },
              ] as const
            ).map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`h-full inline-flex items-center border-b-2 transition-colors ${
                    isActive
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => selectSection('ai_support')}
            className={`h-full inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeSection === 'ai_support'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-amber-600 dark:text-amber-400 hover:underline'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI Live Support · 24/7</span>
          </button>
        </div>
      </nav>

      {activeSection !== 'home' ? (
        <FrontPageDirectoryView
          section={activeSection}
          onSelectSection={selectSection}
          onOpenLegalDoc={setActiveLegalDoc}
          onNavigate={onNavigate}
        />
      ) : (
        <>
      {/* Real-time Account Notice / Admin Update Banner (Signed-in Users Only) */}
      {user &&
        profile &&
        (profile.status !== 'active' || unreadAdminTx.length > 0 || pendingTxCount > 0) && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div
              className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 text-xs ${
                profile.status === 'suspended'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-500/10 border-amber-500/30 text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  {profile.status !== 'active' && (
                    <p className="font-semibold capitalize">
                      Account status: {profile.status}. Review details with our 24/7 support desk.
                    </p>
                  )}
                  {unreadAdminTx.length > 0 && (
                    <p>
                      <strong>{unreadAdminTx.length} new desk update{unreadAdminTx.length === 1 ? '' : 's'}:</strong>{' '}
                      {unreadAdminTx[0].title}
                    </p>
                  )}
                  {pendingTxCount > 0 && (
                    <p className="text-slate-600 dark:text-slate-300">
                      {pendingTxCount} pending transaction{pendingTxCount === 1 ? '' : 's'} currently pending from {supportSettings.brokerName}.
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('account_holders')}
                className="px-3.5 py-1.5 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                View Updates
              </button>
            </div>
          </section>
        )}

      {/* 1. Primary Hero Split — Real Institutional Brokerage Front Page */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400 tracking-wide mb-3">
                {supportSettings.brokerName} · Home Service · Digital Asset Brokerage
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight leading-[1.08] text-slate-900 dark:text-slate-50 max-w-xl [text-wrap:balance]">
                Institutional crypto liquidity, sovereign custody
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                Welcome to {supportSettings.brokerName} Home Service — execute spot and limit orders, deploy automated trading bots, secure cold vaults, and access 24/7 specialist support at{' '}
                <a
                  href={`mailto:${supportSettings.supportEmail}`}
                  className="font-medium text-amber-600 dark:text-amber-400 hover:underline"
                >
                  {supportSettings.supportEmail}
                </a>
                .
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center gap-4">
              {user ? (
                <button
                  type="button"
                  onClick={() => onNavigate('trading', 'BTC/USD')}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open Trading Terminal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('account_holders')}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Open Account &amp; Enquiry</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('trading', 'BTC/USD')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Explore Live Markets</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <ImageWithFallback
                src={heroExchangeImg}
                alt={`${supportSettings.brokerName} digital asset trading floor at dusk`}
                fallbackTitle={`${supportSettings.brokerName} Trading Floor`}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-xs text-slate-300 mb-1">
                    {supportSettings.brokerName} Execution Desk · {supportSettings.institutionalName}
                  </p>
                  <p className="text-base font-medium">
                    Direct market access across six tier-one digital asset venues
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Quantitative KPI Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="bg-white dark:bg-[#11151C] p-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">30-Day Settled Volume</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              $4.82B
            </p>
          </div>
          <div className="bg-white dark:bg-[#11151C] p-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Median Matching Latency</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              14 ms
            </p>
          </div>
          <div className="bg-white dark:bg-[#11151C] p-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Cold-Vault Custody Backing</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              100%
            </p>
          </div>
          <div className="bg-white dark:bg-[#11151C] p-6">
            <p className="text-xs text-slate-500 dark:text-slate-400">Private Client Desk</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              24 / 7
            </p>
          </div>
        </div>
      </section>

      {/* 2. Live 24h High / Low Market Signal Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <MarketSignalBar
          markets={markets}
          selectedPair={signalPair}
          onSelectPair={setSignalPair}
          onOpenBots={() => onNavigate('bots')}
        />
      </section>

      {/* 3. Live Market Quotes Table */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Live Market Quotes
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Market prices, 24h ranges, and institutional depth. Select any pair to trade.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('trading')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Open Full Order Book</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-5 font-medium">Asset</th>
                <th className="py-3.5 px-5 font-medium text-right">Last Price</th>
                <th className="py-3.5 px-5 font-medium text-right">24h Change</th>
                <th className="py-3.5 px-5 font-medium hidden sm:table-cell">24h Trading Range</th>
                <th className="py-3.5 px-5 font-medium text-right hidden md:table-cell">24h Volume</th>
                <th className="py-3.5 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
              {markets.map((asset) => (
                <LiveMarketRow
                  key={asset.symbol}
                  asset={asset}
                  onSelect={(pair) => onNavigate('trading', pair)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Broker Showcase & Trader Project Growth Videos (Front Page Only) */}
      <LiveBrokerVideos markets={markets} onNavigate={onNavigate} />

      {/* 5. All Advert Showcases (Strictly First Page Only — Never on Dashboards) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Front Page Advert Showcase
            </p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Featured {supportSettings.brokerName} Announcements &amp; Partner Advertising
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('advertising')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Megaphone className="w-3.5 h-3.5 text-amber-500" />
            <span>Advertise With Us</span>
          </button>
        </div>
        <LiveAdPlacement
          placement="overview_spotlight"
          campaigns={activeCampaigns}
          user={user}
          onNavigate={onNavigate}
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LiveAdPlacement
            placement="trading_banner"
            campaigns={activeCampaigns}
            user={user}
            onNavigate={onNavigate}
            compact
          />
          <LiveAdPlacement
            placement="market_feed"
            campaigns={activeCampaigns}
            user={user}
            onNavigate={onNavigate}
            compact
          />
        </div>
      </section>

      {/* 6. Clickable Trading Bots Store Preview */}
      <TradingBotsSection
        previewOnly
        user={user}
        profile={profile}
        markets={markets}
        onRequireSignIn={onRequireSignIn}
        onNavigate={(v, p) => onNavigate(v, p)}
      />

      {/* 7. Historical Portfolio Performance Chart */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <PortfolioPerformanceChart
          totalEquityUsd={totalEquity}
          cashUsdBalance={cashUsdBalance}
          costBasisUsd={costBasis}
          isSignedIn={Boolean(user)}
        />
      </section>

      {/* 9. Core Capabilities Asymmetric Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
            Built for active execution and sovereign asset protection
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Card 1: Hardware Custody & MFA */}
          <div className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="h-64 sm:h-72 overflow-hidden">
              <ImageWithFallback
                src={vaultCustodyImg}
                alt="Cold-storage hardware vault and multi-factor security key on brushed metal"
                fallbackTitle="Segregated Cold-Vault Custody"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  01. Wallet Custody &amp; Multi-Factor Security
                </p>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Hardware-verified withdrawals and segregated client vaults
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Link institutional cold vaults, Ledger hardware wallets, MetaMask, or Phantom addresses. Every withdrawal requires multi-factor verification through TOTP authenticators, hardware keys, or biometric passkeys.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate('wallet')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Manage Wallets &amp; Security</span>
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: Dedicated iOS & Android Mobile App */}
          <div className="lg:col-span-5 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="h-64 sm:h-72 overflow-hidden">
              <ImageWithFallback
                src={mobileShowcaseImg}
                alt={`${supportSettings.brokerName} iOS and Android trading app with live chart and biometric authentication`}
                fallbackTitle={`${supportSettings.brokerName} Mobile Terminal`}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  02. Dedicated iOS &amp; Android Apps
                </p>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Biometric login and instant fill push alerts
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Authenticate in under a second with Face ID or Android BiometricPrompt. Receive real-time push alerts for limit order fills, price thresholds, and vault access requests.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate('mobile')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Explore Mobile Terminal</span>
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: 24/7 Private Client Support & Onboarding */}
          <div className="lg:col-span-12 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 h-60 lg:h-auto overflow-hidden">
              <ImageWithFallback
                src={supportDeskImg}
                alt={`${supportSettings.brokerName} 24/7 private client specialist workstation`}
                fallbackTitle="24/7 Private Client Desk"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  03. Always-On Client Operations &amp; Onboarding
                </p>
                <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  24/7 live specialist support backed by direct inbox alerts
                </h3>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  Every account enquiry, custody transfer, and order update is monitored continuously by our New York, USA client specialists. Submit your onboarding enquiry in minutes or open an encrypted support ticket anytime.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Headphones className="w-4 h-4" />
                  <span>Contact 24/7 Support</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('account_holders')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Open Account / Sign In</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 10. Verified Client Reviews & Rating Breakdown */}
      <BrokerReviewsSection />

      {/* 11. About ExxonFx */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-400">
              <Building2 className="w-4 h-4" />
              <span>About {supportSettings.brokerName}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Built for transparent digital asset brokerage and client control
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Operated by {supportSettings.institutionalName} and headquartered at {supportSettings.officeAddress}, {supportSettings.brokerName} connects individual and institutional account holders to real-time spot execution, autonomous strategy tooling, cold-vault custody controls, and round-the-clock client support.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Private Client Ledger</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Every pending, successful, and confirmed transaction belongs privately to your own signed-in account dashboard.
              </p>
            </div>
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Optional Fast Onboarding</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Create your account in seconds with email and password or Google. Passport, driver&apos;s license, and KYC enquiries can be added later in Settings.
              </p>
            </div>
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">24/7 AI &amp; Human Support</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Ask our 24/7 AI Live Support anytime for instant help or reach our operations specialists at {supportSettings.supportEmail}.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 12. Service Terms & Legal Guidelines */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div
          id="service-terms"
          className="scroll-mt-20 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-400">
              <FileText className="w-4 h-4" />
              <span>Service Terms</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveLegalDoc('terms')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-amber-500 underline"
            >
              Read Full Terms
            </button>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Account Access, Execution &amp; Settlement Terms
          </h2>
          <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>• <strong>Account Credentials:</strong> Your email/password credentials are securely stored by Firebase Authentication for reliable sign-in alongside Google Sign-In.</li>
            <li>• <strong>Transparent Pricing:</strong> Orders display estimated fills, fees, and balances before execution with no hidden front-page charges.</li>
            <li>• <strong>Deposits &amp; Withdrawals:</strong> Large transfers may enter pending compliance review so our operations desk can verify authorization and update your dashboard.</li>
            <li>• <strong>Automated Bots:</strong> Strategy tools follow configured rules and risk limits; no bot guarantees trading profits.</li>
          </ul>
        </div>

        <div
          id="legal-guidelines"
          className="scroll-mt-20 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-400">
              <Scale className="w-4 h-4" />
              <span>Legal Guidelines</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveLegalDoc('privacy')}
                className="text-slate-700 dark:text-slate-300 hover:text-amber-500 underline"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setActiveLegalDoc('risk')}
                className="text-slate-700 dark:text-slate-300 hover:text-amber-500 underline"
              >
                Risk Notice
              </button>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Compliance, Risk Disclosure &amp; Privacy Guidelines
          </h2>
          <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>• <strong>Digital Asset Risk:</strong> Cryptocurrency prices are volatile and can result in partial or total loss of capital. Only trade what you can afford to risk.</li>
            <li>• <strong>KYC / Verification Policy:</strong> Passport, driver&apos;s license, and enquiry submissions are optional at sign-up and may be required prior to higher withdrawal tiers.</li>
            <li>• <strong>Data Protection:</strong> Account records are scoped to the signed-in owner and authorized operations admins under strict access rules.</li>
            <li>• <strong>24/7 Support Channel:</strong> Launch AI Live Support directly below for instant guidance or contact {supportSettings.supportEmail}.</li>
          </ul>
        </div>
      </section>

      {/* 13. Independent Trust, Policies & Corporate Transparency */}
      <TrustTransparencySection
        onOpenDoc={setActiveLegalDoc}
        onOpenSupport={() => onNavigate('support')}
      />
        </>
      )}

      {/* Quiet Editorial Footer — Admin Access Lives Strictly Here at the Bottom */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 border-t border-slate-200 dark:border-slate-800/80 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <ExxonFxLogo size="sm" />
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>{supportSettings.officeAddress}</span>
            <span className="mx-1">·</span>
            <a
              href={`mailto:${supportSettings.supportEmail}`}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              {supportSettings.supportEmail}
            </a>
            {supportSettings.supportPhones.map((phone) => (
              <React.Fragment key={phone}>
                <span className="mx-1">·</span>
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                  className="hover:text-slate-900 dark:hover:text-slate-200 font-mono"
                >
                  {phone}
                </a>
              </React.Fragment>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => onNavigate('trading')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Markets
            </button>
            <button type="button" onClick={() => onNavigate('bots')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Trading Bots
            </button>
            <button type="button" onClick={() => onNavigate('account_holders')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Account Holders
            </button>
            <button type="button" onClick={() => onNavigate('wallet')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Security &amp; MFA
            </button>
            <button type="button" onClick={() => onNavigate('mobile')} className="hover:text-slate-900 dark:hover:text-slate-200">
              iOS &amp; Android
            </button>
            <button type="button" onClick={() => onNavigate('support')} className="hover:text-slate-900 dark:hover:text-slate-200">
              24/7 Support
            </button>
            <button type="button" onClick={() => onNavigate('advertising')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Advertising
            </button>
            <button type="button" onClick={() => setActiveLegalDoc('terms')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Terms
            </button>
            <button type="button" onClick={() => setActiveLegalDoc('privacy')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Privacy
            </button>
            <button type="button" onClick={() => setActiveLegalDoc('risk')} className="hover:text-slate-900 dark:hover:text-slate-200">
              Risk Disclosure
            </button>
          </div>
        </div>
        <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/50 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
          <span>© 2026 {supportSettings.institutionalName}. Digital asset trading involves market risk.</span>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          >
            Admin
          </button>
        </div>
      </footer>

      <TrustComplianceModal docKey={activeLegalDoc} onClose={() => setActiveLegalDoc(null)} />

      {/* 24/7 AI Live Support Widget (Front Page Only, hidden while viewing full AI section) */}
      {activeSection !== 'ai_support' && (
        <AiLiveSupportWidget
          open={aiSupportOpen}
          onOpenChange={setAiSupportOpen}
          onOpenSupportPage={() => selectSection('support')}
        />
      )}
    </div>
  );
};
