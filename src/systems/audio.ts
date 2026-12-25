// Procedural Web Audio API synthesizer for Sky Surge.
// Zero external audio files needed; instant low-latency mobile playback.

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
const BASS_SEQ = [65.41, 65.41, 73.42, 82.41, 55.0, 55.0, 65.41, 73.42];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxEnabled = true;
  private musicEnabled = true;
  private noiseBuffer: AudioBuffer | null = null;
  private beatTimer = 0;
  private beatStep = 0;

  public setSettings(sfx: boolean, music: boolean): void {
    this.sfxEnabled = sfx;
    this.musicEnabled = music;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.55;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): AudioContext | null {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public updateMusicPulse(dt: number, active: boolean, surge: boolean): void {
    if (!active || !this.musicEnabled) {
      this.beatTimer = 0;
      return;
    }
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;

    const interval = surge ? 0.17 : 0.24;
    this.beatTimer += dt;
    if (this.beatTimer < interval) return;
    this.beatTimer -= interval;

    const now = ctx.currentTime;
    const step = this.beatStep++;

    // Gentle punchy synth bass pulse
    const baseFreq = BASS_SEQ[Math.floor(step / 2) % BASS_SEQ.length];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = surge ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(step % 2 === 0 ? baseFreq : baseFreq * 2, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(surge ? 540 : 320, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(surge ? 0.085 : 0.055, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + interval * 0.85);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + interval);

    // Subtle crystalline off-beat arp shimmer
    if (surge || step % 2 === 1) {
      const note = PENTATONIC[(step * 3) % PENTATONIC.length] * (surge ? 1 : 0.5);
      const a = ctx.createOscillator();
      const ag = ctx.createGain();
      a.type = 'sine';
      a.frequency.setValueAtTime(note, now);
      ag.gain.setValueAtTime(0.0005, now);
      ag.gain.linearRampToValueAtTime(surge ? 0.032 : 0.016, now + 0.01);
      ag.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
      a.connect(ag);
      ag.connect(this.masterGain);
      a.start(now);
      a.stop(now + 0.15);
    }
  }

  public playGem(streak: number): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const f = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.max(0, streak % PENTATONIC.length))];

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(f, now);
    o1.frequency.exponentialRampToValueAtTime(f * 1.03, now + 0.12);
    o2.frequency.setValueAtTime(f * 2, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    o1.connect(g);
    o2.connect(g);
    g.connect(this.masterGain);
    o1.start(now);
    o2.start(now);
    o1.stop(now + 0.21);
    o2.stop(now + 0.21);
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playDangerTick(urgent = false): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = urgent ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(urgent ? 780 : 580, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playSlam(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);

    this.playNoiseBurst(0.14, 480, 0.22);
  }

  public playNearMiss(combo: number): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const mult = 1 + Math.min(combo, 10) * 0.07;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 * mult, now);
    filter.frequency.exponentialRampToValueAtTime(2200 * mult, now + 0.14);
    filter.Q.value = 3;

    osc.frequency.setValueAtTime(420 * mult, now);
    osc.frequency.exponentialRampToValueAtTime(860 * mult, now + 0.12);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playSmash(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    this.playNoiseBurst(0.18, 1200, 0.25);
  }

  public playBoost(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [330, 495, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.28 + i * 0.025);
      g.gain.setValueAtTime(0.001, now + i * 0.025);
      g.gain.linearRampToValueAtTime(0.12, now + 0.04 + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36 + i * 0.025);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.025);
      osc.stop(now + 0.38 + i * 0.025);
    });
  }

  public playSurgeStart(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playPowerUp(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880].forEach((n, i) => {
      const t = now + i * 0.04;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playShieldBreak(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.28);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
    this.playNoiseBurst(0.22, 2600, 0.2);
  }

  public playZoneChange(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [392.0, 587.33, 783.99].forEach((n, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.74);
    });
  }

  public playCrash(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);

    this.playNoiseBurst(0.42, 720, 0.34);
  }

  public playUiClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playUnlock(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playPrismShatter(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.02);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.16 + i * 0.02);
      g.gain.setValueAtTime(0.11, now + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19 + i * 0.02);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.02);
      osc.stop(now + 0.21 + i * 0.02);
    });
    this.playNoiseBurst(0.11, 3200, 0.14);
  }

  public playRingPass(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [440, 659.25, 987.77].forEach((freq, i) => {
      const t = now + i * 0.032;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.38, t + 0.22);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playLaserShot(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playJackpot(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playComboTier(combo: number): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ready();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const root = combo >= 12 ? 523.25 : combo >= 8 ? 440 : combo >= 5 ? 392 : 329.63;
    [root, root * 1.25, root * 1.5].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  private playNoiseBurst(duration: number, cutoff: number, peak: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
