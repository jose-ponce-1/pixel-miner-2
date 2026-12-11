import type { SimEvent } from '../sim/types';

// Escala pentatónica C5..C6 para rachas de menas
const ORE_PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class RetroSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastHitTimeMs = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.28, this.ctx.currentTime);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildBitcrushedNoise(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildBitcrushedNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Ruido LFSR cuantizado a 8 niveles estilo NES
    let hold = 0;
    const step = 4;
    for (let i = 0; i < length; i++) {
      if (i % step === 0) {
        hold = (Math.floor(Math.random() * 8) / 4 - 1) * 0.9;
      }
      data[i] = hold;
    }
    return buffer;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    gainPeak: number,
    delaySec = 0
  ): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const t0 = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.01);
  }

  private noise(durationSec: number, filterHz: number, gainPeak: number, delaySec = 0): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + durationSec + 0.01);
  }

  playClick(): void {
    this.unlock();
    this.tone('square', 440, 580, 0.04, 0.14);
  }

  playError(): void {
    this.unlock();
    this.tone('sawtooth', 170, 110, 0.09, 0.18);
  }

  handleEvents(events: SimEvent[]): void {
    if (events.length === 0 || this.muted || !this.ctx) return;
    const nowMs = performance.now();

    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          if (ev.source === 'drone' && nowMs - this.lastHitTimeMs < 60) break;
          if (nowMs - this.lastHitTimeMs < 28 && !ev.crit) break;
          this.lastHitTimeMs = nowMs;
          if (ev.crit) {
            this.tone('square', 520, 880, 0.09, 0.24);
            this.noise(0.04, 1800, 0.14);
          } else {
            this.tone('triangle', 150, 72, 0.045, 0.18);
            this.noise(0.03, 950, 0.1);
          }
          break;
        }
        case 'block_break': {
          if (ev.blockType === 'ore') {
            const idx = Math.min(ORE_PENTATONIC_HZ.length - 1, Math.max(0, ev.oreCombo - 1));
            const note = ORE_PENTATONIC_HZ[idx];
            this.tone('square', note, note * 1.02, 0.09, 0.22);
          } else if (ev.blockType === 'volatile') {
            this.tone('square', 680, 920, 0.08, 0.16);
          } else if (ev.cleanUnstable) {
            this.tone('triangle', 480, 720, 0.08, 0.18);
          }
          break;
        }
        case 'chain_explosion': {
          const base = Math.max(90, 180 - ev.chainStep * 12);
          this.tone('triangle', base, 36, 0.24, 0.38);
          this.noise(0.22, 420, 0.34);
          if (ev.chainStep >= 2) {
            const ping = ORE_PENTATONIC_HZ[Math.min(5, ev.chainStep - 1)];
            this.tone('square', ping, ping * 1.25, 0.07, 0.15, 0.02);
          }
          break;
        }
        case 'unstable_penalty': {
          this.tone('sawtooth', ev.broken ? 220 : 185, 95, ev.broken ? 0.16 : 0.08, 0.26);
          break;
        }
        case 'geode': {
          this.tone('square', 523.25, 523.25, 0.07, 0.2, 0);
          this.tone('square', 659.25, 659.25, 0.07, 0.2, 0.055);
          this.tone('square', 783.99, 783.99, 0.07, 0.2, 0.11);
          this.tone('square', 1046.5, 1046.5, 0.14, 0.22, 0.165);
          break;
        }
        case 'charge_plant': {
          this.tone('square', 330, 490, 0.06, 0.16);
          break;
        }
        case 'core_deflect': {
          this.tone('square', 190, 140, 0.07, 0.18);
          break;
        }
        case 'core_pulse': {
          this.tone('triangle', 82, 44, 0.28, 0.32);
          break;
        }
        case 'core_shield_break':
        case 'gate_open': {
          this.tone('square', 392, 392, 0.08, 0.22, 0);
          this.tone('square', 523.25, 523.25, 0.08, 0.22, 0.08);
          this.tone('square', 783.99, 783.99, 0.16, 0.24, 0.16);
          break;
        }
        case 'core_break': {
          // Fanfarria polifónica de 4 voces
          this.noise(0.35, 600, 0.35);
          const chord = [261.63, 329.63, 392.0, 523.25];
          chord.forEach((hz, i) => {
            this.tone('square', hz, hz, 0.55, 0.16, 0.05 + i * 0.04);
          });
          this.tone('square', 659.25, 659.25, 0.45, 0.2, 0.25);
          this.tone('square', 783.99, 783.99, 0.65, 0.22, 0.36);
          this.tone('square', 1046.5, 1046.5, 0.85, 0.24, 0.48);
          break;
        }
        case 'extract':
        case 'upgrade_buy': {
          this.tone('square', 440, 440, 0.06, 0.18, 0);
          this.tone('square', 587.33, 587.33, 0.07, 0.2, 0.05);
          this.tone('square', 880, 880, 0.11, 0.2, 0.1);
          break;
        }
        case 'descend': {
          this.tone('triangle', 440, 140, 0.22, 0.26);
          this.tone('square', 523.25, 783.99, 0.12, 0.16, 0.08);
          break;
        }
        case 'collapse': {
          this.tone('sawtooth', 260, 65, 0.36, 0.28);
          this.noise(0.3, 300, 0.28);
          break;
        }
        default:
          break;
      }
    }
  }
}
