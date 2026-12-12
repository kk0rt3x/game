import type { GameEventType } from '../../shared/types.js';

// Процедурный Web Audio движок: мотор, взрывы, отлетающий металл, лазер, буст, аркадный бит
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private beatStep = 0;

  private muted = false;
  private volume = 0.65;
  private unlocked = false;
  private racingMusicActive = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    // Буфер белого шума для взрывов и скрежета
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 1.5, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Непрерывный звук мотора
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 65;

    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    this.startMusicLoop();
    this.unlocked = true;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  public updateEngine(speed: number, active: boolean, nitro: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    this.racingMusicActive = active;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const freq = 58 + Math.min(150, speed * 2.1) + (nitro ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(nitro ? 0.11 : 0.065, this.ctx.currentTime, 0.06);
  }

  private startMusicLoop(): void {
    const bassNotes = [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8];
    this.musicTimer = window.setInterval(() => {
      if (!this.racingMusicActive || this.muted || !this.ctx || !this.masterGain) return;
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const freq = bassNotes[this.beatStep % bassNotes.length];
      this.beatStep++;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    }, 185);
  }

  public play(type: GameEventType): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    switch (type) {
      case 'explosion':
        this.playExplosion();
        break;
      case 'part_break':
        this.playMetalClank();
        break;
      case 'ram':
        this.playRam();
        break;
      case 'rocket_fire':
        this.playWhoosh(420, 160, 0.32);
        break;
      case 'boost':
        this.playWhoosh(240, 880, 0.4);
        break;
      case 'shockwave':
        this.playTone(180, 45, 0.45, 'sawtooth', 0.25);
        break;
      case 'harpoon':
        this.playTone(620, 1100, 0.18, 'square', 0.12);
        break;
      case 'laser_warn':
        this.playTone(500, 1200, 0.5, 'sine', 0.14);
        break;
      case 'laser_fire':
        this.playExplosion();
        this.playTone(900, 120, 0.55, 'sawtooth', 0.22);
        break;
      case 'gadget_pickup':
        this.playChime([523, 659, 784]);
        break;
      case 'countdown':
        this.playTone(440, 440, 0.14, 'triangle', 0.18);
        break;
      case 'go':
        this.playChime([523, 659, 1046]);
        break;
      case 'finish':
      case 'draft_pick':
        this.playChime([523, 659, 784, 1046]);
        break;
      case 'trick':
        this.playChime([587, 784, 1175]);
        break;
      case 'wall_break':
        this.playExplosion();
        this.playMetalClank();
        break;
      case 'drift_boost':
        this.playWhoosh(320, 1080, 0.38);
        break;
      case 'dash':
        this.playWhoosh(220, 620, 0.22);
        break;
      case 'mine_drop':
        this.playTone(300, 180, 0.12, 'triangle', 0.14);
        break;
    }
  }

  private playExplosion(): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(80, now + 0.5);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.58);
  }

  private playMetalClank(): void {
    this.playTone(920, 310, 0.16, 'square', 0.14);
    this.playTone(1380, 520, 0.12, 'triangle', 0.1);
  }

  private playRam(): void {
    this.playTone(140, 48, 0.18, 'triangle', 0.28);
  }

  private playWhoosh(f0: number, f1: number, dur: number): void {
    this.playTone(f0, f1, dur, 'sawtooth', 0.13);
  }

  private playTone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playChime(notes: number[]): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    notes.forEach((n, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public dispose(): void {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
  }
}
