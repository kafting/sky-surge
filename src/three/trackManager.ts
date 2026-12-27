import * as THREE from 'three';
import { PowerUpType, RgbMode } from '../types';
import { BALL_COLORS, BallColorIndex, pickDifferentColor } from '../data/ballColors';
import { RoadCurve } from './roadCurve';
import { RGB_MODES, sampleRgbColor } from './rgbSpectrum';
import { createBoostTexture, createGlowTexture, createRampTexture, createShadowBlobTexture } from './textures';

export const TRACK_WIDTH = 7.2;
const ROAD_Z_START = 14;
const ROAD_Z_END = -175;
const Z_SEGS = 120;
const PROFILE_PTS = 8;

const HALF_W = TRACK_WIDTH / 2;
const RAIL_W = 0.28;
const RAIL_H = 0.17;
const SKIRT_DROP = 0.65;
const KEEL_W = 2.3;

const PROFILE_X = [
  -KEEL_W,
  -HALF_W - RAIL_W,
  -HALF_W,
  -HALF_W + 0.12,
  HALF_W - 0.12,
  HALF_W,
  HALF_W + RAIL_W,
  KEEL_W,
];
const PROFILE_Y = [-SKIRT_DROP, RAIL_H, RAIL_H, 0, 0, RAIL_H, RAIL_H, -SKIRT_DROP];
const PROFILE_U = [0.0, 0.1, 0.2, 0.24, 0.76, 0.8, 0.9, 1.0];

const ROAD_VERT = /* glsl */ `
  attribute float aZOrig;
  varying vec2 vUv;
  varying float vDepth;
  varying float vZOrig;
  void main() {
    vUv = uv;
    vDepth = -aZOrig;
    vZOrig = aZOrig;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ROAD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform float uMode;
  uniform float uBallHue;
  uniform float uSurge;
  uniform float uPlayerX;
  uniform float uPlayerY;
  uniform vec3 uPlayerColor;

  varying vec2 vUv;
  varying float vDepth;
  varying float vZOrig;

  vec3 hsl2rgb(vec3 c) {
    vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
  }

  vec3 samplePalette(float phase) {
    float p = fract(phase);
    float w = 0.5 + 0.5 * sin(p * 6.2831853);
    if (uMode < 0.5) return hsl2rgb(vec3(p, 0.96, 0.55));
    if (uMode < 1.5) return hsl2rgb(vec3(0.50 + w * 0.36, 0.98, 0.56));
    if (uMode < 2.5) return hsl2rgb(vec3(fract(0.92 + w * 0.22), 0.96, 0.56));
    if (uMode < 3.5) return hsl2rgb(vec3(0.30 + w * 0.30, 0.96, 0.52));
    return hsl2rgb(vec3(fract(uBallHue + sin(p * 6.2831853) * 0.04), 0.95, 0.56));
  }

  void main() {
    float u = vUv.x;
    float zWorld = vDepth + uScroll;
    float huePhase = uTime * 0.14 + zWorld * 0.0065;
    vec3 rgb = samplePalette(huePhase);
    vec3 railColor = uSurge > 0.01 ? hsl2rgb(vec3(fract(huePhase * 2.0), 1.0, 0.62)) : rgb;

    vec3 col;

    if (u < 0.10 || u > 0.90) {
      // Anodized dark gunmetal outer skirt & glowing underside keel rim
      float edgeDist = u < 0.10 ? u / 0.10 : (1.0 - u) / 0.10;
      vec3 metal = vec3(0.03, 0.04, 0.095);
      float topBounce = smoothstep(0.55, 1.0, edgeDist);
      float keelRim = smoothstep(0.16, 0.0, edgeDist);
      col = metal + railColor * (topBounce * 0.32 + keelRim * 0.85);
    } else if (u <= 0.20 || u >= 0.80) {
      // Raised glowing RGB bumper rail with hot bright center crest
      float rPos = u <= 0.20 ? (u - 0.10) / 0.10 : (0.90 - u) / 0.10;
      float core = smoothstep(0.5, 0.0, abs(rPos - 0.5));
      col = railColor * (1.1 + core * 0.55) + vec3(0.28) * core;
    } else if (u < 0.24 || u > 0.76) {
      // Inner metallic bevel catching intense neon bounce light
      float bPos = u < 0.24 ? (0.24 - u) / 0.04 : (u - 0.76) / 0.04;
      col = mix(vec3(0.04, 0.055, 0.13), railColor * 0.9, bPos * 0.85);
    } else {
      // Playable reflective obsidian-sapphire deck!
      float deckX = clamp((u - 0.24) / 0.52, 0.0, 1.0);
      vec3 deck = vec3(0.032, 0.045, 0.105);

      // Subtle glossy longitudinal sheen down center
      float sheen = exp(-pow((deckX - 0.5) * 2.8, 2.0));
      deck += vec3(0.03, 0.05, 0.11) * sheen;

      // Delicate dark micro-tile architectural grid
      float gx = smoothstep(0.045, 0.0, abs(fract(deckX * 12.0) - 0.5));
      float gz = smoothstep(0.035, 0.0, abs(fract(zWorld * 0.38) - 0.5));
      deck += mix(vec3(0.18, 0.28, 0.48), railColor, 0.28) * max(gx, gz) * 0.075;

      // Soft colored neon spill bleeding inward from both raised rails
      float spillL = exp(-deckX * 8.5);
      float spillR = exp(-(1.0 - deckX) * 8.5);
      deck += railColor * (spillL + spillR) * 0.46;

      // Sleek animated forward center chevrons
      float chev = abs(fract((zWorld / 5.4) + abs(deckX - 0.5) * 1.15) - 0.5);
      float chevLine = smoothstep(0.055, 0.012, chev) * smoothstep(0.35, 0.12, abs(deckX - 0.5));
      deck += railColor * chevLine * 0.24;

      // Crisp frosted lane dividers separating Left / Center / Right
      float laneDash = smoothstep(0.30, 0.22, abs(fract(zWorld / 4.4) - 0.5));
      float l1 = smoothstep(0.011, 0.003, abs(deckX - 0.3333));
      float l2 = smoothstep(0.011, 0.003, abs(deckX - 0.6667));
      deck += vec3(0.84, 0.92, 1.0) * (l1 + l2) * laneDash * 0.32;

      // Real-time player ball underglow reflection on the glossy road surface!
      float localX = (deckX - 0.5) * 6.96;
      float dx = localX - uPlayerX;
      float dz = vZOrig;
      float hFactor = clamp(1.0 - max(0.0, uPlayerY - 0.62) * 0.22, 0.25, 1.0);
      float spread = 1.0 + max(0.0, uPlayerY - 0.62) * 0.35;
      float distSq = (dx * dx) / (1.85 * spread) + (dz * dz) / (5.2 * spread);
      float underGlow = exp(-distSq) * hFactor;
      deck += uPlayerColor * underGlow * 0.58;

      col = deck;
    }

    // Smooth atmospheric blend into rich twilight indigo horizon
    float fog = smoothstep(78.0, 175.0, vDepth);
    col = mix(col, vec3(0.032, 0.018, 0.095), fog);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GATE_CURTAIN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GATE_CURTAIN_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - vec2(0.5, 0.5);
    float r = length(p) * 2.0;

    // Bright glowing rim hugging the arch portal edge
    float rim = smoothstep(0.62, 1.0, r);

    // Animated upward plasma ripples & subtle scanline shimmer
    float wave = 0.5 + 0.5 * sin(vUv.y * 28.0 - uTime * 5.2 + sin(vUv.x * 16.0) * 1.4);
    float scan = 0.5 + 0.5 * sin(vUv.y * 78.0 - uTime * 9.0);
    float vertFade = smoothstep(0.0, 0.14, vUv.y);

    float alpha = (0.14 + wave * 0.12 + scan * 0.05 + rim * 0.34) * (0.65 + vertFade * 0.35);
    vec3 col = uColor * (0.95 + wave * 0.28 + rim * 0.65) + vec3(0.22) * rim;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.58));
  }
`;

export interface ColorOrb {
  mesh: THREE.Group;
  colorIndex: BallColorIndex;
  x: number;
  baseX: number;
  amp: number;
  speed: number;
  phase: number;
  y: number;
  z: number;
  active: boolean;
  isWall: boolean;
  halfW: number;
  height: number;
  halfD: number;
}

export interface ColorGate {
  mesh: THREE.Group;
  colorIndex: BallColorIndex;
  z: number;
  triggered: boolean;
}

export interface LaunchRamp {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  triggered: boolean;
}

export interface BoostPad {
  mesh: THREE.Group;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  triggered: boolean;
}

export interface PowerUpItem {
  kind: PowerUpType;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  active: boolean;
  phase: number;
}

interface SideFinPair {
  group: THREE.Group;
  tipMat: THREE.MeshStandardMaterial;
  z: number;
  hueOffset: number;
}

interface TunnelArch {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  z: number;
  hueOffset: number;
}

export class TrackManager {
  public readonly group = new THREE.Group();
  public orbs: ColorOrb[] = [];
  public gates: ColorGate[] = [];
  public ramps: LaunchRamp[] = [];
  public boostPads: BoostPad[] = [];
  public powerUps: PowerUpItem[] = [];

  private readonly roadGeo: THREE.BufferGeometry;
  private readonly roadPos: THREE.BufferAttribute;
  private readonly roadUniforms: {
    uTime: { value: number };
    uScroll: { value: number };
    uMode: { value: number };
    uBallHue: { value: number };
    uSurge: { value: number };
    uPlayerX: { value: number };
    uPlayerY: { value: number };
    uPlayerColor: { value: THREE.Color };
  };
  private readonly zList: Float32Array;
  private readonly sideFins: SideFinPair[] = [];
  private readonly tunnelArches: TunnelArch[] = [];

  private readonly wallGeo = new THREE.BoxGeometry(1.72, 1.75, 1.05);
  private readonly wallEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.72, 1.75, 1.05));
  private readonly wallBaseGeo = new THREE.BoxGeometry(1.82, 0.14, 1.15);
  private readonly wallShadowGeo = new THREE.PlaneGeometry(2.15, 1.45);
  private readonly wallGlowGeo = new THREE.PlaneGeometry(2.9, 2.0);

  private readonly longWallGeo = new THREE.BoxGeometry(1.88, 2.35, 4.55);
  private readonly longWallEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.88, 2.35, 4.55));
  private readonly longWallTopGeo = new THREE.BoxGeometry(1.94, 0.14, 4.58);
  private readonly longWallBaseGeo = new THREE.BoxGeometry(1.98, 0.14, 4.62);
  private readonly longWallShadowGeo = new THREE.PlaneGeometry(2.35, 4.9);
  private readonly longWallGlowGeo = new THREE.PlaneGeometry(3.1, 5.2);

  private readonly hurdleGeo = new THREE.BoxGeometry(6.2, 1.02, 0.96);
  private readonly hurdleEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(6.2, 1.02, 0.96));
  private readonly hurdleTopGeo = new THREE.BoxGeometry(6.26, 0.12, 1.0);
  private readonly hurdleBaseGeo = new THREE.BoxGeometry(6.32, 0.12, 1.06);
  private readonly hurdleShadowGeo = new THREE.PlaneGeometry(6.5, 1.45);
  private readonly hurdleGlowGeo = new THREE.PlaneGeometry(6.9, 2.0);

  private readonly cubeGeo = new THREE.BoxGeometry(0.98, 0.98, 0.98);
  private readonly cubeEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.98, 0.98, 0.98));
  private readonly orbRingGeo = new THREE.RingGeometry(0.57, 0.62, 32);
  private readonly orbShadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  private readonly orbGlowGeo = new THREE.PlaneGeometry(1.85, 1.85);
  private readonly wallBaseMat = new THREE.MeshStandardMaterial({
    color: 0x10162b,
    metalness: 0.85,
    roughness: 0.22,
  });
  private readonly edgeLineMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
  });
  private readonly orbMats: THREE.MeshPhysicalMaterial[];
  private readonly orbRingMats: THREE.MeshBasicMaterial[];
  private readonly orbGlowMats: THREE.MeshBasicMaterial[];
  private readonly orbShadowMat: THREE.MeshBasicMaterial;

  private readonly gateCurtainUniformTime = { value: 0 };
  private readonly gateCurtainMats: THREE.ShaderMaterial[];
  private readonly gateFrameMats: THREE.MeshStandardMaterial[];
  private readonly gateHousingMat = new THREE.MeshStandardMaterial({
    color: 0x161d32,
    metalness: 0.86,
    roughness: 0.22,
  });

  private readonly rampTex: THREE.CanvasTexture;
  private readonly rampPadMat: THREE.MeshStandardMaterial;
  private readonly rampRailMat: THREE.MeshStandardMaterial;
  private readonly rampFrameMat = new THREE.MeshStandardMaterial({
    color: 0x12192b,
    metalness: 0.85,
    roughness: 0.24,
  });

  private readonly boostTex: THREE.CanvasTexture;
  private readonly boostPadMat: THREE.MeshStandardMaterial;
  private readonly boostRailMat: THREE.MeshStandardMaterial;

  private readonly glowTex: THREE.CanvasTexture;
  private readonly tmpColor = new THREE.Color();

  private nextPatternZ = -24;
  private currentSpawnColor: BallColorIndex = 0;
  private rowsSinceGate = 0;
  private nextPowerUpDist = 140;
  private generatedDistance = 0;
  private scrollDist = 0;
  private time = 0;
  private currentSpeed = 18.5;

  constructor() {
    this.glowTex = createGlowTexture();
    const shadowTex = createShadowBlobTexture();

    this.orbRingGeo.rotateX(-Math.PI / 2);
    this.orbShadowGeo.rotateX(-Math.PI / 2);
    this.orbGlowGeo.rotateX(-Math.PI / 2);
    this.wallShadowGeo.rotateX(-Math.PI / 2);
    this.wallGlowGeo.rotateX(-Math.PI / 2);
    this.longWallShadowGeo.rotateX(-Math.PI / 2);
    this.longWallGlowGeo.rotateX(-Math.PI / 2);
    this.hurdleShadowGeo.rotateX(-Math.PI / 2);
    this.hurdleGlowGeo.rotateX(-Math.PI / 2);

    this.orbShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.orbMats = BALL_COLORS.map(
      (c) =>
        new THREE.MeshPhysicalMaterial({
          color: c.hex,
          emissive: c.hex,
          emissiveIntensity: 0.34,
          roughness: 0.12,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.45,
        }),
    );
    this.orbRingMats = BALL_COLORS.map(
      (c) =>
        new THREE.MeshBasicMaterial({
          color: c.hex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
    );
    this.orbGlowMats = BALL_COLORS.map(
      (c) =>
        new THREE.MeshBasicMaterial({
          color: c.hex,
          map: this.glowTex,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
    );

    this.gateCurtainMats = BALL_COLORS.map(
      (c) =>
        new THREE.ShaderMaterial({
          vertexShader: GATE_CURTAIN_VERT,
          fragmentShader: GATE_CURTAIN_FRAG,
          uniforms: {
            uColor: { value: new THREE.Color(c.hex) },
            uTime: this.gateCurtainUniformTime,
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
    );
    this.gateFrameMats = BALL_COLORS.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c.hex,
          emissive: c.hex,
          emissiveIntensity: 1.5,
          roughness: 0.16,
          metalness: 0.25,
        }),
    );

    this.rampTex = createRampTexture();
    this.rampPadMat = new THREE.MeshStandardMaterial({
      map: this.rampTex,
      emissiveMap: this.rampTex,
      emissive: 0x38ffca,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.4,
    });
    this.rampRailMat = new THREE.MeshStandardMaterial({
      color: 0x26ffc4,
      emissive: 0x1effb2,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });

    this.boostTex = createBoostTexture();
    this.boostPadMat = new THREE.MeshStandardMaterial({
      map: this.boostTex,
      emissiveMap: this.boostTex,
      emissive: 0x2eff8a,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.35,
    });
    this.boostRailMat = new THREE.MeshStandardMaterial({
      color: 0x4dff9e,
      emissive: 0x1eff78,
      emissiveIntensity: 1.65,
      roughness: 0.12,
    });

    // Build sculpted 3D road cross-section (8 profile vertices x 121 slices)
    const vertCount = (Z_SEGS + 1) * PROFILE_PTS;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const zOrigs = new Float32Array(vertCount);
    const indices: number[] = [];

    this.zList = new Float32Array(Z_SEGS + 1);
    for (let i = 0; i <= Z_SEGS; i++) {
      const tz = i / Z_SEGS;
      const z = ROAD_Z_START + (ROAD_Z_END - ROAD_Z_START) * tz;
      this.zList[i] = z;

      for (let k = 0; k < PROFILE_PTS; k++) {
        const idx = i * PROFILE_PTS + k;
        positions[idx * 3] = PROFILE_X[k];
        positions[idx * 3 + 1] = PROFILE_Y[k];
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = PROFILE_U[k];
        uvs[idx * 2 + 1] = tz;
        zOrigs[idx] = z;
      }
    }

    for (let i = 0; i < Z_SEGS; i++) {
      for (let k = 0; k < PROFILE_PTS - 1; k++) {
        const a = i * PROFILE_PTS + k;
        const b = a + 1;
        const c = (i + 1) * PROFILE_PTS + k;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    this.roadGeo = new THREE.BufferGeometry();
    this.roadPos = new THREE.BufferAttribute(positions, 3);
    this.roadGeo.setAttribute('position', this.roadPos);
    this.roadGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.roadGeo.setAttribute('aZOrig', new THREE.BufferAttribute(zOrigs, 1));
    this.roadGeo.setIndex(indices);

    this.roadUniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMode: { value: 0 },
      uBallHue: { value: 0.52 },
      uSurge: { value: 0 },
      uPlayerX: { value: 0 },
      uPlayerY: { value: 0.62 },
      uPlayerColor: { value: new THREE.Color(0x00e5ff) },
    };

    const roadMat = new THREE.ShaderMaterial({
      vertexShader: ROAD_VERT,
      fragmentShader: ROAD_FRAG,
      uniforms: this.roadUniforms,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(this.roadGeo, roadMat);
    roadMesh.frustumCulled = false;
    this.group.add(roadMesh);

    // Build 12 pairs of sleek angled roadside rhythm guide fins
    const finBodyGeo = new THREE.BoxGeometry(0.16, 0.86, 0.28);
    const finTipGeo = new THREE.BoxGeometry(0.18, 0.22, 0.34);
    const finBodyMat = new THREE.MeshStandardMaterial({
      color: 0x161d34,
      metalness: 0.82,
      roughness: 0.26,
    });
    for (let i = 0; i < 12; i++) {
      const pair = new THREE.Group();
      const tipMat = new THREE.MeshStandardMaterial({
        color: 0x38f3ff,
        emissive: 0x38f3ff,
        emissiveIntensity: 1.4,
        roughness: 0.16,
      });

      for (const side of [-1, 1]) {
        const fin = new THREE.Group();
        const body = new THREE.Mesh(finBodyGeo, finBodyMat);
        body.position.y = 0.28;
        const tip = new THREE.Mesh(finTipGeo, tipMat);
        tip.position.y = 0.72;
        fin.add(body, tip);
        fin.position.set(side * (HALF_W + 0.58), 0, 0);
        fin.rotation.z = side * -0.28;
        pair.add(fin);
      }

      const z = 8 - i * 15;
      this.group.add(pair);
      this.sideFins.push({ group: pair, tipMat, z, hueOffset: i * 0.08 });
    }

    // Build 10 sleek glowing overhead speed-tunnel arches for Bullet-Train Tunnel events & Overdrive
    const tunnelOuterGeo = new THREE.TorusGeometry(HALF_W + 0.65, 0.095, 8, 32, Math.PI);
    const tunnelInnerGeo = new THREE.TorusGeometry(HALF_W + 0.45, 0.04, 6, 32, Math.PI);
    for (let i = 0; i < 10; i++) {
      const arch = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38f3ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(tunnelOuterGeo, mat);
      const inner = new THREE.Mesh(tunnelInnerGeo, mat);
      arch.add(outer, inner);
      arch.visible = false;
      const z = 6 - i * 16;
      this.group.add(arch);
      this.tunnelArches.push({ group: arch, mat, z, hueOffset: i * 0.1 });
    }

    this.reset(true);
  }

  public setPlayerGlow(x: number, y: number, color: THREE.Color): void {
    this.roadUniforms.uPlayerX.value = x;
    this.roadUniforms.uPlayerY.value = y;
    this.roadUniforms.uPlayerColor.value.copy(color);
  }

  public clearEntities(): void {
    for (const o of this.orbs) this.group.remove(o.mesh);
    for (const g of this.gates) this.group.remove(g.mesh);
    for (const r of this.ramps) this.group.remove(r.mesh);
    for (const bp of this.boostPads) this.group.remove(bp.mesh);
    for (const pw of this.powerUps) this.group.remove(pw.mesh);
    this.orbs = [];
    this.gates = [];
    this.ramps = [];
    this.boostPads = [];
    this.powerUps = [];
  }

  public reset(withTitleShowcase = false): void {
    this.clearEntities();
    this.currentSpawnColor = 0;
    this.rowsSinceGate = 0;
    this.generatedDistance = 0;
    this.currentSpeed = 18.5;
    this.nextPowerUpDist = 140;
    this.nextPatternZ = -26;

    if (withTitleShowcase) {
      // Dramatic giant neon canyon wall preview on the Title screen!
      this.spawnOrb(0, 0, 0.56, -12, 0, 0, 0, false);
      this.spawnOrb(0, 0, 0.56, -18, 0, 0, 0, false);
      this.spawnBoostPad(0, -27);
      this.spawnLongWall(1, 2.2, -34, 3);
      this.spawnLongWall(2, -2.2, -36, 2);
      this.spawnGate(1, -56);
      this.spawnOrb(1, 0, 0.56, -66, 0, 0, 0, false);
      return;
    }

    // Immediate intuitive opening: 3 spaced Cyan energy cubes -> Boost Arrow Pad -> Giant RGB Walls!
    for (let i = 0; i < 3; i++) {
      this.spawnOrb(0, 0, 0.56, -14 - i * 5.0, 0, 0, 0, false);
    }
    this.spawnBoostPad(0, -33);
    this.nextPatternZ = -44;
    while (this.nextPatternZ > -170) {
      this.spawnNextPattern();
    }
  }

  public dissolveAhead(minZ = -22): void {
    for (const o of this.orbs) {
      if (o.active && o.z >= minZ && o.z <= 2) {
        o.active = false;
        o.mesh.visible = false;
      }
    }
  }

  public update(
    dt: number,
    speed: number,
    isPlaying: boolean,
    curve: RoadCurve,
    rgbMode: RgbMode,
    ballHue: number,
    surgeActive = false,
  ): void {
    this.time += dt;
    this.currentSpeed = speed;
    const step = speed * dt;
    this.scrollDist += step;

    this.roadUniforms.uTime.value = this.time;
    this.roadUniforms.uScroll.value = this.scrollDist;
    this.roadUniforms.uMode.value = RGB_MODES.indexOf(rgbMode);
    this.roadUniforms.uBallHue.value = ballHue;
    this.roadUniforms.uSurge.value = THREE.MathUtils.lerp(
      this.roadUniforms.uSurge.value,
      surgeActive ? 1.0 : 0.0,
      Math.min(1, dt * 4),
    );
    this.gateCurtainUniformTime.value = this.time;
    this.rampTex.offset.y -= dt * 2.2;
    this.boostTex.offset.y -= dt * 3.2;

    // Deform sculpted 3D road cross-section smoothly along RoadCurve
    const arr = this.roadPos.array as Float32Array;
    for (let i = 0; i <= Z_SEGS; i++) {
      const z = this.zList[i];
      const s = curve.sample(z);
      const cosB = Math.cos(s.bank);
      const sinB = Math.sin(s.bank);
      const sliceBase = i * PROFILE_PTS * 3;
      for (let k = 0; k < PROFILE_PTS; k++) {
        const px = PROFILE_X[k];
        const py = PROFILE_Y[k];
        const base = sliceBase + k * 3;
        arr[base] = s.x + px * cosB - py * sinB;
        arr[base + 1] = s.y + px * sinB + py * cosB;
        arr[base + 2] = z;
      }
    }
    this.roadPos.needsUpdate = true;

    // Update roadside guide fins
    const finPhase = this.time * (surgeActive ? 0.34 : 0.14);
    for (const f of this.sideFins) {
      f.z += step;
      if (f.z > 14) {
        let minZ = 0;
        for (const o of this.sideFins) if (o.z < minZ) minZ = o.z;
        f.z = minZ - 15;
      }
      curve.placeOnRoad(f.group, 0, 0, f.z, false);
      sampleRgbColor(rgbMode, finPhase + f.hueOffset, ballHue, this.tmpColor);
      f.tipMat.color.copy(this.tmpColor);
      f.tipMat.emissive.copy(this.tmpColor);
    }

    // Update glowing bullet-train speed-tunnel arches
    const tunnelVis = Math.max(curve.getTunnelIntensity(), surgeActive ? 0.52 : 0);
    for (const a of this.tunnelArches) {
      a.z += step;
      if (a.z > 14) {
        let minZ = 0;
        for (const o of this.tunnelArches) if (o.z < minZ) minZ = o.z;
        a.z = minZ - 16;
      }
      if (tunnelVis > 0.02) {
        a.group.visible = true;
        curve.placeOnRoad(a.group, 0, 0, a.z, false);
        const s = 0.92 + 0.12 * tunnelVis;
        a.group.scale.set(1.0, s, 1.0);
        sampleRgbColor(rgbMode, finPhase * 1.4 + a.hueOffset, ballHue, a.mat.color);
        a.mat.opacity = 0.85 * tunnelVis;
      } else {
        a.group.visible = false;
      }
    }

    // Update color orbs (aligned flush to twisting 360° corkscrew road)
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.z += step;
      if (o.amp > 0) {
        o.x = o.baseX + Math.sin(this.time * o.speed + o.phase) * o.amp;
      }
      if (o.isWall) {
        // Align giant walls flush with yaw + pitch + bank so long monoliths curve smoothly with the road!
        curve.placeOnRoad(o.mesh, o.x, o.y, o.z, true);
      } else {
        const c = curve.sample(o.z);
        const cosB = Math.cos(c.bank);
        const sinB = Math.sin(c.bank);
        o.mesh.position.set(
          c.x + o.x * cosB - o.y * sinB,
          c.y + o.x * sinB + o.y * cosB,
          o.z,
        );
        o.mesh.rotation.z = c.bank;
        if (o.mesh.children[0]) {
          o.mesh.children[0].rotation.y += dt * 1.8;
        }
      }
      if (o.z > 14) {
        this.group.remove(o.mesh);
        this.orbs.splice(i, 1);
      }
    }

    // Update color gates
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.z += step;
      curve.placeOnRoad(g.mesh, 0, 0, g.z, false);
      if (g.z > 14) {
        this.group.remove(g.mesh);
        this.gates.splice(i, 1);
      }
    }

    // Update launch ramps
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      const r = this.ramps[i];
      r.z += step;
      const c = curve.placeOnRoad(r.mesh, r.x, 0.34, r.z, true);
      r.mesh.rotation.x = Math.atan2(c.slopeY, 1) + 0.24;
      if (r.z > 14) {
        this.group.remove(r.mesh);
        this.ramps.splice(i, 1);
      }
    }

    // Update ground boost arrow pads
    for (let i = this.boostPads.length - 1; i >= 0; i--) {
      const bp = this.boostPads[i];
      bp.z += step;
      curve.placeOnRoad(bp.mesh, bp.x, 0.04, bp.z, true);
      if (bp.z > 14) {
        this.group.remove(bp.mesh);
        this.boostPads.splice(i, 1);
      }
    }

    // Update power-ups (aligned flush to twisting 360° corkscrew road)
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pw = this.powerUps[i];
      pw.z += step;
      const c = curve.sample(pw.z);
      const cosB = Math.cos(c.bank);
      const sinB = Math.sin(c.bank);
      const py = pw.y + Math.sin(this.time * 3.2 + pw.phase) * 0.14;
      pw.mesh.position.set(
        c.x + pw.x * cosB - py * sinB,
        c.y + pw.x * sinB + py * cosB,
        pw.z,
      );
      pw.mesh.rotation.order = 'ZYX';
      pw.mesh.rotation.z = c.bank;
      pw.mesh.rotation.y += dt * 2.2;
      if (pw.z > 14) {
        this.group.remove(pw.mesh);
        this.powerUps.splice(i, 1);
      }
    }

    if (isPlaying) {
      this.nextPatternZ += step;
      while (this.nextPatternZ > -170) {
        this.spawnNextPattern();
      }
    }
  }

  private spawnNextPattern(): void {
    const d = this.generatedDistance;
    const z = this.nextPatternZ;
    // Scale inter-obstacle gaps proportionally to player speed so high speeds stay readable & fair!
    const speedScale = THREE.MathUtils.clamp(this.currentSpeed / 18.5, 1.0, 2.75);

    if (d >= this.nextPowerUpDist) {
      const px = [-2.0, 0, 2.0][Math.floor(Math.random() * 3)];
      const kinds: PowerUpType[] = ['shield', 'magnet', 'double'];
      this.spawnPowerUp(kinds[Math.floor(Math.random() * kinds.length)], px, z + 5);
      this.nextPowerUpDist = d + (150 + Math.random() * 65) * Math.min(1.8, speedScale);
    }

    // Frequent RGB Color Gates so the player constantly switches colors!
    if (this.rowsSinceGate >= 2 && Math.random() < 0.72) {
      const nextColor = pickDifferentColor(this.currentSpawnColor);
      this.spawnGate(nextColor, z);
      this.currentSpawnColor = nextColor;
      this.rowsSinceGate = 0;
      const gateLen = Math.round(24 * speedScale);
      this.nextPatternZ -= gateLen;
      this.generatedDistance += gateLen;
      return;
    }

    this.rowsSinceGate += 1;
    const pat = Math.floor(Math.random() * 6);
    const lanes = [-2.2, 0, 2.2];
    let len = Math.round(34 * speedScale);

    switch (pat) {
      case 0: {
        // Giant Long Corridor Wall (13.5m - 22.5m) curving along the road + guide cubes
        const segs = 3 + Math.floor(Math.random() * 3);
        const wallLaneIdx = Math.floor(Math.random() * 3);
        const openIdxs = [0, 1, 2].filter((i) => i !== wallLaneIdx);
        const cubeLane = lanes[openIdxs[Math.floor(Math.random() * openIdxs.length)]];
        const wrong = pickDifferentColor(this.currentSpawnColor);
        this.spawnLongWall(wrong, lanes[wallLaneIdx], z, segs);
        if (Math.random() < 0.5) {
          this.spawnBoostPad(cubeLane, z + 2);
        }
        for (let i = 0; i < 3; i++) {
          this.spawnOrb(this.currentSpawnColor, cubeLane, 0.56, z - 4 - i * 5.2, 0, 0, 0, false);
        }
        len = segs * 4.5 + Math.round(16 * speedScale);
        break;
      }
      case 1: {
        // Twin Giant Canyon Walls blocking 2 lanes -> dramatic narrow high-speed corridor!
        const segs = 3 + Math.floor(Math.random() * 2);
        const openIdx = Math.floor(Math.random() * 3);
        const wrongA = pickDifferentColor(this.currentSpawnColor);
        const wrongB = pickDifferentColor(this.currentSpawnColor);
        lanes.forEach((lx, i) => {
          if (i !== openIdx) {
            this.spawnLongWall(i === 0 ? wrongA : wrongB, lx, z, segs);
          }
        });
        const openX = lanes[openIdx];
        for (let i = 0; i < 3; i++) {
          this.spawnOrb(this.currentSpawnColor, openX, 0.56, z - 2 - i * 5.0, 0, 0, 0, false);
        }
        if (Math.random() < 0.45) {
          this.spawnOrb(this.currentSpawnColor, openX, 0.875, z - segs * 4.5 - 1, 0, 0, 0, true);
        }
        len = segs * 4.5 + Math.round(18 * speedScale);
        break;
      }
      case 2: {
        // Staggered Giant S-Walls chicane (13.5m left -> 13.5m right) + boost pad
        const side = Math.random() < 0.5 ? -1 : 1;
        const wrongA = pickDifferentColor(this.currentSpawnColor);
        const wrongB = pickDifferentColor(this.currentSpawnColor);
        const sGap = Math.round(18 * Math.min(1.85, speedScale));
        this.spawnLongWall(wrongA, side * 2.2, z, 3);
        this.spawnBoostPad(-side * 1.1, z - 3);
        this.spawnOrb(this.currentSpawnColor, 0, 0.56, z - Math.round(sGap * 0.65), 0, 0, 0, false);
        this.spawnLongWall(wrongB, -side * 2.2, z - sGap, 3);
        this.spawnOrb(this.currentSpawnColor, side * 1.1, 0.56, z - sGap - 4, 0, 0, 0, false);
        len = sGap + 14 + Math.round(14 * speedScale);
        break;
      }
      case 3: {
        // Full-width low neon Jump Hurdle wall across the whole road!
        const wrong = pickDifferentColor(this.currentSpawnColor);
        this.spawnWideHurdle(wrong, z);
        len = Math.round(30 * speedScale);
        break;
      }
      case 4: {
        // RGB Smash Gate framed by twin 9m giant flanking walls
        const matchIdx = Math.floor(Math.random() * 3);
        const wrongA = pickDifferentColor(this.currentSpawnColor);
        const wrongB = pickDifferentColor(this.currentSpawnColor);
        lanes.forEach((lx, i) => {
          if (i === matchIdx) {
            this.spawnOrb(this.currentSpawnColor, lx, 0.875, z - 2, 0, 0, 0, true);
          } else {
            this.spawnLongWall(i === 0 ? wrongA : wrongB, lx, z, 2);
          }
        });
        len = 9 + Math.round(23 * speedScale);
        break;
      }
      case 5: {
        // Launch Ramp leaping cleanly over a 13.5m giant center wall!
        this.spawnRamp(0, z);
        const wrong = pickDifferentColor(this.currentSpawnColor);
        const rOffset = Math.round(8 * Math.min(1.45, 0.8 + speedScale * 0.25));
        const airStep = Math.round(4 * Math.min(1.45, 0.8 + speedScale * 0.25));
        this.spawnLongWall(wrong, 0, z - rOffset, 3);
        this.spawnOrb(this.currentSpawnColor, 0, 3.2, z - rOffset - 1, 0, 0, 0, false);
        this.spawnOrb(this.currentSpawnColor, 0, 4.5, z - rOffset - 1 - airStep, 0, 0, 0, false);
        this.spawnOrb(this.currentSpawnColor, 0, 3.2, z - rOffset - 1 - airStep * 2, 0, 0, 0, false);
        len = rOffset + 14 + Math.round(22 * speedScale);
        break;
      }
    }

    this.nextPatternZ -= len;
    this.generatedDistance += len;
  }

  private spawnLongWall(
    colorIndex: BallColorIndex,
    x: number,
    startZ: number,
    segments: number,
  ): void {
    const height = 2.35;
    const actualY = height / 2;
    for (let s = 0; s < segments; s++) {
      const z = startZ - s * 4.5;
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.longWallGeo, this.orbMats[colorIndex]);
      const edges = new THREE.LineSegments(this.longWallEdgesGeo, this.edgeLineMat);
      body.add(edges);
      const top = new THREE.Mesh(this.longWallTopGeo, this.gateFrameMats[colorIndex]);
      top.position.y = actualY;
      const base = new THREE.Mesh(this.longWallBaseGeo, this.wallBaseMat);
      base.position.y = -actualY + 0.065;
      const shadow = new THREE.Mesh(this.longWallShadowGeo, this.orbShadowMat);
      shadow.position.y = -actualY + 0.02;
      const glow = new THREE.Mesh(this.longWallGlowGeo, this.orbGlowMats[colorIndex]);
      glow.position.y = -actualY + 0.03;
      g.add(body, top, base, shadow, glow);

      this.group.add(g);
      this.orbs.push({
        mesh: g,
        colorIndex,
        x,
        baseX: x,
        amp: 0,
        speed: 0,
        phase: 0,
        y: actualY,
        z,
        active: true,
        isWall: true,
        halfW: 0.94,
        height,
        halfD: 2.28,
      });
    }
  }

  private spawnWideHurdle(colorIndex: BallColorIndex, z: number): void {
    const height = 1.02;
    const actualY = height / 2;
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.hurdleGeo, this.orbMats[colorIndex]);
    const edges = new THREE.LineSegments(this.hurdleEdgesGeo, this.edgeLineMat);
    body.add(edges);
    const top = new THREE.Mesh(this.hurdleTopGeo, this.gateFrameMats[colorIndex]);
    top.position.y = actualY;
    const base = new THREE.Mesh(this.hurdleBaseGeo, this.wallBaseMat);
    base.position.y = -actualY + 0.055;
    const shadow = new THREE.Mesh(this.hurdleShadowGeo, this.orbShadowMat);
    shadow.position.y = -actualY + 0.02;
    const glow = new THREE.Mesh(this.hurdleGlowGeo, this.orbGlowMats[colorIndex]);
    glow.position.y = -actualY + 0.03;
    g.add(body, top, base, shadow, glow);

    this.group.add(g);
    this.orbs.push({
      mesh: g,
      colorIndex,
      x: 0,
      baseX: 0,
      amp: 0,
      speed: 0,
      phase: 0,
      y: actualY,
      z,
      active: true,
      isWall: true,
      halfW: 3.1,
      height,
      halfD: 0.48,
    });

    // Two rewarding aerial matching energy cubes floating above the hurdle
    this.spawnOrb(this.currentSpawnColor, -1.6, 2.15, z, 0, 0, 0, false);
    this.spawnOrb(this.currentSpawnColor, 1.6, 2.15, z, 0, 0, 0, false);
  }

  private spawnOrb(
    colorIndex: BallColorIndex,
    x: number,
    y: number,
    z: number,
    amp = 0,
    speed = 0,
    phase = 0,
    isWall = false,
  ): void {
    const g = new THREE.Group();
    const actualY = isWall ? 0.875 : y;

    if (isWall) {
      const body = new THREE.Mesh(this.wallGeo, this.orbMats[colorIndex]);
      const edges = new THREE.LineSegments(this.wallEdgesGeo, this.edgeLineMat);
      body.add(edges);
      const base = new THREE.Mesh(this.wallBaseGeo, this.wallBaseMat);
      base.position.y = -0.805;
      const shadow = new THREE.Mesh(this.wallShadowGeo, this.orbShadowMat);
      shadow.position.y = -0.855;
      const glow = new THREE.Mesh(this.wallGlowGeo, this.orbGlowMats[colorIndex]);
      glow.position.y = -0.845;
      g.add(body, base, shadow, glow);
    } else {
      const cube = new THREE.Mesh(this.cubeGeo, this.orbMats[colorIndex]);
      const edges = new THREE.LineSegments(this.cubeEdgesGeo, this.edgeLineMat);
      cube.add(edges);
      g.add(cube);

      if (actualY < 0.9) {
        const shadow = new THREE.Mesh(this.orbShadowGeo, this.orbShadowMat);
        shadow.position.y = -0.52;
        const glow = new THREE.Mesh(this.orbGlowGeo, this.orbGlowMats[colorIndex]);
        glow.position.y = -0.5;
        const ring = new THREE.Mesh(this.orbRingGeo, this.orbRingMats[colorIndex]);
        ring.position.y = -0.49;
        g.add(shadow, glow, ring);
      }
    }

    this.group.add(g);
    this.orbs.push({
      mesh: g,
      colorIndex,
      x,
      baseX: x,
      amp,
      speed,
      phase,
      y: actualY,
      z,
      active: true,
      isWall,
      halfW: isWall ? 0.86 : 0.52,
      height: isWall ? 1.75 : 0.98,
      halfD: isWall ? 0.52 : 0.52,
    });
  }

  private spawnGate(colorIndex: BallColorIndex, z: number): void {
    const g = new THREE.Group();
    const archScaleY = 0.82;

    // Metallic outer arch housing
    const outerArch = new THREE.Mesh(
      new THREE.TorusGeometry(TRACK_WIDTH * 0.52, 0.21, 10, 36, Math.PI),
      this.gateHousingMat,
    );
    outerArch.scale.set(1.0, archScaleY, 1.0);

    // Intense glowing inner neon arch ring
    const innerArch = new THREE.Mesh(
      new THREE.TorusGeometry(TRACK_WIDTH * 0.49, 0.085, 8, 36, Math.PI),
      this.gateFrameMats[colorIndex],
    );
    innerArch.scale.set(1.0, archScaleY, 1.0);

    // Animated GLSL shimmering plasma curtain
    const curtain = new THREE.Mesh(
      new THREE.CircleGeometry(TRACK_WIDTH * 0.49, 36, 0, Math.PI),
      this.gateCurtainMats[colorIndex],
    );
    curtain.scale.set(1.0, archScaleY, 1.0);

    // Twin dark-chrome base emitter pedestals with glowing core caps
    const pedGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.45, 8);
    const capGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.14, 12);
    for (const side of [-1, 1]) {
      const px = side * (HALF_W + 0.18);
      const ped = new THREE.Mesh(pedGeo, this.gateHousingMat);
      ped.position.set(px, 0.2, 0);
      const cap = new THREE.Mesh(capGeo, this.gateFrameMats[colorIndex]);
      cap.position.set(px, 0.44, 0);
      g.add(ped, cap);
    }

    g.add(curtain, outerArch, innerArch);
    this.group.add(g);
    this.gates.push({ mesh: g, colorIndex, z, triggered: false });
  }

  private spawnRamp(x: number, z: number): void {
    const g = new THREE.Group();

    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.22, 4.0), this.rampPadMat);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 4.2), this.rampFrameMat);
    base.position.y = -0.14;
    g.add(base, deck);

    const railGeo = new THREE.BoxGeometry(0.14, 0.22, 4.1);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.rampRailMat);
      rail.position.set(side * 1.72, 0.1, 0);
      g.add(rail);
    }

    // Hovering holographic jump-lip arch
    const lipArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.065, 8, 24, Math.PI),
      this.rampRailMat,
    );
    lipArch.position.set(0, 0.12, -1.9);
    lipArch.scale.set(1.0, 0.55, 1.0);
    g.add(lipArch);

    this.group.add(g);
    this.ramps.push({ mesh: g, x, z, halfW: 1.75, halfD: 2.0, triggered: false });
  }

  private spawnBoostPad(x: number, z: number): void {
    const g = new THREE.Group();

    const padGeo = new THREE.PlaneGeometry(2.2, 4.6);
    padGeo.rotateX(-Math.PI / 2);
    const pad = new THREE.Mesh(padGeo, this.boostPadMat);
    pad.position.y = 0.05;
    g.add(pad);

    const railGeo = new THREE.BoxGeometry(0.11, 0.08, 4.6);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, this.boostRailMat);
      rail.position.set(side * 1.12, 0.05, 0);
      g.add(rail);
    }

    const glowGeo = new THREE.PlaneGeometry(3.3, 5.6);
    glowGeo.rotateX(-Math.PI / 2);
    const glow = new THREE.Mesh(
      glowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x2eff8a,
        map: this.glowTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.position.y = 0.03;
    g.add(glow);

    this.group.add(g);
    this.boostPads.push({ mesh: g, x, z, halfW: 1.2, halfD: 2.4, triggered: false });
  }

  private spawnPowerUp(kind: PowerUpType, x: number, z: number): void {
    const g = new THREE.Group();
    const color = kind === 'shield' ? 0x38f3ff : kind === 'magnet' ? 0xc06bff : 0xffd000;
    const coreMat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: 1.0,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.045, 8, 28), ringMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.032, 8, 28), ringMat);
    r2.rotation.x = Math.PI / 2.6;

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color,
        map: this.glowTex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.scale.set(2.1, 2.1, 1);

    g.add(halo, core, r1, r2);
    this.group.add(g);
    this.powerUps.push({ kind, mesh: g, x, y: 1.15, z, active: true, phase: Math.random() * 6 });
  }
}
