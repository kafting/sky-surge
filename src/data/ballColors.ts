import * as THREE from 'three';
import { Language } from '../types';

export type BallColorIndex = 0 | 1 | 2 | 3;

export interface BallColorDef {
  index: BallColorIndex;
  hex: number;
  css: string;
  name: Record<Language, string>;
  color: THREE.Color;
}

export const BALL_COLORS: BallColorDef[] = [
  {
    index: 0,
    hex: 0x00e5ff,
    css: '#00e5ff',
    name: {
      tr: 'Turkuaz', en: 'Cyan', es: 'Cian', fr: 'Cyan',
      de: 'Cyan', it: 'Ciano', pt: 'Ciano', ru: 'Голубой',
      ar: 'سماوي', zh: '青色', ja: 'シアン', ko: '시안',
      hi: 'सियान', nl: 'Cyaan', pl: 'Cyjan', id: 'Sian',
    },
    color: new THREE.Color(0x00e5ff),
  },
  {
    index: 1,
    hex: 0xff2a85,
    css: '#ff2a85',
    name: {
      tr: 'Pembe', en: 'Pink', es: 'Rosa', fr: 'Rose',
      de: 'Pink', it: 'Rosa', pt: 'Rosa', ru: 'Розовый',
      ar: 'وردي', zh: '粉色', ja: 'ピンク', ko: '핑크',
      hi: 'गुलाबी', nl: 'Roze', pl: 'Różowy', id: 'Merah Muda',
    },
    color: new THREE.Color(0xff2a85),
  },
  {
    index: 2,
    hex: 0xffd000,
    css: '#ffd000',
    name: {
      tr: 'Sarı', en: 'Gold', es: 'Oro', fr: 'Or',
      de: 'Gold', it: 'Oro', pt: 'Ouro', ru: 'Золотой',
      ar: 'ذهبي', zh: '金色', ja: 'ゴールド', ko: '골드',
      hi: 'सुनहरा', nl: 'Goud', pl: 'Złoty', id: 'Emas',
    },
    color: new THREE.Color(0xffd000),
  },
  {
    index: 3,
    hex: 0x1eff6e,
    css: '#1eff6e',
    name: {
      tr: 'Yeşil', en: 'Lime', es: 'Lima', fr: 'Citron',
      de: 'Limette', it: 'Lime', pt: 'Lima', ru: 'Лайм',
      ar: 'ليموني', zh: '青柠', ja: 'ライム', ko: '라임',
      hi: 'लाइम', nl: 'Limoen', pl: 'Limonka', id: 'Limau',
    },
    color: new THREE.Color(0x1eff6e),
  },
];

export function pickDifferentColor(current: BallColorIndex): BallColorIndex {
  const choices = ([0, 1, 2, 3] as BallColorIndex[]).filter((c) => c !== current);
  return choices[Math.floor(Math.random() * choices.length)];
}
