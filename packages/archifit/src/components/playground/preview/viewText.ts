// Text of the read-only views, shared by the HTML file and the archifit.io shared page.

import type { AriaLabelConfig } from '@xyflow/react';

import { translator, type Locale, type Localized } from '@/i18n/localized';

export const LEGEND: Localized = { en: 'Legend', ko: '범례' };
export const LINE_COLOR_NOTE: Localized = {
  en: 'Line color = where it goes',
  ko: '선 색 = 도착하는 곳의 색',
};
export const ZOOM_IN: Localized = { en: 'Zoom in', ko: '확대' };
export const ZOOM_OUT: Localized = { en: 'Zoom out', ko: '축소' };
export const FIT_TO_SCREEN: Localized = { en: 'Fit to screen', ko: '화면에 맞추기' };
export const SWITCH_THEME: Record<'dark' | 'light', Localized> = {
  dark: { en: 'Switch to dark mode', ko: '다크 모드로 전환' },
  light: { en: 'Switch to light mode', ko: '라이트 모드로 전환' },
};
export const OPEN_EXPLANATION: Localized = {
  en: 'Press Enter to open the explanation and Escape to close it.',
  ko: 'Enter 로 설명을 열고 Escape 로 닫습니다.',
};

export function viewerAriaLabels(locale: Locale): Partial<AriaLabelConfig> {
  const t = translator(locale);
  return {
    'node.a11yDescription.default': t(OPEN_EXPLANATION),
    // Despite its name, React Flow shows this one while the keyboard works.
    'node.a11yDescription.keyboardDisabled': t(OPEN_EXPLANATION),
    'edge.a11yDescription.default': t(OPEN_EXPLANATION),
    'controls.zoomIn.ariaLabel': t(ZOOM_IN),
    'controls.zoomOut.ariaLabel': t(ZOOM_OUT),
    'controls.fitView.ariaLabel': t(FIT_TO_SCREEN),
  };
}
