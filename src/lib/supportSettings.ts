import { useEffect, useState } from 'react';

export interface SupportSettings {
  brokerName: string;
  institutionalName: string;
  logoDataUrl: string;
  officeAddress: string;
  supportEmail: string;
  supportPhones: string[];
  supportHours: string;
  deskName: string;
  updatedAtIso?: string;
}

export const DEFAULT_SUPPORT_EMAIL = 'exxonmobilstaff27@gmail.com';
export const DEFAULT_BROKER_NAME = 'ExxonFx';
export const DEFAULT_INSTITUTIONAL_NAME = 'ExxonFx Digital Assets LLC';
export const DEFAULT_OFFICE_ADDRESS = '1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA';
export const DEFAULT_SUPPORT_PHONES = ['+1 (212) 555-0198'];

const STORAGE_KEY = 'exxonfx_support_settings_v1';
const EVENT_NAME = 'exxonfx-support-settings-updated';

export const DEFAULT_SUPPORT_SETTINGS: SupportSettings = {
  brokerName: DEFAULT_BROKER_NAME,
  institutionalName: DEFAULT_INSTITUTIONAL_NAME,
  logoDataUrl: '',
  officeAddress: DEFAULT_OFFICE_ADDRESS,
  supportEmail: DEFAULT_SUPPORT_EMAIL,
  supportPhones: DEFAULT_SUPPORT_PHONES,
  supportHours: '24 hours / 365 days',
  deskName: 'ExxonFx Private Client Support Desk',
};

function sanitizePhones(raw: unknown): string[] {
  if (!Array.isArray(raw)) return DEFAULT_SUPPORT_PHONES;
  const cleaned = raw
    .map((p) => (typeof p === 'string' ? p.trim().slice(0, 40) : ''))
    .filter((p) => p.length >= 5);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)).slice(0, 8) : [];
}

function sanitizeLogoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed;
  }
  return '';
}

export function loadSupportSettings(): SupportSettings {
  if (typeof window === 'undefined') return DEFAULT_SUPPORT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SUPPORT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SupportSettings>;
    return {
      brokerName:
        typeof parsed.brokerName === 'string' && parsed.brokerName.trim()
          ? parsed.brokerName.trim().slice(0, 60)
          : DEFAULT_BROKER_NAME,
      institutionalName:
        typeof parsed.institutionalName === 'string' && parsed.institutionalName.trim()
          ? parsed.institutionalName.trim().slice(0, 120)
          : DEFAULT_INSTITUTIONAL_NAME,
      logoDataUrl: sanitizeLogoUrl(parsed.logoDataUrl),
      officeAddress:
        typeof parsed.officeAddress === 'string' && parsed.officeAddress.trim()
          ? parsed.officeAddress.trim().slice(0, 200)
          : DEFAULT_OFFICE_ADDRESS,
      supportEmail:
        typeof parsed.supportEmail === 'string' && parsed.supportEmail.includes('@')
          ? parsed.supportEmail.trim()
          : DEFAULT_SUPPORT_EMAIL,
      supportPhones: parsed.supportPhones !== undefined ? sanitizePhones(parsed.supportPhones) : DEFAULT_SUPPORT_PHONES,
      supportHours:
        typeof parsed.supportHours === 'string' && parsed.supportHours.trim()
          ? parsed.supportHours.trim()
          : DEFAULT_SUPPORT_SETTINGS.supportHours,
      deskName:
        typeof parsed.deskName === 'string' && parsed.deskName.trim()
          ? parsed.deskName.trim()
          : DEFAULT_SUPPORT_SETTINGS.deskName,
      updatedAtIso: parsed.updatedAtIso,
    };
  } catch {
    return DEFAULT_SUPPORT_SETTINGS;
  }
}

export function saveSupportSettings(next: Partial<SupportSettings>): SupportSettings {
  const prev = loadSupportSettings();
  const clean: SupportSettings = {
    brokerName: (next.brokerName ?? prev.brokerName).trim().slice(0, 60) || DEFAULT_BROKER_NAME,
    institutionalName:
      (next.institutionalName ?? prev.institutionalName).trim().slice(0, 120) ||
      DEFAULT_INSTITUTIONAL_NAME,
    logoDataUrl:
      next.logoDataUrl !== undefined ? sanitizeLogoUrl(next.logoDataUrl) : prev.logoDataUrl,
    officeAddress:
      (next.officeAddress ?? prev.officeAddress).trim().slice(0, 200) || DEFAULT_OFFICE_ADDRESS,
    supportEmail: (next.supportEmail ?? prev.supportEmail).trim() || DEFAULT_SUPPORT_EMAIL,
    supportPhones:
      next.supportPhones !== undefined
        ? sanitizePhones(next.supportPhones)
        : prev.supportPhones,
    supportHours:
      (next.supportHours ?? prev.supportHours).trim() || DEFAULT_SUPPORT_SETTINGS.supportHours,
    deskName: (next.deskName ?? prev.deskName).trim() || DEFAULT_SUPPORT_SETTINGS.deskName,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: clean }));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return clean;
}

export function resetSupportSettings(): SupportSettings {
  const defaults: SupportSettings = {
    ...DEFAULT_SUPPORT_SETTINGS,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: defaults }));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return defaults;
}

export function useSupportSettings(): SupportSettings {
  const [settings, setSettings] = useState<SupportSettings>(() => loadSupportSettings());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<SupportSettings>).detail;
      if (detail) {
        setSettings(detail);
      } else {
        setSettings(loadSupportSettings());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) {
        setSettings(loadSupportSettings());
      }
    };
    window.addEventListener(EVENT_NAME, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return settings;
}
