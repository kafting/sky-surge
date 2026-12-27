import * as THREE from 'three';
import { RgbMode, ZoneTheme } from '../types';
import { RGB_MODES } from './rgbSpectrum';
import { createGlowTexture } from './textures';

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMode;
  uniform float uBallHue;
  uniform float uSurge;
  varying vec3 vWorldPos;

  vec3 hsl2rgb(vec3 c) {
    vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
  }

  vec3 samplePalette(float phase) {
    float p = fract(phase);
    float w = 0.5 + 0.5 * sin(p * 6.2831853);
    if (uMode < 0.5) return hsl2rgb(vec3(p, 0.90, 0.58));
    if (uMode < 1.5) return hsl2rgb(vec3(0.52 + w * 0.34, 0.94, 0.56));
    if (uMode < 2.5) return hsl2rgb(vec3(fract(0.92 + w * 0.20), 0.92, 0.56));
    if (uMode < 3.5) return hsl2rgb(vec3(0.32 + w * 0.28, 0.90, 0.50));
    return hsl2rgb(vec3(fract(uBallHue + sin(p * 6.2831853) * 0.06), 0.90, 0.56));
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = dir.y;

    float modePhase = uTime * 0.045;
    vec3 accentA = samplePalette(modePhase);
    vec3 accentB = samplePalette(modePhase + 0.32);
    vec3 accentC = samplePalette(modePhase + 0.62);

    // Rich jewel-toned royal indigo -> deep cosmic violet -> luminous twilight horizon (linear space for ACES)
    vec3 zenithCol = vec3(0.008, 0.012, 0.055);
    vec3 midCol = mix(vec3(0.032, 0.016, 0.115), accentB * 0.12, 0.30);
    vec3 horizonCol = mix(vec3(0.11, 0.032, 0.21), accentA * 0.26, 0.34);
    vec3 bottomCol = vec3(0.005, 0.008, 0.032);

    vec3 col;
    if (h >= 0.0) {
      float t1 = smoothstep(0.0, 0.28, h);
      float t2 = pow(max(0.0001, clamp((h - 0.18) / 0.82, 0.0, 1.0)), 0.78);
      col = mix(horizonCol, midCol, t1);
      col = mix(col, zenithCol, t2);
    } else {
      col = mix(horizonCol * 0.78, bottomCol, pow(max(0.0001, clamp(-h, 0.0, 1.0)), 0.55));
    }

    // Soft atmospheric horizon band glow
    float horizGlow = exp(-abs(h - 0.02) * 8.0) * smoothstep(0.6, -0.4, dir.z);
    col += mix(vec3(0.28, 0.08, 0.44), accentA * 0.7, 0.38) * horizGlow * 0.28;

    // Two layered animated Aurora Borealis ribbons in the upper twilight sky
    if (h > 0.06) {
      float az = atan(dir.x, -dir.z);
      float wave1 = 0.34 + sin(az * 2.6 + uTime * 0.16) * 0.085 + sin(az * 5.2 - uTime * 0.11) * 0.03;
      float band1 = exp(-pow((h - wave1) * 8.5, 2.0));
      float shimmer1 = 0.65 + 0.35 * sin(az * 9.0 + uTime * 0.42);
      vec3 auroraCol1 = mix(vec3(0.05, 0.88, 0.92), accentA, 0.38);

      float wave2 = 0.50 + cos(az * 2.1 - uTime * 0.13) * 0.095 + sin(az * 4.0 + uTime * 0.09) * 0.035;
      float band2 = exp(-pow((h - wave2) * 7.2, 2.0));
      float shimmer2 = 0.6 + 0.4 * sin(az * 7.5 - uTime * 0.34);
      vec3 auroraCol2 = mix(vec3(0.86, 0.24, 0.88), accentC, 0.35);

      float skyMask = smoothstep(0.06, 0.18, h) * smoothstep(0.88, 0.58, h);
      float frontMask = smoothstep(0.45, -0.25, dir.z);
      col += auroraCol1 * band1 * shimmer1 * skyMask * frontMask * (0.28 + uSurge * 0.14);
      col += auroraCol2 * band2 * shimmer2 * skyMask * frontMask * (0.22 + uSurge * 0.12);
    }

    // Complete 3D-lit Saturn in upper-center twilight sky (back ring -> whole sphere -> front ring)
    vec3 sunDir = normalize(vec3(0.0, 0.25, -1.0));
    float cosAng = dot(dir, sunDir);
    float ang = acos(clamp(cosAng, -1.0, 1.0));
    float sunRadius = 0.122;

    // Soft atmospheric twilight corona behind Saturn
    float corona = exp(-ang * 6.8);
    vec3 coronaCol = mix(vec3(0.86, 0.28, 0.56), accentA * 0.72, 0.28);
    col += coronaCol * corona * 0.26;

    // Compute local tangent coordinates & tilted planetary ring
    vec3 rightAxis = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
    vec3 upAxis = cross(sunDir, rightAxis);
    vec3 rel = dir - sunDir * cosAng;
    float lx = dot(rel, rightAxis);
    float ly = dot(rel, upAxis);

    float tilt = 0.28;
    float rx = lx * cos(tilt) - ly * sin(tilt);
    float ry = lx * sin(tilt) + ly * cos(tilt);
    float ringDist = length(vec2(rx, ry * 4.2));
    float outerRing = smoothstep(0.248, 0.236, ringDist) * smoothstep(0.152, 0.164, ringDist);
    // Crisp Cassini division gap for authentic Saturn silhouette
    float cassini = 1.0 - smoothstep(0.008, 0.002, abs(ringDist - 0.204));
    float ringMask = outerRing * cassini;
    float ringBand = 0.72 + 0.28 * sin(ringDist * 165.0);
    float ringInFront = step(0.0, -ry);
    float sunDiscMask = smoothstep(sunRadius + 0.004, sunRadius - 0.003, ang);

    vec3 ringCol = mix(
      vec3(0.54, 0.90, 1.0),
      mix(vec3(1.0, 0.86, 0.64), vec3(1.0, 0.48, 0.82), smoothstep(-0.08, 0.24, rx)),
      smoothstep(-0.24, 0.12, rx)
    );
    ringCol *= (0.85 + 0.25 * ringBand);

    // Layer 1: Back half of the ring (cleanly behind the sphere)
    if (cosAng > 0.5 && ringInFront < 0.5) {
      float backAlpha = ringMask * (1.0 - sunDiscMask) * 0.78;
      col = mix(col, ringCol * 0.82, backAlpha);
    }

    // Layer 2: Whole unbroken 3D-shaded Saturn sphere
    if (sunDiscMask > 0.001 && cosAng > 0.5) {
      float nx = lx / sunRadius;
      float ny = ly / sunRadius;
      float r2 = nx * nx + ny * ny;
      float nz = sqrt(max(0.0, 1.0 - r2));
      vec3 N = normalize(vec3(nx, ny, nz));

      // Equatorial cloud bands tilted slightly to match the ring
      float bandCoord = (ry / sunRadius) * 5.2;
      float stripe1 = 0.5 + 0.5 * sin(bandCoord * 3.1 + sin(rx * 18.0) * 0.22);
      float stripe2 = 0.5 + 0.5 * cos(bandCoord * 6.4 - 0.8);

      vec3 poleCol = vec3(0.42, 0.22, 0.56);
      vec3 midBand = vec3(0.96, 0.58, 0.42);
      vec3 creamBand = vec3(1.0, 0.88, 0.56);
      vec3 planetCol = mix(midBand, creamBand, stripe1 * 0.65 + stripe2 * 0.2);
      float polarFade = smoothstep(0.42, 0.96, abs(ry / sunRadius));
      planetCol = mix(planetCol, poleCol, polarFade * 0.55);

      // Subtle shadow cast by the rings onto the planet's equator
      float ringShadow = 1.0 - smoothstep(0.11, 0.015, abs(ry + 0.014)) * 0.28;
      planetCol *= ringShadow;

      // 3D directional lighting + gentle limb darkening + warm top-left crescent rim
      vec3 lightDir = normalize(vec3(-0.38, 0.52, 0.76));
      float diff = max(0.0, dot(N, lightDir));
      float limb = pow(max(0.0, nz), 0.48);
      float fresnel = pow(1.0 - nz, 2.6);
      vec3 shaded = planetCol * (0.34 + 0.78 * diff) * (0.68 + 0.32 * limb);
      shaded += vec3(1.0, 0.84, 0.66) * fresnel * (0.18 + 0.25 * diff);

      col = mix(col, shaded, sunDiscMask);
    }

    // Layer 3: Front half of the ring (cleanly in front of Saturn)
    if (cosAng > 0.5 && ringInFront > 0.5) {
      float frontAlpha = ringMask * 0.9;
      col = mix(col, ringCol, frontAlpha);
    }

    // Gentle Fever rainbow shimmer tint
    if (uSurge > 0.01) {
      col += samplePalette(uTime * 0.4 + h * 0.5) * uSurge * 0.09;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class SkyBackdrop {
  public readonly group = new THREE.Group();
  private readonly uniforms = {
    uTime: { value: 0 },
    uMode: { value: 0 },
    uBallHue: { value: 0.52 },
    uSurge: { value: 0 },
  };
  private readonly starsNear: THREE.Points;
  private readonly starsFar: THREE.Points;
  private readonly starMatNear: THREE.PointsMaterial;
  private readonly starMatFar: THREE.PointsMaterial;
  private time = 0;

  constructor(_initialTheme?: ZoneTheme) {
    const domeGeo = new THREE.SphereGeometry(260, 40, 24);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.group.add(new THREE.Mesh(domeGeo, domeMat));

    const glowTex = createGlowTexture();
    const buildStarLayer = (count: number, minR: number, maxR: number, size: number, opacity: number) => {
      const pos = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color(0xffffff),
        new THREE.Color(0xc8f6ff),
        new THREE.Color(0xe6d4ff),
        new THREE.Color(0xffe6a8),
      ];
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(-0.2 + Math.random() * 1.18);
        const r = minR + Math.random() * (maxR - minR);
        pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        pos[i * 3 + 1] = r * Math.cos(phi);
        pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

        const base = palette[i % palette.length];
        const bright = 0.55 + Math.random() * 0.45;
        colors[i * 3] = base.r * bright;
        colors[i * 3 + 1] = base.g * bright;
        colors[i * 3 + 2] = base.b * bright;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        map: glowTex,
        size,
        vertexColors: true,
        transparent: true,
        alphaTest: 0.01,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      return { pts: new THREE.Points(geo, mat), mat };
    };

    const far = buildStarLayer(280, 210, 238, 1.9, 0.72);
    this.starsFar = far.pts;
    this.starMatFar = far.mat;
    this.group.add(this.starsFar);

    const near = buildStarLayer(140, 175, 205, 3.1, 0.85);
    this.starsNear = near.pts;
    this.starMatNear = near.mat;
    this.group.add(this.starsNear);
  }

  public blendToward(
    _top: THREE.Color,
    _horizon: THREE.Color,
    _bottom: THREE.Color,
    _sun: THREE.Color,
    _starOpacity: number,
  ): void {
    // Atmosphere is driven dynamically by RGB mode & aurora shader uniforms.
  }

  public update(
    dt: number,
    _speed: number,
    surgeActive = false,
    rgbMode: RgbMode = 'rainbow',
    ballHue = 0.52,
  ): void {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    this.uniforms.uMode.value = RGB_MODES.indexOf(rgbMode);
    this.uniforms.uBallHue.value = ballHue;
    this.uniforms.uSurge.value = THREE.MathUtils.lerp(
      this.uniforms.uSurge.value,
      surgeActive ? 1.0 : 0.0,
      Math.min(1, dt * 4),
    );

    this.starsFar.rotation.z += dt * 0.008;
    this.starsNear.rotation.z -= dt * 0.014;
    this.starMatFar.opacity = 0.65 + Math.sin(this.time * 1.4) * 0.1;
    this.starMatNear.opacity = 0.74 + Math.sin(this.time * 2.1 + 1.2) * 0.14;
  }
}
