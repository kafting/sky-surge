import {
  FloatingPopupEvent,
  GameState,
  HudSnapshot,
  MissionToastEvent,
  RunStats,
  SaveData,
  ShipId,
  TrailId,
  ZoneTheme,
} from '../types';
import { I18N } from '../data/i18n';
import { LANGUAGE_META, SUPPORTED_LANGUAGES, detectDeviceLanguage } from '../data/languages';
import { SHIPS, TRAILS, getShipDef, getTrailDef } from '../data/ships';
import { UPGRADE_ICONS, UPGRADE_IDS, getUpgradeCost } from '../data/upgrades';
import { getMissionDef, getMissionTitle, getPilotRankInfo, swapMissionAt } from '../data/missions';
import { RGB_MODE_LABELS, getRgbModeSwatch } from '../three/rgbSpectrum';
import { persistSave, resetSaveData } from '../systems/storage';
import { GameEngine } from '../game/GameEngine';

type HangarTab = 'ships' | 'trails';

export class UIController {
  private readonly engine: GameEngine;
  private save: SaveData;
  private hangarTab: HangarTab = 'ships';
  private hangarFocusShip: ShipId;
  private hangarFocusTrail: TrailId;
  private resetArmed = false;
  private resetTimer = 0;
  private zoneBannerTimer = 0;
  private toastTimer = 0;
  private tutorialHideTimer = 0;

  // Cached DOM nodes
  private readonly screenTitle = document.getElementById('screen-title')!;
  private readonly screenHud = document.getElementById('screen-hud')!;
  private readonly screenHangar = document.getElementById('screen-hangar')!;
  private readonly screenPause = document.getElementById('screen-pause')!;
  private readonly screenGameOver = document.getElementById('screen-gameover')!;
  private readonly modalMissions = document.getElementById('modal-missions')!;
  private readonly modalGuide = document.getElementById('modal-guide')!;
  private readonly modalSettings = document.getElementById('modal-settings')!;
  private readonly modalLanguage = document.getElementById('modal-language')!;
  private readonly modalPrivacy = document.getElementById('modal-privacy')!;

  private readonly popupLayer = document.getElementById('popup-layer')!;
  private readonly speedLines = document.getElementById('speed-lines')!;
  private readonly surgeVignette = document.getElementById('surge-vignette')!;
  private readonly dangerVignette = document.getElementById('danger-vignette')!;
  private readonly flashOverlay = document.getElementById('flash-overlay')!;

  private readonly zoneBanner = document.getElementById('zone-banner')!;
  private readonly zoneEyebrow = document.getElementById('zone-banner-eyebrow')!;
  private readonly zoneName = document.getElementById('zone-banner-name')!;
  private readonly zoneSub = document.getElementById('zone-banner-sub')!;

  private readonly toastBanner = document.getElementById('toast-banner')!;
  private readonly toastTitle = document.getElementById('toast-title')!;
  private readonly toastSub = document.getElementById('toast-sub')!;

  private readonly hudTutorial = document.getElementById('hud-tutorial')!;
  private readonly hudScore = document.getElementById('hud-score')!;
  private readonly hudCombo = document.getElementById('hud-combo')!;
  private readonly hudGems = document.getElementById('hud-gems')!;
  private readonly hudColorDot = document.getElementById('hud-color-dot')!;
  private readonly hudSurgeFill = document.getElementById('hud-surge-fill')!;
  private readonly hudPowerups = document.getElementById('hud-powerups')!;

  constructor(engine: GameEngine, save: SaveData) {
    this.engine = engine;
    this.save = save;
    this.hangarFocusShip = save.selectedShip;
    this.hangarFocusTrail = save.selectedTrail;
    this.bindEvents();
    this.applyLanguage();
    this.refreshMeta();
  }

  private click(): void {
    this.engine.sound.unlock();
    this.engine.sound.playUiClick();
  }

  private bindEvents(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => {
      this.click();
      this.engine.startGame();
    });
    document.getElementById('btn-revive')!.addEventListener('click', () => {
      this.click();
      if (this.engine.reviveRun()) {
        this.refreshMeta();
      }
    });
    document.getElementById('btn-retry')!.addEventListener('click', () => {
      this.click();
      this.engine.startGame();
    });
    document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
      this.click();
      this.engine.startGame();
    });
    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.click();
      this.engine.pause();
    });
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.click();
      this.engine.resume();
    });
    document.getElementById('btn-pause-home')!.addEventListener('click', () => {
      this.click();
      this.engine.goTitle();
    });
    document.getElementById('btn-go-home')!.addEventListener('click', () => {
      this.click();
      this.engine.goTitle();
    });

    // Guide modal triggers
    const openGuide = () => {
      this.click();
      this.modalGuide.classList.remove('hidden');
    };
    document.getElementById('btn-guide')!.addEventListener('click', openGuide);
    document.getElementById('btn-pause-guide')!.addEventListener('click', openGuide);

    const onCycleRgb = () => {
      this.click();
      this.engine.cycleRgbMode();
      this.syncRgbUI();
    };
    document.getElementById('btn-rgb-cycle')!.addEventListener('click', onCycleRgb);
    document.getElementById('btn-set-rgb')!.addEventListener('click', onCycleRgb);
    document.getElementById('btn-guide-close')!.addEventListener('click', () => {
      this.click();
      this.modalGuide.classList.add('hidden');
    });

    // Hangar
    document.getElementById('btn-hangar')!.addEventListener('click', () => {
      this.click();
      this.openHangar();
    });
    document.getElementById('btn-go-hangar')!.addEventListener('click', () => {
      this.click();
      this.openHangar();
    });
    document.getElementById('btn-hangar-back')!.addEventListener('click', () => {
      this.click();
      this.engine.goTitle();
    });
    document.getElementById('tab-hangar-ships')!.addEventListener('click', () => {
      this.click();
      this.hangarTab = 'ships';
      document.getElementById('hangar-strip')!.scrollLeft = 0;
      this.renderHangar();
    });
    document.getElementById('tab-hangar-trails')!.addEventListener('click', () => {
      this.click();
      this.hangarTab = 'trails';
      document.getElementById('hangar-strip')!.scrollLeft = 0;
      this.renderHangar();
    });
    document.getElementById('btn-hangar-action')!.addEventListener('click', () => this.onHangarAction());

    // Missions
    const openMissions = () => {
      this.click();
      this.renderMissions();
      this.modalMissions.classList.remove('hidden');
    };
    document.getElementById('btn-missions')!.addEventListener('click', openMissions);
    document.getElementById('btn-missions-dock')!.addEventListener('click', openMissions);
    document.getElementById('btn-missions-close')!.addEventListener('click', () => {
      this.click();
      this.modalMissions.classList.add('hidden');
    });

    // Settings
    document.getElementById('btn-settings')!.addEventListener('click', () => {
      this.click();
      this.syncSettingsUI();
      this.modalSettings.classList.remove('hidden');
    });
    document.getElementById('btn-settings-close')!.addEventListener('click', () => {
      this.click();
      this.modalSettings.classList.add('hidden');
      this.resetArmed = false;
      this.syncSettingsUI();
    });

    document.getElementById('tog-sound')!.addEventListener('click', () => {
      this.save.settings.sound = !this.save.settings.sound;
      this.saveAndSync();
      this.click();
    });
    document.getElementById('tog-music')!.addEventListener('click', () => {
      this.save.settings.music = !this.save.settings.music;
      this.saveAndSync();
      this.click();
    });
    document.getElementById('tog-haptics')!.addEventListener('click', () => {
      this.save.settings.haptics = !this.save.settings.haptics;
      this.saveAndSync();
      this.click();
      this.engine.haptics.light();
    });

    document.getElementById('btn-q-high')!.addEventListener('click', () => {
      this.save.settings.quality = 'high';
      this.saveAndSync();
      this.click();
    });
    document.getElementById('btn-q-bal')!.addEventListener('click', () => {
      this.save.settings.quality = 'balanced';
      this.saveAndSync();
      this.click();
    });

    document.getElementById('btn-open-lang')!.addEventListener('click', () => {
      this.click();
      this.renderLanguagePicker();
      this.modalLanguage.classList.remove('hidden');
    });
    document.getElementById('btn-lang-close')!.addEventListener('click', () => {
      this.click();
      this.modalLanguage.classList.add('hidden');
    });
    document.getElementById('btn-lang-auto')!.addEventListener('click', () => {
      this.save.settings.languageAuto = true;
      this.save.settings.language = detectDeviceLanguage();
      this.saveAndSync();
      this.applyLanguage();
      this.refreshMeta();
      this.renderMissions();
      if (!this.screenHangar.classList.contains('hidden')) this.renderHangar();
      this.modalLanguage.classList.add('hidden');
      this.click();
    });

    // Privacy
    document.getElementById('btn-privacy')!.addEventListener('click', () => {
      this.click();
      this.modalPrivacy.classList.remove('hidden');
    });
    document.getElementById('btn-privacy-close')!.addEventListener('click', () => {
      this.click();
      this.modalPrivacy.classList.add('hidden');
    });

    // Reset progress (2-step confirm)
    document.getElementById('btn-reset-save')!.addEventListener('click', () => {
      this.click();
      const s = I18N[this.save.settings.language];
      if (!this.resetArmed) {
        this.resetArmed = true;
        document.getElementById('lbl-reset-save')!.textContent = s.resetConfirm;
        window.clearTimeout(this.resetTimer);
        this.resetTimer = window.setTimeout(() => {
          this.resetArmed = false;
          document.getElementById('lbl-reset-save')!.textContent =
            I18N[this.save.settings.language].resetSave;
        }, 3500);
        return;
      }
      this.resetArmed = false;
      this.save = resetSaveData();
      this.hangarFocusShip = this.save.selectedShip;
      this.hangarFocusTrail = this.save.selectedTrail;
      this.engine.updateSave(this.save);
      this.engine.setShip(this.save.selectedShip);
      this.applyLanguage();
      this.refreshMeta();
      this.renderMissions();
      this.showToast({ title: s.resetDone, reward: 0 });
    });
  }

  private saveAndSync(): void {
    persistSave(this.save);
    this.engine.updateSave(this.save);
    this.syncSettingsUI();
  }

  private syncSettingsUI(): void {
    const s = I18N[this.save.settings.language];
    document.getElementById('tog-sound')!.classList.toggle('on', this.save.settings.sound);
    document.getElementById('tog-music')!.classList.toggle('on', this.save.settings.music);
    document.getElementById('tog-haptics')!.classList.toggle('on', this.save.settings.haptics);

    document.getElementById('btn-q-high')!.classList.toggle('active', this.save.settings.quality === 'high');
    document.getElementById('btn-q-bal')!.classList.toggle('active', this.save.settings.quality === 'balanced');
    const meta = LANGUAGE_META[this.save.settings.language];
    document.getElementById('lang-current-code')!.textContent = meta.code;
    document.getElementById('lang-current-name')!.textContent = meta.nativeName;
    document.getElementById('lbl-reset-save')!.textContent = this.resetArmed ? s.resetConfirm : s.resetSave;
    this.syncRgbUI();
  }

  private renderLanguagePicker(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    const detected = detectDeviceLanguage();
    const isAuto = this.save.settings.languageAuto !== false;

    document.getElementById('lbl-lang-modal-title')!.textContent = s.language.toUpperCase();
    document.getElementById('lbl-lang-auto')!.textContent = s.languageAuto;
    document.getElementById('lbl-lang-auto-detected')!.textContent = LANGUAGE_META[detected].nativeName;
    document.getElementById('btn-lang-auto')!.classList.toggle('active', isAuto);

    const grid = document.getElementById('language-grid')!;
    grid.innerHTML = '';
    for (const code of SUPPORTED_LANGUAGES) {
      const m = LANGUAGE_META[code];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lang-card${!isAuto && lang === code ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="lang-code-badge">${m.code}</span>
        <span class="lang-card-name">${m.nativeName}</span>
      `;
      btn.addEventListener('click', () => {
        this.save.settings.languageAuto = false;
        this.save.settings.language = code;
        this.saveAndSync();
        this.applyLanguage();
        this.refreshMeta();
        this.renderMissions();
        if (!this.screenHangar.classList.contains('hidden')) this.renderHangar();
        this.modalLanguage.classList.add('hidden');
        this.click();
      });
      grid.appendChild(btn);
    }
  }

  private syncRgbUI(): void {
    const lang = this.save.settings.language;
    const mode = this.save.settings.rgbMode;
    const label = RGB_MODE_LABELS[mode][lang];
    const swatch = getRgbModeSwatch(mode);
    document.getElementById('lbl-rgb-pill')!.textContent = label;
    document.getElementById('lbl-set-rgb-val')!.textContent = label;
    (document.getElementById('rgb-dot') as HTMLElement).style.background = swatch;
    (document.getElementById('rgb-dot-set') as HTMLElement).style.background = swatch;
  }

  public applyLanguage(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGUAGE_META[lang].rtl ? 'rtl' : 'ltr';
    document.getElementById('lbl-play')!.textContent = s.play;
    document.getElementById('lbl-hangar')!.textContent = s.hangar;
    document.getElementById('lbl-missions-dock')!.textContent = s.missions;
    document.getElementById('lbl-hud-tutorial')!.textContent = s.hudTutorial;
    document.getElementById('lbl-hangar-title')!.textContent = s.hangar;
    document.getElementById('lbl-hangar-spin')!.textContent = s.hangarSpinHint;
    document.getElementById('tab-hangar-ships')!.textContent = `${s.tabShips} (${SHIPS.length})`;
    document.getElementById('tab-hangar-trails')!.textContent = `${s.tabTrails} (${TRAILS.length})`;
    document.getElementById('lbl-pause-title')!.textContent = s.pauseTitle;
    document.getElementById('lbl-pause-score')!.textContent = s.score;
    document.getElementById('lbl-pause-dist')!.textContent = s.distance;
    document.getElementById('lbl-resume')!.textContent = s.resume;
    document.getElementById('lbl-pause-restart')!.textContent = s.restart;
    document.getElementById('lbl-pause-guide')!.textContent = s.guide;
    document.getElementById('lbl-pause-home')!.textContent = s.home;
    document.getElementById('lbl-go-title')!.textContent = s.gameOverTitle;
    document.getElementById('go-new-best')!.textContent = s.newBest;
    document.getElementById('lbl-go-dist')!.textContent = s.distance;
    document.getElementById('lbl-go-gems')!.textContent = s.gems;
    document.getElementById('lbl-go-combo')!.textContent = s.maxCombo;
    document.getElementById('lbl-retry')!.textContent = s.retry;
    document.getElementById('lbl-go-hangar')!.textContent = s.hangar;
    document.getElementById('lbl-go-home')!.textContent = s.home;
    document.getElementById('lbl-missions-title')!.textContent = s.missions;
    document.getElementById('lbl-rank-eyebrow')!.textContent = s.rankLabel;
    document.getElementById('lbl-settings-title')!.textContent = s.settingsTitle;
    document.getElementById('lbl-set-sound')!.textContent = s.sound;
    document.getElementById('lbl-set-music')!.textContent = s.music;
    document.getElementById('lbl-set-haptics')!.textContent = s.haptics;
    document.getElementById('lbl-set-quality')!.textContent = s.quality;
    document.getElementById('btn-q-high')!.textContent = s.qualityHigh;
    document.getElementById('btn-q-bal')!.textContent = s.qualityBal;
    document.getElementById('lbl-set-rgb')!.textContent = s.rgbRoad;
    document.getElementById('lbl-set-lang')!.textContent = s.language;
    document.getElementById('lbl-lang-modal-title')!.textContent = s.language.toUpperCase();
    document.getElementById('lbl-ctrl-steer')!.textContent = s.ctrlSteer;
    document.getElementById('lbl-ctrl-jump')!.textContent = s.ctrlJump;
    document.getElementById('lbl-ctrl-pause')!.textContent = s.ctrlPause;
    document.getElementById('lbl-privacy')!.textContent = s.privacy;
    document.getElementById('lbl-privacy-title')!.textContent = s.privacyTitle;
    document.getElementById('lbl-privacy-body')!.textContent = s.privacyBody;
    // Guide modal
    document.getElementById('lbl-guide-title')!.textContent = s.guideTitle;
    document.getElementById('lbl-g-s1-title')!.textContent = s.guideSec1Title;
    document.getElementById('lbl-g-s1-danger')!.textContent = s.guideSec1Danger;
    document.getElementById('lbl-g-s1-safe')!.textContent = s.guideSec1Safe;
    document.getElementById('lbl-g-s1-portal')!.textContent = s.guideSec1Portal;
    document.getElementById('lbl-g-s2-title')!.textContent = s.guideSec2Title;
    document.getElementById('lbl-g-s2-body')!.textContent = s.guideSec2Body;
    document.getElementById('lbl-g-s3-title')!.textContent = s.guideSec3Title;
    document.getElementById('lbl-g-s3-body')!.textContent = s.guideSec3Body;
    document.getElementById('lbl-g-s4-title')!.textContent = s.guideSec4Title;
    document.getElementById('lbl-g-s4-body')!.textContent = s.guideSec4Body;
    this.syncSettingsUI();
    this.renderUpgrades();
  }

  private renderUpgrades(popId?: string): void {
    const strip = document.getElementById('title-upgrade-strip');
    if (!strip) return;
    const s = I18N[this.save.settings.language];
    const labels = { speed: s.upgSpeed, gold: s.upgGold, power: s.upgPower };
    strip.innerHTML = '';

    for (const id of UPGRADE_IDS) {
      const level = this.save.upgrades[id] || 0;
      const cost = getUpgradeCost(id, level);
      const canAfford = this.save.totalGems >= cost;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `upgrade-card${canAfford ? ' affordable' : ''}${popId === id ? ' pop' : ''}`;
      btn.disabled = !canAfford;
      btn.innerHTML = `
        <span class="upg-top"><span>${UPGRADE_ICONS[id]}</span><span>Lv.${level + 1}</span></span>
        <span class="upg-name">${labels[id]}</span>
        <span class="upg-cost">${cost} ◆</span>
      `;
      btn.addEventListener('click', () => {
        if (this.save.totalGems < cost) return;
        this.save.totalGems -= cost;
        this.save.upgrades[id] = level + 1;
        persistSave(this.save);
        this.engine.updateSave(this.save);
        this.engine.sound.playUnlock();
        this.engine.haptics.success();
        this.refreshMeta();
        this.renderUpgrades(id);
      });
      strip.appendChild(btn);
    }
  }

  public refreshMeta(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    const rankInfo = getPilotRankInfo(this.save.completedMissionCount, lang);
    document.getElementById('title-gems-val')!.textContent = this.save.totalGems.toString();
    document.getElementById('hangar-gems-val')!.textContent = this.save.totalGems.toString();
    document.getElementById('title-rank-val')!.textContent = `Lv.${rankInfo.rank}`;
    document.getElementById('title-best-line')!.textContent = `${s.bestLabel}: ${this.save.bestScore.toLocaleString(lang)}`;

    const canAffordShip = SHIPS.some(
      (sh) => !this.save.unlockedShips.includes(sh.id) && this.save.totalGems >= sh.cost,
    );
    const canAffordTrail = TRAILS.some(
      (tr) => !this.save.unlockedTrails.includes(tr.id) && this.save.totalGems >= tr.cost,
    );
    const canAffordNew = canAffordShip || canAffordTrail;
    document.getElementById('dot-hangar')!.classList.toggle('hidden', !canAffordNew);
    document.getElementById('dot-go-hangar')!.classList.toggle('hidden', !canAffordNew);
    document.getElementById('dot-missions')!.classList.toggle('hidden', false);
    this.renderUpgrades();
  }

  public onStateChange(state: GameState): void {
    this.screenTitle.classList.toggle('hidden', state !== 'TITLE');
    this.screenHud.classList.toggle('hidden', state !== 'PLAYING' && state !== 'PAUSED');
    this.screenHangar.classList.toggle('hidden', state !== 'HANGAR');
    this.screenPause.classList.toggle('hidden', state !== 'PAUSED');
    this.screenGameOver.classList.toggle('hidden', state !== 'GAMEOVER');

    if (state === 'PAUSED') {
      const st = this.engine.getCurrentStats();
      document.getElementById('pause-score-val')!.textContent = Math.floor(st.score).toLocaleString();
      document.getElementById('pause-dist-val')!.textContent = `${Math.floor(st.distance)}m`;
    }

    if (state === 'PLAYING') {
      this.hudTutorial.classList.toggle('hidden', this.save.tutorialSeen);
    }

    if (state === 'TITLE') {
      this.refreshMeta();
    }
  }

  public onFirstMove(): void {
    if (this.save.tutorialSeen) return;
    window.clearTimeout(this.tutorialHideTimer);
    this.tutorialHideTimer = window.setTimeout(() => {
      this.hudTutorial.classList.add('hidden');
      this.save.tutorialSeen = true;
      persistSave(this.save);
    }, 900);
  }

  public onColorChange(colorCss: string, isRainbow: boolean): void {
    this.hudColorDot.classList.toggle('rainbow', isRainbow);
    if (!isRainbow) {
      this.hudColorDot.style.background = colorCss;
      this.hudColorDot.style.boxShadow = `0 0 12px ${colorCss}`;
    } else {
      this.hudColorDot.style.background = '';
    }
  }

  public onHudUpdate(snap: HudSnapshot): void {
    const s = I18N[this.save.settings.language];
    this.hudScore.textContent = snap.score.toLocaleString();
    this.hudGems.textContent = snap.gems.toString();

    if (snap.combo > 1) {
      this.hudCombo.classList.remove('hidden');
      this.hudCombo.textContent = `x${snap.combo}`;
    } else {
      this.hudCombo.classList.add('hidden');
    }

    const pct = Math.max(0, Math.min(100, snap.surge * 100));
    this.hudSurgeFill.style.width = `${pct}%`;
    this.hudSurgeFill.classList.toggle('active', snap.surgeActive);
    this.surgeVignette.classList.toggle('active', snap.surgeActive);

    const chips: string[] = [];
    if (snap.powerUps.shield) chips.push(`<span class="pw-chip pw-shield">${s.pwShield}</span>`);
    if (snap.powerUps.magnet > 0)
      chips.push(`<span class="pw-chip pw-magnet">${s.pwMagnet} ${snap.powerUps.magnet.toFixed(0)}s</span>`);
    if (snap.powerUps.double > 0)
      chips.push(`<span class="pw-chip pw-double">${s.pwDouble} ${snap.powerUps.double.toFixed(0)}s</span>`);
    if (snap.powerUps.blaster > 0)
      chips.push(`<span class="pw-chip pw-blaster">${s.pwBlaster} ${snap.powerUps.blaster.toFixed(0)}s</span>`);
    this.hudPowerups.innerHTML = chips.join('');
  }

  public onGameOver(stats: RunStats): void {
    const s = I18N[this.save.settings.language];
    document.getElementById('go-new-best')!.classList.toggle('hidden', !stats.isNewBest);
    document.getElementById('go-score-val')!.textContent = Math.floor(stats.score).toLocaleString();
    document.getElementById('go-best-val')!.textContent = `${s.bestLabel}: ${this.save.bestScore.toLocaleString()}`;
    document.getElementById('go-dist-val')!.textContent = `${Math.floor(stats.distance)}m`;
    document.querySelector('.go-gem-val')!.textContent = `+${stats.gems} ◆`;
    document.getElementById('go-combo-val')!.textContent = `x${stats.maxCombo}`;
    const reviveBtn = document.getElementById('btn-revive') as HTMLButtonElement;
    const reviveCost = this.engine.getReviveCost();
    document.getElementById('lbl-revive')!.textContent = `⚡ ${s.resume} • ${reviveCost} ◆`;
    reviveBtn.disabled = !this.engine.canRevive();
    this.refreshMeta();
  }

  public onZoneChange(zone: ZoneTheme, showSpeedUp: boolean): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    this.zoneEyebrow.textContent = `${s.zoneEyebrow} ${zone.index + 1}`;
    this.zoneName.textContent = zone.name[lang];
    this.zoneSub.textContent = s.zoneSpeedUp;
    this.zoneSub.classList.toggle('hidden', !showSpeedUp);
    this.zoneBanner.classList.remove('hidden');
    this.zoneBanner.classList.remove('show');
    void this.zoneBanner.offsetWidth;
    this.zoneBanner.classList.add('show');

    window.clearTimeout(this.zoneBannerTimer);
    this.zoneBannerTimer = window.setTimeout(() => {
      this.zoneBanner.classList.add('hidden');
      this.zoneBanner.classList.remove('show');
    }, 2400);
  }

  public onPopup(ev: FloatingPopupEvent): void {
    // Keep at most 1 clean centered popup at a time so text never stacks or confuses
    this.popupLayer.innerHTML = '';
    const el = document.createElement('div');
    el.className = `float-popup pop-${ev.kind}`;
    el.textContent = ev.text;
    el.style.left = `${ev.x}px`;
    el.style.top = `${ev.y}px`;
    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1400);
  }

  public showToast(toast: MissionToastEvent): void {
    const s = I18N[this.save.settings.language];
    this.toastTitle.textContent = toast.title;
    this.toastSub.textContent =
      toast.reward > 0 ? `${toast.label ?? s.missionDone} +${toast.reward} ◆` : '';
    this.toastBanner.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastBanner.classList.add('hidden');
    }, 3000);
  }

  public onSpeedFX(intensity: number): void {
    this.speedLines.style.opacity = intensity > 0 ? String(intensity * 0.65) : '0';
  }

  public onDangerFX(intensity: number): void {
    this.dangerVignette.style.opacity = intensity > 0.01 ? String(Math.min(1, intensity)) : '0';
  }

  public onFlash(color: string): void {
    this.flashOverlay.style.background = color;
    this.flashOverlay.style.opacity = '1';
    window.setTimeout(() => {
      this.flashOverlay.style.opacity = '0';
    }, 120);
  }

  private openHangar(): void {
    this.hangarTab = 'ships';
    this.hangarFocusShip = this.save.selectedShip;
    this.hangarFocusTrail = this.save.selectedTrail;
    this.engine.openHangar(this.hangarFocusShip);
    this.renderHangar();
  }

  private renderHangar(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    document.getElementById('hangar-gems-val')!.textContent = this.save.totalGems.toString();
    document.getElementById('tab-hangar-ships')!.classList.toggle('active', this.hangarTab === 'ships');
    document.getElementById('tab-hangar-trails')!.classList.toggle('active', this.hangarTab === 'trails');

    const status = document.getElementById('hangar-ship-status')!;
    const perkBadge = document.getElementById('hangar-ship-perk')!;
    const actionBtn = document.getElementById('btn-hangar-action') as HTMLButtonElement;
    const actionLbl = document.getElementById('lbl-hangar-action')!;
    const strip = document.getElementById('hangar-strip')!;
    strip.innerHTML = '';

    if (this.hangarTab === 'ships') {
      const def = getShipDef(this.hangarFocusShip);
      const unlocked = this.save.unlockedShips.includes(def.id);
      const equipped = this.save.selectedShip === def.id;

      document.getElementById('hangar-ship-name')!.textContent = def.name[lang];
      document.getElementById('hangar-ship-tag')!.textContent = def.tagline[lang];
      perkBadge.textContent = `✦ ${s.perkLabel}: ${def.perkDesc[lang]}`;
      perkBadge.classList.remove('hidden');

      status.textContent = equipped ? s.selected : unlocked ? '✓' : `${def.cost} ◆`;
      status.classList.toggle('equipped', equipped);

      if (equipped) {
        actionLbl.textContent = s.selected;
        actionBtn.disabled = true;
      } else if (unlocked) {
        actionLbl.textContent = s.select;
        actionBtn.disabled = false;
      } else {
        actionLbl.textContent = `${s.unlockFor} • ${def.cost} ◆`;
        actionBtn.disabled = this.save.totalGems < def.cost;
      }

      for (const sh of SHIPS) {
        const isUnl = this.save.unlockedShips.includes(sh.id);
        const isSel = sh.id === this.hangarFocusShip;
        const isEq = sh.id === this.save.selectedShip;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `ship-chip${isSel ? ' focused' : ''}${isEq ? ' equipped' : ''}`;
        card.innerHTML = `
          <span class="ship-swatch" style="background: linear-gradient(135deg, ${sh.primaryHex}, ${sh.accentHex})"></span>
          <span class="ship-chip-name">${sh.name[lang]}</span>
          <span class="ship-chip-cost">${isUnl ? (isEq ? '★' : '✓') : `${sh.cost} ◆`}</span>
        `;
        card.addEventListener('click', () => {
          this.click();
          this.hangarFocusShip = sh.id;
          this.engine.setShip(sh.id);
          this.renderHangar();
        });
        strip.appendChild(card);
      }
      return;
    }

    // TRAILS tab
    const tr = getTrailDef(this.hangarFocusTrail);
    const unlocked = this.save.unlockedTrails.includes(tr.id);
    const equipped = this.save.selectedTrail === tr.id;

    document.getElementById('hangar-ship-name')!.textContent = tr.name[lang];
    document.getElementById('hangar-ship-tag')!.textContent = s.trailPreviewTag;
    perkBadge.classList.add('hidden');

    status.textContent = equipped ? s.selected : unlocked ? '✓' : `${tr.cost} ◆`;
    status.classList.toggle('equipped', equipped);

    if (equipped) {
      actionLbl.textContent = s.selected;
      actionBtn.disabled = true;
    } else if (unlocked) {
      actionLbl.textContent = s.select;
      actionBtn.disabled = false;
    } else {
      actionLbl.textContent = `${s.unlockFor} • ${tr.cost} ◆`;
      actionBtn.disabled = this.save.totalGems < tr.cost;
    }

    for (const item of TRAILS) {
      const isUnl = this.save.unlockedTrails.includes(item.id);
      const isSel = item.id === this.hangarFocusTrail;
      const isEq = item.id === this.save.selectedTrail;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ship-chip${isSel ? ' focused' : ''}${isEq ? ' equipped' : ''}`;
      card.innerHTML = `
        <span class="ship-swatch" style="background: ${item.swatchCss}"></span>
        <span class="ship-chip-name">${item.name[lang]}</span>
        <span class="ship-chip-cost">${isUnl ? (isEq ? '★' : '✓') : `${item.cost} ◆`}</span>
      `;
      card.addEventListener('click', () => {
        this.click();
        this.hangarFocusTrail = item.id;
        // Temporarily preview trail in engine
        const prev = this.save.selectedTrail;
        this.save.selectedTrail = item.id;
        this.engine.updateSave(this.save);
        this.save.selectedTrail = isUnl ? item.id : prev;
        this.renderHangar();
      });
      strip.appendChild(card);
    }
  }

  private onHangarAction(): void {
    if (this.hangarTab === 'ships') {
      const def = getShipDef(this.hangarFocusShip);
      const unlocked = this.save.unlockedShips.includes(def.id);
      if (unlocked) {
        this.click();
        this.save.selectedShip = def.id;
        persistSave(this.save);
        this.engine.setShip(def.id);
        this.renderHangar();
        this.refreshMeta();
        return;
      }
      if (this.save.totalGems >= def.cost) {
        this.save.totalGems -= def.cost;
        this.save.unlockedShips.push(def.id);
        this.save.selectedShip = def.id;
        persistSave(this.save);
        this.engine.sound.playUnlock();
        this.engine.haptics.success();
        this.engine.setShip(def.id);
        this.renderHangar();
        this.refreshMeta();
      }
      return;
    }

    const tr = getTrailDef(this.hangarFocusTrail);
    const unlocked = this.save.unlockedTrails.includes(tr.id);
    if (unlocked) {
      this.click();
      this.save.selectedTrail = tr.id;
      persistSave(this.save);
      this.engine.updateSave(this.save);
      this.renderHangar();
      this.refreshMeta();
      return;
    }
    if (this.save.totalGems >= tr.cost) {
      this.save.totalGems -= tr.cost;
      this.save.unlockedTrails.push(tr.id);
      this.save.selectedTrail = tr.id;
      persistSave(this.save);
      this.engine.updateSave(this.save);
      this.engine.sound.playUnlock();
      this.engine.haptics.success();
      this.renderHangar();
      this.refreshMeta();
    }
  }

  private renderMissions(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];

    const rankInfo = getPilotRankInfo(this.save.completedMissionCount, lang);
    document.getElementById('rank-badge-num')!.textContent = `Lv.${rankInfo.rank}`;
    document.getElementById('rank-title-text')!.textContent = rankInfo.title;
    (document.getElementById('rank-fill') as HTMLElement).style.width = `${rankInfo.pct}%`;
    document.getElementById('rank-progress-text')!.textContent =
      `${rankInfo.progressInTier} / ${rankInfo.tierTarget}`;

    const list = document.getElementById('missions-list')!;
    list.innerHTML = '';

    this.save.missions.forEach((ms, idx) => {
      const def = getMissionDef(ms.id);
      if (!def) return;
      const pct = Math.min(100, Math.round((ms.progress / def.target) * 100));
      const item = document.createElement('div');
      item.className = `mission-card${ms.completed ? ' done' : ''}`;
      item.innerHTML = `
        <div class="mission-top">
          <strong class="mission-title">${getMissionTitle(def, lang)}</strong>
          <div class="mission-right-group">
            <span class="mission-reward">${ms.completed ? s.missionClaimed : `+${def.reward} ◆`}</span>
            ${
              ms.completed
                ? ''
                : `<button class="btn-swap-mission" type="button" title="${s.swapMission}" aria-label="${s.swapMission}">↻</button>`
            }
          </div>
        </div>
        <div class="mission-bar"><div class="mission-fill" style="width:${pct}%"></div></div>
        <span class="mission-progress">${ms.progress} / ${def.target}</span>
      `;
      const swapBtn = item.querySelector('.btn-swap-mission');
      swapBtn?.addEventListener('click', () => {
        this.click();
        this.save.missions = swapMissionAt(this.save.missions, idx);
        persistSave(this.save);
        this.renderMissions();
      });
      list.appendChild(item);
    });
  }
}
