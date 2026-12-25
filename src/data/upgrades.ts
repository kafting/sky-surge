import { UpgradeId, UpgradeLevels } from '../types';

export const UPGRADE_IDS: readonly UpgradeId[] = ['speed', 'gold', 'power'];

export const UPGRADE_ICONS: Record<UpgradeId, string> = {
  speed: '⚡',
  gold: '◆',
  power: '🧲',
};

const BASE_COSTS: Record<UpgradeId, number> = {
  speed: 45,
  gold: 60,
  power: 55,
};

/**
 * Infinite escalating cost curve — never hits a max level.
 */
export function getUpgradeCost(id: UpgradeId, level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return Math.round(BASE_COSTS[id] * Math.pow(1.26, lv) + lv * 22);
}

export interface UpgradeEffects {
  startSpeedBonus: number;
  maxSpeedBonus: number;
  goldMult: number;
  passiveMagnetRange: number;
  comboBonusSec: number;
  powerupBonusSec: number;
}

/**
 * Stealth asymptotic scaling:
 * Every purchase gives a real upward nudge and never shows a cap,
 * while exponentially diminishing so high levels stay balanced & playable.
 */
export function getUpgradeEffects(upgrades: UpgradeLevels): UpgradeEffects {
  const sp = Math.max(0, upgrades.speed || 0);
  const gd = Math.max(0, upgrades.gold || 0);
  const pw = Math.max(0, upgrades.power || 0);

  return {
    startSpeedBonus: 9.0 * (1 - Math.exp(-sp / 14)),
    maxSpeedBonus: 10.0 * (1 - Math.exp(-sp / 18)),
    goldMult: 1 + 2.6 * (1 - Math.exp(-gd / 15)) + Math.min(3.0, gd * 0.012),
    passiveMagnetRange: 2.6 * (1 - Math.exp(-pw / 12)),
    comboBonusSec: 2.4 * (1 - Math.exp(-pw / 12)),
    powerupBonusSec: 5.0 * (1 - Math.exp(-pw / 14)),
  };
}
