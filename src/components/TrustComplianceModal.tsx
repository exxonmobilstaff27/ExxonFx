import React from 'react';
import { X, ShieldCheck, Mail, MapPin, Clock, FileText } from 'lucide-react';
import { useSupportSettings } from '../lib/supportSettings';

export type LegalDocKey = 'terms' | 'privacy' | 'risk' | 'aml' | 'contact';

interface TrustComplianceModalProps {
  docKey: LegalDocKey | null;
  onClose: () => void;
}

const LEGAL_CONTENT: Record<
  LegalDocKey,
  { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
> = {
  terms: {
    title: 'Terms of Service',
    subtitle: 'ExxonFx Digital Assets S.A. · Effective December 2026',
    sections: [
      {
        heading: '1. Platform Scope & Transparent Fees',
        body: 'ExxonFx provides digital asset spot trading, limit and stop-limit order routing, wallet integration, and rule-based execution bots. Standard spot brokerage fees are 0.10% per executed order with no hidden withdrawal markups.',
      },
      {
        heading: '2. Client Account Responsibility',
        body: 'Account holders must provide accurate identity information, maintain strong credentials, and are strongly advised to enroll Multi-Factor Authentication (TOTP, FIDO2 hardware key, or biometric passkey).',
      },
      {
        heading: '3. Automated Bot Licenses',
        body: 'Trading bot purchases represent one-time software licenses for rule-based execution tools. Bots execute exclusively according to parameters defined by the client and may be paused at any time.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Data Protection & Account Isolation Standards',
    sections: [
      {
        heading: '1. Data We Collect',
        body: 'We process only essential account records: email address, display name, KYC tier, security enrollment preferences, linked public wallet addresses, order history, and encrypted support ticket messages.',
      },
      {
        heading: '2. Encryption & Access Isolation',
        body: 'All traffic is transmitted over HTTPS/TLS encryption. User account records, holdings, and transaction logs are strictly isolated per authenticated UID and inaccessible to unauthorized accounts.',
      },
      {
        heading: '3. No Sale of Personal Data',
        body: 'ExxonFx never sells, rents, or trades client email addresses, financial balances, or trading histories to third-party data brokers.',
      },
    ],
  },
  risk: {
    title: 'Risk Disclosure Statement',
    subtitle: 'Important Notice for Digital Asset Traders',
    sections: [
      {
        heading: '1. Market Volatility',
        body: 'Digital assets are highly volatile and may experience rapid price swings. Only trade capital you can afford to put at risk.',
      },
      {
        heading: '2. No Guaranteed Returns',
        body: 'ExxonFx does not promise guaranteed returns, fixed daily payouts, or risk-free profits. Past market movements and showcase stories do not guarantee future performance.',
      },
      {
        heading: '3. Signal Bars & Execution Bots',
        body: 'The 24-hour High / Low Signal Bar and automated trading bots are informational and rule-execution tools—not personalized financial or investment advice.',
      },
    ],
  },
  aml: {
    title: 'AML & KYC Compliance Policy',
    subtitle: 'Anti-Money Laundering & Counter-Terrorist Financing Controls',
    sections: [
      {
        heading: '1. Tiered Identity Verification',
        body: 'Accounts progress across Tier 1, Tier 2, and Institutional verification levels with documented compliance review directly in the platform registry.',
      },
      {
        heading: '2. Transaction & Order Monitoring',
        body: 'High-value executions, unusual transfers, and pending deposit or withdrawal requests may be placed into Pending or Flagged status for desk compliance verification before final settlement.',
      },
      {
        heading: '3. Audit Trail & Record Retention',
        body: 'Every balance adjustment, order review, and status change creates a timestamped entry visible directly on the customer account ledger.',
      },
    ],
  },
  contact: {
    title: 'Company Identity & Contact',
    subtitle: 'Verified Corporate Details & 24/7 Client Desk',
    sections: [
      {
        heading: 'Legal Entity',
        body: 'ExxonFx Digital Assets S.A. · Commercial Digital Asset Brokerage & Custody Operations.',
      },
      {
        heading: 'Registered Offices',
        body: '1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA.',
      },
      {
        heading: 'Support & Compliance Contact',
        body: 'Live encrypted ticketing is available 24/7 inside the Support tab.',
      },
    ],
  },
};

export const TrustComplianceModal: React.FC<TrustComplianceModalProps> = ({
  docKey,
  onClose,
}) => {
  const supportSettings = useSupportSettings();
  if (!docKey) return null;
  const baseData = LEGAL_CONTENT[docKey];
  const phoneLine =
    supportSettings.supportPhones.length > 0
      ? ` · Phone: ${supportSettings.supportPhones.join(', ')}`
      : '';
  const replaceBrand = (text: string) =>
    text
      .replace(/ExxonFx Digital Assets (?:S\.A\.|LLC)/g, supportSettings.institutionalName)
      .replace(/ExxonFx/g, supportSettings.brokerName)
      .replace(/1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA\.?/g, supportSettings.officeAddress);
  const docData = {
    ...baseData,
    subtitle: replaceBrand(baseData.subtitle),
    sections: baseData.sections.map((s) =>
      docKey === 'contact' && s.heading === 'Support & Compliance Contact'
        ? {
            ...s,
            body: `Direct email: ${supportSettings.supportEmail}${phoneLine} · ${supportSettings.supportHours} inside the Support tab.`,
          }
        : {
            ...s,
            body: replaceBrand(s.body),
          }
    ),
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{docData.subtitle}</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
              {docData.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {docData.sections.map((sec) => (
            <div key={sec.heading} className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {sec.heading}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {sec.body}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
          >
            Close Document
          </button>
        </div>
      </div>
    </div>
  );
};

interface TrustTransparencySectionProps {
  onOpenDoc: (key: LegalDocKey) => void;
  onOpenSupport: () => void;
}

export const TrustTransparencySection: React.FC<TrustTransparencySectionProps> = ({
  onOpenDoc,
  onOpenSupport,
}) => {
  const supportSettings = useSupportSettings();
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Transparency, Risk Disclosures & Corporate Identity
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Built for Public Accountability & Independent Review
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenSupport}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Contact Compliance Desk
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div className="space-y-2">
            <ShieldCheck className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              HTTPS & Hardware MFA
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Encrypted connections, TOTP / FIDO2 authentication, biometric login, and strict per-user account isolation.
            </p>
          </div>
          <div className="space-y-2">
            <FileText className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Clear 0.10% Fee Schedule
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Every order fee, bot license price, and settlement balance update is displayed upfront—zero guaranteed-return promises.
            </p>
          </div>
          <div className="space-y-2">
            <MapPin className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Published Offices
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              {supportSettings.institutionalName} · {supportSettings.officeAddress}.
            </p>
          </div>
          <div className="space-y-2">
            <Mail className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Direct Contact Channels
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              {supportSettings.supportEmail}
              {supportSettings.supportPhones.length > 0
                ? ` · ${supportSettings.supportPhones.join(' · ')}`
                : ''}{' '}
              · {supportSettings.supportHours} encrypted client desk.
            </p>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => onOpenDoc('terms')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onOpenDoc('privacy')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenDoc('risk')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4"
            >
              Risk Disclosure
            </button>
            <button
              type="button"
              onClick={() => onOpenDoc('aml')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4"
            >
              AML / KYC Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenDoc('contact')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4"
            >
              Company Details
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5" />
            <span>Digital asset trading involves market risk.</span>
          </span>
        </div>
      </div>
    </section>
  );
};
