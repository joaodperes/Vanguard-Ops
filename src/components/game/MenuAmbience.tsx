"use client";
import { useEffect, useRef } from "react";
import { AmbienceAudio } from "@/lib/ambience-audio";
import { useSettings } from "@/lib/settings-store";

/** One process-wide menu bed so screen changes never restart the pad. */
let menuBed: AmbienceAudio | null = null;

function menuInstance(): AmbienceAudio {
  if (!menuBed) menuBed = new AmbienceAudio();
  return menuBed;
}

/**
 * Hub/menu background music. Renders nothing.
 *
 * The bed stays alive for the whole session and is only faded to silence while
 * a match (or the firing range) owns the shared audio context, so switching
 * screens never closes and rebuilds the AudioContext mid-sound.
 */
export function MenuAmbience({ active }: { active: boolean }) {
  const masterVolume = useSettings((s) => s.settings.masterVolume);
  const musicVolume = useSettings((s) => s.settings.musicVolume);
  const startedRef = useRef(false);

  // Start once, and retry whenever autoplay policy finally allows audio.
  useEffect(() => {
    const bed = menuInstance();
    const boot = () => {
      bed.setVolume(masterVolume, musicVolume);
      if (!bed.isRunning()) bed.start("menu");
      else bed.resume();
      startedRef.current = true;
    };
    boot();
    window.addEventListener("pointerdown", boot);
    window.addEventListener("keydown", boot);
    return () => {
      window.removeEventListener("pointerdown", boot);
      window.removeEventListener("keydown", boot);
      bed.stop();
      menuBed = null;
      startedRef.current = false;
    };
    // Volume is applied by the effect below; boot only needs to run once.
  }, []);

  // Follow the player's Master + Music sliders, and mute while in a match.
  useEffect(() => {
    if (!startedRef.current) return;
    menuInstance().setVolume(masterVolume, active ? musicVolume : 0);
  }, [masterVolume, musicVolume, active]);

  return null;
}
