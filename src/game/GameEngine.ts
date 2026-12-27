import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  FloatingPopupEvent,
  GameState,
  GraphicsQuality,
  HudSnapshot,
  MissionToastEvent,
  RgbMode,
  RunStats,
  SaveData,
  ShipId,
  SpeedMode,
  ZoneTheme,
} from '../types';
import { BALL_COLORS, BallColorIndex } from '../data/ballColors';
import { I18N } from '../data/i18n';
import { getShipDef, getTrailDef } from '../data/ships';
import { getUpgradeEffects } from '../data/upgrades';
import { ZONES } from '../data/zones';
import {
  RANK_REWARD_GEMS,
  getMetricValue,
  getMissionDef,
  getMissionTitle,
  getPilotRankInfo,
  refillCompletedMissions,
} from '../data/missions';
import { SoundEngine } from '../systems/audio';
import { HapticsEngine } from '../systems/haptics';
import { InputController } from '../systems/input';
import { persistSave } from '../systems/storage';
import { SkyBackdrop } from '../three/skybox';
import { SceneryManager } from '../three/scenery';
import { createCyberEnvMap } from '../three/envMap';
import { BALL_RADIUS, applyBallColor, buildShipRig, ShipRig } from '../three/shipMesh';
import { ParticleSystem } from '../three/particles';
import { TrackManager } from '../three/trackManager';
import { RoadCurve } from '../three/roadCurve';
import { RGB_MODES } from '../three/rgbSpectrum';
import { createGlowTexture } from '../three/textures';

export interface EngineCallbacks {
  onStateChange: (state: GameState) => void;
  onHudUpdate: (snap: HudSnapshot) => void;
  onZoneChange: (zone: ZoneTheme, showSpeedUp: boolean) => void;
  onPopup: (ev: FloatingPopupEvent) => void;
  onGameOver: (stats: RunStats) => void;
  onMissionToast: (toast: MissionToastEvent) => void;
  onSpeedFX: (intensity: number) => void;
  onDangerFX?: (intensity: number) => void;
  onFlash: (color: string) => void;
  onFirstMove: () => void;
  onColorChange?: (colorCss: string, isRainbow: boolean) => void;
}

const IS_IOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const IS_MOBILE =
  IS_IOS ||
  (typeof navigator !== 'undefined' && /Android|Mobi/i.test(navigator.userAgent));

const ROAD_LIMIT_X = 2.95;
const GRAVITY = 38;
const JUMP_VEL = 13.5;
const RAMP_VEL = 18.8;
const BASE_SPEED = 18.5;
const MAX_SPEED = 54;
const SPEED_RAMP_START_DIST = 55;
const SPEED_RAMP_HALF_DIST = 900;
const SURGE_DURATION = 6.5;

export class GameEngine {
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private useBloom = true;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly sky: SkyBackdrop;
  private readonly scenery: SceneryManager;
  private readonly track: TrackManager;
  private readonly curve = new RoadCurve();
  private readonly particles: ParticleSystem;
  private readonly ballLight: THREE.PointLight;
  private readonly hangarPedestal: THREE.Group;
  private readonly hangarSpinRing: THREE.Mesh;
  private sparkTimer = 0;

  private shipRig: ShipRig;
  private currentShipId: ShipId;
  private readonly input: InputController;
  public readonly sound = new SoundEngine();
  public readonly haptics = new HapticsEngine();

  private readonly cb: EngineCallbacks;
  private save: SaveData;

  private state: GameState = 'TITLE';
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private resizeObs: ResizeObserver;
  private containerW = 390;
  private containerH = 844;
  private baseFov = 68;

  // Rolling Ball Physics
  private playerColor: BallColorIndex = 0;
  private playerX = 0;
  private targetX = 0;
  private playerY = BALL_RADIUS;
  private velY = 0;
  private isGrounded = true;
  private keyAxis = 0;
  private bounceScale = 1.0;

  // Run state
  private speed = BASE_SPEED;
  private boostTimer = 0;
  private surgeMeter = 0;
  private surgeActive = false;
  private surgeTimer = 0;
  private shieldActive = false;
  private magnetTimer = 0;
  private doubleTimer = 0;
  private streak = 0;
  private streakTimer = 0;
  private combo = 1;
  private comboTimer = 0;
  private shakeAmp = 0;
  private gameOverTimer = 0;
  private invulnTimer = 0;
  private hudEmitTimer = 0;

  private stats: RunStats = this.emptyStats();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpRibbonPos = new THREE.Vector3();
  private readonly tmpRibbonCol = new THREE.Color();
  private readonly tmpHsl = { h: 0, s: 0, l: 0 };

  // Hangar preview
  private hangarYaw = 0.5;
  private hangarAutoTimer = 0;

  private camBank = 0;
  private nextSpeedMilestone = 350;
  private rampFlipTimer = 0;
  private goldCarry = 0;
  private dangerIntensity = 0;
  private surgeWarnBeepStage = 0;
  private gameOverModalPending = false;
  private reviveCount = 0;
  private bankedGems = 0;
  private bankedDistance = 0;
  private bankedPrisms = 0;

  private readonly camPos = new THREE.Vector3(0, 5.2, 9.8);
  private readonly camLook = new THREE.Vector3(0, 0.6, -18);

  constructor(stage: HTMLElement, canvas: HTMLCanvasElement, save: SaveData, cb: EngineCallbacks) {
    this.stage = stage;
    this.canvas = canvas;
    this.save = save;
    this.cb = cb;
    this.currentShipId = save.selectedShip;

    this.sound.setSettings(save.settings.sound, save.settings.music);
    this.haptics.setEnabled(save.settings.haptics);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = IS_MOBILE ? 1.16 : 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    try {
      this.scene.environment = createCyberEnvMap(this.renderer);
    } catch {
      // Graceful fallback if PMREM env-map generation fails on constrained GPUs
    }

    this.camera = new THREE.PerspectiveCamera(68, 9 / 19.5, 0.1, 320);
    this.camera.position.copy(this.camPos);

    if (!IS_MOBILE) {
      const rt = new THREE.WebGLRenderTarget(390, 844, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(390, 844), 0.35, 0.44, 0.82);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.applyQuality(save.settings.quality);

    this.scene.add(new THREE.HemisphereLight(0xd8ecff, 0x24164f, 1.15));
    const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.0);
    keyLight.position.set(8, 18, 14);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x5ce1ff, 0.85);
    rimLight.position.set(-12, 8, -10);
    this.scene.add(rimLight);

    this.ballLight = new THREE.PointLight(0x00e5ff, 3.0, 9.5, 1.6);
    this.ballLight.position.set(0, BALL_RADIUS + 0.35, 0.4);
    this.scene.add(this.ballLight);

    this.sky = new SkyBackdrop(ZONES[0]);
    this.scene.add(this.sky.group);

    this.scenery = new SceneryManager();
    this.scene.add(this.scenery.group);

    this.track = new TrackManager();
    this.scene.add(this.track.group);

    this.particles = new ParticleSystem();
    this.scene.add(this.particles.group);

    // Sleek holographic Hangar showroom pedestal (visible only in HANGAR state)
    this.hangarPedestal = new THREE.Group();
    this.hangarPedestal.position.set(0, 0.05, 0);
    const pedDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.14, 36),
      new THREE.MeshPhysicalMaterial({
        color: 0x10172b,
        metalness: 0.9,
        roughness: 0.18,
        clearcoat: 1.0,
      }),
    );
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.25, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38f3ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.08;

    this.hangarSpinRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xff2ec4,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.hangarSpinRing.rotation.x = Math.PI / 2;
    this.hangarSpinRing.position.y = 0.06;

    const spotPadGeo = new THREE.PlaneGeometry(3.4, 3.4);
    spotPadGeo.rotateX(-Math.PI / 2);
    const spotPad = new THREE.Mesh(
      spotPadGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38f3ff,
        map: createGlowTexture(),
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    spotPad.position.y = 0.09;

    this.hangarPedestal.add(pedDisc, innerRing, this.hangarSpinRing, spotPad);
    this.hangarPedestal.visible = false;
    this.scene.add(this.hangarPedestal);

    this.shipRig = buildShipRig(this.currentShipId);
    this.shipRig.root.position.set(0, BALL_RADIUS, 0);
    applyBallColor(this.shipRig, BALL_COLORS[0].color);
    this.scene.add(this.shipRig.root);

    this.input = new InputController(this.stage, {
      getState: () => this.state,
      onUnlockAudio: () => this.sound.unlock(),
      onSteerDelta: (dx) => {
        if (this.state !== 'PLAYING') return;
        this.targetX = THREE.MathUtils.clamp(this.targetX + dx, -ROAD_LIMIT_X, ROAD_LIMIT_X);
        this.cb.onFirstMove();
      },
      onKeySteer: (axis) => {
        this.keyAxis = axis;
      },
      onJump: () => this.tryJump(),
      onPauseToggle: () => {
        if (this.state === 'PLAYING') this.pause();
        else if (this.state === 'PAUSED') this.resume();
      },
      onHangarRotate: (dRad) => {
        this.hangarYaw += dRad;
        this.hangarAutoTimer = 1.6;
      },
    });

    this.resizeObs = new ResizeObserver(() => this.handleResize());
    this.resizeObs.observe(this.stage);
    this.handleResize();
    requestAnimationFrame(() => this.handleResize());

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObs.disconnect();
    this.input.destroy();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.onWindowBlur);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    this.composer?.dispose();
    this.renderer.dispose();
  }

  public updateSave(save: SaveData): void {
    this.save = save;
    this.sound.setSettings(save.settings.sound, save.settings.music);
    this.haptics.setEnabled(save.settings.haptics);
    this.applyQuality(save.settings.quality);
  }

  public applyQuality(q: GraphicsQuality): void {
    const dpr = window.devicePixelRatio || 1;
    const ratio = IS_MOBILE
      ? q === 'high'
        ? Math.min(dpr, 1.5)
        : Math.min(dpr, 1.15)
      : q === 'high'
        ? Math.min(dpr, 2)
        : Math.min(dpr, 1.25);
    this.renderer.setPixelRatio(ratio);
    this.composer?.setPixelRatio(ratio);
    this.useBloom = !IS_MOBILE && q === 'high' && this.composer !== null;
  }

  public cycleRgbMode(): RgbMode {
    const idx = RGB_MODES.indexOf(this.save.settings.rgbMode);
    const next = RGB_MODES[(idx + 1) % RGB_MODES.length];
    this.save.settings.rgbMode = next;
    persistSave(this.save);
    return next;
  }

  public setShip(shipId: ShipId): void {
    if (this.currentShipId === shipId) return;
    this.currentShipId = shipId;
    this.scene.remove(this.shipRig.root);
    this.shipRig = buildShipRig(shipId);
    this.shipRig.root.position.set(this.playerX, this.playerY, 0);
    if (this.state === 'HANGAR') {
      const accent = new THREE.Color(getShipDef(shipId).accentHex);
      applyBallColor(this.shipRig, accent);
      this.ballLight.color.copy(accent);
    } else {
      applyBallColor(this.shipRig, BALL_COLORS[this.playerColor].color);
    }
    this.scene.add(this.shipRig.root);
  }

  private perk(): string {
    return getShipDef(this.save.selectedShip).perk;
  }

  private upgradeEffects() {
    return getUpgradeEffects(this.save.upgrades);
  }

  private scoreMult(): number {
    const p = this.perk();
    return p === 'score_mult' ? 1.5 : p === 'start_shield' ? 1.5 : 1.0;
  }

  private ballGoldMult(): number {
    const p = this.perk();
    if (p === 'start_shield') return 1.5;
    if (p === 'score_mult') return 1.3;
    if (p === 'slam_radius' || p === 'powerup_dur') return 1.25;
    return 1.0;
  }

  private getActiveBallHue(): number {
    if (this.surgeActive) return (this.elapsed * 0.9) % 1;
    BALL_COLORS[this.playerColor].color.getHSL(this.tmpHsl);
    return this.tmpHsl.h;
  }

  private setPlayerColor(next: BallColorIndex, withBurst = false): void {
    this.playerColor = next;
    const col = BALL_COLORS[next].color;
    applyBallColor(this.shipRig, col);
    this.ballLight.color.copy(col);
    this.cb.onColorChange?.(BALL_COLORS[next].css, this.surgeActive);
    if (withBurst) {
      this.bounceScale = 1.28;
      this.particles.burst(this.playerX, this.playerY, 0, BALL_COLORS[next].hex, 16, 8, 0.72);
      this.particles.burstRing(this.playerX, this.playerY, 0, BALL_COLORS[next].hex, 3.6, true);
      const r = Math.round(col.r * 255);
      const g = Math.round(col.g * 255);
      const b = Math.round(col.b * 255);
      this.cb.onFlash(`rgba(${r}, ${g}, ${b}, 0.22)`);
      this.camera.fov = Math.min(82, this.camera.fov + 2.2);
      this.camera.updateProjectionMatrix();
      this.sound.playRingPass();
      this.haptics.light();
    }
  }

  public startGame(): void {
    this.sound.unlock();
    this.setShip(this.save.selectedShip);
    this.particles.clear();
    this.curve.reset(false);
    this.track.reset(false);
    this.stats = this.emptyStats();

    const perk = this.perk();
    this.playerX = 0;
    this.targetX = 0;
    this.playerY = BALL_RADIUS;
    this.velY = 0;
    this.isGrounded = true;
    this.bounceScale = 1.0;

    const upg = this.upgradeEffects();
    const speedPerk = perk === 'start_surge' ? 1.1 : 1.0;
    this.speed = (BASE_SPEED + upg.startSpeedBonus) * speedPerk;
    this.goldCarry = 0;
    this.boostTimer = 0;
    this.surgeMeter = perk === 'start_surge' ? 0.4 : 0;
    this.surgeActive = false;
    this.surgeTimer = 0;
    this.shieldActive = perk === 'start_shield';
    this.magnetTimer = 0;
    this.doubleTimer = 0;
    this.streak = 0;
    this.streakTimer = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shakeAmp = 0;
    this.invulnTimer = 0;
    this.camBank = 0;
    this.nextSpeedMilestone = 350;
    this.rampFlipTimer = 0;
    this.dangerIntensity = 0;
    this.surgeWarnBeepStage = 0;
    this.gameOverModalPending = false;
    this.reviveCount = 0;
    this.bankedGems = 0;
    this.bankedDistance = 0;
    this.bankedPrisms = 0;
    this.cb.onDangerFX?.(0);
    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);

    this.setPlayerColor(0, false);
    this.hangarPedestal.visible = false;
    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);
    this.camBank = 0;
    this.rampFlipTimer = 0;
    this.shipRig.root.visible = true;
    this.shipRig.root.scale.set(1, 1, 1);
    this.shipRig.root.position.set(0, BALL_RADIUS, 0);
    this.shipRig.auraGroup.visible = true;
    this.shipRig.shieldMesh.visible = this.shieldActive;
    this.shipRig.surgeMesh.visible = false;

    this.particles.setRibbonVisible(true);
    this.tmpRibbonPos.set(0, 0.14, 0.55);
    this.particles.resetRibbon(this.tmpRibbonPos);

    this.state = 'PLAYING';
    this.cb.onStateChange(this.state);
    this.cb.onSpeedFX(0);
    this.emitHud();
  }

  public pause(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.cb.onStateChange(this.state);
  }

  public resume(): void {
    if (this.state !== 'PAUSED') return;
    this.lastTs = performance.now();
    this.state = 'PLAYING';
    this.cb.onStateChange(this.state);
  }

  public goTitle(): void {
    this.setShip(this.save.selectedShip);
    this.particles.clear();
    this.curve.reset(true);
    this.track.reset(true);
    this.playerX = 0;
    this.targetX = 0;
    this.playerY = BALL_RADIUS;
    this.setPlayerColor(0, false);
    this.hangarPedestal.visible = false;
    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);
    this.camBank = 0;
    this.rampFlipTimer = 0;
    this.shipRig.root.visible = true;
    this.shipRig.root.scale.set(1, 1, 1);
    this.shipRig.root.position.set(0, BALL_RADIUS, 0);
    this.shipRig.auraGroup.visible = true;
    this.shipRig.shieldMesh.visible = false;
    this.shipRig.surgeMesh.visible = false;
    this.particles.setRibbonVisible(true);
    this.cb.onSpeedFX(0);
    this.dangerIntensity = 0;
    this.surgeWarnBeepStage = 0;
    this.gameOverModalPending = false;
    this.reviveCount = 0;
    this.bankedGems = 0;
    this.bankedDistance = 0;
    this.bankedPrisms = 0;
    this.cb.onDangerFX?.(0);
    this.state = 'TITLE';
    this.cb.onStateChange(this.state);
  }

  public openHangar(previewShipId: ShipId): void {
    this.setShip(previewShipId);
    this.hangarYaw = 0.5;
    this.hangarAutoTimer = 0;
    this.playerX = 0;
    this.playerY = BALL_RADIUS + 0.42;
    this.hangarPedestal.visible = true;
    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);
    this.camBank = 0;
    this.rampFlipTimer = 0;
    this.shipRig.root.visible = true;
    this.shipRig.root.scale.set(1.06, 1.06, 1.06);
    this.shipRig.root.position.set(0, BALL_RADIUS + 0.42, 0);
    this.shipRig.auraGroup.visible = false;
    this.shipRig.shieldMesh.visible = false;
    this.shipRig.surgeMesh.visible = false;
    const accent = new THREE.Color(getShipDef(previewShipId).accentHex);
    applyBallColor(this.shipRig, accent);
    this.ballLight.color.copy(accent);
    this.particles.setRibbonVisible(false);
    this.cb.onSpeedFX(0);
    this.dangerIntensity = 0;
    this.surgeWarnBeepStage = 0;
    this.gameOverModalPending = false;
    this.reviveCount = 0;
    this.bankedGems = 0;
    this.bankedDistance = 0;
    this.bankedPrisms = 0;
    this.cb.onDangerFX?.(0);
    this.state = 'HANGAR';
    this.cb.onStateChange(this.state);
  }

  public getCurrentStats(): RunStats {
    return { ...this.stats };
  }

  private emptyStats(): RunStats {
    return {
      score: 0,
      distance: 0,
      gems: 0,
      maxCombo: 1,
      nearMisses: 0,
      surges: 0,
      smashes: 0,
      slams: 0,
      powerUps: 0,
      prisms: 0,
      rings: 0,
      blasterKills: 0,
      zoneIndex: 0,
      isNewBest: false,
    };
  }

  private tryJump(vel = JUMP_VEL): void {
    if (this.state !== 'PLAYING' || !this.isGrounded) return;
    const jumpBoost = vel === JUMP_VEL && this.perk() === 'prism_bonus' ? 1.18 : 1.0;
    this.velY = vel * jumpBoost;
    this.isGrounded = false;
    this.bounceScale = 1.22;
    this.sound.playJump();
    this.haptics.light();
    this.cb.onFirstMove();
  }

  private addSurge(amount: number): void {
    if (this.surgeActive) return;
    const mult = this.perk() === 'surge_charge' ? 1.45 : 1.0;
    this.surgeMeter = Math.min(1, this.surgeMeter + amount * mult);
    if (this.surgeMeter >= 1) this.activateSurge();
  }

  private activateSurge(): void {
    this.surgeActive = true;
    this.surgeTimer = SURGE_DURATION;
    this.surgeWarnBeepStage = 0;
    this.stats.surges += 1;
    this.shipRig.surgeMesh.visible = true;
    this.shakeAmp = Math.max(this.shakeAmp, 0.25);
    this.sound.playSurgeStart();
    this.haptics.success();
    this.cb.onColorChange?.(BALL_COLORS[this.playerColor].css, false);
    this.cb.onPopup({
      text: I18N[this.save.settings.language].popSurge,
      kind: 'surge',
      x: this.containerW / 2,
      y: this.containerH * 0.24,
    });
    this.checkMissionsLive();
  }

  private endSurge(): void {
    this.surgeActive = false;
    this.surgeMeter = 0;
    this.shipRig.surgeMesh.visible = false;
    applyBallColor(this.shipRig, BALL_COLORS[this.playerColor].color);
    this.cb.onColorChange?.(BALL_COLORS[this.playerColor].css, false);
    this.track.dissolveAhead(-20);
  }

  private triggerCrash(wrongColorHex: number): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'GAMEOVER';
    this.gameOverTimer = 0;
    this.gameOverModalPending = true;
    this.shakeAmp = 0.52;
    this.sound.playCrash();
    this.haptics.heavy();
    this.dangerIntensity = 1.0;
    this.cb.onDangerFX?.(1.0);
    this.cb.onFlash('rgba(255, 22, 66, 0.46)');
    this.cb.onSpeedFX(0);
    this.particles.setRibbonVisible(false);
    this.particles.burst(this.playerX, this.playerY, 0, BALL_COLORS[this.playerColor].hex, 24, 12, 1.0);
    this.particles.burst(this.playerX, this.playerY, 0, wrongColorHex, 14, 9, 0.85);
    this.shipRig.root.visible = false;

    this.checkMissionsLive();
    const dGems = this.stats.gems - this.bankedGems;
    const dDist = Math.floor(this.stats.distance) - this.bankedDistance;
    const dPrisms = this.stats.prisms - this.bankedPrisms;
    this.save.totalGems += Math.max(0, dGems);
    this.save.totalDistance += Math.max(0, dDist);
    this.save.totalPrisms += Math.max(0, dPrisms);
    this.bankedGems = this.stats.gems;
    this.bankedDistance = Math.floor(this.stats.distance);
    this.bankedPrisms = this.stats.prisms;
    if (this.stats.score > this.save.bestScore) {
      this.save.bestScore = Math.floor(this.stats.score);
      this.stats.isNewBest = true;
    }
    if (this.stats.distance > this.save.bestDistance) {
      this.save.bestDistance = Math.floor(this.stats.distance);
    }
    if (this.stats.maxCombo > this.save.bestCombo) {
      this.save.bestCombo = this.stats.maxCombo;
    }
    this.save.missions = refillCompletedMissions(this.save.missions);
    persistSave(this.save);
  }

  public getReviveCost(): number {
    return 30 * Math.pow(2, this.reviveCount);
  }

  public canRevive(): boolean {
    return this.state === 'GAMEOVER' && this.save.totalGems >= this.getReviveCost();
  }

  public reviveRun(): boolean {
    if (!this.canRevive()) return false;
    const cost = this.getReviveCost();
    this.save.totalGems -= cost;
    this.reviveCount += 1;
    persistSave(this.save);

    this.track.dissolveAhead(-44);
    this.playerX = 0;
    this.targetX = 0;
    this.playerY = BALL_RADIUS;
    this.velY = 0;
    this.isGrounded = true;
    this.bounceScale = 1.25;
    this.invulnTimer = 2.6;
    this.speed = Math.max(BASE_SPEED, this.speed * 0.85);
    this.dangerIntensity = 0;
    this.gameOverModalPending = false;
    this.cb.onDangerFX?.(0);
    this.cb.onFlash('rgba(30, 255, 163, 0.28)');

    this.shipRig.root.visible = true;
    this.shipRig.root.position.set(0, BALL_RADIUS, 0);
    this.particles.setRibbonVisible(true);
    this.tmpRibbonPos.set(0, 0.14, 0.5);
    this.particles.resetRibbon(this.tmpRibbonPos);
    this.particles.burstRing(0, BALL_RADIUS, 0, 0x1effa3, 4.4, true);

    this.sound.playUnlock();
    this.haptics.success();
    const isTr = this.save.settings.language === 'tr';
    this.cb.onPopup({
      text: isTr ? '⚡ DEVAM!' : '⚡ CONTINUE!',
      kind: 'turbo',
      x: this.containerW / 2,
      y: this.containerH * 0.24,
    });

    this.lastTs = performance.now();
    this.state = 'PLAYING';
    this.cb.onStateChange(this.state);
    this.emitHud();
    return true;
  }

  private checkMissionsLive(): void {
    const lang = this.save.settings.language;
    const s = I18N[lang];
    const totals = {
      gems: this.save.totalGems,
      distance: this.save.totalDistance,
      prisms: this.save.totalPrisms,
    };

    for (const ms of this.save.missions) {
      if (ms.completed) continue;
      const def = getMissionDef(ms.id);
      if (!def) continue;
      const val = getMetricValue(def, this.stats, totals);
      ms.progress = Math.min(def.target, Math.max(ms.progress, val));
      if (ms.progress >= def.target) {
        ms.completed = true;
        this.save.totalGems += def.reward;
        this.save.completedMissionCount += 1;
        this.sound.playUnlock();
        this.cb.onMissionToast({ title: getMissionTitle(def, lang), reward: def.reward });

        const rankInfo = getPilotRankInfo(this.save.completedMissionCount, lang);
        if (rankInfo.rank > this.save.lastRewardedRank) {
          this.save.lastRewardedRank = rankInfo.rank;
          this.save.totalGems += RANK_REWARD_GEMS;
          this.cb.onMissionToast({
            label: s.rankUpToast,
            title: `${s.rankLabel} ${rankInfo.rank}: ${rankInfo.title}`,
            reward: RANK_REWARD_GEMS,
          });
        }
        persistSave(this.save);
      }
    }
  }

  private handleResize(): void {
    const w = Math.max(240, this.stage.clientWidth || window.innerWidth);
    const h = Math.max(360, this.stage.clientHeight || window.innerHeight);
    this.containerW = w;
    this.containerH = h;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.baseFov = aspect < 0.6 ? 68 : aspect < 0.8 ? 62 : 56;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  private onVisibilityChange = (): void => {
    if (document.hidden && this.state === 'PLAYING') this.pause();
  };

  private onWindowBlur = (): void => {
    if (this.state === 'PLAYING') this.pause();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.state === 'PLAYING') this.pause();
  };

  private onContextRestored = (): void => {
    this.handleResize();
  };

  private emitHud(): void {
    const speedMode: SpeedMode = this.surgeActive ? 'surge' : this.boostTimer > 0 ? 'turbo' : 'cruise';
    this.cb.onHudUpdate({
      score: Math.floor(this.stats.score),
      distance: Math.floor(this.stats.distance),
      gems: this.stats.gems,
      combo: this.combo,
      comboTimer: this.comboTimer,
      surge: this.surgeActive ? this.surgeTimer / SURGE_DURATION : this.surgeMeter,
      surgeActive: this.surgeActive,
      surgeTimeLeft: this.surgeTimer,
      speed: this.speed,
      kmh: Math.round(this.speed * 10),
      speedMode,
      zoneIndex: 0,
      powerUps: {
        shield: this.shieldActive,
        magnet: this.magnetTimer,
        double: this.doubleTimer,
        blaster: 0,
      },
    });
  }

  private renderScene(): void {
    if (this.useBloom && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private animateBallDetails(dt: number, rollSpeed: number): void {
    this.shipRig.model.rotation.x -= (rollSpeed * dt) / BALL_RADIUS;
    for (const r of this.shipRig.spinRings) {
      r.mesh.rotation[r.axis] += r.speed * dt;
    }

    if (this.surgeActive) {
      this.tmpColor.setHSL((this.elapsed * 0.9) % 1, 1.0, 0.58);
      (this.shipRig.surgeMesh.material as THREE.MeshBasicMaterial).color.copy(this.tmpColor);
      this.shipRig.surgeMesh.visible = true;
      this.shipRig.surgeMesh.rotation.z += dt * 5.0;
    }

    this.shipRig.shieldMesh.visible = this.shieldActive || this.invulnTimer > 0;
    if (this.shipRig.shieldMesh.visible) {
      this.shipRig.shieldMesh.rotation.y += dt * (this.invulnTimer > 0 ? 4.2 : 1.6);
    }
    // Clear respawn blink while temporary invulnerability is active
    if (this.state === 'PLAYING' && this.invulnTimer > 0) {
      this.shipRig.model.visible = Math.floor(this.elapsed * 16) % 2 === 0;
    } else if (this.state !== 'GAMEOVER') {
      this.shipRig.model.visible = true;
    }

    // Smooth elastic squash-and-stretch decay
    this.bounceScale = THREE.MathUtils.lerp(this.bounceScale, 1.0, Math.min(1, dt * 14));
    const sy = 1.0 - (this.bounceScale - 1.0) * 0.45;
    if (this.state !== 'HANGAR') {
      this.shipRig.root.scale.set(this.bounceScale, sy, this.bounceScale);
    }
  }

  private updateTrailColor(): THREE.Color {
    const tr = getTrailDef(this.save.selectedTrail);
    if (this.surgeActive || tr.rainbow) {
      return this.tmpRibbonCol.setHSL((this.elapsed * 0.75) % 1, 1.0, 0.58);
    }
    if (tr.id === 'ship_default') {
      return this.tmpRibbonCol.copy(BALL_COLORS[this.playerColor].color);
    }
    return this.tmpRibbonCol.setHex(tr.colorHex);
  }

  private loop = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.state === 'PAUSED') {
      this.renderScene();
      return;
    }

    this.elapsed += dt;
    const pDt = this.state === 'GAMEOVER' && this.gameOverModalPending ? dt * 0.45 : dt;
    this.particles.update(pDt);
    this.sound.updateMusicPulse(dt, this.state === 'PLAYING', this.surgeActive);

    if (this.state === 'TITLE') this.updateTitle(dt);
    else if (this.state === 'HANGAR') this.updateHangar(dt);
    else if (this.state === 'PLAYING') this.updatePlaying(dt);
    else if (this.state === 'GAMEOVER') this.updateGameOver(dt);

    this.renderScene();
  };

  private updateTitle(dt: number): void {
    const cruiseSpeed = 12;
    const ballHue = this.getActiveBallHue();
    const rgbMode = this.save.settings.rgbMode;
    this.curve.update(dt, cruiseSpeed, false);
    this.track.setPlayerGlow(0, BALL_RADIUS, BALL_COLORS[this.playerColor].color);
    this.track.update(dt, cruiseSpeed, false, this.curve, rgbMode, ballHue, false);
    this.scenery.update(dt, cruiseSpeed, this.curve, rgbMode, ballHue, false);
    this.sky.update(dt, cruiseSpeed, false, rgbMode, ballHue);

    this.shipRig.root.position.set(0, BALL_RADIUS, 0);
    this.shipRig.auraGroup.visible = true;
    this.ballLight.position.set(0, BALL_RADIUS + 0.35, 0.4);
    this.ballLight.color.copy(BALL_COLORS[this.playerColor].color);
    this.animateBallDetails(dt, cruiseSpeed);
    const trailCol = this.updateTrailColor();
    this.tmpRibbonPos.set(0, 0.14, 0.55);
    this.particles.updateRibbon(this.tmpRibbonPos, cruiseSpeed * dt * 0.45, trailCol);

    this.sparkTimer -= dt;
    if (this.sparkTimer <= 0) {
      this.sparkTimer = 0.085;
      this.particles.emitSpark(0, 0.22, 0.2, trailCol.getHex());
    }

    const look = this.curve.sample(-18);
    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.baseFov, dt * 4);
    this.camera.updateProjectionMatrix();
    this.camera.position.lerp(this.camPos.set(0, 5.4, 10.3), dt * 3);
    this.camLook.set(look.x * 0.35, 0.15 + look.y * 0.35, -18);
    this.camera.lookAt(this.camLook);
  }

  private updateHangar(dt: number): void {
    const ballHue = this.getActiveBallHue();
    const rgbMode = this.save.settings.rgbMode;
    this.curve.update(dt, 4, false);
    this.track.setPlayerGlow(0, 4.0, BALL_COLORS[this.playerColor].color);
    this.track.update(dt, 4, false, this.curve, rgbMode, ballHue, false);
    this.scenery.update(dt, 4, this.curve, rgbMode, ballHue, false);
    this.sky.update(dt, 4, false, rgbMode, ballHue);

    if (this.hangarAutoTimer > 0) this.hangarAutoTimer -= dt;
    else this.hangarYaw += dt * 0.7;

    this.hangarSpinRing.rotation.z += dt * 1.1;
    this.shipRig.root.position.set(0, BALL_RADIUS + 0.42 + Math.sin(this.elapsed * 2.1) * 0.07, 0);
    this.shipRig.root.rotation.set(0.12, this.hangarYaw, 0);
    this.shipRig.root.scale.set(1.06, 1.06, 1.06);
    this.shipRig.auraGroup.visible = false;
    this.ballLight.position.set(0, BALL_RADIUS + 1.0, 1.2);
    this.animateBallDetails(dt, 3);

    this.sky.group.rotation.z = 0;
    this.scenery.group.rotation.z = 0;
    this.camera.up.set(0, 1, 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 46, dt * 4);
    this.camera.updateProjectionMatrix();
    this.camera.position.lerp(this.camPos.set(0, 2.55, 6.2), dt * 5);
    this.camLook.set(0, 0.72, 0);
    this.camera.lookAt(this.camLook);
  }

  private updateGameOver(dt: number): void {
    this.gameOverTimer += dt;
    const ballHue = this.getActiveBallHue();
    const rgbMode = this.save.settings.rgbMode;
    this.curve.update(dt, 2.5, false);
    this.track.setPlayerGlow(this.playerX, 5.0, BALL_COLORS[this.playerColor].color);
    this.track.update(dt, 2.5, false, this.curve, rgbMode, ballHue, false);
    this.scenery.update(dt, 2.5, this.curve, rgbMode, ballHue, false);
    this.sky.update(dt, 2.5, false, rgbMode, ballHue);

    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.4);
    const orbitAng = this.gameOverTimer * 0.35;
    this.camera.up.set(0, 1, 0);
    this.camera.position.lerp(
      this.camPos.set(Math.sin(orbitAng) * 5.2, 5.8, 10.5 + Math.cos(orbitAng) * 2.0),
      dt * 2.4,
    );
    this.camLook.set(this.playerX * 0.3, 0.8, -10);
    this.camera.lookAt(this.camLook);

    if (this.gameOverModalPending) {
      this.dangerIntensity = THREE.MathUtils.lerp(1.0, 0.78, Math.min(1, this.gameOverTimer / 0.48));
      this.cb.onDangerFX?.(this.dangerIntensity);
      if (this.gameOverTimer >= 0.48) {
        this.gameOverModalPending = false;
        this.cb.onStateChange('GAMEOVER');
        this.cb.onGameOver({ ...this.stats });
      }
    } else if (this.dangerIntensity > 0.005) {
      this.dangerIntensity = Math.max(0, this.dangerIntensity - dt * 2.2);
      this.cb.onDangerFX?.(this.dangerIntensity);
    }
  }

  private updatePlaying(dt: number): void {
    this.input.pollKeyboard();
    if (this.keyAxis !== 0) {
      this.targetX = THREE.MathUtils.clamp(
        this.targetX + this.keyAxis * 10.8 * dt,
        -ROAD_LIMIT_X,
        ROAD_LIMIT_X,
      );
      this.cb.onFirstMove();
    }

    const upg = this.upgradeEffects();
    const speedPerk = this.perk() === 'start_surge' ? 1.1 : 1.0;
    const startSpd = (BASE_SPEED + upg.startSpeedBonus) * speedPerk;
    const maxSpd = (MAX_SPEED + upg.maxSpeedBonus) * speedPerk;
    const rampDist = Math.max(0, this.stats.distance - SPEED_RAMP_START_DIST);
    const distProgress = rampDist / (rampDist + SPEED_RAMP_HALF_DIST);
    let desiredSpeed = startSpd + distProgress * (maxSpd - startSpd);
    const activeEvent = this.curve.getActiveEvent();
    if (activeEvent === 'tunnel') {
      desiredSpeed += 4.5;
    } else if (activeEvent === 'drop') {
      desiredSpeed += 5.0;
    } else if (activeEvent === 'corkscrew' || activeEvent === 'inverted') {
      desiredSpeed += 3.5;
    }
    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt);
      desiredSpeed += this.perk() === 'turbo_dur' ? 9.5 : 6.5;
    }
    let surgeEndDanger = 0;
    if (this.surgeActive) {
      this.surgeTimer -= dt;
      desiredSpeed += 8.0;
      if (this.surgeTimer <= 2.2 && this.surgeTimer > 0) {
        const endingProgress = THREE.MathUtils.clamp((2.2 - this.surgeTimer) / 2.2, 0, 1);
        const pulseFreq = this.surgeTimer <= 1.0 ? 18 : 10;
        surgeEndDanger =
          (0.38 + 0.42 * (0.5 + 0.5 * Math.sin(this.elapsed * pulseFreq))) *
          (0.5 + 0.5 * endingProgress);
        if (this.surgeTimer <= 2.0 && this.surgeWarnBeepStage === 0) {
          this.surgeWarnBeepStage = 1;
          this.sound.playDangerTick(false);
        } else if (this.surgeTimer <= 1.0 && this.surgeWarnBeepStage === 1) {
          this.surgeWarnBeepStage = 2;
          this.sound.playDangerTick(true);
          this.haptics.light();
        }
      }
      if (this.surgeTimer <= 0) this.endSurge();
    }
    this.speed = THREE.MathUtils.lerp(this.speed, desiredSpeed, dt * 4.0);

    const speedRatio = THREE.MathUtils.clamp((this.speed - BASE_SPEED) / 28, 0, 1);
    const speedFx = Math.max(
      speedRatio > 0.3 ? (speedRatio - 0.3) * 0.55 : 0,
      activeEvent === 'tunnel' || activeEvent === 'drop'
        ? 0.58
        : activeEvent === 'corkscrew' || activeEvent === 'inverted'
          ? 0.44
          : 0,
      this.surgeActive ? 0.65 : this.boostTimer > 0 ? 0.35 : 0,
    );
    this.cb.onSpeedFX(Math.min(0.85, speedFx));

    const dStep = this.speed * dt;
    this.stats.distance += dStep * 0.55;
    if (this.stats.distance >= this.nextSpeedMilestone) {
      const stepIdx = Math.floor(this.nextSpeedMilestone / 400);
      this.nextSpeedMilestone += 400 + stepIdx * 150;
      this.haptics.light();
      this.cb.onPopup({
        text: I18N[this.save.settings.language].popSpeedUp,
        kind: 'turbo',
        x: this.containerW / 2,
        y: this.containerH * 0.24,
      });
    }
    this.stats.score +=
      dStep *
      0.45 *
      (this.doubleTimer > 0 ? 2 : 1) *
      (1 + (this.combo - 1) * 0.14) *
      this.scoreMult() *
      (1 + (upg.goldMult - 1) * 0.45);

    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.streakTimer > 0) this.streakTimer = Math.max(0, this.streakTimer - dt);
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    // Smooth steering + physical ball roll (+ aerial 360 flip on ramps)
    const prevX = this.playerX;
    const steerLerp = this.perk() === 'combo_time' ? 23 : 18;
    this.playerX = THREE.MathUtils.lerp(this.playerX, this.targetX, Math.min(1, dt * steerLerp));
    const vx = (this.playerX - prevX) / dt;
    if (this.rampFlipTimer > 0) {
      this.rampFlipTimer = Math.max(0, this.rampFlipTimer - dt);
      this.shipRig.model.rotation.x -= dt * Math.PI * 3.1;
    }
    this.shipRig.model.rotation.z = THREE.MathUtils.lerp(
      this.shipRig.model.rotation.z,
      THREE.MathUtils.clamp(-vx * 0.06, -0.5, 0.5),
      dt * 12,
    );

    // Vertical jump / ramp physics
    if (!this.isGrounded) {
      this.velY -= GRAVITY * dt;
      this.playerY += this.velY * dt;
      if (this.playerY <= BALL_RADIUS) {
        this.playerY = BALL_RADIUS;
        this.velY = 0;
        this.isGrounded = true;
        this.bounceScale = 1.24;
      }
    }

    this.shipRig.root.position.set(this.playerX, this.playerY, 0);
    this.shipRig.auraGroup.visible = this.isGrounded;
    this.ballLight.position.set(this.playerX, this.playerY + 0.35, 0.4);
    this.animateBallDetails(dt, this.speed);

    // Silky feathered plasma ribbon trail hugging road behind the rolling ball
    const trailCol = this.updateTrailColor();
    this.tmpRibbonPos.set(this.playerX, Math.max(0.14, this.playerY - BALL_RADIUS + 0.14), 0.5);
    this.particles.updateRibbon(this.tmpRibbonPos, dStep * 0.45, trailCol);

    this.sparkTimer -= dt;
    if (this.sparkTimer <= 0) {
      this.sparkTimer = this.surgeActive || this.boostTimer > 0 ? 0.028 : 0.052;
      this.particles.emitSpark(this.playerX, Math.max(0.22, this.playerY - 0.35), 0.15, trailCol.getHex());
    }

    // Scroll winding RGB road, scenery & aurora sky + rollercoaster / bullet-train events
    const ballHue = this.getActiveBallHue();
    const rgbMode = this.save.settings.rgbMode;
    this.curve.update(dt, this.speed, true);
    const worldRoll = this.curve.getWorldRoll();
    this.sky.group.rotation.z = -worldRoll;
    this.scenery.group.rotation.z = -worldRoll;

    const evStart = this.curve.consumeEventStart();
    if (evStart && evStart !== 'none') {
      const isTr = this.save.settings.language === 'tr';
      const labels: Record<string, string> = {
        inverted: isTr ? '🔄 TERS DÖNÜŞ!' : '🔄 UPSIDE DOWN!',
        corkscrew: isTr ? '🌀 360° BURGU!' : '🌀 360° ROLL!',
        tunnel: isTr ? '🚄 HIZ TÜNELİ!' : '🚄 HYPER TUNNEL!',
        drop: isTr ? '🎢 MEGA DALIŞ!' : '🎢 MEGA DROP!',
      };
      this.sound.playRingPass();
      this.haptics.medium();
      this.cb.onPopup({
        text: labels[evStart] ?? '',
        kind: evStart === 'tunnel' ? 'turbo' : 'surge',
        x: this.containerW / 2,
        y: this.containerH * 0.24,
      });
    }

    if (this.curve.consumeCorkscrewComplete()) {
      this.stats.score += 150;
      this.sound.playRingPass();
      this.haptics.success();
      this.particles.burstRing(this.playerX, this.playerY, 0, BALL_COLORS[this.playerColor].hex, 4.2, true);
      this.cb.onPopup({
        text: I18N[this.save.settings.language].popCorkscrew,
        kind: 'surge',
        x: this.containerW / 2,
        y: this.containerH * 0.24,
      });
    }

    this.track.setPlayerGlow(
      this.playerX,
      this.playerY,
      this.surgeActive ? this.tmpColor : BALL_COLORS[this.playerColor].color,
    );
    this.track.update(dt, this.speed, true, this.curve, rgbMode, ballHue, this.surgeActive);
    this.scenery.update(dt, this.speed, this.curve, rgbMode, ballHue, this.surgeActive);
    this.sky.update(dt, this.speed, this.surgeActive, rgbMode, ballHue);

    // Collisions
    this.checkGates();
    this.checkRamps();
    this.checkBoostPads();
    this.checkPowerUps();
    this.checkOrbs(dt);

    // Wrong-color lane proximity red alert + Overdrive ending pulse
    let nearestWrongZ = 0;
    for (const o of this.track.orbs) {
      if (!o.active || o.colorIndex === this.playerColor) continue;
      const proxW = o.isWall ? o.halfW + 0.35 : 1.35;
      if (o.z - o.halfD < -0.9 && o.z + o.halfD > -20.0 && Math.abs(o.x - this.playerX) < proxW) {
        const frontZ = o.z + o.halfD;
        if (nearestWrongZ === 0 || frontZ > nearestWrongZ) nearestWrongZ = Math.min(-0.9, frontZ);
      }
    }
    const laneDanger =
      nearestWrongZ < 0 ? THREE.MathUtils.clamp(1 - (-nearestWrongZ - 2.0) / 16.5, 0, 0.85) : 0;
    const targetDanger = Math.max(surgeEndDanger, laneDanger);
    const lerpRate = targetDanger > this.dangerIntensity ? 12 : 5.5;
    this.dangerIntensity = THREE.MathUtils.lerp(
      this.dangerIntensity,
      targetDanger,
      Math.min(1, dt * lerpRate),
    );
    this.cb.onDangerFX?.(this.dangerIntensity);

    // Dynamic visceral chase camera with speed FOV & bold G-force banking
    const evNow = this.curve.getActiveEvent();
    const eventFovBonus =
      evNow === 'tunnel' || evNow === 'drop'
        ? 7.0
        : evNow === 'corkscrew' || evNow === 'inverted'
          ? 5.0
          : 0;
    const fovTarget =
      this.baseFov +
      speedRatio * 12.5 +
      eventFovBonus +
      (this.surgeActive ? 5.5 : this.boostTimer > 0 ? 3.5 : 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fovTarget, dt * 5);
    this.camera.updateProjectionMatrix();

    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 2.0);
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;

    const camBankTarget =
      THREE.MathUtils.clamp(-vx * 0.022, -0.18, 0.18) +
      this.curve.getHeadingBank() * 1.1 +
      THREE.MathUtils.clamp(-this.curve.getRollVelocity(this.speed) * 0.14, -0.42, 0.42);
    this.camBank = THREE.MathUtils.lerp(this.camBank, camBankTarget, Math.min(1, dt * 7.5));
    this.camera.up.set(-Math.sin(this.camBank), Math.cos(this.camBank), 0);

    const look = this.curve.sample(-18);
    const dropPitch = this.curve.getDropPitch();
    const camY = 5.2 + Math.max(0, this.playerY - BALL_RADIUS) * 0.52 + (evNow === 'drop' ? dropPitch * 0.85 : 0);
    this.camPos.set(this.playerX * 0.44 + sx, camY + sy, 9.8);
    this.camera.position.lerp(this.camPos, Math.min(1, dt * 10));
    this.camLook.set(
      this.playerX * 0.2 + look.x * 0.36,
      0.65 + Math.max(0, this.playerY - BALL_RADIUS) * 0.35 + look.y * 0.35 + dropPitch * 1.1,
      -18,
    );
    this.camera.lookAt(this.camLook);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private checkGates(): void {
    for (const g of this.track.gates) {
      if (g.triggered) continue;
      if (g.z >= -0.6 && g.z <= 1.2) {
        g.triggered = true;
        this.stats.rings += 1;
        this.setPlayerColor(g.colorIndex, true);
        this.checkMissionsLive();
      }
    }
  }

  private checkRamps(): void {
    for (const r of this.track.ramps) {
      if (r.triggered) continue;
      if (Math.abs(r.z) < r.halfD && Math.abs(r.x - this.playerX) < r.halfW + 0.35 && this.isGrounded) {
        r.triggered = true;
        this.boostTimer = Math.max(this.boostTimer, this.perk() === 'turbo_dur' ? 3.6 : 2.4);
        this.rampFlipTimer = 0.65;
        this.tryJump(RAMP_VEL);
      }
    }
  }

  private checkBoostPads(): void {
    for (const bp of this.track.boostPads) {
      if (bp.triggered) continue;
      if (
        Math.abs(bp.z) < bp.halfD &&
        Math.abs(bp.x - this.playerX) < bp.halfW + 0.35 &&
        this.playerY < 1.35
      ) {
        bp.triggered = true;
        const boostDur = this.perk() === 'turbo_dur' ? 3.6 : 2.4;
        this.boostTimer = Math.max(this.boostTimer, boostDur);
        this.speed = Math.min(MAX_SPEED + 12, this.speed + 9.0);
        this.camera.fov = Math.min(86, this.camera.fov + 4.0);
        this.camera.updateProjectionMatrix();
        this.shakeAmp = Math.max(this.shakeAmp, 0.16);
        this.bounceScale = 1.26;
        this.addSurge(0.08);
        this.sound.playRingPass();
        this.haptics.medium();
        this.particles.burstRing(this.playerX, 0.2, 0, 0x2eff8a, 3.8, true);
        this.particles.burst(this.playerX, this.playerY, 0, 0x2eff8a, 14, 9, 0.65);
        this.cb.onFlash('rgba(46, 255, 138, 0.24)');
        this.cb.onPopup({
          text: `${I18N[this.save.settings.language].speedTurbo}!`,
          kind: 'turbo',
          x: this.containerW / 2,
          y: this.containerH * 0.24,
        });
      }
    }
  }

  private checkPowerUps(): void {
    const lang = I18N[this.save.settings.language];
    const durBonus =
      (this.perk() === 'powerup_dur' ? 4.0 : 0) + this.upgradeEffects().powerupBonusSec;
    for (const pw of this.track.powerUps) {
      if (!pw.active) continue;
      if (Math.hypot(pw.x - this.playerX, pw.y - this.playerY, pw.z) < 1.6) {
        pw.active = false;
        pw.mesh.visible = false;
        this.stats.powerUps += 1;
        this.sound.playPowerUp();
        this.haptics.success();

        let text = lang.popDouble;
        if (pw.kind === 'shield') {
          this.shieldActive = true;
          text = lang.popShield;
        } else if (pw.kind === 'magnet') {
          this.magnetTimer = 9.0 + durBonus;
          text = lang.popMagnet;
        } else {
          this.doubleTimer = 10.0 + durBonus;
          text = lang.popDouble;
        }
        this.cb.onPopup({
          text,
          kind: pw.kind === 'shield' ? 'shield' : 'powerup',
          x: this.containerW / 2,
          y: this.containerH * 0.24,
        });
        this.checkMissionsLive();
      }
    }
  }

  private checkOrbs(dt: number): void {
    const upg = this.upgradeEffects();
    const p = this.perk();
    const perkMagnet = p === 'passive_magnet' ? 3.8 : p === 'start_shield' ? 2.8 : 0;
    const basePassive = upg.passiveMagnetRange + perkMagnet;
    const magnetRange =
      this.magnetTimer > 0
        ? Math.max(7.5, basePassive + 4.5)
        : this.surgeActive
          ? Math.max(3.6, basePassive + 1.4)
          : basePassive;
    const effectiveMagnet = !this.isGrounded ? Math.max(magnetRange, 4.2) : magnetRange;
    const pickupRadius = p === 'slam_radius' ? 1.85 : 1.18;
    const comboDur = (p === 'combo_time' ? 6.8 : 4.5) + upg.comboBonusSec;

    for (const o of this.track.orbs) {
      if (!o.active) continue;
      // High-stakes rule: wrong colors can ALWAYS burn you, even during Overdrive!
      const isMatch = o.colorIndex === this.playerColor;
      const dx = o.x - this.playerX;
      const dy = o.y - this.playerY;
      const dz = o.z;
      const dist = Math.hypot(dx, dy, dz);

      // Magnet pulls ONLY matching floating energy cubes (wall blocks stay planted!)
      if (!o.isWall && isMatch && effectiveMagnet > 0 && dist < effectiveMagnet && o.z < 2 && o.z > -16) {
        const pull = Math.min(1, dt * 16);
        o.x = THREE.MathUtils.lerp(o.x, this.playerX, pull);
        o.y = THREE.MathUtils.lerp(o.y, this.playerY, pull);
        o.z = THREE.MathUtils.lerp(o.z, 0, pull * 0.72);
      }

      const ndx = o.x - this.playerX;
      const ndy = o.y - this.playerY;
      const ndz = o.z;
      const ndist = Math.hypot(ndx, ndy, ndz);

      if (isMatch) {
        if (o.isWall) {
          const hitW = (o.halfW + 0.52) * (p === 'slam_radius' ? 1.25 : 1.0);
          const wallHit =
            Math.abs(ndx) < hitW &&
            Math.abs(ndz) < o.halfD + 0.65 &&
            (this.playerY - BALL_RADIUS < o.height + 0.55 || !this.isGrounded);
          if (!wallHit) continue;
          this.stats.smashes += 1;
          this.shakeAmp = Math.max(this.shakeAmp, 0.08);
        } else {
          const airCatch =
            !this.isGrounded && Math.hypot(ndx, ndz) < pickupRadius * 1.28 && Math.abs(ndy) < 2.65;
          if (ndist >= pickupRadius && !airCatch) continue;
        }

        o.active = false;
        o.mesh.visible = false;
        const isAerialOrb = !o.isWall && (o.y > 0.9 || !this.isGrounded);
        const aerialBonusGold = p === 'prism_bonus' && isAerialOrb ? 1 : 0;
        const goldGainRaw = upg.goldMult * this.ballGoldMult() * (this.surgeActive ? 1.5 : 1.0);
        this.goldCarry += goldGainRaw;
        const goldGain = Math.max(1, Math.floor(this.goldCarry)) + aerialBonusGold;
        this.goldCarry -= Math.max(1, Math.floor(this.goldCarry));
        this.stats.gems += goldGain;
        this.streak = this.streakTimer > 0 ? this.streak + 1 : 0;
        this.streakTimer = 1.05;
        if (this.streak > 0 && this.streak % 5 === 0) {
          this.combo = Math.min(12, this.combo + 1);
          if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
        }
        this.comboTimer = comboDur;
        const streakMult = p === 'nearmiss_bonus' && this.streak >= 2 ? 1.5 : 1.0;
        const aerialScoreMult = p === 'prism_bonus' && isAerialOrb ? 1.5 : 1.0;
        const pts = Math.round(
          (this.doubleTimer > 0 ? 2 : 1) *
            (this.surgeActive ? 2 : 1) *
            (25 + this.combo * 8) *
            this.scoreMult() *
            streakMult *
            aerialScoreMult,
        );
        this.stats.score += pts;
        this.bounceScale = 1.24;
        this.addSurge(o.isWall ? 0.075 : 0.055);
        this.sound.playGem(this.streak);
        this.haptics.light();
        this.particles.burst(o.x, o.y, o.z, BALL_COLORS[o.colorIndex].hex, o.isWall ? 16 : 10, o.isWall ? 9 : 7, o.isWall ? 0.72 : 0.58);
        this.particles.burstRing(o.x, Math.max(0.16, o.y - 0.35), o.z, BALL_COLORS[o.colorIndex].hex, o.isWall ? 3.2 : 2.2, o.isWall);
        this.checkMissionsLive();
        continue;
      }

      if (o.isWall) {
        const hitWall =
          Math.abs(ndx) < o.halfW + 0.28 &&
          Math.abs(ndz) < o.halfD + 0.42 &&
          this.playerY - BALL_RADIUS < o.height - 0.1;
        if (!hitWall) continue;
      } else if (ndist >= 0.94) {
        continue;
      }

      // WRONG COLOR!
      if (this.invulnTimer > 0) continue;

      if (this.shieldActive) {
        this.shieldActive = false;
        this.invulnTimer = 1.0;
        this.dangerIntensity = 0.9;
        this.cb.onDangerFX?.(0.9);
        this.cb.onFlash('rgba(255, 36, 78, 0.34)');
        this.cb.onPopup({
          text: I18N[this.save.settings.language].popShieldSave,
          kind: 'shield',
          x: this.containerW / 2,
          y: this.containerH * 0.24,
        });
        this.sound.playShieldBreak();
        this.haptics.heavy();
        this.shakeAmp = Math.max(this.shakeAmp, 0.28);
        this.particles.burst(o.x, o.y, o.z, BALL_COLORS[o.colorIndex].hex, 14, 9, 0.72);
        o.active = false;
        o.mesh.visible = false;
        continue;
      }

      this.triggerCrash(BALL_COLORS[o.colorIndex].hex);
      return;
    }
  }
}
