// 언어별 문구의 모양. 화면 라이브러리에 기대지 않아 부품 목록 같은 데이터 모듈도 함께 쓴다.

export const LOCALES = ['en', 'ko'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export type Localized = Readonly<Record<Locale, string>>;

export type Translate = (text: Localized) => string;

// 언어마다 함수 하나를 돌려써서 hook 의존성에 넣어도 바뀌지 않는다.
const TRANSLATORS: Readonly<Record<Locale, Translate>> = {
  en: (text) => text.en,
  ko: (text) => text.ko,
};

export function translator(locale: Locale): Translate {
  return TRANSLATORS[locale];
}

// 값 안의 Localized 를 모두 문자열로 바꾼 모양
export type Resolved<T> = T extends Localized
  ? string
  : T extends readonly (infer U)[]
    ? Resolved<U>[]
    : T extends object
      ? { [K in keyof T]: Resolved<T[K]> }
      : T;

// 글이 들어가는 칸마다 언어별 문구를 허용한 모양. 제품명처럼 두 언어가 같은 글은 문자열로 둔다.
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

// 화면에 보일 수 있는 오류. message 는 영어라 로그와 AI 응답에 그대로 쓴다.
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

// 영어는 접두사 없이, 나머지 언어는 /ko 처럼 붙인다.
export function localePath(path: string, locale: Locale): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === '/' ? `/${locale}` : `/${locale}${path}`;
}

// 방문자가 직접 고른 언어를 담는 쿠키
export const LOCALE_COOKIE = 'archifit-locale';
