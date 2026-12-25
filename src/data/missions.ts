import { Language, MissionDef, MissionMetric, MissionState, RunStats } from '../types';
import { PILOT_RANK_TITLES } from './i18n';

export const ACTIVE_MISSION_SLOTS = 5;
export const MISSIONS_PER_RANK = 3;
export const RANK_REWARD_GEMS = 120;

const MISSION_TEMPLATES: Record<Language, Record<MissionMetric, string>> = {
  tr: {
    gems_run: 'Tek oyunda {n} küre topla',
    near_miss_run: 'Tek oyunda {n} seri yap',
    distance_run: '{n}m mesafeye ulaş',
    surge_run: '{n} kez Gökkuşağı Modunu aç',
    smash_run: '{n} küre kır',
    slam_run: '{n} zıplama darbesi yap',
    powerup_run: '{n} güçlendirici al',
    combo_run: 'x{n} komboya ulaş',
    prism_run: '{n} prizma topla',
    rings_run: '{n} renk kapısından geç',
    blaster_run: '{n} hedef vur',
    gems_total: 'Toplam {n} küre topla',
    distance_total: 'Toplam {n}m ilerle',
    prism_total: 'Toplam {n} prizma topla',
  },
  en: {
    gems_run: 'Collect {n} orbs in one run',
    near_miss_run: 'Chain {n} close calls',
    distance_run: 'Reach {n}m distance',
    surge_run: 'Trigger Rainbow Fever {n}×',
    smash_run: 'Smash {n} orbs',
    slam_run: 'Land {n} bounce slams',
    powerup_run: 'Pick up {n} power-ups',
    combo_run: 'Reach a x{n} combo',
    prism_run: 'Collect {n} prisms',
    rings_run: 'Pass {n} color gates',
    blaster_run: 'Clear {n} targets',
    gems_total: 'Collect {n} total orbs',
    distance_total: 'Travel {n}m total distance',
    prism_total: 'Collect {n} total prisms',
  },
  es: {
    gems_run: 'Recoge {n} orbes en una partida',
    near_miss_run: 'Haz {n} rachas seguidas',
    distance_run: 'Llega a {n}m de distancia',
    surge_run: 'Activa Modo Arcoíris {n}×',
    smash_run: 'Rompe {n} orbes',
    slam_run: 'Haz {n} saltos fuertes',
    powerup_run: 'Recoge {n} potenciadores',
    combo_run: 'Alcanza combo x{n}',
    prism_run: 'Recoge {n} prismas',
    rings_run: 'Cruza {n} portales de color',
    blaster_run: 'Elimina {n} objetivos',
    gems_total: 'Recoge {n} orbes en total',
    distance_total: 'Recorre {n}m en total',
    prism_total: 'Recoge {n} prismas en total',
  },
  fr: {
    gems_run: 'Collecte {n} orbes en une partie',
    near_miss_run: 'Réussis {n} séries',
    distance_run: 'Atteins {n}m de distance',
    surge_run: 'Active Arc-en-ciel {n}×',
    smash_run: 'Brise {n} orbes',
    slam_run: 'Fais {n} sauts puissants',
    powerup_run: 'Prends {n} bonus',
    combo_run: 'Atteins un combo x{n}',
    prism_run: 'Collecte {n} prismes',
    rings_run: 'Passe {n} portes couleur',
    blaster_run: 'Détruis {n} cibles',
    gems_total: 'Collecte {n} orbes au total',
    distance_total: 'Parcours {n}m au total',
    prism_total: 'Collecte {n} prismes au total',
  },
  de: {
    gems_run: 'Sammle {n} Kugeln in 1 Lauf',
    near_miss_run: 'Schaffe {n} Serien',
    distance_run: 'Erreiche {n}m Distanz',
    surge_run: 'Starte Regenbogen {n}×',
    smash_run: 'Zerschmettere {n} Kugeln',
    slam_run: 'Lande {n} Sprungstöße',
    powerup_run: 'Sammle {n} Power-ups',
    combo_run: 'Erreiche x{n}-Kombo',
    prism_run: 'Sammle {n} Prismen',
    rings_run: 'Passiere {n} Farbtore',
    blaster_run: 'Triff {n} Ziele',
    gems_total: 'Sammle gesamt {n} Kugeln',
    distance_total: 'Fahre gesamt {n}m',
    prism_total: 'Sammle gesamt {n} Prismen',
  },
  it: {
    gems_run: 'Raccogli {n} sfere in 1 partita',
    near_miss_run: 'Fai {n} serie rapide',
    distance_run: 'Raggiungi {n}m',
    surge_run: 'Attiva Arcobaleno {n}×',
    smash_run: 'Distruggi {n} sfere',
    slam_run: 'Fai {n} impatti in salto',
    powerup_run: 'Prendi {n} potenziamenti',
    combo_run: 'Raggiungi combo x{n}',
    prism_run: 'Raccogli {n} prismi',
    rings_run: 'Attraversa {n} portali colore',
    blaster_run: 'Elimina {n} bersagli',
    gems_total: 'Raccogli {n} sfere totali',
    distance_total: 'Percorri {n}m totali',
    prism_total: 'Raccogli {n} prismi totali',
  },
  pt: {
    gems_run: 'Colete {n} orbes em 1 corrida',
    near_miss_run: 'Faça {n} sequências',
    distance_run: 'Alcance {n}m',
    surge_run: 'Ative Arco-Íris {n}×',
    smash_run: 'Quebre {n} orbes',
    slam_run: 'Faça {n} saltos fortes',
    powerup_run: 'Pegue {n} poderes',
    combo_run: 'Alcance combo x{n}',
    prism_run: 'Colete {n} prismas',
    rings_run: 'Passe por {n} portais de cor',
    blaster_run: 'Limpe {n} alvos',
    gems_total: 'Colete {n} orbes no total',
    distance_total: 'Percorra {n}m no total',
    prism_total: 'Colete {n} prismas no total',
  },
  ru: {
    gems_run: 'Собери {n} сфер за забег',
    near_miss_run: 'Сделай {n} серий',
    distance_run: 'Пробеги {n}м',
    surge_run: 'Включи Радугу {n}×',
    smash_run: 'Разбей {n} сфер',
    slam_run: 'Сделай {n} ударов с прыжка',
    powerup_run: 'Возьми {n} бонусов',
    combo_run: 'Достигни комбо x{n}',
    prism_run: 'Собери {n} призм',
    rings_run: 'Пройди {n} цветных ворот',
    blaster_run: 'Порази {n} целей',
    gems_total: 'Собери всего {n} сфер',
    distance_total: 'Пройди всего {n}м',
    prism_total: 'Собери всего {n} призм',
  },
  ar: {
    gems_run: 'اجمع {n} كرة في جولة واحدة',
    near_miss_run: 'حقق {n} سلسلة متتالية',
    distance_run: 'صل إلى مسافة {n}م',
    surge_run: 'فعّل وضع قوس قزح {n}×',
    smash_run: 'حطم {n} كرة',
    slam_run: 'نفذ {n} قفزات قوية',
    powerup_run: 'التقط {n} معززات',
    combo_run: 'صل إلى كومبو x{n}',
    prism_run: 'اجمع {n} موشور',
    rings_run: 'اعبر {n} بوابات ألوان',
    blaster_run: 'أصب {n} أهداف',
    gems_total: 'اجمع {n} كرة إجمالاً',
    distance_total: 'اقطع {n}م إجمالاً',
    prism_total: 'اجمع {n} موشور إجمالاً',
  },
  zh: {
    gems_run: '单局收集 {n} 个能量球',
    near_miss_run: '连续完成 {n} 次擦肩',
    distance_run: '达到 {n} 米',
    surge_run: '触发彩虹狂热 {n} 次',
    smash_run: '击碎 {n} 个球体',
    slam_run: '完成 {n} 次重击跳',
    powerup_run: '拾取 {n} 个道具',
    combo_run: '达到 x{n} 连击',
    prism_run: '收集 {n} 个棱镜',
    rings_run: '穿过 {n} 个换色门',
    blaster_run: '清除 {n} 个目标',
    gems_total: '累计收集 {n} 个能量球',
    distance_total: '累计前进 {n} 米',
    prism_total: '累计收集 {n} 个棱镜',
  },
  ja: {
    gems_run: '1回でオーブを{n}個集める',
    near_miss_run: '連続コンボを{n}回決める',
    distance_run: '{n}m到達する',
    surge_run: 'レインボーを{n}回発動',
    smash_run: 'オーブを{n}個砕く',
    slam_run: 'ジャンプ衝撃を{n}回決める',
    powerup_run: 'パワーアップを{n}個取る',
    combo_run: 'x{n}コンボに到達',
    prism_run: 'プリズムを{n}個集める',
    rings_run: 'カラーゲートを{n}回通過',
    blaster_run: 'ターゲットを{n}個撃破',
    gems_total: '合計{n}個のオーブを集める',
    distance_total: '合計{n}m進む',
    prism_total: '合計{n}個のプリズムを集める',
  },
  ko: {
    gems_run: '한 판에 오브 {n}개 수집',
    near_miss_run: '연속 기록 {n}회 달성',
    distance_run: '{n}m 달성',
    surge_run: '레인보우 피버 {n}회 발동',
    smash_run: '오브 {n}개 파괴',
    slam_run: '점프 슬램 {n}회 성공',
    powerup_run: '파워업 {n}개 획득',
    combo_run: 'x{n} 콤보 달성',
    prism_run: '프리즘 {n}개 수집',
    rings_run: '컬러 게이트 {n}개 통과',
    blaster_run: '표적 {n}개 제거',
    gems_total: '총 오브 {n}개 수집',
    distance_total: '총 {n}m 이동',
    prism_total: '총 프리즘 {n}개 수집',
  },
  hi: {
    gems_run: 'एक बार में {n} गोले जमा करें',
    near_miss_run: '{n} लगातार श्रृंखला बनाएँ',
    distance_run: '{n}m दूरी तय करें',
    surge_run: 'इंद्रधनुष मोड {n}× चालू करें',
    smash_run: '{n} गोले तोड़ें',
    slam_run: '{n} जंप स्लैम करें',
    powerup_run: '{n} पावर-अप लें',
    combo_run: 'x{n} कॉम्बो तक पहुँचें',
    prism_run: '{n} प्रिज़्म जमा करें',
    rings_run: '{n} रंग गेट पार करें',
    blaster_run: '{n} लक्ष्य साफ़ करें',
    gems_total: 'कुल {n} गोले जमा करें',
    distance_total: 'कुल {n}m आगे बढ़ें',
    prism_total: 'कुल {n} प्रिज़्म जमा करें',
  },
  nl: {
    gems_run: 'Verzamel {n} bollen in 1 rit',
    near_miss_run: 'Maak {n} reeksen',
    distance_run: 'Bereik {n}m afstand',
    surge_run: 'Activeer Regenboog {n}×',
    smash_run: 'Verbrijzel {n} bollen',
    slam_run: 'Land {n} sprongklappen',
    powerup_run: 'Pak {n} power-ups',
    combo_run: 'Bereik combo x{n}',
    prism_run: 'Verzamel {n} prisma’s',
    rings_run: 'Passeer {n} kleurpoorten',
    blaster_run: 'Wis {n} doelen',
    gems_total: 'Verzamel totaal {n} bollen',
    distance_total: 'Leg totaal {n}m af',
    prism_total: 'Verzamel totaal {n} prisma’s',
  },
  pl: {
    gems_run: 'Zbierz {n} kul w 1 grze',
    near_miss_run: 'Zrób {n} serii',
    distance_run: 'Osiągnij {n}m',
    surge_run: 'Włącz Tęczę {n}×',
    smash_run: 'Rozbij {n} kul',
    slam_run: 'Wykonaj {n} uderzeń w skoku',
    powerup_run: 'Zbierz {n} bonusów',
    combo_run: 'Osiągnij kombo x{n}',
    prism_run: 'Zbierz {n} pryzmatów',
    rings_run: 'Przejdź {n} bram kolorów',
    blaster_run: 'Zniszcz {n} celów',
    gems_total: 'Zbierz łącznie {n} kul',
    distance_total: 'Pokonaj łącznie {n}m',
    prism_total: 'Zbierz łącznie {n} pryzmatów',
  },
  id: {
    gems_run: 'Kumpulkan {n} bola dalam 1 lari',
    near_miss_run: 'Raih {n} rentetan',
    distance_run: 'Capai jarak {n}m',
    surge_run: 'Aktifkan Pelangi {n}×',
    smash_run: 'Hancurkan {n} bola',
    slam_run: 'Lakukan {n} lompatan kuat',
    powerup_run: 'Ambil {n} power-up',
    combo_run: 'Capai kombo x{n}',
    prism_run: 'Kumpulkan {n} prisma',
    rings_run: 'Lewati {n} gerbang warna',
    blaster_run: 'Bersihkan {n} target',
    gems_total: 'Kumpulkan total {n} bola',
    distance_total: 'Tempuh total {n}m',
    prism_total: 'Kumpulkan total {n} prisma',
  },
};

export function getMissionTitle(def: MissionDef, lang: Language): string {
  return MISSION_TEMPLATES[lang][def.metric].replace('{n}', String(def.target));
}

export const MISSION_POOL: MissionDef[] = [
  { id: 'gems_15', metric: 'gems_run', target: 15, reward: 40 },
  { id: 'gems_30', metric: 'gems_run', target: 30, reward: 60 },
  { id: 'gems_50', metric: 'gems_run', target: 50, reward: 95 },
  { id: 'gems_80', metric: 'gems_run', target: 80, reward: 140 },

  { id: 'dist_200', metric: 'distance_run', target: 200, reward: 45 },
  { id: 'dist_450', metric: 'distance_run', target: 450, reward: 80 },
  { id: 'dist_750', metric: 'distance_run', target: 750, reward: 110 },
  { id: 'dist_1100', metric: 'distance_run', target: 1100, reward: 150 },
  { id: 'dist_1500', metric: 'distance_run', target: 1500, reward: 200 },

  { id: 'nearmiss_3', metric: 'near_miss_run', target: 3, reward: 55 },
  { id: 'nearmiss_6', metric: 'near_miss_run', target: 6, reward: 95 },
  { id: 'nearmiss_10', metric: 'near_miss_run', target: 10, reward: 140 },
  { id: 'combo_3', metric: 'combo_run', target: 3, reward: 50 },
  { id: 'combo_5', metric: 'combo_run', target: 5, reward: 85 },
  { id: 'combo_8', metric: 'combo_run', target: 8, reward: 135 },

  { id: 'prism_4', metric: 'prism_run', target: 4, reward: 55 },
  { id: 'prism_9', metric: 'prism_run', target: 9, reward: 90 },
  { id: 'prism_15', metric: 'prism_run', target: 15, reward: 135 },
  { id: 'rings_3', metric: 'rings_run', target: 3, reward: 60 },
  { id: 'rings_6', metric: 'rings_run', target: 6, reward: 100 },
  { id: 'blaster_3', metric: 'blaster_run', target: 3, reward: 80 },
  { id: 'blaster_7', metric: 'blaster_run', target: 7, reward: 125 },

  { id: 'slam_2', metric: 'slam_run', target: 2, reward: 55 },
  { id: 'slam_4', metric: 'slam_run', target: 4, reward: 90 },
  { id: 'surge_1', metric: 'surge_run', target: 1, reward: 65 },
  { id: 'surge_2', metric: 'surge_run', target: 2, reward: 120 },
  { id: 'smash_5', metric: 'smash_run', target: 5, reward: 75 },
  { id: 'powerup_2', metric: 'powerup_run', target: 2, reward: 55 },
  { id: 'powerup_4', metric: 'powerup_run', target: 4, reward: 95 },

  { id: 'cum_gems_150', metric: 'gems_total', target: 150, reward: 130, cumulative: true },
  { id: 'cum_dist_2500', metric: 'distance_total', target: 2500, reward: 150, cumulative: true },
  { id: 'cum_prism_30', metric: 'prism_total', target: 30, reward: 140, cumulative: true },
];

export function getMissionDef(id: string): MissionDef | undefined {
  return MISSION_POOL.find((m) => m.id === id);
}

export function createInitialMissions(): MissionState[] {
  return [
    { id: 'gems_15', progress: 0, completed: false },
    { id: 'prism_4', progress: 0, completed: false },
    { id: 'rings_3', progress: 0, completed: false },
    { id: 'nearmiss_3', progress: 0, completed: false },
    { id: 'dist_200', progress: 0, completed: false },
  ];
}

export function getMetricValue(
  def: MissionDef,
  stats: RunStats,
  totals: { gems: number; distance: number; prisms: number },
): number {
  switch (def.metric) {
    case 'gems_run':
      return stats.gems;
    case 'near_miss_run':
      return stats.nearMisses;
    case 'distance_run':
      return Math.floor(stats.distance);
    case 'surge_run':
      return stats.surges;
    case 'smash_run':
      return stats.smashes;
    case 'slam_run':
      return stats.slams;
    case 'powerup_run':
      return stats.powerUps;
    case 'combo_run':
      return stats.maxCombo;
    case 'prism_run':
      return stats.prisms;
    case 'rings_run':
      return stats.rings;
    case 'blaster_run':
      return stats.blasterKills;
    case 'gems_total':
      return totals.gems + stats.gems;
    case 'distance_total':
      return Math.floor(totals.distance + stats.distance);
    case 'prism_total':
      return totals.prisms + stats.prisms;
  }
}

export function refillCompletedMissions(
  current: MissionState[],
  slots = ACTIVE_MISSION_SLOTS,
): MissionState[] {
  const next: MissionState[] = current.filter((m) => !m.completed && Boolean(getMissionDef(m.id)));
  const activeIds = new Set(next.map((m) => m.id));

  while (next.length < slots) {
    const candidates = MISSION_POOL.filter((m) => !activeIds.has(m.id));
    if (candidates.length === 0) break;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    next.push({ id: pick.id, progress: 0, completed: false });
    activeIds.add(pick.id);
  }
  return next;
}

export function swapMissionAt(current: MissionState[], index: number): MissionState[] {
  if (index < 0 || index >= current.length) return current;
  const activeIds = new Set(current.map((m) => m.id));
  const candidates = MISSION_POOL.filter((m) => !activeIds.has(m.id));
  if (candidates.length === 0) return current;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const copy = current.slice();
  copy[index] = { id: pick.id, progress: 0, completed: false };
  return copy;
}

export interface PilotRankInfo {
  rank: number;
  title: string;
  progressInTier: number;
  tierTarget: number;
  pct: number;
}

export function getPilotRankInfo(completedCount: number, lang: Language): PilotRankInfo {
  const rawRank = 1 + Math.floor(Math.max(0, completedCount) / MISSIONS_PER_RANK);
  const rank = Math.min(PILOT_RANK_TITLES[lang].length, rawRank);
  const isMax = rank >= PILOT_RANK_TITLES[lang].length;
  const progressInTier = isMax ? MISSIONS_PER_RANK : completedCount % MISSIONS_PER_RANK;
  return {
    rank,
    title: PILOT_RANK_TITLES[lang][rank - 1],
    progressInTier,
    tierTarget: MISSIONS_PER_RANK,
    pct: isMax ? 100 : Math.round((progressInTier / MISSIONS_PER_RANK) * 100),
  };
}
