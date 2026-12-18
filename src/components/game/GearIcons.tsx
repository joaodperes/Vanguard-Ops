"use client";
import { createElement, type ReactNode } from "react";
import {
  Bomb, Crosshair, Flame, Gauge, Hand, Layers, Radio, Shield,
  Skull, Sparkles, CircleDot, Target, Wrench, Zap, Disc3, ScanFace,
  CloudFog, Syringe,
  type LucideIcon,
} from "lucide-react";
import { EQUIPMENT, type EquipmentId } from "@/lib/equipment";
import { ATTACHMENTS } from "@/lib/game-data";

/** Shared, code-authored iconography for tactical gear and shoulder hardware.
 *
 * The HUD must never rely on a bare letter ("G", "V") to tell the player what
 * they are carrying: controllers, keyboards with different layouts and touch
 * players all read the same glyph. Every icon below is a vector component, so
 * nothing is hot-linked and the artwork ships with the bundle. */

type IconProps = { className?: string };

/** Small key hint. Used only in secondary help text — the HUD's own tactical
 *  and special clusters show the gear icon instead of a bare letter. */
export function KeyCap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <kbd className={`inline-flex h-4 min-w-4 items-center justify-center rounded border border-white/25 bg-white/10 px-1 font-mono text-[9px] font-black leading-none text-white/85 ${className}`}>
      {children}
    </kbd>
  );
}

export const EQUIPMENT_GLYPHS: Record<EquipmentId, { Icon: LucideIcon; color: string }> = {
  frag:        { Icon: Bomb,      color: "#fbbf24" },
  flashbang:   { Icon: Sparkles,  color: "#e0f2fe" },
  taser:       { Icon: Zap,       color: "#22d3ee" },
  mine:        { Icon: CircleDot, color: "#fb923c" },
  knives:      { Icon: Target,    color: "#cbd5e1" },
  cover:       { Icon: Shield,    color: "#7dd3fc" },
  poison_dart: { Icon: Skull,     color: "#86efac" },
  smoke:       { Icon: CloudFog,  color: "#94a3b8" },
  stim:        { Icon: Syringe,   color: "#4ade80" },
};

/** Tactical-slot glyph. Falls back to the frag silhouette for unknown ids so a
 * stale saved loadout can never collapse the whole HUD cluster. */
export function EquipmentIcon({ id, className = "h-3.5 w-3.5", dim }: IconProps & { id?: string | null; dim?: boolean }) {
  const entry = EQUIPMENT_GLYPHS[(id ?? "") as EquipmentId] ?? EQUIPMENT_GLYPHS.frag;
  const { Icon, color } = entry;
  return (
    <span className="inline-flex items-center" aria-hidden data-equipment-icon={id ?? "frag"}
      style={{ color: dim ? "#94a3b8" : color, opacity: dim ? 0.5 : 1 }}>
      <Icon className={className} />
    </span>
  );
}

export function equipmentIconName(id?: string | null) {
  return EQUIPMENT.find(e => e.id === id)?.name ?? EQUIPMENT[0].name;
}

/** Shoulder-hardware glyphs, keyed by the exact catalog attachment id. */
const ATTACHMENT_GLYPHS: Record<string, LucideIcon> = {
  barrel_mgl_falcon:        Bomb,      // underbarrel grenade launcher
  barrel_smoke_launcher:    Layers,    // smoke canister tube
  barrel_flash_breacher:    Sparkles,  // flash emitter
  barrel_hyperburst:        Zap,       // ramped burst capacitor
  barrel_cdp:               Radio,     // disruption pulse
  barrel_explosive_payload: Flame,     // explosive longshot rounds
  barrel_poison:            Skull,
  barrel_suppressor:        Gauge,
  barrel_subsonic:          Gauge,
  grip_fan_hammer:          Hand,      // fan-cocked revolver hand
  grip_bayonet_charge:      Crosshair, // fixed-blade charge
  grip_suppression:         Radio,
  grip_overdrive:           Gauge,
  grip_precision_charge:    Disc3,     // charge dial
  grip_feedback_loop:       Zap,
  grip_laser:               ScanFace,
  mag_drillcharge:          Flame,
};

export function attachmentGlyph(id?: string | null) {
  return (id && ATTACHMENT_GLYPHS[id]) || Wrench;
}

export function attachmentGlyphColor(id?: string | null) {
  if (id === "barrel_mgl_falcon" || id === "barrel_explosive_payload" || id === "mag_drillcharge") return "#fb923c";
  if (id === "barrel_smoke_launcher") return "#94a3b8";
  if (id === "barrel_flash_breacher") return "#f8fafc";
  if (id === "grip_precision_charge") return "#fcd34d";
  return "#e879f9";
}

/** Icon for the active special attachment. When the id is missing (older HUD
 * snapshots), fall back to a catalog lookup by display name. */
export function AttachmentIcon({ id, name, className = "h-3.5 w-3.5" }: IconProps & { id?: string | null; name?: string }) {
  const resolved = id || ATTACHMENTS.find(a => a.name === name)?.id || null;
  const Icon = attachmentGlyph(resolved);
  return (
    <span className="inline-flex items-center" aria-hidden data-special-icon={resolved ?? "unknown"}
      style={{ color: attachmentGlyphColor(resolved) }}>
      {createElement(Icon, { className })}
    </span>
  );
}
