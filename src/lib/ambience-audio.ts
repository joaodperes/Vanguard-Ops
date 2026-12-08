import { acquireSharedAudioContext, releaseSharedAudioContext } from "./shared-audio-context";
import type { WeaponAcousticSpace } from "./weapon-audio";

export type AmbienceMode = "menu" | WeaponAcousticSpace;

/** Ambience sits under the mix; music must never mask gunfire or callouts. */
const AMBIENCE_OUTPUT = 0.5;

// A natural-minor progression (Am – F – C – G) played as a wide, slow pad.
// Frequencies are written out instead of derived so the voicings are stable.
const MENU_CHORDS: readonly (readonly number[])[] = [
  [110.0, 164.81, 220.0],   // Am
  [87.31, 130.81, 174.61],  // F
  [130.81, 164.81, 196.0],  // C
  [98.0, 130.81, 196.0],    // G
];
/** Sparse pentatonic plucks over the pad (A minor pentatonic, two octaves). */
const MENU_ARP = [440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const CHORD_SECONDS = 7.2;

/**
 * Procedural Web Audio music & environmental ambience.
 *
 * - "menu": an actual musical bed — slow minor-key pad, sub pulse and sparse
 *   pentatonic plucks through a filtered delay. No broadband noise, so it never
 *   reads as "wind" or "waves".
 * - "outdoor": very slow, low-level air movement.
 * - "urban": distant industrial rumble.
 * - "indoor": low HVAC/reactor hum.
 */
export class AmbienceAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mode: AmbienceMode = "menu";
  private volume = 0.4; // master * music
  private running = false;

  // Environmental bed (one shared graph for outdoor/urban/indoor).
  private noiseSource: AudioBufferSourceNode | null = null;
  private lfo: OscillatorNode | null = null;
  private bedGain: GainNode | null = null;
  private hum: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;

  // Menu music graph.
  private menuBus: GainNode | null = null;
  private menuDelay: DelayNode | null = null;
  private menuWet: GainNode | null = null;
  private menuFeedback: GainNode | null = null;
  private menuTimer: ReturnType<typeof setInterval> | null = null;
  private nextChordAt = 0;
  private nextArpAt = 0;
  private chordIndex = 0;
  private pulseAt = 0;
  private liveNodes = new Set<AudioScheduledSourceNode>();

  setVolume(masterPercent: number, musicPercent: number): void {
    const m = Math.max(0, Math.min(1, masterPercent / 100));
    const mu = Math.max(0, Math.min(1, musicPercent / 100));
    this.volume = m * mu;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume * AMBIENCE_OUTPUT, this.ctx.currentTime, 0.12);
    }
  }

  /** Retry a context that autoplay policy left suspended (call from a gesture). */
  resume(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  isRunning(): boolean { return this.running; }
  currentMode(): AmbienceMode { return this.mode; }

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
    out.gain.setTargetAtTime(this.volume * AMBIENCE_OUTPUT, ctx.currentTime, 1.2);
    out.connect(ctx.destination);
    this.masterGain = out;
    this.running = true;

    if (mode === "menu") this.startMenu(ctx, out);
    else this.startEnvironment(ctx, out, mode);
  }

  // ---------------------------------------------------------------------------
  // Menu music
  // ---------------------------------------------------------------------------

  private startMenu(ctx: AudioContext, out: GainNode): void {
    // Warm bus: everything the pad plays is low-passed so it stays behind the UI.
    const bus = ctx.createGain();
    bus.gain.value = 0.9;
    const busFilter = ctx.createBiquadFilter();
    busFilter.type = "lowpass";
    busFilter.frequency.value = 1650;
    busFilter.Q.value = 0.4;
    bus.connect(busFilter).connect(out);

    // Gentle stereo-ish space: one delay with a small feedback tail.
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.38;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.24;
    busFilter.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(out);

    this.menuBus = bus;
    this.menuDelay = delay;
    this.menuWet = wet;
    this.menuFeedback = feedback;

    this.chordIndex = 0;
    this.nextChordAt = ctx.currentTime + 0.12;
    this.nextArpAt = ctx.currentTime + 2.4;
    this.pulseAt = ctx.currentTime + 1.2;

    // Schedule ahead so a throttled background tab cannot punch holes in the bed.
    this.scheduleMenu();
    this.menuTimer = setInterval(() => this.scheduleMenu(), 250);
  }

  private scheduleMenu(): void {
    const ctx = this.ctx;
    if (!ctx || !this.menuBus || ctx.state === "closed") return;
    const horizon = ctx.currentTime + 0.9;

    while (this.nextChordAt < horizon) {
      this.playChord(ctx, this.nextChordAt, MENU_CHORDS[this.chordIndex % MENU_CHORDS.length]!);
      this.chordIndex += 1;
      this.nextChordAt += CHORD_SECONDS;
    }
    while (this.nextArpAt < horizon) {
      this.playArp(ctx, this.nextArpAt);
      this.nextArpAt += 2.9 + Math.random() * 1.6;
    }
    while (this.pulseAt < horizon) {
      this.playPulse(ctx, this.pulseAt);
      this.pulseAt += CHORD_SECONDS / 2;
    }
  }

  /** One sustained, slowly-swelling chord (root, fifth, octave). */
  private playChord(ctx: AudioContext, at: number, freqs: readonly number[]): void {
    const bus = this.menuBus;
    if (!bus) return;
    const attack = 2.1;
    const release = 2.6;
    const hold = CHORD_SECONDS + 0.9;

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, at);
    chordGain.gain.exponentialRampToValueAtTime(0.2, at + attack);
    chordGain.gain.setValueAtTime(0.2, at + hold);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, at + hold + release);
    chordGain.connect(bus);

    for (let i = 0; i < freqs.length; i++) {
      // Two detuned voices per note: musical chorus instead of a machine drone.
      for (const detune of [-4, 4]) {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.value = freqs[i]!;
        osc.detune.value = detune;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = i === 0 ? 0.5 : 0.32;
        osc.connect(voiceGain).connect(chordGain);
        osc.start(at);
        osc.stop(at + hold + release + 0.05);
        this.track(osc, [osc, voiceGain]);
      }
    }
    // The last oscillator to end disconnects the chord gain.
    setTimeout(() => {
      try { chordGain.disconnect(); } catch { /* already gone */ }
    }, Math.max(0, (at - ctx.currentTime + hold + release + 0.2) * 1000));
  }

  /** Sparse bell-like pluck, doubled an octave up and fed to the delay. */
  private playArp(ctx: AudioContext, at: number): void {
    const bus = this.menuBus;
    if (!bus) return;
    const freq = MENU_ARP[Math.floor(Math.random() * MENU_ARP.length)]!;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.075, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    osc.connect(tone).connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + 1.15);
    this.track(osc, [osc, tone, gain]);
  }

  /** Soft sub "heartbeat" that gives the hub a slow, tactical pulse. */
  private playPulse(ctx: AudioContext, at: number): void {
    const bus = this.menuBus;
    if (!bus) return;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(58, at);
    osc.frequency.exponentialRampToValueAtTime(41, at + 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.13, at + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + 0.75);
    this.track(osc, [osc, gain]);
  }

  private track(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    this.liveNodes.add(source);
    source.onended = () => {
      this.liveNodes.delete(source);
      for (const node of nodes) {
        try { node.disconnect(); } catch { /* already disposed */ }
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Environmental ambience (matches only)
  // ---------------------------------------------------------------------------

  private startEnvironment(ctx: AudioContext, out: GainNode, mode: WeaponAcousticSpace): void {
    // 4 s of brown-ish noise; looped, filtered and modulated very slowly.
    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const bedGain = ctx.createGain();

    if (mode === "indoor") {
      filter.type = "lowpass";
      filter.frequency.value = 210;
      filter.Q.value = 0.6;
      lfo.frequency.value = 0.035;
      lfoGain.gain.value = 18;
      bedGain.gain.value = 0.2;

      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 60;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.09;
      hum.connect(humGain).connect(out);
      hum.start();
      this.hum = hum;
    } else if (mode === "urban") {
      filter.type = "lowpass";
      filter.frequency.value = 240;
      filter.Q.value = 0.7;
      lfo.frequency.value = 0.04;
      lfoGain.gain.value = 22;
      bedGain.gain.value = 0.16;
    } else {
      // Outdoor: a distant, almost static air drift — no wave-like swells.
      filter.type = "lowpass";
      filter.frequency.value = 430;
      filter.Q.value = 0.5;
      lfo.frequency.value = 0.028;
      lfoGain.gain.value = 26;
      bedGain.gain.value = 0.13;
    }

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    noise.connect(filter).connect(bedGain).connect(out);

    lfo.start();
    noise.start();

    this.noiseSource = noise;
    this.lfo = lfo;
    this.bedGain = bedGain;
    this.filter = filter;
  }

  stop(): void {
    if (this.menuTimer !== null) {
      clearInterval(this.menuTimer);
      this.menuTimer = null;
    }
    for (const source of [...this.liveNodes]) {
      try { source.stop(); } catch { /* already stopped */ }
    }
    this.liveNodes.clear();

    for (const node of [this.noiseSource, this.hum, this.lfo] as (AudioScheduledSourceNode | null)[]) {
      try { node?.stop(); } catch { /* already stopped */ }
      try { node?.disconnect(); } catch { /* ignore */ }
    }
    for (const node of [this.filter, this.bedGain, this.menuBus, this.menuDelay,
      this.menuWet, this.menuFeedback, this.masterGain] as (AudioNode | null)[]) {
      try { node?.disconnect(); } catch { /* ignore */ }
    }

    this.noiseSource = null;
    this.hum = null;
    this.lfo = null;
    this.filter = null;
    this.bedGain = null;
    this.menuBus = null;
    this.menuDelay = null;
    this.menuWet = null;
    this.menuFeedback = null;
    this.masterGain = null;
    if (this.ctx) releaseSharedAudioContext(this.ctx);
    this.ctx = null;
    this.running = false;
  }
}
