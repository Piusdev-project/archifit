'use client';

import { createContext, useContext } from 'react';

import { DEFAULT_LOCALE, translator, type Locale, type Translate } from './localized';

export const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function useT(): Translate {
  return translator(useContext(LocaleContext));
}
