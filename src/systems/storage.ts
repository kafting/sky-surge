import { RgbMode, SaveData, ShipId, TrailId } from '../types';
import { createInitialMissions, refillCompletedMissions } from '../data/missions';
import { detectDeviceLanguage, isSupportedLanguage } from '../data/languages';
import { SHIPS, TRAILS } from '../data/ships';

const SAVE_KEY = 'sky_surge_save_v1';

export function createDefaultSave(): SaveData {
  return {
    bestScore: 0,
    bestDistance: 0,
    bestCombo: 1,
    totalGems: 0,
    totalDistance: 0,
    totalPrisms: 0,
    unlockedShips: ['valkyrie'],
    selectedShip: 'valkyrie',
    unlockedTrails: ['ship_default'],
    selectedTrail: 'ship_default',
    upgrades: { speed: 0, gold: 0, power: 0 },
    missions: createInitialMissions(),
    completedMissionCount: 0,
    lastRewardedRank: 1,
    settings: {
      sound: true,
      music: true,
      haptics: true,
      quality: 'high',
      rgbMode: 'rainbow',
      language: detectDeviceLanguage(),
      languageAuto: true,
    },
    tutorialSeen: false,
  };
}

export function loadSave(): SaveData {
  const fallback = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;

    const validShips = new Set(SHIPS.map((s) => s.id));
    const unlockedShips = Array.isArray(parsed.unlockedShips)
      ? parsed.unlockedShips.filter((id): id is ShipId => validShips.has(id as ShipId))
      : (['valkyrie'] as ShipId[]);
    if (!unlockedShips.includes('valkyrie')) unlockedShips.unshift('valkyrie');

    const selectedShip: ShipId =
      parsed.selectedShip && unlockedShips.includes(parsed.selectedShip)
        ? parsed.selectedShip
        : 'valkyrie';

    const validTrails = new Set(TRAILS.map((t) => t.id));
    const unlockedTrails = Array.isArray(parsed.unlockedTrails)
      ? parsed.unlockedTrails.filter((id): id is TrailId => validTrails.has(id as TrailId))
      : (['ship_default'] as TrailId[]);
    if (!unlockedTrails.includes('ship_default')) unlockedTrails.unshift('ship_default');

    const selectedTrail: TrailId =
      parsed.selectedTrail && unlockedTrails.includes(parsed.selectedTrail)
        ? parsed.selectedTrail
        : 'ship_default';

    const missions =
      Array.isArray(parsed.missions) && parsed.missions.length > 0
        ? refillCompletedMissions(parsed.missions)
        : createInitialMissions();

    const completedMissionCount = Math.max(0, Number(parsed.completedMissionCount) || 0);

    return {
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      bestDistance: Math.max(0, Number(parsed.bestDistance) || 0),
      bestCombo: Math.max(1, Number(parsed.bestCombo) || 1),
      totalGems: Math.max(0, Number(parsed.totalGems) || 0),
      totalDistance: Math.max(0, Number(parsed.totalDistance) || 0),
      totalPrisms: Math.max(0, Number(parsed.totalPrisms) || 0),
      unlockedShips,
      selectedShip,
      unlockedTrails,
      selectedTrail,
      upgrades: {
        speed: Math.max(0, Math.floor(Number(parsed.upgrades?.speed) || 0)),
        gold: Math.max(0, Math.floor(Number(parsed.upgrades?.gold) || 0)),
        power: Math.max(0, Math.floor(Number(parsed.upgrades?.power) || 0)),
      },
      missions,
      completedMissionCount,
      lastRewardedRank: Math.max(1, Number(parsed.lastRewardedRank) || 1),
      settings: {
        sound: parsed.settings?.sound ?? true,
        music: parsed.settings?.music ?? true,
        haptics: parsed.settings?.haptics ?? true,
        quality: parsed.settings?.quality === 'balanced' ? 'balanced' : 'high',
        rgbMode: (['rainbow', 'cyber', 'sunset', 'matrix', 'ship_sync'] as RgbMode[]).includes(
          parsed.settings?.rgbMode as RgbMode,
        )
          ? (parsed.settings!.rgbMode as RgbMode)
          : 'rainbow',
        language:
          parsed.settings?.languageAuto === false && isSupportedLanguage(parsed.settings?.language)
            ? parsed.settings.language
            : detectDeviceLanguage(),
        languageAuto: parsed.settings?.languageAuto !== false,
      },
      tutorialSeen: Boolean(parsed.tutorialSeen),
    };
  } catch {
    return fallback;
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function resetSaveData(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}
