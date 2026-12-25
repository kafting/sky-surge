import * as THREE from 'three';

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

interface CorkscrewDef {
  startDist: number;
  length: number;
  dir: number;
}

const PROFILES: CurveProfile[] = [
  { curveX: 0.72, hillY: 0.34, waveAmpX: 2.2, waveAmpY: 1.4 },
  { curveX: -0.78, hillY: -0.38, waveAmpX: 2.6, waveAmpY: 1.6 },
  { curveX: 0.14, hillY: 0.16, waveAmpX: 4.0, waveAmpY: 2.4 },
  { curveX: 0.9, hillY: -0.45, waveAmpX: 1.8, waveAmpY: 2.0 },
  { curveX: -0.68, hillY: 0.48, waveAmpX: 2.8, waveAmpY: 1.8 },
];

/**
 * Smooth 3D spline center-line with scheduled C2-continuous 360° Corkscrew barrel rolls.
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
  private corkscrew: CorkscrewDef = { startDist: 175, length: 115, dir: 1 };
  private corkscrewCompletedFlag = false;

  public reset(isTitle = false): void {
    this.phase = 0;
    this.switchTimer = 0;
    this.isPlaying = !isTitle;
    this.travelDist = 0;
    this.corkscrew = { startDist: 175, length: 115, dir: 1 };
    this.corkscrewCompletedFlag = false;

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
      if (this.travelDist > this.corkscrew.startDist + this.corkscrew.length) {
        this.corkscrewCompletedFlag = true;
        this.corkscrew = {
          startDist: this.travelDist + 165 + Math.random() * 85,
          length: 115,
          dir: -this.corkscrew.dir,
        };
      }

      this.switchTimer += dt * speed;
      if (this.switchTimer > 125) {
        this.switchTimer = 0;
        this.profileIdx = (this.profileIdx + 1) % PROFILES.length;
        const p = PROFILES[this.profileIdx];
        this.targetCurveX = p.curveX;
        this.targetHillY = p.hillY;
        this.targetWaveAmpX = p.waveAmpX;
        this.targetWaveAmpY = p.waveAmpY;
      }
    }

    const k = Math.min(1, dt * 0.62);
    this.curveX = THREE.MathUtils.lerp(this.curveX, this.targetCurveX, k);
    this.hillY = THREE.MathUtils.lerp(this.hillY, this.targetHillY, k);
    this.waveAmpX = THREE.MathUtils.lerp(this.waveAmpX, this.targetWaveAmpX, k);
    this.waveAmpY = THREE.MathUtils.lerp(this.waveAmpY, this.targetWaveAmpY, k);
  }

  private rollAtDist(d: number): number {
    const { startDist, length, dir } = this.corkscrew;
    if (d <= startDist || d >= startDist + length) return 0;
    const u = (d - startDist) / length;
    const ease = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2);
    return dir * Math.PI * 2 * ease;
  }

  public getWorldRoll(): number {
    return this.isPlaying ? this.rollAtDist(this.travelDist) : 0;
  }

  public getRollVelocity(speed: number): number {
    if (!this.isPlaying) return 0;
    const { startDist, length, dir } = this.corkscrew;
    if (this.travelDist <= startDist || this.travelDist >= startDist + length) return 0;
    const u = (this.travelDist - startDist) / length;
    return dir * ((Math.PI * 2) / length) * (1 - Math.cos(u * Math.PI * 2)) * speed;
  }

  public isCorkscrewActive(): boolean {
    if (!this.isPlaying) return false;
    return (
      this.travelDist >= this.corkscrew.startDist &&
      this.travelDist <= this.corkscrew.startDist + this.corkscrew.length
    );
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
