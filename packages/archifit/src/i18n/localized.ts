// Shape of per-language text. No UI library dependency, so data modules like catalogs use it too.

export const LOCALES = ['en', 'ko'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export type Localized = Readonly<Record<Locale, string>>;

export type Translate = (text: Localized) => string;

// Reuses one function per language, so it stays stable as a hook dependency.
const TRANSLATORS: Readonly<Record<Locale, Translate>> = {
  en: (text) => text.en,
  ko: (text) => text.ko,
};

export function translator(locale: Locale): Translate {
  return TRANSLATORS[locale];
}

// Name of a part or a line kind. Industry terms have no translation and stay in English.
export function nameIn(item: { label: string; ko?: string }, locale: Locale): string {
  return (locale === 'ko' && item.ko) || item.label;
}

// Shape with every Localized in the value replaced by a string
export type Resolved<T> = T extends Localized
  ? string
  : T extends readonly (infer U)[]
    ? Resolved<U>[]
    : T extends object
      ? { [K in keyof T]: Resolved<T[K]> }
      : T;

// Shape allowing per-language text in text fields. Same text in both (product names) is a string.
export type Localizable<T> = T extends string
  ? string extends T
    ? T | Localized
    : T
  : T extends readonly (infer U)[]
    ? Localizable<U>[]
    : T extends object
      ? { [K in keyof T]: Localizable<T[K]> }
      : T;

function isLocalized(value: object): value is Localized {
  const keys = Object.keys(value);
  return keys.length === LOCALES.length && LOCALES.every((l) => keys.includes(l));
}

export function localize<T>(value: T, locale: Locale): Resolved<T> {
  if (typeof value !== 'object' || value === null) return value as Resolved<T>;
  if (Array.isArray(value)) return value.map((v) => localize(v, locale)) as Resolved<T>;
  if (isLocalized(value)) return value[locale] as Resolved<T>;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, localize(v, locale)])
  ) as Resolved<T>;
}

// An error that can be shown on screen. message is English, so logs and AI responses use it as is.
export class LocalizedError extends Error {
  constructor(readonly text: Localized) {
    super(text.en);
    this.name = 'LocalizedError';
  }
}

export function errorText(err: unknown): Localized {
  if (err instanceof LocalizedError) return err.text;
  const message = err instanceof Error ? err.message : String(err);
  return { en: message, ko: message };
}

// English has no prefix; other languages get one like /ko.
export function localePath(path: string, locale: Locale): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === '/' ? `/${locale}` : `/${locale}${path}`;
}
