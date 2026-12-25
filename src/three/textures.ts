import * as THREE from 'three';

export function createDeckTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#263145';
  ctx.fillRect(0, 0, w, h);

  const laneCenters = [w * 0.168, w * 0.5, w * 0.832];
  for (const cx of laneCenters) {
    ctx.fillStyle = 'rgba(20, 26, 38, 0.55)';
    ctx.fillRect(cx - 115, 0, 230, h);

    ctx.fillStyle = 'rgba(130, 152, 186, 0.2)';
    for (let y = 0; y < h; y += 128) {
      ctx.fillRect(cx - 98, y + 48, 196, 18);
    }

    ctx.fillStyle = 'rgba(195, 212, 235, 0.36)';
    ctx.fillRect(cx - 72, 0, 8, h);
    ctx.fillRect(cx + 64, 0, 8, h);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  for (const lx of [Math.floor(w * 0.333), Math.floor(w * 0.667)]) {
    for (let y = 24; y < h; y += 160) {
      ctx.fillRect(lx - 7, y, 14, 96);
    }
  }

  ctx.fillStyle = '#e8eef7';
  ctx.fillRect(0, 0, 20, h);
  ctx.fillRect(w - 20, 0, 20, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarrierStripeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#e82538';
  for (let i = -size; i < size * 2; i += 80) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 40, 0);
    ctx.lineTo(i - size + 40, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#991122';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTrainFrontTexture(colorHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#1f2633';
  ctx.fillRect(0, 200, size, 56);

  ctx.fillStyle = '#ffdf4d';
  ctx.fillRect(0, 162, size, 20);

  ctx.fillStyle = '#1b314d';
  ctx.beginPath();
  ctx.roundRect(28, 36, 200, 96, 18);
  ctx.fill();

  ctx.fillStyle = 'rgba(180, 232, 255, 0.35)';
  ctx.beginPath();
  ctx.moveTo(48, 36);
  ctx.lineTo(106, 36);
  ctx.lineTo(66, 132);
  ctx.lineTo(28, 132);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff5b8';
  ctx.beginPath();
  ctx.arc(54, 172, 18, 0, Math.PI * 2);
  ctx.arc(202, 172, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoostTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#063d22';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#2eff8a';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);

  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const y = 76 + i * 74;
    ctx.strokeStyle = i === 0 ? '#ffffff' : i === 1 ? '#5effa3' : '#1eff6e';
    ctx.beginPath();
    ctx.moveTo(36, y + 36);
    ctx.lineTo(size / 2, y - 34);
    ctx.lineTo(size - 36, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRampTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Sleek dark-obsidian holographic pad
  const bg = ctx.createLinearGradient(0, 0, size, 0);
  bg.addColorStop(0, '#071c28');
  bg.addColorStop(0.5, '#0a2a38');
  bg.addColorStop(1, '#071c28');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal holo scanlines
  ctx.fillStyle = 'rgba(30, 255, 190, 0.08)';
  for (let y = 0; y < size; y += 16) {
    ctx.fillRect(0, y, size, 4);
  }

  // Glowing side rails
  ctx.fillStyle = '#1effb2';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);
  ctx.fillStyle = '#bffff0';
  ctx.fillRect(4, 0, 6, size);
  ctx.fillRect(size - 10, 0, 6, size);

  // Crisp luminous upward chevrons (repeating seamlessly!)
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const y = 76 + i * 128;
    ctx.shadowColor = '#1effb2';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = i === 0 ? '#d6fff4' : '#26ffc4';
    ctx.beginPath();
    ctx.moveTo(42, y + 36);
    ctx.lineTo(size / 2, y - 34);
    ctx.lineTo(size - 42, y + 36);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTrailTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, size, 0);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.5, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.78, 'rgba(255,255,255,0.28)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShadowBlobTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

export function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}
