import * as THREE from 'three';
import { RgbMode } from '../types';
import { RoadCurve } from './roadCurve';
import { RGB_MODES, sampleRgbColor } from './rgbSpectrum';
import { createGlowTexture } from './textures';

const CANYON_VERT = /* glsl */ `
  uniform float uScroll;
  uniform float uCurveX;
  uniform float uHillY;
  uniform float uWaveAmpX;
  uniform float uWaveAmpY;
  uniform float uPhase;

  varying vec3 vNormal;
  varying float vHeight;
  varying float vDistFromRoad;
  varying vec3 vWorldPos;
  varying float vLocalX;
  varying float vLocalZ;
  varying float vScrollZ;

  float roadCenterX(float z) {
    float t = z / 82.0;
    float t2 = t * t;
    return uCurveX * t2 * 22.0 + sin(t * 2.9 + uPhase) * t2 * uWaveAmpX;
  }

  float ridged(vec2 p) {
    float n = sin(p.x) * cos(p.y * 0.92 + 0.4) + sin((p.x + p.y) * 0.72) * 0.55;
    n = n / 1.55;
    float r = 1.0 - abs(n);
    return r * r;
  }

  float terrainHeight(float lx, float lz) {
    float worldZ = lz - 92.0;
    float rx = roadCenterX(worldZ);
    float dist = abs(lx - rx);

    // Clean 27m-wide reflective twilight lake valley beneath the winding highway
    float canyonMask = smoothstep(13.5, 31.0, dist);
    if (canyonMask <= 0.001) return 0.0;

    float scrollZ = worldZ - uScroll * 0.65;
    vec2 p1 = vec2(lx * 0.044, scrollZ * 0.036);
    vec2 p2 = vec2(lx * 0.095 + 2.3, scrollZ * 0.082 - 1.7);
    vec2 p3 = vec2(lx * 0.18 - 4.1, scrollZ * 0.15 + 3.1);

    float h1 = ridged(p1);
    float h2 = ridged(p2) * 0.52;
    float h3 = ridged(p3) * 0.24;

    float combined = (h1 + h2 + h3) / 1.76;
    // Dramatic flanking alpine ridges, tapering slightly at far horizon so sun stays framed
    float horizonTaper = smoothstep(-215.0, -70.0, worldZ) * 0.42 + 0.58;
    float outerLift = smoothstep(24.0, 72.0, dist) * 0.45 + 0.55;
    return canyonMask * (combined * 27.0 + 3.5) * horizonTaper * outerLift;
  }

  void main() {
    vec3 pos = position;
    float lx = pos.x;
    float lz = pos.z; // plane rotated -PI/2 -> local X = world X, local Z = world Z relative to mesh

    float h = terrainHeight(lx, lz);
    pos.y += h;

    // Analytical finite-difference normal (WebGL1 & WebGL2 safe)
    float eps = 1.25;
    float hR = terrainHeight(lx + eps, lz);
    float hL = terrainHeight(lx - eps, lz);
    float hF = terrainHeight(lx, lz + eps);
    float hB = terrainHeight(lx, lz - eps);
    vec3 n = normalize(vec3(hL - hR, eps * 2.0, hB - hF));

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    float worldZ = lz - 92.0;

    vNormal = normalize(mat3(modelMatrix) * n);
    vHeight = h;
    vDistFromRoad = abs(lx - roadCenterX(worldZ));
    vWorldPos = wp.xyz;
    vLocalX = lx;
    vLocalZ = worldZ;
    vScrollZ = worldZ - uScroll * 0.65;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CANYON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform float uMode;
  uniform float uBallHue;
  uniform float uSurge;

  varying vec3 vNormal;
  varying float vHeight;
  varying float vDistFromRoad;
  varying vec3 vWorldPos;
  varying float vLocalX;
  varying float vLocalZ;
  varying float vScrollZ;

  vec3 hsl2rgb(vec3 c) {
    vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
  }

  vec3 samplePalette(float phase) {
    float p = fract(phase);
    float w = 0.5 + 0.5 * sin(p * 6.2831853);
    if (uMode < 0.5) return hsl2rgb(vec3(p, 0.90, 0.56));
    if (uMode < 1.5) return hsl2rgb(vec3(0.50 + w * 0.36, 0.94, 0.56));
    if (uMode < 2.5) return hsl2rgb(vec3(fract(0.92 + w * 0.22), 0.92, 0.56));
    if (uMode < 3.5) return hsl2rgb(vec3(0.30 + w * 0.30, 0.90, 0.52));
    return hsl2rgb(vec3(fract(uBallHue + sin(p * 6.2831853) * 0.05), 0.90, 0.56));
  }

  void main() {
    float huePhase = uTime * 0.08 + vScrollZ * 0.0055;
    vec3 neon = samplePalette(huePhase);
    vec3 col;

    if (vHeight < 0.35) {
      // Reflective Twilight Valley Lake beneath the winding highway
      vec3 lakeBase = vec3(0.011, 0.015, 0.052);
      float ripple1 = sin(vScrollZ * 0.85 + uTime * 1.4 + sin(vLocalX * 0.35) * 1.5);
      float ripple2 = cos(vScrollZ * 1.65 - uTime * 1.1 + vLocalX * 0.22);
      float glint = smoothstep(0.55, 0.98, ripple1 * 0.6 + ripple2 * 0.4);

      // Shimmering reflection of the ringed twilight sun down the center valley
      float sunAlign = exp(-pow(vLocalX * 0.042, 2.0));
      vec3 sunReflect = mix(vec3(0.96, 0.34, 0.52), vec3(1.0, 0.78, 0.42), smoothstep(-160.0, -20.0, vLocalZ));

      // Subtle cool RGB bounce reflection near the road
      float roadGlow = exp(-vDistFromRoad * 0.11);

      col = lakeBase;
      col += sunReflect * sunAlign * (0.12 + glint * 0.22);
      col += neon * roadGlow * (0.14 + glint * 0.10 + uSurge * 0.10);
    } else {
      // Sculpted obsidian-indigo alpine mountain ridges
      vec3 N = normalize(vNormal);
      vec3 stone = vec3(0.015, 0.018, 0.058);

      // Warm twilight sun rim lighting hitting distant mountain crests
      vec3 sunDir = normalize(vec3(0.0, 0.42, -1.0));
      float sunDiff = max(0.0, dot(N, sunDir));
      vec3 sunRimCol = mix(vec3(0.75, 0.22, 0.58), vec3(1.0, 0.54, 0.42), clamp(vHeight / 26.0, 0.0, 1.0));

      // Cool RGB highway bounce on inner slopes facing the road
      vec3 inwardDir = normalize(vec3(-sign(vLocalX), 0.32, 0.15));
      float innerBounce = max(0.0, dot(N, inwardDir));

      // Delicate luminous ridge-crest & subtle elevation contour accents
      float crest = smoothstep(0.45, 0.88, 1.0 - N.y);
      float elevFade = smoothstep(1.5, 16.0, vHeight);
      float contour = smoothstep(0.06, 0.01, abs(fract(vHeight * 0.28) - 0.5));

      col = stone;
      col += sunRimCol * sunDiff * 0.34 * elevFade;
      col += neon * innerBounce * 0.24 * (0.5 + 0.5 * elevFade);
      col += mix(neon, sunRimCol, 0.45) * crest * elevFade * 0.18;
      col += neon * contour * elevFade * (0.09 + uSurge * 0.08);

      // Bright soft shore glow where mountain meets twilight lake
      float shore = smoothstep(1.8, 0.35, vHeight);
      col += mix(neon, vec3(0.65, 0.25, 0.72), 0.5) * shore * 0.28;
    }

    // Smooth twilight atmospheric horizon fog & radial edge fade
    float fog = smoothstep(75.0, 195.0, -vLocalZ);
    vec3 fogCol = vec3(0.055, 0.025, 0.135);
    col = mix(col, fogCol, fog);

    float edgeAlpha = smoothstep(104.0, 82.0, abs(vLocalX));
    float farAlpha = smoothstep(-207.0, -165.0, vLocalZ);
    gl_FragColor = vec4(col, edgeAlpha * farAlpha);
  }
`;

const MOTE_COUNT = 90;

export class SceneryManager {
  public readonly group = new THREE.Group();
  private readonly canyonUniforms: {
    uTime: { value: number };
    uScroll: { value: number };
    uMode: { value: number };
    uBallHue: { value: number };
    uSurge: { value: number };
    uCurveX: { value: number };
    uHillY: { value: number };
    uWaveAmpX: { value: number };
    uWaveAmpY: { value: number };
    uPhase: { value: number };
  };
  private readonly motes: THREE.Points;
  private readonly motePos: Float32Array;
  private readonly moteMat: THREE.PointsMaterial;
  private time = 0;
  private scrollDist = 0;

  constructor() {
    this.canyonUniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMode: { value: 0 },
      uBallHue: { value: 0.52 },
      uSurge: { value: 0 },
      uCurveX: { value: 0.55 },
      uHillY: { value: 0.22 },
      uWaveAmpX: { value: 2.0 },
      uWaveAmpY: { value: 1.2 },
      uPhase: { value: 0 },
    };

    const isMobile =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod|Android|Mobi/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const segX = isMobile ? 44 : 72;
    const segZ = isMobile ? 52 : 84;
    const geo = new THREE.PlaneGeometry(210, 230, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      vertexShader: CANYON_VERT,
      fragmentShader: CANYON_FRAG,
      uniforms: this.canyonUniforms,
      transparent: true,
      side: THREE.DoubleSide,
    });

    const canyonMesh = new THREE.Mesh(geo, mat);
    canyonMesh.position.set(0, -13.5, -92);
    canyonMesh.frustumCulled = false;
    this.group.add(canyonMesh);

    // Subtle atmospheric dust motes outside playable lane for speed & parallax
    this.motePos = new Float32Array(MOTE_COUNT * 3);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.motePos[i * 3] = side * (8.5 + Math.random() * 17.5);
      this.motePos[i * 3 + 1] = -5 + Math.random() * 20;
      this.motePos[i * 3 + 2] = -Math.random() * 172 + 12;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0x8ef7ff,
      map: createGlowTexture(),
      size: 0.38,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  public applyColors(_island: THREE.Color, _cloud: THREE.Color, _arch: THREE.Color): void {
    // Colors driven smoothly by RGB spectrum uniforms.
  }

  public update(
    dt: number,
    speed: number,
    curve: RoadCurve,
    rgbMode: RgbMode = 'rainbow',
    ballHue = 0.52,
    surgeActive = false,
  ): void {
    this.time += dt;
    this.scrollDist += speed * dt;

    const cp = curve.getCurveParams();
    this.canyonUniforms.uTime.value = this.time;
    this.canyonUniforms.uScroll.value = this.scrollDist;
    this.canyonUniforms.uMode.value = RGB_MODES.indexOf(rgbMode);
    this.canyonUniforms.uBallHue.value = ballHue;
    this.canyonUniforms.uSurge.value = THREE.MathUtils.lerp(
      this.canyonUniforms.uSurge.value,
      surgeActive ? 1.0 : 0.0,
      Math.min(1, dt * 4),
    );
    this.canyonUniforms.uCurveX.value = cp.curveX;
    this.canyonUniforms.uHillY.value = cp.hillY;
    this.canyonUniforms.uWaveAmpX.value = cp.waveAmpX;
    this.canyonUniforms.uWaveAmpY.value = cp.waveAmpY;
    this.canyonUniforms.uPhase.value = cp.phase;

    const moteStep = speed * dt * 0.85;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const iz = i * 3 + 2;
      this.motePos[iz] += moteStep;
      if (this.motePos[iz] > 14) {
        this.motePos[iz] = -160 - Math.random() * 14;
        const side = Math.random() < 0.5 ? -1 : 1;
        this.motePos[i * 3] = side * (8.5 + Math.random() * 17.5);
        this.motePos[i * 3 + 1] = -5 + Math.random() * 20;
      }
    }
    (this.motes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    sampleRgbColor(rgbMode, this.time * (surgeActive ? 0.34 : 0.12) + 0.1, ballHue, this.moteMat.color);
  }
}
