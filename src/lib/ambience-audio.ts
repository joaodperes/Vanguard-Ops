import { acquireSharedAudioContext, releaseSharedAudioContext } from "./shared-audio-context";
import type { WeaponAcousticSpace } from "./weapon-audio";

export type AmbienceMode = "menu" | WeaponAcousticSpace;

/** Ambience sits under the mix; music must never mask gunfire or callouts. */
const AMBIENCE_OUTPUT = 0.5;

/**
 * Procedural Web Audio background music & environmental ambience.
 * - "menu": tactical low-pass synth pad + subtle sub-bass pulse
 * - "outdoor": modulated wind bed
 * - "urban": distant industrial rumble + air
 * - "indoor": low HVAC/reactor hum + metallic resonance
 */
export class AmbienceAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private bedGain: GainNode | null = null;
  private running = false;
  private mode: AmbienceMode = "menu";
  private volume = 0.48; // master * music

  setVolume(masterPercent: number, musicPercent: number): void {
    const m = Math.max(0, Math.min(1, masterPercent / 100));
    const mu = Math.max(0, Math.min(1, musicPercent / 100));
    this.volume = m * mu;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume * AMBIENCE_OUTPUT, this.ctx.currentTime, 0.08);
    }
  }

  /** Retry a context that autoplay policy left suspended (call from a gesture). */
  resume(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  isRunning(): boolean { return this.running; }

  start(mode: AmbienceMode): void {
    if (this.running && this.mode === mode) return;
    this.stop();
    this.mode = mode;

    const ctx = acquireSharedAudioContext();
    if (!ctx) return;
    this.ctx = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.setTargetAtTime(this.volume * AMBIENCE_OUTPUT, ctx.currentTime, 0.9);
    out.connect(ctx.destination);
    this.masterGain = out;

    // Create 3-second brown/pink-ish noise buffer
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 2.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    if (mode === "menu") {
      filter.type = "lowpass";
      filter.frequency.value = 340;
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 110;

      // Subtle tactical synth pad (minor 5th drone)
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const padGain = ctx.createGain();
      o1.type = "triangle";
      o2.type = "sine";
      o1.frequency.value = 55; // A1
      o2.frequency.value = 82.41; // E2
      padGain.gain.value = 0.28;

      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.value = 220;

      o1.connect(padFilter);
      o2.connect(padFilter);
      padFilter.connect(padGain);
      padGain.connect(out);
      o1.start();
      o2.start();
      this.osc1 = o1;
      this.osc2 = o2;
    } else if (mode === "indoor") {
      filter.type = "bandpass";
      filter.frequency.value = 135;
      filter.Q.value = 1.4;
      lfo.frequency.value = 0.08;
      lfoGain.gain.value = 25;

      const hum = ctx.createOscillator();
      const humGain = ctx.createGain();
      hum.type = "sine";
      hum.frequency.value = 60;
      humGain.gain.value = 0.16;
      hum.connect(humGain);
      humGain.connect(out);
      hum.start();
      this.osc1 = hum;
    } else if (mode === "urban") {
      filter.type = "lowpass";
      filter.frequency.value = 260;
      lfo.frequency.value = 0.15;
      lfoGain.gain.value = 80;
    } else {
      // outdoor wind
      filter.type = "bandpass";
      filter.frequency.value = 380;
      filter.Q.value = 0.7;
      lfo.frequency.value = 0.18;
      lfoGain.gain.value = 160;
    }

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    // The noise bed must sit UNDER weapon fire, not next to it.
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.3;
    noise.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(out);

    lfo.start();
    noise.start();

    this.noiseSource = noise;
    this.lfo = lfo;
    this.bedGain = bedGain;
    this.running = true;
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    try { this.noiseSource?.stop(); } catch { /* ignore */ }
    try { this.osc1?.stop(); } catch { /* ignore */ }
    try { this.osc2?.stop(); } catch { /* ignore */ }
    try { this.lfo?.stop(); } catch { /* ignore */ }
    this.noiseSource?.disconnect();
    this.osc1?.disconnect();
    this.osc2?.disconnect();
    this.lfo?.disconnect();
    this.bedGain?.disconnect();
    this.masterGain?.disconnect();
    this.noiseSource = null;
    this.osc1 = null;
    this.osc2 = null;
    this.lfo = null;
    this.bedGain = null;
    this.masterGain = null;
    releaseSharedAudioContext(this.ctx);
    this.ctx = null;
  }
}
