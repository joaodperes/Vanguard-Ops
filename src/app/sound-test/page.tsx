"use client";
/**
 * Weapon sound test bench.
 *
 * Open /sound-test, click PLAY once to unlock audio, then audition every
 * cartridge in the game — bare muzzle, suppressed, and at range. Nothing here
 * is written to the player profile; it only mirrors the saved mix levels.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SoundManager } from "@/lib/sound";
import { WeaponAudio, caliberFor, type WeaponSoundCategory } from "@/lib/weapon-audio";
import { DEFAULT_AUDIO_MIX, audioGainLevels, type AudioMixSettings } from "@/lib/audio-mix";
import { useSettings } from "@/lib/settings-store";

interface Row { category: WeaponSoundCategory; weaponId: string; label: string; caliber: string }

const WEAPON_ROWS: Row[] = [
  { category: "pistol", weaponId: "pistol_side", label: "P-9", caliber: "9 mm" },
  { category: "pistol", weaponId: "pistol_bastion", label: "Bastion .45", caliber: ".45 ACP" },
  { category: "pistol", weaponId: "pistol_magnum", label: "Magnum .50", caliber: ".50 AE" },
  { category: "pdw", weaponId: "smg_vector", label: "Vector PDW", caliber: "4.6 PDW" },
  { category: "smg", weaponId: "smg_kp", label: "Kestrel SMG", caliber: "9 mm" },
  { category: "assault", weaponId: "rifle_ar", label: "VK-12 Assault", caliber: "5.56" },
  { category: "assault", weaponId: "rifle_falcon", label: "Falcon SR", caliber: "7.62" },
  { category: "assault", weaponId: "rifle_heavy", label: "Behemoth AR", caliber: "7.62" },
  { category: "dmr", weaponId: "dmr_scout", label: "Scout Tactical", caliber: "7.62" },
  { category: "dmr", weaponId: "dmr_heavy", label: "Executioner DMR", caliber: ".338" },
  { category: "sniper", weaponId: "sniper_scout", label: "Hunting Rifle", caliber: "7.62" },
  { category: "sniper", weaponId: "sniper_lr", label: "Longshot", caliber: ".338" },
  { category: "sniper", weaponId: "sniper_heavy", label: "Annihilator", caliber: ".50 BMG" },
  { category: "lmg", weaponId: "lmg_light", label: "Vanguard LSW", caliber: "5.56" },
  { category: "lmg", weaponId: "lmg_hv", label: "Hailstorm LMG", caliber: "7.62" },
  { category: "shotgun", weaponId: "shotgun_br", label: "Breacher", caliber: "12 ga" },
  { category: "shotgun", weaponId: "shotgun_combat", label: "Mauler CS", caliber: "12 ga" },
  { category: "melee", weaponId: "knife_tactical", label: "Tactical Knife", caliber: "—" },
  { category: "launcher", weaponId: "launcher_rocket", label: "RL-7 Launcher", caliber: "—" },
];

type Space = "outdoor" | "urban" | "indoor";
const SPACES: Space[] = ["outdoor", "urban", "indoor"];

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

const DISTANCES = [0, 12, 40, 80];

export default function SoundTestPage() {
  const mix = useSettings((s) => s.settings);
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [space, setSpace] = useState<Space>("outdoor");
  const [distance, setDistance] = useState(0);
  const soundRef = useRef<SoundManager | null>(null);
  const weaponRef = useRef<WeaponAudio | null>(null);

  const levels = useMemo(() => audioGainLevels(mix as AudioMixSettings), [mix]);

  // Mirror the player's saved mix so what you hear here matches a real match.
  useEffect(() => { useSettings.getState().load?.(); }, []);
  useEffect(() => {
    if (!ready) return;
    soundRef.current?.setMasterVolume(levels.master);
    soundRef.current?.setChannelVolumes({ weapons: levels.weapons, combat: levels.combat, ui: levels.ui });
    weaponRef.current?.setVolume(levels.weaponOutputPercent);
    weaponRef.current?.setFeedbackVolume(levels.combatOutputPercent);
  }, [ready, levels]);

  const unlock = useCallback(() => {
    if (!soundRef.current) soundRef.current = new SoundManager();
    if (!weaponRef.current) weaponRef.current = new WeaponAudio(80);
    soundRef.current.resume();
    weaponRef.current.unlock();
    setReady(true);
    setLog((l) => ["Audio unlocked — click any button below.", ...l].slice(0, 40));
  }, []);

  useEffect(() => () => {
    soundRef.current?.dispose();
    weaponRef.current?.dispose();
  }, []);

  const note = (msg: string) => setLog((l) => [msg, ...l].slice(0, 40));

  const fire = (row: Row, suppressed: boolean) => {
    if (!ready) return unlock();
    weaponRef.current?.play(row.category, {
      weaponId: row.weaponId,
      environment: space,
      suppressed,
      distance: distance > 0 ? distance : undefined,
      pan: distance > 0 ? 0.35 : undefined,
      volume: 0.9,
    });
    note(`${row.label} · ${row.caliber}${suppressed ? " · suppressed" : ""}${distance > 0 ? ` · ${distance} m` : ""}`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 text-white">
      <h1 className="text-2xl font-black tracking-wide mb-1">WEAPON SOUND TEST BENCH</h1>
      <p className="text-sm text-white/50 mb-6">
        Local diagnostic page. It reads the audio mix saved in Settings and never writes to your profile.
      </p>

      {!ready && (
        <button onClick={unlock}
          className="mb-6 px-5 py-3 rounded-lg bg-emerald-500 text-black font-bold tracking-wide">
          PLAY (unlock audio)
        </button>
      )}

      <section className="mb-6 flex flex-wrap gap-3 text-xs">
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
          <span className="text-white/50 uppercase tracking-widest">Space</span>
          {SPACES.map((s) => (
            <button key={s} onClick={() => setSpace(s)}
              className={`px-2 py-1 rounded ${space === s ? "bg-emerald-500/30 text-white" : "bg-white/5 text-white/60 hover:bg-white/15"}`}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
          <span className="text-white/50 uppercase tracking-widest">Distance</span>
          {DISTANCES.map((d) => (
            <button key={d} onClick={() => setDistance(d)}
              className={`px-2 py-1 rounded ${distance === d ? "bg-emerald-500/30 text-white" : "bg-white/5 text-white/60 hover:bg-white/15"}`}>
              {d === 0 ? "point blank" : `${d} m`}
            </button>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-xs uppercase tracking-widest text-emerald-400 mb-3">Weapon reports by cartridge</h2>
        <div className="grid sm:grid-cols-2 gap-2">
          {WEAPON_ROWS.map((row) => (
            <div key={row.weaponId} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-2">
              <button onClick={() => fire(row, false)}
                className="flex-1 text-left px-3 py-2 text-sm rounded bg-white/10 hover:bg-white/20">
                {row.label}
                <span className="text-white/40 text-xs ml-2">
                  {row.caliber}{caliberFor(row.weaponId) ? ` · ${Math.round(caliberFor(row.weaponId)!.punchHz)} Hz pulse` : ""}
                </span>
              </button>
              <button onClick={() => fire(row, true)} title="Suppressed"
                className="px-3 py-2 text-xs rounded bg-white/5 hover:bg-white/15 text-white/60">
                SUPP
              </button>
            </div>
          ))}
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
          {(["masterVolume", "weaponVolume", "combatVolume", "uiVolume", "footstepVolume"] as const).map((key) => (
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
