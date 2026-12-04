import { acquireSharedAudioContext, releaseSharedAudioContext } from "./shared-audio-context";

export type TacticalVoiceEvent =
  | "match_start"
  | "reload"
  | "kill"
  | "multikill"
  | "low_health"
  | "objective_captured"
  | "victory"
  | "defeat";

const VOICE_LINES: Record<TacticalVoiceEvent, readonly string[]> = {
  match_start: [
    "Vanguard actual, weapons free. Engage.",
    "All units, move out. Stay sharp.",
  ],
  reload: [
    "Reloading!",
    "Changing mag!",
    "Covering, reloading!",
  ],
  kill: [
    "Target down.",
    "Hostile neutralized.",
    "Tango down.",
  ],
  multikill: [
    "Multiple hostiles down!",
    "Dominating the sector!",
  ],
  low_health: [
    "Taking heavy fire!",
    "Need cover, taking fire!",
  ],
  objective_captured: [
    "Objective secured.",
    "Sector under our control.",
  ],
  victory: [
    "Mission accomplished. Good work, team.",
  ],
  defeat: [
    "Mission failed. Fall back and regroup.",
  ],
};

const COOLDOWN_MS: Record<TacticalVoiceEvent, number> = {
  match_start: 10000,
  reload: 4500,
  kill: 5000,
  multikill: 4000,
  low_health: 9000,
  objective_captured: 4000,
  victory: 10000,
  defeat: 10000,
};

export class VoiceAudio {
  private volume = 0.68; // master * voice
  private lastPlayed = new Map<TacticalVoiceEvent, number>();
  private ctx: AudioContext | null = null;

  setVolume(masterPercent: number, voicePercent: number): void {
    const m = Math.max(0, Math.min(1, masterPercent / 100));
    const v = Math.max(0, Math.min(1, voicePercent / 100));
    this.volume = m * v;
  }

  play(event: TacticalVoiceEvent): void {
    if (typeof window === "undefined" || this.volume <= 0.01) return;
    const now = performance.now();
    const prev = this.lastPlayed.get(event) ?? 0;
    if (now - prev < COOLDOWN_MS[event]) return;
    this.lastPlayed.set(event, now);

    const lines = VOICE_LINES[event];
    const text = lines[Math.floor(Math.random() * lines.length)];

    this.playRadioSquelch(true);

    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.volume = Math.min(1, this.volume);
        utter.rate = 1.08;
        utter.pitch = 0.88;
        utter.onend = () => this.playRadioSquelch(false);
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speechSynthesis errors in restricted environments
      }
    }
  }

  private playRadioSquelch(isStart: boolean): void {
    const ctx = this.ctx ?? acquireSharedAudioContext();
    if (!ctx) return;
    this.ctx = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const t = ctx.currentTime;
    const dur = isStart ? 0.06 : 0.08;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = isStart ? 2200 : 1800;
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.value = this.volume * 0.16;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  dispose(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    if (this.ctx) {
      releaseSharedAudioContext(this.ctx);
      this.ctx = null;
    }
  }
}
