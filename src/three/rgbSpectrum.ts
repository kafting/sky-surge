import * as THREE from 'three';
import { Language, RgbMode } from '../types';

export const RGB_MODES: RgbMode[] = ['rainbow', 'cyber', 'sunset', 'matrix', 'ship_sync'];

export const RGB_MODE_LABELS: Record<RgbMode, Record<Language, string>> = {
  rainbow: {
    tr: 'Tam RGB', en: 'Full RGB', es: 'RGB Total', fr: 'RGB Complet',
    de: 'Voll-RGB', it: 'RGB Completo', pt: 'RGB Total', ru: 'Полный RGB',
    ar: 'RGB كامل', zh: '全彩RGB', ja: 'フルRGB', ko: '풀 RGB',
    hi: 'फुल RGB', nl: 'Vol RGB', pl: 'Pełny RGB', id: 'RGB Penuh',
  },
  cyber: {
    tr: 'Siber RGB', en: 'Cyber RGB', es: 'Ciber RGB', fr: 'Cyber RGB',
    de: 'Cyber RGB', it: 'Cyber RGB', pt: 'Cyber RGB', ru: 'Кибер RGB',
    ar: 'سايبر RGB', zh: '赛博RGB', ja: 'サイバーRGB', ko: '사이버 RGB',
    hi: 'साइबर RGB', nl: 'Cyber RGB', pl: 'Cyber RGB', id: 'Siber RGB',
  },
  sunset: {
    tr: 'Ateş RGB', en: 'Fire RGB', es: 'Fuego RGB', fr: 'Feu RGB',
    de: 'Feuer RGB', it: 'Fuoco RGB', pt: 'Fogo RGB', ru: 'Огонь RGB',
    ar: 'نار RGB', zh: '烈焰RGB', ja: 'ファイアRGB', ko: '파이어 RGB',
    hi: 'फायर RGB', nl: 'Vuur RGB', pl: 'Ogień RGB', id: 'Api RGB',
  },
  matrix: {
    tr: 'Zümrüt RGB', en: 'Emerald', es: 'Esmeralda', fr: 'Émeraude',
    de: 'Smaragd', it: 'Smeraldo', pt: 'Esmeralda', ru: 'Изумруд',
    ar: 'زمرد', zh: '翡翠RGB', ja: 'エメラルド', ko: '에메랄드',
    hi: 'पन्ना', nl: 'Smaragd', pl: 'Szmaragd', id: 'Zamrud',
  },
  ship_sync: {
    tr: 'Top Senkron', en: 'Ball Sync', es: 'Color Bola', fr: 'Sync Bille',
    de: 'Ball-Sync', it: 'Sync Sfera', pt: 'Sync Bola', ru: 'Цвет шара',
    ar: 'تزامن الكرة', zh: '球色同步', ja: 'ボール同期', ko: '볼 동기화',
    hi: 'बॉल सिंक', nl: 'Bal-sync', pl: 'Sync kuli', id: 'Sinkron Bola',
  },
};

function wrap01(v: number): number {
  const m = v % 1;
  return m < 0 ? m + 1 : m;
}

export function sampleRgbColor(
  mode: RgbMode,
  phase: number,
  shipBaseHue: number,
  target: THREE.Color,
): THREE.Color {
  const p = wrap01(phase);
  const wave = 0.5 + 0.5 * Math.sin(p * Math.PI * 2);

  switch (mode) {
    case 'rainbow':
      return target.setHSL(p, 0.96, 0.56);
    case 'cyber':
      return target.setHSL(0.5 + wave * 0.36, 0.98, 0.58);
    case 'sunset':
      return target.setHSL(wrap01(0.92 + wave * 0.22), 0.96, 0.56);
    case 'matrix':
      return target.setHSL(0.3 + wave * 0.3, 0.96, 0.54);
    case 'ship_sync':
      return target.setHSL(wrap01(shipBaseHue + Math.sin(p * Math.PI * 2) * 0.08), 0.95, 0.58);
  }
}

export function getRgbModeSwatch(mode: RgbMode): string {
  switch (mode) {
    case 'rainbow':
      return 'linear-gradient(90deg,#ff3b6b,#ffd44d,#2ef5a8,#38f3ff,#9b5cff)';
    case 'cyber':
      return 'linear-gradient(90deg,#00f0ff,#4d7cff,#ff2eb9)';
    case 'sunset':
      return 'linear-gradient(90deg,#ff2152,#ff8a2b,#ffd44d)';
    case 'matrix':
      return 'linear-gradient(90deg,#7cff4d,#1effa3,#00d9ff)';
    case 'ship_sync':
      return 'linear-gradient(90deg,#ffffff,#38f3ff,#a6e4ff)';
  }
}
