import type { AudienceReactionType } from '../../shared/types.js';

// Процедурный синтез звука через Web Audio API (без внешних аудиофайлов)
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private murmurGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private started = false;

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.7;
    this.masterGain.connect(this.ctx.destination);

    // Буфер белого шума (2 секунды)
    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.startAudienceMurmur();
    this.started = true;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  // Непрерывный тихий гул зрительного зала
  private startAudienceMurmur(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.4;

    this.murmurGain = this.ctx.createGain();
    this.murmurGain.gain.value = 0.035;

    src.connect(filter);
    filter.connect(this.murmurGain);
    this.murmurGain.connect(this.masterGain);
    src.start();
  }

  public play(type: AudienceReactionType, intensity = 0.7): void {
    if (this.muted) return;
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    switch (type) {
      case 'applause':
        this.playApplause(intensity);
        break;
      case 'laugh':
        this.playLaugh(intensity);
        break;
      case 'cough':
        this.playCough(intensity);
        break;
      case 'gasp':
        this.playGasp(intensity);
        break;
      case 'gong':
        this.playGong(intensity);
        break;
      case 'door':
        this.playDoorCreak(intensity);
        break;
      case 'knock':
        this.playKnock(intensity);
        break;
      case 'radio':
        this.playRadioBeep();
        break;
    }
  }

  private playApplause(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const claps = Math.round(10 + intensity * 14);

    for (let i = 0; i < claps; i++) {
      const t = now + (i / claps) * 1.15 + Math.random() * 0.08;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + Math.random() * 1400;
      bp.Q.value = 1.8;

      const g = ctx.createGain();
      const peak = (0.08 + Math.random() * 0.08) * intensity;
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.11);
    }
  }

  private playLaugh(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const bursts = 6;

    for (let i = 0; i < bursts; i++) {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const baseFreq = 260 + (i % 2) * 55 + Math.random() * 40;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, t + 0.1);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 750;
      bp.Q.value = 2.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14 * intensity, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  private playCough(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.18;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(240, t + 0.12);
      bp.Q.value = 2.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18 * intensity, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t);
      src.stop(t + 0.16);
    }
  }

  private playGasp(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.25);
    bp.Q.value = 2.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16 * intensity, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.38);
  }

  private playGong(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const partials = [110, 168, 241, 317, 452];

    partials.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 2.4);

      const g = ctx.createGain();
      const amp = (0.22 / (idx + 1)) * intensity;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 2.5);

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 2.6);
    });
  }

  private playDoorCreak(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(340, now + 0.16);
    osc.frequency.linearRampToValueAtTime(220, now + 0.35);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 720;
    bp.Q.value = 5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.1 * intensity, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playKnock(intensity: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.12);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private playRadioBeep(): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1040, now + 0.05);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.12);
  }
}
