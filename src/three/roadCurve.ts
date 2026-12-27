import * as THREE from 'three';

export type TrackEventKind = 'none' | 'inverted' | 'corkscrew' | 'tunnel' | 'drop';

export interface CurveSample {
  x: number;
  y: number;
  slopeX: number;
  slopeY: number;
  bank: number;
}

interface CurveProfile {
  curveX: number;
  hillY: number;
  waveAmpX: number;
  waveAmpY: number;
}

interface TrackEventDef {
  kind: Exclude<TrackEventKind, 'none'>;
  startDist: number;
  length: number;
  dir: number;
}

const EVENT_ORDER: Array<Exclude<TrackEventKind, 'none'>> = [
  'tunnel',
  'inverted',
  'drop',
  'corkscrew',
];

const EVENT_LENGTHS: Record<Exclude<TrackEventKind, 'none'>, number> = {
  inverted: 145,
  corkscrew: 105,
  tunnel: 120,
  drop: 115,
};

const PROFILES: CurveProfile[] = [
  { curveX: 0.72, hillY: 0.34, waveAmpX: 2.2, waveAmpY: 1.4 },
  { curveX: -0.78, hillY: -0.38, waveAmpX: 2.6, waveAmpY: 1.6 },
  { curveX: 0.14, hillY: 0.16, waveAmpX: 4.0, waveAmpY: 2.4 },
  { curveX: 0.9, hillY: -0.45, waveAmpX: 1.8, waveAmpY: 2.0 },
  { curveX: -0.68, hillY: 0.48, waveAmpX: 2.8, waveAmpY: 1.8 },
];

/**
 * Smooth 3D spline center-line with dynamic rollercoaster & bullet-train set-pieces:
 * - inverted: roll smoothly upside-down (180°), ride inverted, roll back upright
 * - corkscrew: snappy full 360° barrel roll
 * - tunnel: focused high-speed bullet-train corridor with neon overhead arches
 * - drop: dramatic rollercoaster crest & steep plunge
 * Anchored precisely at (0, 0) with zero relative twist when z = 0 so collision math is exact!
 */
export class RoadCurve {
  private curveX = 0.55;
  private hillY = 0.22;
  private waveAmpX = 2.0;
  private waveAmpY = 1.2;

  private targetCurveX = 0.55;
  private targetHillY = 0.22;
  private targetWaveAmpX = 2.0;
  private targetWaveAmpY = 1.2;

  private phase = 0;
  private switchTimer = 0;
  private profileIdx = 0;

  private isPlaying = false;
  private travelDist = 0;
  private eventOrderIdx = 0;
  private nextEvent: TrackEventDef = { kind: 'tunnel', startDist: 85, length: 120, dir: 1 };
  private lastActiveEvent: TrackEventKind = 'none';
  private pendingEventStart: TrackEventKind | null = null;
  private corkscrewCompletedFlag = false;
  private tunnelBlend = 0;

  public reset(isTitle = false): void {
    this.phase = 0;
    this.switchTimer = 0;
    this.isPlaying = !isTitle;
    this.travelDist = 0;
    this.eventOrderIdx = 0;
    this.nextEvent = { kind: 'tunnel', startDist: 85, length: EVENT_LENGTHS.tunnel, dir: 1 };
    this.lastActiveEvent = 'none';
    this.pendingEventStart = null;
    this.corkscrewCompletedFlag = false;
    this.tunnelBlend = 0;

    if (isTitle) {
      this.curveX = this.targetCurveX = 0.62;
      this.hillY = this.targetHillY = 0.26;
      this.waveAmpX = this.targetWaveAmpX = 2.4;
      this.waveAmpY = this.targetWaveAmpY = 1.2;
      return;
    }
    this.profileIdx = 0;
    this.curveX = this.targetCurveX = 0.4;
    this.hillY = this.targetHillY = 0.14;
    this.waveAmpX = this.targetWaveAmpX = 2.0;
    this.waveAmpY = this.targetWaveAmpY = 1.0;
  }

  public update(dt: number, speed: number, isPlaying: boolean): void {
    this.isPlaying = isPlaying;
    this.phase += dt * (speed * 0.036);

    if (isPlaying) {
      this.travelDist += speed * dt;
      const curEv = this.getActiveEvent();

      if (curEv !== 'none' && curEv !== this.lastActiveEvent) {
        this.pendingEventStart = curEv;
      }
      this.lastActiveEvent = curEv;

      if (this.travelDist > this.nextEvent.startDist + this.nextEvent.length) {
        if (this.nextEvent.kind === 'inverted' || this.nextEvent.kind === 'corkscrew') {
          this.corkscrewCompletedFlag = true;
        }
        this.eventOrderIdx = (this.eventOrderIdx + 1) % EVENT_ORDER.length;
        const nextKind = EVENT_ORDER[this.eventOrderIdx];
        const gap = 105 + Math.random() * 40;
        this.nextEvent = {
          kind: nextKind,
          startDist: this.travelDist + gap,
          length: EVENT_LENGTHS[nextKind],
          dir: -this.nextEvent.dir,
        };
      }

      this.switchTimer += dt * speed;
      if (this.switchTimer > 115) {
        this.switchTimer = 0;
        this.profileIdx = (this.profileIdx + 1) % PROFILES.length;
        const p = PROFILES[this.profileIdx];
        this.targetCurveX = p.curveX;
        this.targetHillY = p.hillY;
        this.targetWaveAmpX = p.waveAmpX;
        this.targetWaveAmpY = p.waveAmpY;
      }
    }

    const activeNow = this.getActiveEvent();
    const targetTunnel = activeNow === 'tunnel' ? 1.0 : 0.0;
    this.tunnelBlend = THREE.MathUtils.lerp(this.tunnelBlend, targetTunnel, Math.min(1, dt * 3.2));

    let desiredCurveX = this.targetCurveX;
    let desiredHillY = this.targetHillY;
    let desiredWaveX = this.targetWaveAmpX;
    let desiredWaveY = this.targetWaveAmpY;

    if (activeNow === 'tunnel') {
      // Straighten lateral sway slightly into a crisp bullet-train speed corridor
      desiredCurveX *= 0.25;
      desiredWaveX *= 0.3;
    } else if (activeNow === 'drop') {
      const u = THREE.MathUtils.clamp(
        (this.travelDist - this.nextEvent.startDist) / this.nextEvent.length,
        0,
        1,
      );
      // Steep climb up the crest, then thrilling rollercoaster plunge!
      desiredHillY = u < 0.38 ? 0.88 : -0.95;
      desiredWaveY = 2.6;
    }

    const k = Math.min(1, dt * (activeNow === 'drop' || activeNow === 'tunnel' ? 1.65 : 0.65));
    this.curveX = THREE.MathUtils.lerp(this.curveX, desiredCurveX, k);
    this.hillY = THREE.MathUtils.lerp(this.hillY, desiredHillY, k);
    this.waveAmpX = THREE.MathUtils.lerp(this.waveAmpX, desiredWaveX, k);
    this.waveAmpY = THREE.MathUtils.lerp(this.waveAmpY, desiredWaveY, k);
  }

  public getActiveEvent(): TrackEventKind {
    if (!this.isPlaying) return 'none';
    if (
      this.travelDist >= this.nextEvent.startDist &&
      this.travelDist <= this.nextEvent.startDist + this.nextEvent.length
    ) {
      return this.nextEvent.kind;
    }
    return 'none';
  }

  public consumeEventStart(): TrackEventKind | null {
    if (!this.pendingEventStart) return null;
    const ev = this.pendingEventStart;
    this.pendingEventStart = null;
    return ev;
  }

  public getTunnelIntensity(): number {
    return this.tunnelBlend;
  }

  public getDropPitch(): number {
    if (this.getActiveEvent() !== 'drop') return 0;
    const u = THREE.MathUtils.clamp(
      (this.travelDist - this.nextEvent.startDist) / this.nextEvent.length,
      0,
      1,
    );
    return u < 0.38 ? 0.38 : -0.55;
  }

  private rollAtDist(d: number): number {
    const { kind, startDist, length, dir } = this.nextEvent;
    if (kind !== 'corkscrew' && kind !== 'inverted') return 0;
    if (d <= startDist || d >= startDist + length) return 0;
    const u = (d - startDist) / length;

    if (kind === 'corkscrew') {
      const ease = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2);
      return dir * Math.PI * 2 * ease;
    }

    // Inverted rollercoaster ride: roll 0->PI (first 25%), hold upside-down (middle 50%), roll PI->2*PI (final 25%)
    if (u < 0.25) {
      const t = u / 0.25;
      const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
      return dir * Math.PI * s;
    }
    if (u <= 0.75) {
      return dir * Math.PI;
    }
    const t = (u - 0.75) / 0.25;
    const s = 0.5 - 0.5 * Math.cos(t * Math.PI);
    return dir * (Math.PI + Math.PI * s);
  }

  public getWorldRoll(): number {
    return this.isPlaying ? this.rollAtDist(this.travelDist) : 0;
  }

  public getRollVelocity(speed: number): number {
    if (!this.isPlaying) return 0;
    const d = this.travelDist;
    const r0 = this.rollAtDist(Math.max(0, d - 0.5));
    const r1 = this.rollAtDist(d + 0.5);
    return (r1 - r0) * speed;
  }

  public isCorkscrewActive(): boolean {
    const ev = this.getActiveEvent();
    return ev === 'corkscrew' || ev === 'inverted';
  }

  public consumeCorkscrewComplete(): boolean {
    if (!this.corkscrewCompletedFlag) return false;
    this.corkscrewCompletedFlag = false;
    return true;
  }

  public rawX(z: number): number {
    const t = z / 82;
    const t2 = t * t;
    return this.curveX * t2 * 22 + Math.sin(t * 2.9 + this.phase) * t2 * this.waveAmpX;
  }

  public rawY(z: number): number {
    const t = z / 82;
    const t2 = t * t;
    return this.hillY * t2 * 13 + Math.cos(t * 2.5 + this.phase * 0.8) * t2 * this.waveAmpY;
  }

  public sample(z: number): CurveSample {
    const x = this.rawX(z);
    const y = this.rawY(z);
    const slopeX = this.rawX(z - 0.5) - this.rawX(z + 0.5);
    const slopeY = this.rawY(z - 0.5) - this.rawY(z + 0.5);
    const t = Math.min(1, Math.abs(z) / 70);
    const baseBank = THREE.MathUtils.clamp(-this.curveX * t * 0.16, -0.18, 0.18);
    const relTwist = this.isPlaying
      ? this.rollAtDist(Math.max(0, this.travelDist - z)) - this.rollAtDist(this.travelDist)
      : 0;
    return { x, y, slopeX, slopeY, bank: baseBank + relTwist };
  }

  public getHeadingBank(): number {
    return THREE.MathUtils.clamp(-this.curveX * 0.12, -0.15, 0.15);
  }

  public getCurveParams(): {
    curveX: number;
    hillY: number;
    waveAmpX: number;
    waveAmpY: number;
    phase: number;
  } {
    return {
      curveX: this.curveX,
      hillY: this.hillY,
      waveAmpX: this.waveAmpX,
      waveAmpY: this.waveAmpY,
      phase: this.phase,
    };
  }

  public placeOnRoad(
    obj: THREE.Object3D,
    localX: number,
    localY: number,
    z: number,
    alignPitch = false,
  ): CurveSample {
    const s = this.sample(z);
    const cosB = Math.cos(s.bank);
    const sinB = Math.sin(s.bank);
    obj.position.set(
      s.x + localX * cosB - localY * sinB,
      s.y + localX * sinB + localY * cosB,
      z,
    );
    obj.rotation.order = 'ZYX';
    obj.rotation.z = s.bank;
    obj.rotation.y = Math.atan2(-s.slopeX, 1);
    obj.rotation.x = alignPitch ? Math.atan2(s.slopeY, 1) : 0;
    return s;
  }
}
