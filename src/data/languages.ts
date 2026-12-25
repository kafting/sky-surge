import { Language } from '../types';

export const SUPPORTED_LANGUAGES: readonly Language[] = [
  'tr',
  'en',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ru',
  'ar',
  'zh',
  'ja',
  'ko',
  'hi',
  'nl',
  'pl',
  'id',
];

export interface LanguageMeta {
  code: string;
  nativeName: string;
  rtl?: boolean;
}

export const LANGUAGE_META: Record<Language, LanguageMeta> = {
  tr: { code: 'TR', nativeName: 'Türkçe' },
  en: { code: 'EN', nativeName: 'English' },
  es: { code: 'ES', nativeName: 'Español' },
  fr: { code: 'FR', nativeName: 'Français' },
  de: { code: 'DE', nativeName: 'Deutsch' },
  it: { code: 'IT', nativeName: 'Italiano' },
  pt: { code: 'PT', nativeName: 'Português' },
  ru: { code: 'RU', nativeName: 'Русский' },
  ar: { code: 'AR', nativeName: 'العربية', rtl: true },
  zh: { code: 'ZH', nativeName: '中文' },
  ja: { code: 'JA', nativeName: '日本語' },
  ko: { code: 'KO', nativeName: '한국어' },
  hi: { code: 'HI', nativeName: 'हिन्दी' },
  nl: { code: 'NL', nativeName: 'Nederlands' },
  pl: { code: 'PL', nativeName: 'Polski' },
  id: { code: 'ID', nativeName: 'Bahasa Indonesia' },
};

const SUPPORTED_SET = new Set<string>(SUPPORTED_LANGUAGES);

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && SUPPORTED_SET.has(value);
}

export function detectDeviceLanguage(): Language {
  if (typeof navigator === 'undefined') return 'en';
  const candidates: string[] = [];
  if (Array.isArray(navigator.languages)) {
    candidates.push(...navigator.languages);
  }
  if (navigator.language) {
    candidates.push(navigator.language);
  }

  for (const locale of candidates) {
    if (!locale) continue;
    let primary = locale.toLowerCase().split(/[-_]/)[0];
    if (primary === 'in') primary = 'id';
    if (isSupportedLanguage(primary)) {
      return primary;
    }
  }
  return 'en';
}
