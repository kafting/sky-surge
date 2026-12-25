// Zero-dependency procedural PNG icon generator for Sky Surge
// Generates crisp opaque anti-aliased RGBA PNG icons at 180, 192, 512, and 1024px.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public');
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function encodePNG(width, height, rgb) {
  // Opaque 24-bit RGB PNG (required by Apple App Store for 1024x1024 icon!)
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (no alpha channel)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }
function blendOver(dst, r, g, b, a) {
  const inv = 1 - a;
  dst[0] = dst[0] * inv + r * a;
  dst[1] = dst[1] * inv + g * a;
  dst[2] = dst[2] * inv + b * a;
}
function addLight(dst, r, g, b, a) {
  dst[0] = Math.min(255, dst[0] + r * a);
  dst[1] = Math.min(255, dst[1] + g * a);
  dst[2] = Math.min(255, dst[2] + b * a);
}

function sampleIcon(u, v) {
  // u, v in [0, 1] — v=0 top, v=1 bottom
  // 1. Rich deep twilight indigo -> royal violet -> magenta-rose horizon sky
  const dst = [0, 0, 0];
  if (v < 0.56) {
    const t = v / 0.56;
    const t2 = t * t;
    dst[0] = lerp(11, 106, t2);
    dst[1] = lerp(14, 34, t2);
    dst[2] = lerp(48, 128, t);
  } else {
    const t = (v - 0.56) / 0.44;
    dst[0] = lerp(42, 10, t);
    dst[1] = lerp(18, 12, t);
    dst[2] = lerp(92, 42, t);
  }

  // Subtle twinkling stars in upper sky
  const stars = [
    [0.14, 0.14, 0.009], [0.84, 0.12, 0.011], [0.22, 0.28, 0.007],
    [0.78, 0.30, 0.008], [0.09, 0.36, 0.006], [0.91, 0.24, 0.007],
    [0.32, 0.09, 0.007], [0.68, 0.08, 0.008], [0.18, 0.42, 0.006],
    [0.86, 0.42, 0.006],
  ];
  for (const [sx, sy, sr] of stars) {
    const sd = Math.hypot(u - sx, v - sy);
    if (sd < sr * 2.5) {
      addLight(dst, 220, 244, 255, Math.exp(-(sd * sd) / (sr * sr * 0.5)) * 0.85);
    }
  }

  // 2. Iconic Ringed Synthwave Sun in upper center
  const sunX = 0.5, sunY = 0.33, sunR = 0.21;
  const sd = Math.hypot(u - sunX, v - sunY);
  // Wide atmospheric corona glow
  addLight(dst, 255, 84, 152, Math.exp(-sd * 4.8) * 0.52);

  // Back half of planetary ring (behind sun)
  const rdx = u - sunX, rdy = v - sunY;
  const tilt = -0.26;
  const rx = rdx * Math.cos(tilt) - rdy * Math.sin(tilt);
  const ry = rdx * Math.sin(tilt) + rdy * Math.cos(tilt);
  const ringEll = Math.hypot(rx, ry * 4.1);
  const ringMask = smoothstep(0.41, 0.385, ringEll) * smoothstep(0.255, 0.28, ringEll);
  if (ry < 0 && ringMask > 0.001) {
    const rt = clamp01((rx + 0.4) / 0.8);
    blendOver(dst, lerp(92, 255, rt), lerp(240, 128, rt), lerp(255, 220, rt), ringMask * 0.72);
  }

  // Sun disc with warm gold -> coral -> magenta gradient & crisp retro slices
  const sunMask = smoothstep(sunR + 0.008, sunR - 0.006, sd);
  if (sunMask > 0.001) {
    const ly = clamp01((v - (sunY - sunR)) / (sunR * 2));
    const sr = ly < 0.55 ? lerp(255, 255, ly / 0.55) : lerp(255, 255, (ly - 0.55) / 0.45);
    const sg = ly < 0.55 ? lerp(236, 120, ly / 0.55) : lerp(120, 44, (ly - 0.55) / 0.45);
    const sb = ly < 0.55 ? lerp(110, 118, ly / 0.55) : lerp(118, 148, (ly - 0.55) / 0.45);
    let sliceA = 1;
    if (ly > 0.56) {
      const band = Math.sin(ly * 42);
      sliceA = band > (ly - 0.56) * 0.8 - 0.15 ? 1 : 0;
    }
    blendOver(dst, sr, sg, sb, sunMask * sliceA);
  }

  // Front half of planetary ring (in front of sun)
  if (ry >= 0 && ringMask > 0.001) {
    const rt = clamp01((rx + 0.4) / 0.8);
    blendOver(dst, lerp(92, 255, rt), lerp(240, 148, rt), lerp(255, 228, rt), ringMask * 0.86);
  }

  // 3. Distant alpine silhouette mountains flanking the horizon
  if (v > 0.48 && v < 0.68) {
    const ridgeL = 0.565 - Math.max(0, 0.44 - u) * 0.18 - Math.sin(u * 26) * 0.018;
    const ridgeR = 0.565 - Math.max(0, u - 0.56) * 0.22 - Math.cos(u * 23) * 0.018;
    const ridge = Math.min(ridgeL, ridgeR);
    if (v > ridge) {
      blendOver(dst, 22, 16, 56, smoothstep(ridge, ridge + 0.008, v) * 0.94);
    }
  }

  // 4. Sweeping 3D Neon Perspective Highway (v from 0.54 down to 1.0)
  if (v >= 0.54) {
    const ht = (v - 0.54) / 0.46; // 0 horizon -> 1 bottom
    const roadHalfW = lerp(0.055, 0.49, Math.pow(ht, 1.08));
    const dx = Math.abs(u - 0.5);
    if (dx <= roadHalfW + 0.055) {
      const roadCore = smoothstep(roadHalfW + 0.005, roadHalfW - 0.005, dx);
      if (roadCore > 0.001) {
        // Dark obsidian glossy highway deck
        blendOver(dst, 14, 20, 52, roadCore);
        // Subtle inward neon bounce from rails
        const edgeGlow = Math.exp(-((roadHalfW - dx) / (roadHalfW * 0.28 + 0.01)));
        const rt = clamp01(u);
        addLight(dst, lerp(0, 255, rt), lerp(235, 62, rt), lerp(255, 196, rt), edgeGlow * 0.65 * roadCore);
        // Crisp dashed lane guides
        if (Math.abs(dx - roadHalfW * 0.34) < roadHalfW * 0.025) {
          const dash = Math.sin(1.0 / (ht + 0.14) * 3.8);
          if (dash > 0.05) addLight(dst, 220, 240, 255, 0.48 * roadCore);
        }
        // Subtle glowing cyan forward chevron
        const chevP = (ht * 3.2 + dx / (roadHalfW + 0.01) * 0.65) % 1;
        if (dx < roadHalfW * 0.55 && chevP > 0.44 && chevP < 0.54) {
          addLight(dst, 0, 229, 255, 0.28 * roadCore);
        }
      }
      // Bright glowing neon bumper rails!
      const railDist = Math.abs(dx - roadHalfW);
      const railW = lerp(0.008, 0.032, ht);
      const isLeft = u < 0.5;
      const rr = isLeft ? 0 : 255;
      const rg = isLeft ? 236 : 48;
      const rb = isLeft ? 255 : 168;
      addLight(dst, rr, rg, rb, Math.exp(-(railDist * railDist) / (railW * railW * 2.2)) * 0.95);
      if (railDist < railW * 0.7) {
        blendOver(dst, 240, 255, 255, smoothstep(railW * 0.7, railW * 0.2, railDist) * 0.85);
      }
    }
  }

  // 5. Silky glowing plasma trail beneath the hero ball
  if (v > 0.72) {
    const tt = (v - 0.72) / 0.28;
    const tw = lerp(0.095, 0.04, tt);
    const tx = Math.abs(u - 0.5);
    addLight(dst, 0, 232, 255, Math.exp(-(tx * tx) / (tw * tw * 0.6)) * (1 - tt * 0.55) * 0.88);
  }

  // 6. Hero Crystal Ball floor halo & glossy shadow
  const bCx = 0.5, bCy = 0.64, bR = 0.205;
  const fdx = (u - bCx) / 0.28;
  const fdy = (v - 0.82) / 0.075;
  const fd = Math.hypot(fdx, fdy);
  if (fd < 1.5) {
    addLight(dst, 0, 235, 255, Math.exp(-fd * fd * 1.8) * 0.75);
    const fRing = Math.abs(fd - 0.88);
    if (fRing < 0.14) addLight(dst, 140, 250, 255, (1 - fRing / 0.14) * 0.7);
  }

  // 7. Hero Glossy Cyan Crystal Marble Sphere with Orbital Neon Ring
  const odx = u - bCx, ody = v - bCy;
  const otilt = 0.42;
  const orx = odx * Math.cos(otilt) - ody * Math.sin(otilt);
  const ory = odx * Math.sin(otilt) + ody * Math.cos(otilt);
  const orbEll = Math.hypot(orx, ory * 3.15);
  const orbRingDist = Math.abs(orbEll - 0.305);

  // Back arc of orbital ring
  if (ory < 0 && orbRingDist < 0.045) {
    addLight(dst, 255, 224, 96, Math.exp(-orbRingDist * 45) * 0.85);
    if (orbRingDist < 0.018) blendOver(dst, 255, 248, 200, smoothstep(0.018, 0.008, orbRingDist));
  }

  // Sphere body with 3D lighting, studio specular & rim reflections
  const bd = Math.hypot(odx, ody);
  const ballMask = smoothstep(bR + 0.006, bR - 0.005, bd);
  if (ballMask > 0.001) {
    const nx = odx / bR;
    const ny = ody / bR;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));

    // Base rich cyan-aqua crystal tone
    let sr = lerp(4, 30, nz);
    let sg = lerp(128, 240, nz);
    let sb = lerp(196, 255, nz);

    // Subtle key light from top-left-front
    const keyDot = Math.max(0, nx * -0.45 + ny * -0.58 + nz * 0.68);
    sr += keyDot * 70;
    sg += keyDot * 80;
    sb += keyDot * 60;

    // Fresnel cyan-white & magenta rim bounce
    const fresnel = Math.pow(1 - nz, 2.2);
    if (nx > 0) {
      sr += fresnel * 195 * nx;
      sg += fresnel * 52 * nx;
      sb += fresnel * 175 * nx;
    } else {
      sr += fresnel * 80;
      sg += fresnel * 220;
      sb += fresnel * 255;
    }

    // Crisp glossy clearcoat specular highlight disc
    const specDot = Math.max(0, nx * -0.36 + ny * -0.54 + nz * 0.76);
    const spec = Math.pow(specDot, 22) * 0.95 + Math.pow(specDot, 6) * 0.25;
    sr += spec * 255;
    sg += spec * 255;
    sb += spec * 255;

    // Subtle dark chrome meridian groove showing rolling arcade identity
    const eqDist = Math.abs(Math.sin(nx * 2.2 + 0.15));
    if (eqDist < 0.085) {
      const groove = smoothstep(0.085, 0.03, eqDist) * 0.45;
      sr = lerp(sr, 24, groove);
      sg = lerp(sg, 36, groove);
      sb = lerp(sb, 68, groove);
    }

    blendOver(dst, Math.min(255, sr), Math.min(255, sg), Math.min(255, sb), ballMask);
  }

  // Front arc of orbital ring
  if (ory >= 0 && orbRingDist < 0.045) {
    addLight(dst, 255, 212, 72, Math.exp(-orbRingDist * 40) * 0.92);
    if (orbRingDist < 0.019) blendOver(dst, 255, 250, 216, smoothstep(0.019, 0.008, orbRingDist));
  }

  return dst;
}

function generate(size, filename) {
  const buf = Buffer.alloc(size * size * 3);
  const offsets = [0.25, 0.75];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const c = sampleIcon((x + ox) / size, (y + oy) / size);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const idx = (y * size + x) * 3;
      buf[idx] = Math.min(255, Math.round(r * 0.25));
      buf[idx + 1] = Math.min(255, Math.round(g * 0.25));
      buf[idx + 2] = Math.min(255, Math.round(b * 0.25));
    }
  }
  const png = encodePNG(size, size, buf);
  fs.writeFileSync(path.join(outDir, filename), png);
  console.log(`Generated ${filename} (${size}x${size}, ${png.length} bytes, opaque RGB)`);
}

generate(180, 'apple-touch-icon.png');
generate(192, 'icon-192.png');
generate(512, 'icon-512.png');
generate(1024, 'icon-1024.png');
