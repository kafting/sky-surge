import * as THREE from 'three';
import { createTrailTexture } from './textures';

interface Shard {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

const MAX_SHARDS = 160;
const MAX_RINGS = 10;
const RIBBON_POINTS = 34;

class RibbonTrail {
  public readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly uvs: Float32Array;
  private readonly colors: Float32Array;
  private readonly points: THREE.Vector3[] = [];
  private readonly halfWidth: number;
  private initialized = false;

  constructor(halfWidth: number) {
    this.halfWidth = halfWidth;
    for (let i = 0; i < RIBBON_POINTS; i++) {
      this.points.push(new THREE.Vector3(0, 0.12, i * 0.2));
    }

    this.positions = new Float32Array(RIBBON_POINTS * 2 * 3);
    this.uvs = new Float32Array(RIBBON_POINTS * 2 * 2);
    this.colors = new Float32Array(RIBBON_POINTS * 2 * 3);
    const indices: number[] = [];

    for (let i = 0; i < RIBBON_POINTS; i++) {
      const t = i / (RIBBON_POINTS - 1);
      const uvBase = i * 4;
      this.uvs[uvBase] = 0;
      this.uvs[uvBase + 1] = t;
      this.uvs[uvBase + 2] = 1;
      this.uvs[uvBase + 3] = t;
    }

    for (let i = 0; i < RIBBON_POINTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      map: createTrailTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  public reset(origin: THREE.Vector3): void {
    for (let i = 0; i < RIBBON_POINTS; i++) {
      this.points[i].set(origin.x, origin.y, origin.z + i * 0.18);
    }
    this.initialized = true;
  }

  public update(head: THREE.Vector3, dz: number, color: THREE.Color): void {
    if (!this.initialized) this.reset(head);

    for (let i = RIBBON_POINTS - 1; i > 0; i--) {
      this.points[i].copy(this.points[i - 1]);
      this.points[i].z += dz;
    }
    this.points[0].copy(head);

    for (let i = 0; i < RIBBON_POINTS; i++) {
      const t = i / (RIBBON_POINTS - 1);
      const fade = (1 - t) * (1 - t) * (1 - 0.35 * t);
      const w = this.halfWidth * (1 - t * 0.72);
      const p = this.points[i];
      const base = i * 6;

      this.positions[base] = p.x - w;
      this.positions[base + 1] = p.y;
      this.positions[base + 2] = p.z;
      this.positions[base + 3] = p.x + w;
      this.positions[base + 4] = p.y;
      this.positions[base + 5] = p.z;

      const r = color.r * fade;
      const g = color.g * fade;
      const b = color.b * fade;
      this.colors[base] = r;
      this.colors[base + 1] = g;
      this.colors[base + 2] = b;
      this.colors[base + 3] = r;
      this.colors[base + 4] = g;
      this.colors[base + 5] = b;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  public setVisible(v: boolean): void {
    this.mesh.visible = v;
  }
}

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private readonly instanced: THREE.InstancedMesh;
  private readonly shards: Shard[] = [];
  private readonly rings: ShockRing[] = [];
  private readonly dummy = new THREE.Object3D();
  private cursor = 0;
  private ringCursor = 0;

  private readonly ribbon = new RibbonTrail(0.54);

  constructor() {
    const geo = new THREE.SphereGeometry(0.14, 8, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, MAX_SHARDS);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_SHARDS; i++) {
      this.instanced.setMatrixAt(i, zero);
      this.instanced.setColorAt(i, white);
      this.shards.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
        life: 0,
        maxLife: 0.5,
        gravity: 18,
        color: new THREE.Color(0xffffff),
      });
    }
    this.group.add(this.instanced);
    this.group.add(this.ribbon.mesh);

    // Expanding 3D shockwave ring pool
    const ringGeo = new THREE.RingGeometry(0.35, 0.52, 32);
    for (let i = 0; i < MAX_RINGS; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(ringGeo, rMat);
      rMesh.visible = false;
      this.group.add(rMesh);
      this.rings.push({
        active: false,
        mesh: rMesh,
        mat: rMat,
        life: 0,
        maxLife: 0.38,
        maxScale: 3.2,
      });
    }
  }

  public setRibbonVisible(v: boolean): void {
    this.ribbon.setVisible(v);
  }

  public resetRibbon(pos: THREE.Vector3): void {
    this.ribbon.reset(pos);
  }

  public updateRibbon(pos: THREE.Vector3, dz: number, color: THREE.Color): void {
    this.ribbon.update(pos, dz, color);
  }

  public burst(x: number, y: number, z: number, colorHex: number, count = 12, speed = 8, scaleBase = 1): void {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      const s = this.shards[idx];
      this.cursor = (this.cursor + 1) % MAX_SHARDS;

      s.active = true;
      s.pos.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      s.vel.set(Math.cos(ang) * spd, 2.8 + Math.random() * spd * 0.75, Math.sin(ang) * spd + 3);
      s.scale = scaleBase * (0.65 + Math.random() * 0.85);
      s.life = 0;
      s.maxLife = 0.34 + Math.random() * 0.28;
      s.gravity = 18;
      s.color.setHex(colorHex);
      this.instanced.setColorAt(idx, s.color);
    }
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
  }

  public emitSpark(x: number, y: number, z: number, colorHex: number): void {
    const idx = this.cursor;
    const s = this.shards[idx];
    this.cursor = (this.cursor + 1) % MAX_SHARDS;

    s.active = true;
    s.pos.set(x + (Math.random() - 0.5) * 0.55, y + Math.random() * 0.25, z + 0.3);
    s.vel.set((Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 1.4, 4.2 + Math.random() * 2.2);
    s.scale = 0.34 + Math.random() * 0.28;
    s.life = 0;
    s.maxLife = 0.28 + Math.random() * 0.2;
    s.gravity = 1.6;
    s.color.setHex(colorHex);
    this.instanced.setColorAt(idx, s.color);
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
  }

  public burstRing(x: number, y: number, z: number, colorHex: number, maxScale = 3.2, vertical = false): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_RINGS;
    r.active = true;
    r.life = 0;
    r.maxLife = 0.38;
    r.maxScale = maxScale;
    r.mat.color.setHex(colorHex);
    r.mat.opacity = 0.92;
    r.mesh.position.set(x, y, z);
    r.mesh.rotation.set(vertical ? 0 : -Math.PI / 2, 0, 0);
    r.mesh.scale.setScalar(0.6);
    r.mesh.visible = true;
  }

  public clear(): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SHARDS; i++) {
      this.shards[i].active = false;
      this.instanced.setMatrixAt(i, zero);
    }
    this.instanced.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_SHARDS; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      dirty = true;

      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = s.life / s.maxLife;
      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);

      const sc = s.scale * (1 - t);
      this.dummy.position.copy(s.pos);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - (1 - t) * (1 - t);
      r.mesh.scale.setScalar(0.6 + eased * (r.maxScale - 0.6));
      r.mat.opacity = 0.92 * (1 - t);
    }
  }
}
