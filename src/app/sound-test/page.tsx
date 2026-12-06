"use client";
/**
 * Sound board test bench.
 *
 * Open /sound-test in the browser and click PLAY once to unlock audio, then
 * audition every sound category that ships in the game. This page never
 * affects saved settings — it only mirrors their volumes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AmbienceAudio, type AmbienceMode } from "@/lib/ambience-audio";
import { SoundManager } from "@/lib/sound";
import { VoiceAudio, type TacticalVoiceEvent } from "@/lib/voice-audio";
import { WeaponAudio, type WeaponSoundCategory } from "@/lib/weapon-audio";
import { DEFAULT_AUDIO_MIX, audioGainLevels, type AudioMixSettings } from "@/lib/audio-mix";
import { useSettings } from "@/lib/settings-store";

const WEAPON_ROWS: { category: WeaponSoundCategory; weaponId: string; label: string }[] = [
  { category: "assault", weaponId: "rifle_ak", label: "Assault · AK pattern" },
  { category: "assault", weaponId: "rifle_ar", label: "Assault · 5.56 rifle" },
  { category: "smg", weaponId: "smg_mp", label: "SMG · MP pattern" },
  { category: "pdw", weaponId: "pdw_viper", label: "PDW · Viper" },
  { category: "dmr", weaponId: "dmr_scout", label: "DMR · Marksman" },
  { category: "sniper", weaponId: "sniper_longshot", label: "Sniper · Bolt action" },
  { category: "lmg", weaponId: "lmg_hv", label: "LMG · Heavy" },
  { category: "shotgun", weaponId: "shotgun_combat", label: "Shotgun · Combat" },
  { category: "pistol", weaponId: "pistol_side", label: "Pistol · Sidearm" },
  { category: "pistol", weaponId: "pistol_magnum", label: "Pistol · Magnum (crack)" },
  { category: "melee", weaponId: "knife_tactical", label: "Melee · Knife" },
  { category: "launcher", weaponId: "launcher_rocket", label: "Launcher · Rocket" },
];

const VOICE_ROWS: TacticalVoiceEvent[] = [
  "match_start", "reload", "kill", "multikill",
  "low_health", "objective_captured", "victory", "defeat",
];

const AMBIENCE_ROWS: { mode: AmbienceMode; label: string }[] = [
  { mode: "menu", label: "Menu · tactical pad" },
  { mode: "outdoor", label: "Outdoor · wind bed" },
  { mode: "urban", label: "Urban · industrial rumble" },
  { mode: "indoor", label: "Indoor · HVAC hum" },
];

const FX_ROWS: { key: string; label: string; run: (s: SoundManager) => void }[] = [
  { key: "whiz", label: "Bullet near-miss whiz", run: (s) => s.playBulletWhiz(0.6) },
  { key: "armor", label: "Armor break", run: (s) => s.playArmorBreak() },
  { key: "hit", label: "Hit marker", run: (s) => s.play("hit_marker", { volume: 0.9 }) },
  { key: "head", label: "Headshot chime", run: (s) => s.play("headshot", { volume: 0.9 }) },
  { key: "kill", label: "Elimination confirm", run: (s) => s.play("kill", { volume: 0.9 }) },
  { key: "reload", label: "Reload", run: (s) => s.play("reload", { volume: 0.7 }) },
  { key: "empty", label: "Empty mag click", run: (s) => s.play("empty_click", { volume: 0.6 }) },
  { key: "swap", label: "Weapon swap", run: (s) => s.play("swap", { volume: 0.7 }) },
  { key: "foot", label: "Footstep", run: (s) => s.play("footstep", { volume: 0.8 }) },
  { key: "start", label: "Match start", run: (s) => s.play("match_start", { volume: 0.9 }) },
  { key: "win", label: "Victory sting", run: (s) => s.play("match_win", { volume: 0.9 }) },
  { key: "lose", label: "Defeat sting", run: (s) => s.play("match_lose", { volume: 0.9 }) },
];

export default function SoundTestPage() {
  const mix = useSettings((s) => s.settings);
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const soundRef = useRef<SoundManager | null>(null);
  const weaponRef = useRef<WeaponAudio | null>(null);
  const voiceRef = useRef<VoiceAudio | null>(null);
  const ambienceRef = useRef<AmbienceAudio | null>(null);
  const [ambienceMode, setAmbienceMode] = useState<AmbienceMode | null>(null);

  const levels = useMemo(() => audioGainLevels(mix as AudioMixSettings), [mix]);

  // Mirror the player's saved mix so what you hear here matches a real match.
  useEffect(() => {
    useSettings.getState().load?.();
  }, []);
  useEffect(() => {
    if (!ready) return;
    soundRef.current?.setMasterVolume(levels.master);
    soundRef.current?.setChannelVolumes({ weapons: levels.weapons, combat: levels.combat, ui: levels.ui });
    weaponRef.current?.setVolume(levels.weaponOutputPercent);
    weaponRef.current?.setFeedbackVolume(levels.combatOutputPercent);
    voiceRef.current?.setVolume(mix.masterVolume, mix.voiceVolume);
    ambienceRef.current?.setVolume(mix.masterVolume, mix.musicVolume);
  }, [ready, levels, mix.masterVolume, mix.voiceVolume, mix.musicVolume]);

  const unlock = useCallback(() => {
    if (!soundRef.current) soundRef.current = new SoundManager();
    if (!weaponRef.current) weaponRef.current = new WeaponAudio(80);
    if (!voiceRef.current) voiceRef.current = new VoiceAudio();
    if (!ambienceRef.current) ambienceRef.current = new AmbienceAudio();
    soundRef.current.resume();
    weaponRef.current.unlock();
    setReady(true);
    setLog((l) => ["Audio unlocked — click any button below.", ...l].slice(0, 30));
  }, []);

  useEffect(() => () => {
    soundRef.current?.dispose();
    weaponRef.current?.dispose();
    voiceRef.current?.dispose();
    ambienceRef.current?.stop();
    voiceRef.current = null;
    ambienceRef.current = null;
  }, []);

  const note = (msg: string) => setLog((l) => [msg, ...l].slice(0, 30));

  const fire = (cat: WeaponSoundCategory, weaponId: string) => {
    if (!ready) return unlock();
    weaponRef.current?.play(cat, {
      weaponId,
      environment: "urban",
      suppressed: false,
      volume: 0.9,
    });
    note(`weapon: ${weaponId} (${cat})`);
  };

  const fireSuppressed = (cat: WeaponSoundCategory, weaponId: string) => {
    if (!ready) return unlock();
    weaponRef.current?.play(cat, { weaponId, environment: "urban", suppressed: true, volume: 0.9 });
    note(`weapon (suppressed): ${weaponId}`);
  };

  const playVoice = (event: TacticalVoiceEvent) => {
    if (!ready) return unlock();
    voiceRef.current?.play(event);
    note(`voice: ${event}`);
  };

  const playAmbience = (mode: AmbienceMode) => {
    if (!ready) return unlock();
    ambienceRef.current?.setVolume(mix.masterVolume, mix.musicVolume);
    ambienceRef.current?.start(mode);
    setAmbienceMode(mode);
    note(`ambience: ${mode}`);
  };

  const stopAmbience = () => {
    ambienceRef.current?.stop();
    setAmbienceMode(null);
    note("ambience: stopped");
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 text-white">
      <h1 className="text-2xl font-black tracking-wide mb-1">SOUND BOARD TEST BENCH</h1>
      <p className="text-sm text-white/50 mb-6">
        Local diagnostic page. Nothing here is saved to your profile — it reads the mix you already
        configured in Settings.
      </p>

      {!ready && (
        <button onClick={unlock}
          className="mb-6 px-5 py-3 rounded-lg bg-emerald-500 text-black font-bold tracking-wide">
          PLAY (unlock audio)
        </button>
      )}

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">Weapon reports</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          {WEAPON_ROWS.map((row) => (
            <div key={row.label} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-2">
              <button onClick={() => fire(row.category, row.weaponId)}
                className="flex-1 text-left px-3 py-2 text-sm rounded bg-white/10 hover:bg-white/20">
                {row.label}
              </button>
              <button onClick={() => fireSuppressed(row.category, row.weaponId)}
                title="Suppressed variant"
                className="px-3 py-2 text-xs rounded bg-white/5 hover:bg-white/15 text-white/60">
                SUPP
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">
          Tactical voice lines (radio squelch in / out)
        </h2>
        <div className="flex flex-wrap gap-2">
          {VOICE_ROWS.map((event) => (
            <button key={event} onClick={() => playVoice(event)}
              className="px-3 py-2 text-sm rounded bg-white/10 hover:bg-white/20">
              {event.replace(/_/g, " ")}
            </button>
          ))}
        </div>
        <p className="text-xs text-white/40 mt-2">
          Voice uses the browser speech engine, so it needs a voice installed in your OS/browser.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">Music &amp; ambience</h2>
        <div className="flex flex-wrap gap-2">
          {AMBIENCE_ROWS.map((row) => (
            <button key={row.mode} onClick={() => playAmbience(row.mode)}
              className={`px-3 py-2 text-sm rounded hover:bg-white/20 ${ambienceMode === row.mode ? "bg-emerald-500/30" : "bg-white/10"}`}>
              {row.label}
            </button>
          ))}
          <button onClick={stopAmbience} className="px-3 py-2 text-sm rounded bg-red-500/20 hover:bg-red-500/30">
            Stop
          </button>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">Effects</h2>
        <div className="flex flex-wrap gap-2">
          {FX_ROWS.map((row) => (
            <button key={row.key}
              onClick={() => { if (!ready) return unlock(); if (soundRef.current) row.run(soundRef.current); note(`fx: ${row.key}`); }}
              className="px-3 py-2 text-sm rounded bg-white/10 hover:bg-white/20">
              {row.label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">Live mix</h2>
        <div className="grid sm:grid-cols-3 gap-2 text-xs text-white/60">
          {(["masterVolume", "weaponVolume", "combatVolume", "uiVolume", "footstepVolume", "musicVolume", "voiceVolume"] as const).map((key) => (
            <div key={key} className="rounded border border-white/10 px-3 py-2 flex justify-between">
              <span>{key}</span>
              <span className="text-white">{mix[key] ?? DEFAULT_AUDIO_MIX[key]}%</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-white/40 mt-2">Change these in Settings → Audio Mixer.</p>
      </section>

      <section className="mt-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-2">Event log</h2>
        <div className="h-40 overflow-y-auto rounded border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-white/60">
          {log.length === 0 ? <div className="text-white/25">Nothing played yet.</div>
            : log.map((line, i) => <div key={`${i}-${line}`}>{line}</div>)}
        </div>
      </section>
    </div>
  );
}
