import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Headphones,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useSupportSettings } from '../lib/supportSettings';
import type { LegalDocKey } from './TrustComplianceModal';

export type FrontPageSection =
  | 'home'
  | 'about'
  | 'service_terms'
  | 'legal_guidelines'
  | 'support'
  | 'ai_support';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface FrontPageDirectoryViewProps {
  section: Exclude<FrontPageSection, 'home'>;
  onSelectSection: (section: FrontPageSection) => void;
  onOpenLegalDoc: (doc: LegalDocKey) => void;
  onNavigate: (
    view: 'trading' | 'wallet' | 'mobile' | 'support' | 'account_holders' | 'bots',
    pair?: string
  ) => void;
}

const AI_QUICK_PROMPTS = [
  'How do I create an ExxonFx account?',
  'Can I add my Passport or Driver’s License later?',
  'How do I sign back in with my saved email and password?',
  'How do automated trading bots work?',
  'What fees apply to spot and limit orders?',
  'How can I reach the human support desk?',
];

const SUPPORT_FAQS = [
  {
    q: 'How do I create an account without uploading documents right away?',
    a: 'Select Open Account, enter your name, email, and password (or choose Continue with Google). Passport, Driver’s License, phone, and onboarding enquiry details are completely optional during sign-up and can be added later inside your Customer Dashboard Settings tab.',
  },
  {
    q: 'How do I sign back in later with my Gmail and password?',
    a: 'Your account credentials are securely managed by Firebase Authentication. Return to Open Account / Sign In anytime and enter the same email and password you registered with, or click Continue with Google.',
  },
  {
    q: 'Where can I view my deposit, trade, and pending transaction history?',
    a: 'All transaction history is strictly private to each account holder. Sign in to your Customer Dashboard and open the History tab to see completed, pending, or reviewed ledger records belonging exclusively to your account.',
  },
  {
    q: 'How do automated trading bots work on ExxonFx?',
    a: 'Trading bots execute strictly rule-based strategies configured by the account holder—such as range balancing, trend momentum, and limit routing. You can preview live autonomous simulation behavior on the Home page and manage bots inside the Trading Bots workspace.',
  },
  {
    q: 'How quickly does the ExxonFx support desk respond?',
    a: 'Our 24/7 AI Live Support responds immediately to general questions. For account-specific actions like KYC review, wire approval, or balance adjustments, open a ticket in the Support Desk or email our operations team directly.',
  },
];

export const FrontPageDirectoryView: React.FC<FrontPageDirectoryViewProps> = ({
  section,
  onSelectSection,
  onOpenLegalDoc,
  onNavigate,
}) => {
  const supportSettings = useSupportSettings();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Full embedded 24/7 AI Live Support state (uses real /api/support-ai)
  const welcomeMessage: ChatMessage = {
    id: 'welcome',
    role: 'assistant',
    text: `Welcome to ${supportSettings.brokerName} 24/7 AI Live Support. Ask anything about opening an account, adding optional Passport or Driver's License documents later in Settings, trading pairs, automated strategy bots, custody security, or Service Terms.`,
  };
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMessage]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (section === 'ai_support') {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, section]);

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const response = await fetch('/api/support-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brokerName: supportSettings.brokerName,
          institutionalName: supportSettings.institutionalName,
          officeAddress: supportSettings.officeAddress,
          supportEmail: supportSettings.supportEmail,
          supportPhones: supportSettings.supportPhones,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        setErrorMsg(data.error || 'Unable to get a response right now. Please try again.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply as string,
        },
      ]);
    } catch {
      setErrorMsg('Network error reaching AI Live Support. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-4 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectSection('home')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home Showcase</span>
        </button>
      </div>

      {/* ABOUT */}
      {section === 'about' && (
        <div className="space-y-8">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Building2 className="w-4 h-4" />
                <span>About {supportSettings.brokerName}</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Institutional digital asset brokerage built for client clarity and control
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {supportSettings.brokerName} ({supportSettings.institutionalName}) connects individual traders and institutional account holders to real-time spot execution, automated strategy tooling, multi-factor cold-vault custody, and 24/7 AI and human client support.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('account_holders')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Open Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSection('ai_support')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Bot className="w-4 h-4 text-amber-500" />
                  <span>Ask AI Live Support · 24/7</span>
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-4 text-xs">
              {[
                { label: 'Headquarters', value: 'New York, NY, USA' },
                { label: 'Spot Execution Fee', value: '0.10% Transparent' },
                { label: 'Support Coverage', value: '24/7 AI + Specialists' },
                { label: 'Account Ledger', value: 'Private Per Account' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <p className="text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: ShieldCheck,
                title: 'Private Per-Account Isolation',
                desc: 'Every balance, trade order, deposit review, and transaction update is isolated privately inside your own signed-in dashboard.',
              },
              {
                icon: Wallet,
                title: 'Cold-Vault Custody & MFA',
                desc: 'Protect linked hardware wallets and balances with TOTP authenticators, biometric passkeys, and multi-factor approvals.',
              },
              {
                icon: Bot,
                title: 'Autonomous Strategy Bots',
                desc: 'Configure rule-based execution tools with transparent risk limits, live autonomous previews, and full user pause control.',
              },
              {
                icon: UserPlus,
                title: 'Optional Fast Onboarding',
                desc: 'Create your account in seconds with email/password or Google. Upload Passport or Driver’s License later anytime in Settings.',
              },
              {
                icon: Headphones,
                title: 'Dedicated Operations Desk',
                desc: 'Account verification, deposit reviews, and direct inbox notifications are handled continuously by our New York specialist team.',
              },
              {
                icon: MapPin,
                title: 'Verified Corporate Location',
                desc: `${supportSettings.institutionalName} · ${supportSettings.officeAddress} · Direct email: ${supportSettings.supportEmail}.`,
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
                >
                  <Icon className="w-5 h-5 text-amber-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{feat.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SERVICE TERMS */}
      {section === 'service_terms' && (
        <div className="space-y-8">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <FileText className="w-4 h-4" />
                <span>Service Terms · Effective December 2026</span>
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Account Access, Execution &amp; Settlement Terms
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Clear, plain-language service terms governing {supportSettings.brokerName} ({supportSettings.institutionalName}) brokerage accounts, transparent fee pricing, settlement workflows, custody security, and automated bot licensing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenLegalDoc('terms')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Open Full Terms Modal</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                title: '1. Account Credentials & Access',
                body: 'Customers may register with Gmail/email and password (securely stored via Firebase Authentication) or Google Sign-In. Clients are responsible for keeping credentials private and enabling MFA for withdrawals and sensitive updates.',
              },
              {
                title: '2. Transparent Pricing & Order Execution',
                body: 'Market, limit, and stop-limit orders display estimated execution prices, quantities, and the standard 0.10% spot brokerage fee before confirmation. There are no hidden front-page charges or surprise markups.',
              },
              {
                title: '3. Deposits, Withdrawals & Pending Review',
                body: 'Transfers and high-value adjustments may enter Pending or Flagged compliance review so our operations desk can verify authorization and post timestamped updates directly to your private account ledger.',
              },
              {
                title: '4. Automated Strategy Bots',
                body: 'Trading bot tools execute exclusively based on client-selected rules and risk controls. Software licenses do not guarantee profits, fixed daily returns, or protection against market downturns.',
              },
              {
                title: '5. Optional Onboarding & Verification Upgrades',
                body: 'Passport, Driver’s License, phone, and enquiry submissions are optional at account creation. Higher withdrawal tiers and institutional desks may require completed identity verification inside Settings.',
              },
              {
                title: '6. Account Restrictions & Dispute Handling',
                body: `To protect client funds, accounts showing unusual activity may be temporarily restricted pending verification. Contact ${supportSettings.supportEmail} for formal dispute resolution and audit records.`,
              },
            ].map((clause) => (
              <div
                key={clause.title}
                className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2"
              >
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{clause.title}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{clause.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LEGAL GUIDELINES */}
      {section === 'legal_guidelines' && (
        <div className="space-y-8">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Scale className="w-4 h-4" />
                <span>Legal Guidelines &amp; Regulatory Disclosures</span>
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Compliance, Risk Disclosure &amp; Data Privacy Standards
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Understand market risks, AML/CTF transaction monitoring, optional KYC documentation policies, and how {supportSettings.brokerName} protects customer privacy and account records.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'privacy', label: 'Privacy Policy' },
                  { id: 'risk', label: 'Risk Disclosure' },
                  { id: 'aml', label: 'AML & KYC Policy' },
                  { id: 'contact', label: 'Entity Details' },
                ] as const
              ).map((docBtn) => (
                <button
                  key={docBtn.id}
                  type="button"
                  onClick={() => onOpenLegalDoc(docBtn.id)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {docBtn.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                icon: Scale,
                title: 'Digital Asset Volatility & Risk',
                body: 'Cryptocurrency markets fluctuate rapidly and can result in partial or total capital loss. Past price trends, live signal bars, and bot simulations never guarantee future returns.',
              },
              {
                icon: CheckCircle2,
                title: 'Optional KYC & Tiered Verification',
                body: 'New account holders can sign up immediately without Passport or Driver’s License uploads. When ready for Tier 2 or Institutional limits, upload verification details inside Settings for desk review.',
              },
              {
                icon: Lock,
                title: 'Data Privacy & Owner Isolation',
                body: `${supportSettings.brokerName} encrypts traffic over HTTPS/TLS, never sells client data to third-party brokers, and strictly scopes private transaction history and balances to each authenticated UID.`,
              },
              {
                icon: ShieldCheck,
                title: 'AML Monitoring & Audit Trails',
                body: 'Unusual transfers and high-value orders may undergo review prior to settlement. Every status adjustment records a timestamped entry visible to the account holder.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2.5"
                >
                  <Icon className="w-5 h-5 text-amber-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUPPORT */}
      {section === 'support' && (
        <div className="space-y-8">
          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Headphones className="w-4 h-4" />
                <span>{supportSettings.brokerName} Support Center</span>
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                24/7 Specialist &amp; AI Assistance Whenever You Need It
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Reach our {supportSettings.deskName} for onboarding enquiries, deposit verification, MFA resets, wallet custody questions, or instant answers from our 24/7 AI Live Support assistant.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectSection('ai_support')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
                >
                  <Bot className="w-4 h-4" />
                  <span>Open 24/7 AI Live Support</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Headphones className="w-4 h-4" />
                  <span>Submit Support Ticket</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                <Mail className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Official Support Email</p>
                  <a
                    href={`mailto:${supportSettings.supportEmail}`}
                    className="text-amber-600 dark:text-amber-400 hover:underline break-all"
                  >
                    {supportSettings.supportEmail}
                  </a>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                <Clock className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Hours of Operation</p>
                  <p className="text-slate-600 dark:text-slate-400">{supportSettings.supportHours}</p>
                </div>
              </div>
              {supportSettings.supportPhones.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                  <Phone className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Support Phone Lines</p>
                    <div className="flex flex-col gap-1">
                      {supportSettings.supportPhones.map((phone) => (
                        <a
                          key={phone}
                          href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                          className="font-mono text-amber-600 dark:text-amber-400 hover:underline"
                        >
                          {phone}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Headquarters</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    {supportSettings.officeAddress}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {SUPPORT_FAQS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.q} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-medium text-slate-900 dark:text-slate-100"
                    >
                      <span>{faq.q}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pr-6">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AI LIVE SUPPORT · 24/7 */}
      {section === 'ai_support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Sparkles className="w-4 h-4" />
                <span>AI Live Support · 24/7</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Instant answers around the clock
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Ask about account registration, optional Passport/ID uploads in Settings, trading fees, autonomous bots, Service Terms, or Legal Guidelines.
              </p>

              <div className="space-y-2 pt-2">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Quick questions
                </p>
                {AI_QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendMessage(prompt)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:border-amber-500 transition-colors disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <p className="text-slate-500 dark:text-slate-400">Need a human specialist?</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('support')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-medium"
                  >
                    Open Ticket Desk
                  </button>
                  <a
                    href={`mailto:${supportSettings.supportEmail}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Email Support
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col h-[560px]">
            <div className="px-5 py-4 bg-[#090B0E] border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{supportSettings.brokerName} AI Live Support</p>
                  <p className="text-xs text-emerald-400">Running 24/7 · Real-time assistance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMessages([welcomeMessage]);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Chat</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50 dark:bg-[#090B0E]/60">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-amber-500 text-slate-950 font-medium'
                        : 'bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-xl px-4 py-2.5 text-xs bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 text-slate-500">
                    Thinking...
                  </div>
                </div>
              )}
              {errorMsg && (
                <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
                  <p>{errorMsg}</p>
                  <a
                    href={`mailto:${supportSettings.supportEmail}`}
                    className="inline-flex items-center gap-1 font-semibold underline"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{supportSettings.supportEmail}</span>
                  </a>
                </div>
              )}
              <div ref={listEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151C] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask ${supportSettings.brokerName} 24/7 AI Live Support anything...`}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
