export type GameState = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER' | 'HANGAR';

export type Language =
  | 'tr'
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'pt'
  | 'ru'
  | 'ar'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'hi'
  | 'nl'
  | 'pl'
  | 'id';
export type GraphicsQuality = 'high' | 'balanced';
export type RgbMode = 'rainbow' | 'cyber' | 'sunset' | 'matrix' | 'ship_sync';
export type PowerUpType = 'shield' | 'magnet' | 'double' | 'blaster';

export type UpgradeId = 'speed' | 'gold' | 'power';

export interface UpgradeLevels {
  speed: number;
  gold: number;
  power: number;
}

export type ShipId =
  | 'valkyrie'
  | 'sparrow'
  | 'solaris'
  | 'viper'
  | 'kuro'
  | 'frostbite'
  | 'nova_orb'
  | 'manta'
  | 'aurora'
  | 'titan'
  | 'phantom'
  | 'aether_crown';

export type ShipPerkType =
  | 'none'
  | 'combo_time'
  | 'start_surge'
  | 'turbo_dur'
  | 'nearmiss_bonus'
  | 'prism_bonus'
  | 'passive_magnet'
  | 'surge_charge'
  | 'powerup_dur'
  | 'slam_radius'
  | 'score_mult'
  | 'start_shield';

export interface ShipDef {
  id: ShipId;
  name: Record<Language, string>;
  tagline: Record<Language, string>;
  cost: number;
  accentHex: string;
  primaryHex: string;
  secondaryHex: string;
  perk: ShipPerkType;
  perkDesc: Record<Language, string>;
}

export type TrailId =
  | 'ship_default'
  | 'solar_flare'
  | 'cyber_pink'
  | 'emerald_ion'
  | 'void_violet'
  | 'rainbow_prism';

export interface TrailDef {
  id: TrailId;
  name: Record<Language, string>;
  cost: number;
  colorHex: number;
  secondaryHex: number;
  swatchCss: string;
  rainbow?: boolean;
}

export interface ZoneTheme {
  id: string;
  index: number;
  name: Record<Language, string>;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  deckColor: number;
  deckEmissive: number;
  railColor: number;
  archColor: number;
  islandColor: number;
  cloudColor: number;
  ambientSky: number;
  ambientGround: number;
  dirLight: number;
  starOpacity: number;
  sunColor: number;
}

export type MissionMetric =
  | 'gems_run'
  | 'near_miss_run'
  | 'distance_run'
  | 'surge_run'
  | 'smash_run'
  | 'slam_run'
  | 'powerup_run'
  | 'combo_run'
  | 'prism_run'
  | 'rings_run'
  | 'blaster_run'
  | 'gems_total'
  | 'distance_total'
  | 'prism_total';

export interface MissionDef {
  id: string;
  metric: MissionMetric;
  target: number;
  reward: number;
  cumulative?: boolean;
}

export interface MissionState {
  id: string;
  progress: number;
  completed: boolean;
}

export interface GameSettings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  quality: GraphicsQuality;
  rgbMode: RgbMode;
  language: Language;
  languageAuto?: boolean;
}

export interface SaveData {
  bestScore: number;
  bestDistance: number;
  bestCombo: number;
  totalGems: number;
  totalDistance: number;
  totalPrisms: number;
  unlockedShips: ShipId[];
  selectedShip: ShipId;
  unlockedTrails: TrailId[];
  selectedTrail: TrailId;
  upgrades: UpgradeLevels;
  missions: MissionState[];
  completedMissionCount: number;
  lastRewardedRank: number;
  settings: GameSettings;
  tutorialSeen: boolean;
}

export interface RunStats {
  score: number;
  distance: number;
  gems: number;
  maxCombo: number;
  nearMisses: number;
  surges: number;
  smashes: number;
  slams: number;
  powerUps: number;
  prisms: number;
  rings: number;
  blasterKills: number;
  zoneIndex: number;
  isNewBest: boolean;
}

export interface ActivePowerUps {
  shield: boolean;
  magnet: number;
  double: number;
  blaster: number;
}

export type SpeedMode = 'cruise' | 'turbo' | 'surge';

export interface HudSnapshot {
  score: number;
  distance: number;
  gems: number;
  combo: number;
  comboTimer: number;
  surge: number; // 0..1
  surgeActive: boolean;
  surgeTimeLeft: number;
  speed: number;
  kmh: number;
  speedMode: SpeedMode;
  zoneIndex: number;
  powerUps: ActivePowerUps;
}

export type PopupKind =
  | 'score'
  | 'gem'
  | 'nearmiss'
  | 'smash'
  | 'surge'
  | 'slam'
  | 'powerup'
  | 'shield'
  | 'turbo'
  | 'ring'
  | 'prism'
  | 'laser'
  | 'jackpot';

export interface FloatingPopupEvent {
  text: string;
  kind: PopupKind;
  x: number; // screen px inside #phone-stage
  y: number;
}

export interface MissionToastEvent {
  title: string;
  reward: number;
  label?: string;
}
