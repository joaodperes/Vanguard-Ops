"use client";
import {useSettings} from "@/lib/settings-store";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GungameLauncherReport, HudState, ScoreRow } from "@/lib/fps-engine";
import { formatMatchClock } from "@/lib/match-clock";
import { operationById, OPERATION_DEADLINE_SECONDS } from "@/lib/operations";
import { SURVIVAL_UPGRADES, survivalUpgradeValueText, type SurvivalUpgradeId } from "@/lib/survival-upgrades";
import { scoreboardRules } from "@/lib/scoreboard-rules";
import { isFreeForAllMode, type GameMode } from "@/lib/game-protocol";
import { Minimap } from "./Minimap";
import { weaponById, WEAPONS, ATTACHMENTS } from "@/lib/game-data";
import { displayMapLabel } from "@/lib/display-labels";
import { deathCauseLabel } from "@/lib/death-cause";
import { matchHudInfo } from "@/lib/match-hud";
import { LAVA_DEATH_SOURCE } from "@/lib/dynamic-environment";
import { orbitalChargeLabel } from "@/lib/orbital-reactor";
import { ctfFlagLine, killRank, teamScorePerspective } from "@/lib/hud-top-stats";
import { combatIdentity } from "@/lib/combat-identity";
import { TEAM_IDENTITIES, teamIdentity } from "@/lib/team-identity";
import { Heart, Zap, Trophy, Skull, Clock, LogOut, Users, UserRound, AlertTriangle, Crosshair as CrosshairIcon, Shield, ChevronUp, Siren, ChevronLeft, ChevronRight, Bomb } from "lucide-react";
import { SEARCH_DESTROY_RULES } from "@/lib/game-mode-rules";
import { EquipmentIcon, AttachmentIcon } from "./GearIcons";
import { equipmentById } from "@/lib/equipment";

interface Props {
  hud: HudState;
  onExit: () => void;
  onExitMech?: () => void;
  onSpectatorCycle?: (direction:number) => void;
  onDropBomb?: () => void;
  onRespawn?: () => void;
  mode: GameMode;
  crosshairColor?: string;
  crosshairSize?: number;
  reticleStyle?: string;
  showPing?: boolean;
  isTouch?: boolean;
  scopeOverlay?: boolean;
}

export function Hud({ hud, onExit, onExitMech, onSpectatorCycle, onDropBomb, onRespawn, mode, crosshairColor = "#22c55e", crosshairSize = 8, reticleStyle = "classic", showPing = true, isTouch = false, scopeOverlay = true }: Props) {
  const scoreboardKey=useSettings(s=>s.settings.keyBindings.Tab);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const scoreboardScrollRef = useRef<HTMLDivElement | null>(null);
  const [hitFlash, setHitFlash] = useState(0);
  const [dmgFlash, setDmgFlash] = useState(0);
  const [killstreakShown, setKillstreakShown] = useState<string | null>(null);
  const [eliminationShown, setEliminationShown] = useState<HudState["lastElimination"]>();
  useEffect(() => {
    if (!hud.lastElimination?.at) return;
    setEliminationShown(hud.lastElimination);
    const timeout = setTimeout(() => setEliminationShown(undefined), 1500);
    return () => clearTimeout(timeout);
  }, [hud.lastElimination?.at]);

  // The HUD root is pointer-events-none, and while the pointer is locked the
  // browser delivers wheel events to the canvas rather than to the panel, so an
  // `overflow-y-auto` scoreboard could not be scrolled at all. Drive the scroll
  // container ourselves while the board is open.
  const scoreboardVisible = (showScoreboard || hud.controllerScoreboard) && (hud.pointerLocked || !!hud.matchEnding);
  useEffect(() => {
    if (!scoreboardVisible) return;
    const onWheel = (e: WheelEvent) => {
      const el = scoreboardScrollRef.current;
      if (!el) return;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) return;
      e.preventDefault();
      el.scrollTop = Math.max(0, Math.min(max, el.scrollTop + e.deltaY));
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [scoreboardVisible]);

  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      // Only open the scoreboard while the player is actively in the match
      // (pointer locked). This prevents Tab from opening the scoreboard over
      // the "CLICK TO PLAY" overlay when the pointer is unlocked.
      if (e.code === scoreboardKey && (hud.pointerLocked || !!hud.matchEnding)) { e.preventDefault(); setShowScoreboard(true); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === scoreboardKey) setShowScoreboard(false); };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", dn); window.removeEventListener("keyup", up); };
  }, [hud.pointerLocked, hud.matchEnding, scoreboardKey]);

  // ---- Prevent scoreboard / click-to-play overlap ----
  // The "CLICK TO PLAY" overlay (rendered by GameCanvas) shows whenever the
  // pointer is unlocked (e.g. after pressing Escape). If the player was
  // holding Tab at that moment — or presses Tab while unlocked — the
  // scoreboard would render ON TOP of the click-to-play box, producing the
  // overlap the user reported. Fix: the scoreboard is only meaningful while
  // the player is actually in the match (pointer locked). Whenever the
  // pointer unlocks, force the scoreboard closed and ignore Tab presses
  // until the pointer is locked again. This makes the two overlays mutually
  // exclusive by construction.
  useEffect(() => {
    if (!hud.pointerLocked && !hud.matchEnding) setShowScoreboard(false);
  }, [hud.pointerLocked, hud.matchEnding, scoreboardKey]);

  useEffect(() => { if (hud.hitMarker) setHitFlash(hud.hitMarker); }, [hud.hitMarker]);
  // Round 20g: Headshot marker — separate flash state for the distinct red marker.
  const [hsFlash, setHsFlash] = useState(0);
  useEffect(() => { if (hud.headshotMarker) setHsFlash(hud.headshotMarker); }, [hud.headshotMarker]);
  useEffect(() => { if (hud.damageFlash) setDmgFlash(hud.damageFlash); }, [hud.damageFlash]);

  // Show killstreak callout for ~1.8s when it changes
  useEffect(() => {
    if (hud.killstreak && hud.killstreak.at > 0) {
      const now = performance.now();
      if (now - hud.killstreak.at < 1800) {
        setKillstreakShown(hud.killstreak.label);
        const t = setTimeout(() => setKillstreakShown(null), 1800 - (now - hud.killstreak.at));
        return () => clearTimeout(t);
      }
    }
  }, [hud.killstreak]);

  const now = performance.now();
  const hitMarkerAge = now - hitFlash;
  const showHit = hitMarkerAge < 220;
  // Round 20g: Headshot marker — shows a distinct red "X" marker on headshots.
  const hsMarkerAge = now - hsFlash;
  const showHsMarker = hsMarkerAge < 400;
  const dmgAge = now - dmgFlash;
  const showDmg = dmgAge < 350;
  const shieldAge = now - (hud.riotShieldHitFlash ?? 0);
  const showShieldHit = hud.alive && hud.riotShieldHp !== undefined && shieldAge >= 0 && shieldAge < 320;
  const healthPct = hud.health / hud.maxHealth;
  const ammoPct = hud.magSize > 0 ? hud.ammo / hud.magSize : 0;
  const lowAmmo = ammoPct < 0.25 && hud.ammo > 0;
  const frontierCurrentMagazine = hud.akimbo
    ? (hud.akimboLeftAmmo ?? 0) + (hud.akimboRightAmmo ?? 0)
    : hud.ammo;
  const frontierReserve = Math.max(0,(hud.frontierAmmoRemaining ?? (hud.magSize + Math.max(1,Math.floor(hud.magSize*3*0.65)))) - frontierCurrentMagazine);
  const clockText = formatMatchClock(hud);
  const searchDestroyTimerEnd = hud.searchDestroy?.phase === "planted" ? hud.searchDestroy.bomb.detonatesAt :
    hud.searchDestroy?.phase === "preparation" ? hud.searchDestroy.preparationEndsAt : hud.searchDestroy?.roundEndsAt;
  const searchDestroyClockText = searchDestroyTimerEnd
    ? `${Math.max(0, Math.ceil((searchDestroyTimerEnd - Date.now()) / 1000))}s` : "—";
  const searchDestroyClockLabel = hud.searchDestroy?.phase === "planted"
    ? "FUSE" : hud.searchDestroy?.phase === "preparation" ? "PREP" : "ROUND";
  const scoreboardRuleLabels = scoreboardRules(mode, hud);
  const matchInfo = matchHudInfo(mode, hud.survivalTier, !!hud.operation);

  // damage direction indicator
  const showDamageDir = hud.damageDir !== undefined && hud.damageDirAt && (now - hud.damageDirAt < 1500);

  // ---- Dynamic crosshair gap (driven by spread factor) ----
  // crosshairSize is the base arm length. When spread is high (sprinting/moving),
  // the gap from center grows so the crosshair visually "opens up".
  const spreadFactor = hud.spreadFactor ?? 0;
  const dynamicGap = 2 + spreadFactor * 30;  // up to ~62 px for high-spread sniper/shotgun hipfire
  // ---- Health-regen cooldown ring (visible while waiting for regen) ----
  const regenMs = hud.regenCooldownMs ?? 0;
  const regenWaiting = regenMs > 0 && hud.alive && hud.health < hud.maxHealth;
  const regenSec = Math.ceil(regenMs / 1000);
  // Slot 4 displays its recharge progress even while the player holds a rifle.
  const slotNum = hud.weaponSlot === "primary" ? 1 : hud.weaponSlot === "secondary" ? 2 : hud.weaponSlot === "melee" ? 3 : 4;
  const wonderSlotStatus = !hud.wonderWeaponId ? undefined :
    hud.wonderWeaponId === "wonder_riot_shield"
      ? (hud.wonderShieldHp??0)>0 ? "READY" : `${Math.ceil((hud.wonderShieldRechargeMs??0)/1000)}s`
      : (hud.wonderCharges??0)>0
        ? `${hud.wonderCharges}/${hud.wonderChargeMax??1}`
        : `${Math.ceil((hud.wonderSlotCooldownMs??0)/1000)}s`;

  const wonderSlotProgress = !hud.wonderWeaponId ? undefined :
    hud.wonderWeaponId === "wonder_riot_shield"
      ? (hud.wonderShieldHp ?? 0) > 0 ? 1 :
        Math.max(0,1-(hud.wonderShieldRechargeMs ?? 0)/55000)
      : (hud.wonderCharges ?? 0) > 0 ? 1 :
        Math.max(0,Math.min(1,1-(hud.wonderSlotCooldownMs ?? 0)/Math.max(1,hud.wonderSlotChargeTotalMs ?? 1)));

  // ---- Local player's team (TDM scoreboard grouping) ----
  // In TDM mode the scoreboard is split into Red/Blue panels; we use this to
  // mark every teammate as an "ally" (Shield icon) since all players on your
  // team are friendlies.
  const selfTeam = hud.playerTeam ?? hud.scoreboard.find(r => r.isSelf)?.team;
  // Rank by whatever the mode scores: Most Wanted banks bounty points, so a
  // kill-based rank told the player they were first while the board said third.
  const ranking = killRank(
    hud.scoreboard,
    mode === "bounty" ? hud.bountyScore ?? 0 : hud.kills,
    mode === "bounty" ? "score" : "kills",
  );
  const teamScores = teamScorePerspective(hud.teamScores, selfTeam);
  const flagLine = hud.ctfFlags ? ctfFlagLine(hud.ctfFlags, selfTeam, !!hud.ctfCarrying) : null;
  const clockEnding = !hud.unlimitedTime && !hud.ctfOvertime && hud.timeLeft > 0 && hud.timeLeft <= 30;
  const hardpointRemainingMs = hud.hardpoint ? Math.max(0,hud.hardpoint.phaseEndsAt-Date.now()) : 0;
  // Hardpoint ownership uses the same team identities as the world ring and
  // radar: teal Alpha / violet Bravo / yellow neutral. Red text is reserved for
  // incoming damage, never for "the other team owns the hill".
  // The per-player "score" column is whatever the mode actually scores.
  const scoreColumnLabel = mode === "ctf" ? "Cap" : mode === "killconfirmed" ? "Pts"
    : mode === "hardpoint" ? "Time" : "Scr";
  const hardpointOwnerColor = !hud.hardpoint ? "text-emerald-200"
    : hud.hardpoint.phase==="transition" ? "text-amber-200"
    : hud.hardpoint.owner==="neutral" || hud.hardpoint.owner==="contested" ? "text-yellow-300"
    : hud.hardpoint.owner===hud.playerTeam
      ? (hud.playerTeam==="blue" ? "text-violet-300" : "text-teal-300")
      : (hud.playerTeam==="blue" ? "text-teal-300" : "text-violet-300");

  return (
    <div className="absolute inset-0 pointer-events-none select-none font-mono">
      <SearchDestroyInteractionOverlay hud={hud} isTouch={isTouch} />
      {/* Inside the Juggernaut: the view through a steel helmet aperture, not an
          ordinary infantry HUD. Keep the centre unobstructed for aiming. */}
      {hud.mechArmor!==undefined && (
        <div className="absolute inset-0 overflow-hidden" data-testid="juggernaut-visor">
          <div className="absolute inset-0" style={{
            boxShadow:"inset 0 0 0 9px rgba(12,19,25,.93), inset 0 0 0 17px rgba(65,88,100,.74), inset 0 0 95px 40px rgba(0,0,0,.75)",
          }} />
          <div className="absolute inset-x-[5%] top-0 h-8 rounded-b-[55%] border-b-[5px] border-slate-500/80 bg-gradient-to-b from-slate-950 to-transparent" />
          <div className="absolute inset-x-[5%] bottom-0 h-10 rounded-t-[55%] border-t-[5px] border-slate-500/80 bg-gradient-to-t from-slate-950 to-transparent" />
          <div className="absolute top-[7%] bottom-[7%] left-0 w-[4%] rounded-r-[60%] border-r-[5px] border-slate-500/70 bg-slate-950/90" />
          <div className="absolute top-[7%] bottom-[7%] right-0 w-[4%] rounded-l-[60%] border-l-[5px] border-slate-500/70 bg-slate-950/90" />
          <div className="absolute bottom-16 left-[7%] text-cyan-200/80 text-[10px] uppercase tracking-[.23em]">
            <span className="block text-xs font-black tracking-wider">L / MINIGUN</span>
            <span>LMB · {hud.mechMinigunAmmo??0} ROUNDS</span>
          </div>
          <div className="absolute bottom-16 right-[7%] text-amber-200/80 text-right text-[10px] uppercase tracking-[.23em]">
            <span className="block text-xs font-black tracking-wider">R / {hud.mechSecondaryName??"Shotgun"}</span>
            <span>RMB · {hud.mechSecondaryAmmo??0} ROUNDS</span>
          </div>
          <div className="absolute top-[15%] left-[7%] text-cyan-300/65 text-[9px] tracking-[.18em]">PILOT LINK · ACTIVE</div>
          <div className="absolute top-[15%] right-[7%] text-cyan-300/65 text-[9px] tracking-[.18em] text-right">TACTICAL VISOR</div>
        </div>
      )}
      {hud.mechEnterAvailable&&<div className="absolute top-[28%] left-1/2 -translate-x-1/2 rounded-lg border border-sky-400/70 bg-slate-950/90 px-5 py-3 text-center shadow-lg shadow-sky-900/30">
        <div className="text-sky-200 text-sm font-black tracking-widest">JUGGERNAUT READY</div>
        <div className="text-white text-xs mt-1">PRESS E TO ENTER MECH</div>
      </div>}
      {hud.mechArmor!==undefined&&<div className="absolute top-14 left-1/2 -translate-x-1/2 rounded-lg border border-cyan-500/60 bg-slate-950/90 px-4 py-3 text-center min-w-64 shadow-md shadow-cyan-900/30">
        <div className="text-cyan-200 text-sm tracking-[.15em] font-bold">JUGGERNAUT</div>
        <div className="text-white font-black text-lg mt-1">ARMOR {Math.ceil(hud.mechArmor)}/{hud.mechArmorMax??450}</div>
        <div className="mt-1 grid grid-cols-2 gap-4 text-[11px]">
          <span className="text-emerald-200">LMB · Minigun <b>{hud.mechMinigunAmmo??0}</b></span>
          <span className="text-amber-200">RMB · {hud.mechSecondaryName??"Shotgun"} <b>{hud.mechSecondaryAmmo??0}</b></span>
        </div>
        <div className="text-[10px] text-white/50 mt-1">No jumping, sprinting or ADS · X to exit</div>
        <button type="button" onClick={onExitMech} disabled={!onExitMech}
          className="pointer-events-auto mt-2 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
          Exit Juggernaut (X)
        </button>
      </div>}
      {hud.railChargePercent!==undefined&&<div className="absolute left-1/2 -translate-x-1/2 top-[19%] rounded-md border border-sky-400/40 bg-black/70 px-4 py-2 text-xs text-sky-200">
        PHASEBREAKER CHARGING · {hud.railChargePercent}%
      </div>}
      {hud.chronoRecallMs!==undefined&&hud.chronoRecallMs>0&&<div className="absolute top-[23%] left-1/2 -translate-x-1/2 rounded-md border border-violet-400/50 bg-black/70 px-4 py-2 text-xs text-violet-200">
        CHRONO ANCHOR ACTIVE · FIRE TO RETURN · {(hud.chronoRecallMs/1000).toFixed(1)}s
      </div>}
      {hud.alive && !hud.matchEnding && !!hud.combatThreats?.length && (
        <div className="absolute left-1/2 -translate-x-1/2 top-[33%] flex flex-col gap-1 max-w-[85vw]" data-testid="combat-threats">
          {hud.combatThreats.map(threat => (
            <div key={threat.id} className="flex items-center gap-2 rounded-md border bg-black/85 px-3 py-1.5 text-[10px] sm:text-xs" style={{ borderColor: threat.color }}>
              <span aria-label="Direction of hazard" className="inline-block text-lg" style={{ color: threat.color, transform: `rotate(${threat.angle}rad)` }}>↑</span>
              <div><span className="font-bold" style={{ color: threat.color }}>{threat.label} · {threat.inside ? "DANGER" : `${threat.distance}m`}</span>
                <div className="text-white/90">{threat.action}</div></div>
            </div>
          ))}
        </div>
      )}
      {/* damage vignette */}
      {showDmg && (
        <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 200px 40px rgba(239,68,68,0.55)", opacity: 1 - dmgAge / 350 }} />
      )}
      {/* Absorbed shield rounds get a distinct, gentle steel-blue edge flash,
          never the full red health-damage vignette or health-regen penalty. */}
      {showShieldHit && (
        <div className="absolute inset-0" style={{
          boxShadow:"inset 0 0 110px 18px rgba(107,185,213,0.28)",
          opacity:Math.max(0,1-shieldAge/320),
        }} />
      )}
      {hud.alive && (hud.suppressionRemainingMs??0)>0 && <div className="absolute inset-0 pointer-events-none" style={{background:"radial-gradient(ellipse at center, transparent 55%, rgba(196,120,45,.18) 100%)"}}><div className="absolute top-[30%] left-1/2 -translate-x-1/2 rounded border border-amber-400/40 bg-black/65 px-3 py-1 text-[10px] font-black tracking-[.22em] text-amber-300">SUPPRESSED</div></div>}
      {/* Flashbang: blurry, desaturated afterimage instead of painful full-screen white. */}
      {hud.alive && (hud.flashRemainingMs??0)>0 && (
        <>
          <div className="absolute inset-0" style={{
            background:"radial-gradient(ellipse at 50% 44%, rgba(192,195,186,.66) 0%, rgba(119,126,127,.74) 61%, rgba(15,21,27,.86) 100%)",
            backdropFilter:`blur(${Math.min(12,(hud.flashRemainingMs??0)/280*1.5)}px) saturate(0.12) contrast(0.72)`,
            WebkitBackdropFilter:`blur(${Math.min(12,(hud.flashRemainingMs??0)/280*1.5)}px) saturate(0.12) contrast(0.72)`,
            opacity:Math.min(.92,Math.max(0,(hud.flashRemainingMs??0)/1800)),
          }} />
          <div className="absolute left-1/2 top-[21%] -translate-x-1/2 flex items-center gap-2 rounded border border-white/35 bg-black/75 px-4 py-2 font-black tracking-[0.22em] text-white text-sm">
            <AlertTriangle className="w-4 h-4" />
            FLASHED · {Math.ceil((hud.flashRemainingMs??0)/1000)}S
          </div>
        </>
      )}
      {/* Tasers jam ADS and add sway, small involuntary steps and hipfire
          inaccuracy without preventing movement, reloads or firing. */}
      {hud.alive && (hud.taserRemainingMs??0)>0 && (
        <>
          <div className="absolute inset-0 animate-pulse" style={{
            boxShadow:"inset 0 0 95px 12px rgba(24,200,255,0.26)",
          }} />
          <div className="absolute left-1/2 top-[26%] -translate-x-1/2 flex items-center gap-2 rounded border border-cyan-300/70 bg-black/75 px-4 py-2 font-black tracking-[0.16em] text-cyan-200 text-sm"
               style={{textShadow:"0 0 12px rgba(40,210,255,.5)"}}>
            <Zap className="w-4 h-4 animate-pulse" />
            TASERED · ADS JAMMED / AIM UNSTABLE · {Math.ceil((hud.taserRemainingMs??0)/1000)}S
          </div>
        </>
      )}
      {/* Round 20h: Spawn protection overlay — cyan vignette + "PROTECTED" label */}
      {hud.alive && hud.selfSpawnProtected && (
        <>
          <div className="absolute inset-0 animate-pulse" style={{ boxShadow: "inset 0 0 180px 30px rgba(34,211,238,0.3)" }} />
          <div className="absolute left-1/2 top-[15%] -translate-x-1/2 text-cyan-300 text-xs font-bold uppercase tracking-[0.3em] flex items-center gap-1.5"
               style={{ animation: "countdownPulse 1s ease-in-out infinite", textShadow: "0 0 10px rgba(34,211,238,0.6)" }}>
            <Shield className="w-3.5 h-3.5" /> Protected
          </div>
        </>
      )}
      {/* low-health vignette */}
      {hud.alive && healthPct <= 0.25 && (
        <div className="absolute inset-0 animate-pulse" style={{ boxShadow: "inset 0 0 200px 40px rgba(239,68,68,0.35)" }} />
      )}

      {/* crosshair OR scope reticle overlay */}
      {hud.alive && (hud.pointerLocked || isTouch) && (
        <ScopeOrCrosshair
          hud={hud}
          crosshairColor={crosshairColor}
          crosshairSize={crosshairSize}
          reticleStyle={reticleStyle}
          dynamicGap={dynamicGap}
          showHit={showHit}
          hitMarkerAge={hitMarkerAge}
          scopeOverlay={scopeOverlay}
        />
      )}

      {/* Round 20g: Headshot marker — distinct red "X" with skull icon.
          Shows for ~400ms after a headshot hit (longer than the normal hit
          marker's 220ms) so the player clearly sees they landed a headshot. */}
      {hud.alive && showHsMarker && (hud.pointerLocked || isTouch) && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ opacity: 1 - hsMarkerAge / 400 }}>
          <svg width="48" height="48" viewBox="0 0 48 48" style={{ animation: "countdownPop 0.3s ease-out" }}>
            {/* Red X marker */}
            <line x1="10" y1="10" x2="20" y2="20" stroke="#ff3b3b" strokeWidth="3" strokeLinecap="round" />
            <line x1="38" y1="10" x2="28" y2="20" stroke="#ff3b3b" strokeWidth="3" strokeLinecap="round" />
            <line x1="10" y1="38" x2="20" y2="28" stroke="#ff3b3b" strokeWidth="3" strokeLinecap="round" />
            <line x1="38" y1="38" x2="28" y2="28" stroke="#ff3b3b" strokeWidth="3" strokeLinecap="round" />
            {/* Center dot */}
            <circle cx="24" cy="24" r="2" fill="#ff3b3b" />
          </svg>
          <div className="absolute left-1/2 top-full mt-1 -translate-x-1/2 text-[9px] font-black text-rose-400 uppercase tracking-wider whitespace-nowrap" style={{ textShadow: "0 0 8px rgba(255,59,59,0.6)" }}>
            Headshot
          </div>
        </div>
      )}

      {/* Personal elimination confirmation. Only shown for your own kills. */}
      {hud.alive && eliminationShown && (
        <div className="absolute top-[32%] left-1/2 -translate-x-1/2 text-center" style={{ animation: "eliminationPop 0.2s ease-out" }}>
          <div className="rounded-lg border border-amber-400/40 bg-black/75 backdrop-blur px-4 py-2 shadow-lg">
            <span className="text-amber-300 text-sm font-black tracking-[0.2em]">{eliminationShown.headshot ? "HEADSHOT ELIMINATION" : "ELIMINATED"}</span>
            <div className="text-white/80 text-xs mt-0.5">{eliminationShown.victim}</div>
          </div>
        </div>
      )}
      {/* killstreak callout — center-top */}
      {killstreakShown && hud.killstreak && (
        <div className="absolute left-1/2 top-[22%] -translate-x-1/2 text-center" style={{ animation: "killstreakPop 0.4s ease-out" }}>
          <div className="text-5xl font-black tracking-widest mb-1" style={{ color: hud.killstreak.color, textShadow: `0 0 20px ${hud.killstreak.color}` }}>
            {hud.killstreak.icon}
          </div>
          <div className="text-xl font-bold tracking-[0.3em]" style={{ color: hud.killstreak.color, textShadow: `0 0 12px ${hud.killstreak.color}` }}>
            {killstreakShown}
          </div>
        </div>
      )}

      {/* damage direction indicator */}
      {showDamageDir && hud.damageDir !== undefined && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: 220, height: 220 }}>
          <div
            className="absolute left-1/2 top-0 -translate-x-1/2"
            style={{ transformOrigin: "50% 110px", transform: `rotate(${(hud.damageDir * 180) / Math.PI}deg)` }}
          >
            <div className="flex flex-col items-center" style={{ animation: "dmgDirFade 1.5s ease-out forwards" }}>
              <div className="text-rose-500" style={{ filter: "drop-shadow(0 0 6px rgba(239,68,68,0.8))" }}>
                <AlertTriangle className="w-7 h-7" fill="currentColor" />
              </div>
            </div>
          </div>
        </div>
      )}


      {hud.operation&&(()=>{
        const mission=operationById(hud.operation.missionId),goal=mission?.objectives[hud.operation.stage],w=hud.operationWaypoint;
        if(!mission||!goal)return null;
        const progress=Math.floor(hud.operation.progress);
        const objectiveStatus=(goal.kind==='clear'||goal.kind==='eliminate') ? "Eliminate all hostiles"
          : goal.kind==='survive' ? `Survive the response wave · ${Math.max(0,Math.ceil(goal.seconds-hud.operation.stageElapsed))}s remaining`
          : goal.kind==='secure' ? `Secure site · ${progress}/${goal.seconds}s`
          : goal.kind==='defend' ? goal.killTarget ? `Hold site · ${progress}/${goal.killTarget} kills · ${Math.max(0,Math.ceil(goal.seconds-hud.operation.stageElapsed))}s · Reinforcements ${hud.operation.pulse}` : `Hold upload · ${progress}/${goal.seconds}s · Reinforcements ${hud.operation.pulse}`
          : goal.kind==='recover' ? `Recover package · ${progress}/${goal.seconds}s`
          : goal.kind==='deliver' ? hud.operation.carrierId ? `Carry package to marker · ${progress}/${goal.seconds}s` : "Pick up the dropped package"
          : goal.kind==='escort' ? `Escort ${goal.payload??'vehicle'} to destination · stay nearby to move it`
          : `Extract · all operatives at zone · ${progress}/${goal.seconds}s`;
        const timedObjective=goal.kind!=='clear'&&goal.kind!=='eliminate'&&goal.kind!=='deliver'||goal.kind==='deliver'&&!!hud.operation.carrierId;
        const objectivePct=goal.killTarget?Math.min(100,100*progress/goal.killTarget):goal.seconds>0?Math.min(100,100*progress/goal.seconds):0;
        const deadlineLeft=Math.max(0,OPERATION_DEADLINE_SECONDS-hud.operation.elapsed);
        const deadlinePct=Math.min(100,100*deadlineLeft/OPERATION_DEADLINE_SECONDS);
        const deadlineUrgent=deadlineLeft<=60,deadlineWarning=deadlineLeft<=300;
        const deadlineColor=deadlineUrgent?"text-rose-300":deadlineWarning?"text-amber-300":"text-white/65";
        const deadlineClock=`${Math.floor(deadlineLeft/60)}:${String(Math.ceil(deadlineLeft%60)).padStart(2,"0")}`;
        return <div className={`absolute ${isTouch ? "left-3 top-14 w-[calc(100vw-10rem)] max-w-sm p-2":"left-1/2 -translate-x-1/2 top-20 w-full max-w-md p-3"} rounded-lg border border-amber-400/40 bg-black/85 text-center pointer-events-none`}>
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="text-[10px] text-amber-300 uppercase tracking-widest truncate">{mission.title} · {hud.operation.stage+1}/{mission.objectives.length}</div>
            <div className={`shrink-0 text-xs font-black tabular-nums ${deadlineColor} ${deadlineUrgent?"animate-pulse":""}`}>ABORT IN {deadlineClock}</div>
          </div>
          <div className="h-1 rounded-full bg-white/10 mb-2 overflow-hidden"><div className={`h-full transition-[width] duration-500 ${deadlineUrgent?"bg-rose-400":deadlineWarning?"bg-amber-400":"bg-white/40"}`} style={{width:`${deadlinePct}%`}} /></div>
          <div className="text-white font-bold text-sm">{goal.label}</div>
          <div className="text-xs text-white/75 mt-1">{objectiveStatus} · {hud.survivalEnemiesLeft??0} hostiles</div>
          {timedObjective&&goal.seconds>0&&<div className="h-1 rounded-full bg-white/10 mt-2 overflow-hidden"><div className="h-full bg-amber-400 transition-[width] duration-200" style={{width:`${objectivePct}%`}} /></div>}
          {w&&<div className="flex justify-center items-center gap-2 text-amber-200 text-xs mt-1"><span className="inline-block text-lg" style={{transform:`rotate(${-w.angle}rad)`}}>↑</span> ◆ {Math.round(w.distance)}m {Math.abs(w.vertical)>2.5 ? w.vertical>0 ? "· Above":"· Below":""}</div>}
          <div className={`text-[10px] ${hud.operation.intel ? "text-emerald-300 font-semibold":"text-white/50"}`}>{hud.operation.intel ? "✓ Optional intel recovered":"◇ Intel optional"}</div>
          {goal.kind==='escort'&&<div className="mt-2">
            <div className="flex justify-between text-[10px] font-bold text-white/80"><span>{goal.payload??'Escort vehicle'} integrity</span><span>{Math.ceil(hud.operation.escortHp??0)}/{hud.operation.escortMaxHp??650} HP</span></div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden mt-1"><div className={`h-full transition-[width] ${((hud.operation.escortHp??0)/(hud.operation.escortMaxHp??650))>.5?'bg-emerald-400':((hud.operation.escortHp??0)/(hud.operation.escortMaxHp??650))>.25?'bg-amber-400':'bg-rose-400'}`} style={{width:`${Math.max(0,Math.min(100,100*(hud.operation.escortHp??0)/(hud.operation.escortMaxHp??650)))}%`}} /></div>
          </div>}
          {mission.optionalChallenge&&<div className={`text-[10px] mt-1 ${hud.operation.optionalChallengeStatus==='failed'?'text-rose-300':hud.operation.optionalChallengeStatus==='complete'?'text-emerald-300':'text-amber-200'}`}>{hud.operation.optionalChallengeStatus==='complete'?'◇ Alarm prevented':hud.operation.optionalChallengeStatus==='failed'?'◇ Alarm raised · later enemy numbers increased':`◇ ${mission.optionalChallenge.label}: ${hud.operation.optionalChallengeKills??0}/${mission.optionalChallenge.kills} · ${Math.max(0,Math.ceil(mission.optionalChallenge.seconds-(hud.operation.optionalChallengeElapsed??0)))}s`}</div>}
          {hud.operation.carrierId&&<div className="text-[10px] text-amber-200">Package carrier: {hud.scoreboard.find(player=>player.id===hud.operation?.carrierId)?.name??"Squad operative"} · Bring them to ◆</div>}
          
        </div>;
      })()}
      {hud.operationNotice && performance.now() - hud.operationNotice.at < 4200 && (
        <div key={hud.operationNotice.at} role="status" aria-live="polite"
          className={"absolute left-1/2 -translate-x-1/2 z-20 max-w-[92vw] rounded-xl border border-amber-400/40 bg-black/85 px-5 py-3 text-center shadow-xl pointer-events-none " + (isTouch ? "top-[38%]" : "top-64")}>
          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300 mb-1">
            {hud.operationNotice.kind === "intel" ? "Optional intel" : hud.operationNotice.kind === "challenge" ? "Optional challenge" : "Mission update"}
          </div>
          <div className="text-sm font-bold text-white">{hud.operationNotice.message}</div>
        </div>
      )}
      {/* Lean, objective-only scoreboard. Mode identity remains in countdown / TAB scoreboard. */}
      <div className={`absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1 max-w-[96vw] ${isTouch ? "top-1.5" : "top-3"}`}>
        <div className={`flex items-center justify-center whitespace-nowrap ${isTouch ? "gap-1" : "gap-2"}`}>
          {mode === "survival" ? (
            <>
              <div className={`bg-black/65 backdrop-blur rounded-lg border border-amber-500/30 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                <Skull className={isTouch ? "w-3 h-3 text-amber-400" : "w-4 h-4 text-amber-400"} />
                <span className={`text-white/60 uppercase ${isTouch ? "text-[9px]" : "text-xs"}`}>{hud.operation ? "Stage":"Wave"}</span>
                <span className={`text-amber-300 font-black tabular-nums ${isTouch ? "text-sm" : "text-lg"}`}>{hud.survivalWave ?? 0}</span>
              </div>
              <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                <Clock className="w-3 h-3 text-white/60" />
                <span className={`text-white font-bold tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{clockText}</span>
              </div>
              <div className={`backdrop-blur rounded-lg border flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"} ${(hud.survivalPrepLeft ?? 0) > 0 ? "bg-amber-950/70 border-amber-500/30" : "bg-black/65 border-rose-500/30"}`}>
                <span className={`uppercase ${isTouch ? "text-[9px]" : "text-xs"} ${(hud.survivalPrepLeft ?? 0) > 0 ? "text-amber-200" : "text-rose-200"}`}>
                  {(hud.survivalPrepLeft ?? 0) > 0 ? "Prep" : "Enemies"}
                </span>
                <span className={`font-black tabular-nums ${isTouch ? "text-sm" : "text-lg"} ${(hud.survivalPrepLeft ?? 0) > 0 ? "text-amber-300" : "text-rose-300"}`}>
                  {(hud.survivalPrepLeft ?? 0) > 0 ? Math.ceil(hud.survivalPrepLeft ?? 0) + "s" : hud.survivalEnemiesLeft ?? 0}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className={`backdrop-blur rounded-lg border flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"} ${clockEnding ? "bg-rose-950/75 border-rose-500/50" : "bg-black/65 border-white/10"}`}>
                <Clock className={`w-3 h-3 ${clockEnding ? "text-rose-300" : "text-white/60"}`} />
                <span className={`font-bold tabular-nums ${isTouch ? "text-xs" : "text-sm"} ${clockEnding ? "text-rose-300" : "text-white"}`}>{mode === "searchdestroy" ? <><span className="mr-1 text-white/45 text-[9px]">{searchDestroyClockLabel}</span>{searchDestroyClockText}</> : clockText}</span>
                {hud.ctfOvertime && <span className="text-amber-300 text-[9px] font-black">OT</span>}
              </div>
              {mode === "bounty" ? (
                <>
                  {/* Most Wanted scores in bounty points, NOT kills: the number
                      the player watches has to be the number that wins. */}
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-rose-400/30 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <span className="text-rose-200/80 text-[10px] font-bold">PTS</span>
                    <span className={`text-white font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{Math.round(hud.bountyScore ?? 0)}</span>
                    {hud.scoreLimit !== undefined && hud.scoreLimit > 0 && <span className="text-rose-300/70 text-[10px]">/{hud.scoreLimit}</span>}
                  </div>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <Trophy className="w-3 h-3 text-amber-300" />
                    <span className={`text-amber-200 font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>#{ranking.rank}<span className="text-white/40 font-normal">/{ranking.players}</span></span>
                  </div>
                </>
              ) : mode === "ffa" ? (
                <>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <span className="text-white/60 text-[10px] font-bold">K</span>
                    <span className={`text-white font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{hud.kills}</span>
                    {hud.scoreLimit !== undefined && hud.scoreLimit > 0 && <span className="text-amber-300/70 text-[10px]">/{hud.scoreLimit}</span>}
                  </div>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <Trophy className="w-3 h-3 text-amber-300" />
                    <span className={`text-amber-200 font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>#{ranking.rank}<span className="text-white/40 font-normal">/{ranking.players}</span></span>
                  </div>
                </>
              ) : mode === "tdm" || mode === "hardpoint" || mode === "frontier" ? (
                <>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1.5 px-2 py-1" : "gap-2 px-3 py-1.5"}`}>
                    <span className="font-bold text-[9px] tracking-wide" style={{color: TEAM_IDENTITIES.red.hex}}>A</span>
                    <span className={`font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`} style={{color: TEAM_IDENTITIES.red.hex}}>{Math.round(hud.teamScores.red)}</span>
                    <span className="text-white/30">–</span>
                    <span className={`font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`} style={{color: TEAM_IDENTITIES.blue.hex}}>{Math.round(hud.teamScores.blue)}</span>
                    <span className="font-bold text-[9px] tracking-wide" style={{color: TEAM_IDENTITIES.blue.hex}}>B</span>
                  </div>
                  {mode !== "hardpoint" && <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <span className="text-white/60 text-[10px] font-bold">K/D</span>
                    <span className={`text-white font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{hud.kills}<span className="text-white/30">/</span>{hud.deaths}</span>
                  </div>}
                </>
              ) : mode === "searchdestroy" && hud.searchDestroy ? (
                <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex flex-wrap items-center justify-center ${isTouch ? "gap-x-2 gap-y-1 px-2 py-1" : "gap-x-3 gap-y-1 px-3 py-1.5"}`}>
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums" style={{color:TEAM_IDENTITIES.red.hex}}>ALPHA <span className="inline-flex items-center gap-px">{Array.from({length:Math.min(16,hud.teamAlive?.red??0)}).map((_,i)=><UserRound key={i} className="h-3 w-3"/>)}</span> {hud.searchDestroy.roundWins.red}</span>
                  <span className="text-white/35">–</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums" style={{color:TEAM_IDENTITIES.blue.hex}}>BRAVO <span className="inline-flex items-center gap-px">{Array.from({length:Math.min(16,hud.teamAlive?.blue??0)}).map((_,i)=><UserRound key={i} className="h-3 w-3"/>)}</span> {hud.searchDestroy.roundWins.blue}</span>
                  <span className={`font-black uppercase ${hud.playerTeam === hud.searchDestroy.attackerTeam ? "text-amber-300" : "text-cyan-300"} ${isTouch ? "text-[9px]" : "text-[10px]"}`}>{hud.playerTeam === hud.searchDestroy.attackerTeam ? "ATTACKERS" : "DEFENDERS"}</span>
                </div>
              ) : mode === "killconfirmed" || mode === "ctf" ? (
                <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1.5 px-2 py-1" : "gap-2 px-3 py-1.5"}`}>
                  <span className={`text-emerald-300 font-bold uppercase ${isTouch ? "text-[9px]" : "text-[10px]"}`}>Team</span>
                  <span className={`text-emerald-200 font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{teamScores.own}</span>
                  <span className="text-white/30">–</span>
                  <span className={`text-rose-200 font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{teamScores.enemy}</span>
                  <span className={`text-rose-300 font-bold uppercase ${isTouch ? "text-[9px]" : "text-[10px]"}`}>Enemy</span>
                </div>
              ) : (
                <>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <span className="text-white/60 text-[10px] font-bold">K</span>
                    <span className={`text-white font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>{hud.kills}</span>
                  </div>
                  <div className={`bg-black/65 backdrop-blur rounded-lg border border-white/10 flex items-center ${isTouch ? "gap-1 px-2 py-1" : "gap-1.5 px-3 py-1.5"}`}>
                    <Trophy className="w-3 h-3 text-purple-300" />
                    <span className={`text-purple-200 font-black tabular-nums ${isTouch ? "text-xs" : "text-sm"}`}>#{ranking.rank}<span className="text-white/40 font-normal">/{ranking.players}</span></span>
                  </div>
                </>
              )}
            </>
          )}
          </div>
        {mode === "searchdestroy" && hud.searchDestroy && (
          <div className={`mt-1 flex max-w-[96vw] flex-col items-center gap-1 text-center ${isTouch ? "text-[9px]" : "text-[10px]"}`}>
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-white/65">
              <span>{hud.searchDestroy.phase === "planted" ? "BOMB PLANTED" : hud.searchDestroy.phase.toUpperCase()}{hud.searchDestroy.bomb.status === "dropped" ? " · BOMB DROPPED" : ""}</span>
              {hud.searchDestroyBombDistance !== undefined && <span className="text-amber-200">BOMB · {hud.searchDestroyBombDistance}m AWAY</span>}
            </div>
            {hud.searchDestroyCarrierAlert && <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300/70 bg-amber-950/85 px-4 py-2 text-xs font-black tracking-[0.18em] text-amber-200 shadow-lg shadow-amber-950/40" role="status" aria-live="polite"><Bomb className="h-4 w-4 animate-pulse"/> YOU HAVE THE BOMB · PREPARE TO PLANT</div>}
            {/* The prompt and its bar are drawn by SearchDestroyInteractionOverlay at
                the root of the HUD: `position: fixed` inside this centred column is
                positioned against the column's own box, which put both of them above
                the top of the screen — visible in the DOM, invisible in play. */}
            {isTouch && hud.isBombCarrier && <button type="button" onClick={onDropBomb} className="pointer-events-auto rounded-md border border-amber-300/50 bg-amber-500/20 px-4 py-1 text-[10px] font-black tracking-widest text-amber-100">DROP BOMB</button>}
          </div>
        )}
        {mode === "hardpoint" && hud.hardpoint && <div className="absolute top-16 left-1/2 z-30 -translate-x-1/2 text-center">
          <div className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-black/65 px-3 py-1.5 text-[11px] font-black tracking-wider shadow-lg ${hardpointOwnerColor}`}>{hud.hardpoint.phase === "transition" ? "ROTATING" : hud.hardpoint.owner === "contested" ? "CONTESTED" : hud.hardpoint.owner === "neutral" ? "NEUTRAL" : hud.hardpoint.owner === hud.playerTeam ? "FRIENDLY" : "ENEMY"}<span className="text-current tabular-nums">· {Math.ceil(hardpointRemainingMs/1000)}s</span></div>
        </div>}


        {mode==="searchdestroy"&&hud.searchDestroyRoundNotice&&Date.now()-hud.searchDestroyRoundNotice.at<SEARCH_DESTROY_RULES.roundEndMs&&<div className={`absolute top-1/3 left-1/2 -translate-x-1/2 z-40 rounded-xl border px-6 py-3 text-center font-black text-2xl tracking-[0.2em] shadow-2xl ${hud.searchDestroyRoundNotice.text==="ROUND WON"?"border-emerald-400/60 bg-emerald-950/85 text-emerald-300":"border-rose-400/60 bg-rose-950/85 text-rose-300"}`}>{hud.searchDestroyRoundNotice.text}</div>}
        {mode === "ctf" && hud.ctfFlags && flagLine && (
          <>
            <div className={`flex items-center justify-center flex-wrap rounded-md border border-emerald-400/20 bg-black/60 backdrop-blur ${isTouch ? "gap-x-2 px-2 py-0.5" : "gap-x-3 px-3 py-1"}`}>
              <span className="text-[10px] font-semibold uppercase text-emerald-300">Our flag <span className="text-white/85">{flagLine.own}</span></span>
              <span className="text-white/30">·</span>
              <span className="text-[10px] font-semibold uppercase text-rose-300">Enemy flag <span className="text-white/85">{flagLine.enemy}</span></span>
              {hud.orbitalCharge !== undefined && (
                <>
                  <span className="text-white/30">·</span>
                  <span className="text-[10px] font-bold uppercase text-violet-300">
                    {orbitalChargeLabel(hud.orbitalCharge, hud.orbitalKillsRequired)}
                    {hud.orbitalReaper ? " · REAPER EQUIPPED" : ""}
                  </span>
                </>
              )}
            </div>

            {hud.ctfOvertime && <div className="text-[10px] text-amber-300 font-bold uppercase">Sudden death · Next capture wins</div>}
            {hud.ctfZoneError && <div className="rounded px-2 py-1 bg-amber-950/80 border border-amber-400/40 text-amber-300 text-[10px] max-w-[85vw] text-center">{hud.ctfZoneError}</div>}
            {hud.ctfNotice && now - hud.ctfNotice.at < 2400 && (
              <div className="text-amber-200 font-black tracking-wide text-sm uppercase" style={{textShadow:"0 0 12px rgba(245,158,11,.7)"}}>{hud.ctfNotice.label}</div>
            )}
          </>
        )}

        {hud.mapEvent && <div className={`rounded-md border px-3 py-1 text-xs font-semibold text-center ${
          hud.mapEvent.phase === "active" ? "border-rose-300/60 bg-rose-950/90 text-rose-100" :
          hud.mapEvent.phase === "warning" ? "border-amber-300/70 bg-amber-950/90 text-amber-100" :
          "border-cyan-300/20 bg-black/60 text-cyan-100/80"
        }`} role="status">{hud.mapEvent.label}</div>}
        {mode !== "ctf" && hud.orbitalCharge !== undefined && <div className="rounded-md border border-violet-400/20 bg-black/60 px-3 py-1 text-center text-xs font-bold text-violet-300" role="status">
          {orbitalChargeLabel(hud.orbitalCharge, hud.orbitalKillsRequired)}{hud.orbitalReaper ? " · REAPER EQUIPPED" : ""}
        </div>}
        {mode !== "ctf" && hud.orbitalWarning && <div className="rounded px-2 py-1 bg-amber-950/80 text-amber-300 text-xs text-center">{hud.orbitalWarning}</div>}

        {mode === "gungame" && hud.gungameTotal !== undefined && (
          <GunGameProgress index={hud.gungameIndex ?? 0} total={hud.gungameTotal} currentWeaponId={hud.weaponId} compact={isTouch} />
        )}

        {mode === "survival" && (
          <div className="max-w-[90vw] text-center text-[10px] tracking-wide text-amber-200 font-semibold uppercase">
            {hud.operation ? "Operations · Campaign deployment" : hud.survivalTier === "default" || !hud.survivalTier ? "Standard · 30 waves" : `${hud.survivalTier} · Endless`}
            {!hud.operation && (hud.survivalModifierNames?.length ?? 0) > 0 && <span className="text-rose-300"> · {hud.survivalModifierNames!.join(" · ")}</span>}
            {hud.survivalObjectiveHint && <div className="mt-1 rounded bg-black/75 px-3 py-2 text-cyan-200 normal-case text-xs">{hud.survivalObjectiveHint}</div>}
            {!hud.operation && hud.survivalBossWave && <span className="text-rose-300 font-black"> · Boss wave</span>}
            {!hud.operation && Object.values(hud.survivalUpgradeRanks??{}).some(n=>(n??0)>0) && (
              <span className="text-cyan-300" title={Object.entries(hud.survivalUpgradeRanks??{})
                .filter(([,rank])=>(rank??0)>0)
                .map(([id,rank])=>id.replaceAll("_"," ")+" ×"+rank).join(" · ")}>
                {" · "+Object.values(hud.survivalUpgradeRanks??{}).reduce((a,b)=>a+(b??0),0)+" upgrades"}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Kill Confirmed pickup callout — only shown briefly on a local pickup. */}
      {mode === "killconfirmed" && hud.tagNotice && performance.now() - hud.tagNotice.at < 1300 && (
        <div className="absolute left-1/2 top-[27%] -translate-x-1/2 px-4 py-2 rounded-lg bg-black/70 border border-cyan-500/30 text-center">
          <span className={`font-black uppercase tracking-[0.18em] ${hud.tagNotice.action === "confirm" ? "text-cyan-300" : "text-emerald-300"}`}>
            {hud.tagNotice.action === "confirm" ? "+1 KILL CONFIRMED" : hud.denialScoreEnabled ? "+1 KILL DENIED" : "KILL DENIED"}
          </span>
        </div>
      )}
      {/* Top-left transient killfeed. No persistent map/ADS banner. */}
      {/* On mobile the font is much smaller
          and padding tighter so it doesn't dominate the small screen. */}
      <div className={`absolute left-3 flex flex-col gap-1 max-w-[55vw] ${isTouch ? "top-[84px]" : "top-[88px]"}`}>
        {hud.killFeed.slice(0, isTouch ? 4 : 5).map((k, i) => (
          <div key={i} className={`bg-black/55 backdrop-blur rounded border border-white/10 flex items-center gap-1.5 ${isTouch ? "px-1.5 py-0.5 text-[10px]" : "px-3 py-1 text-xs"}`} style={{ animation: "killfeedSlide 0.3s ease-out" }}>
            <span className={teamColor(k.killerTeam)}>{k.weapon === LAVA_DEATH_SOURCE ? "Lava" : k.killer}</span>
            <span className="text-white/40">{k.headshot ? "⊚" : "›"}</span>
            <span className={teamColor(k.victimTeam)}>{k.victim}</span>
            {k.weaponLabel && <span className="ml-auto max-w-[42%] truncate text-white/45 text-[9px]">{k.weaponLabel}</span>}
          </div>
        ))}
      </div>

      {/* Perk information stacks BELOW the radar, never across its markers.
          Minimap: top 56px, height 176px desktop / 128px touch. */}
      <div className={`absolute right-4 flex flex-col items-end gap-2 ${isTouch ? "top-[234px]" : "top-[248px]"}`}>
        
        {hud.perkName === "Scavenger" && (hud.scavengerPacksNearby ?? 0) > 0 && (
          <div className="rounded-md bg-black/80 border border-emerald-400/50 px-3 py-1 text-emerald-200 text-xs font-bold">
            AMMO CACHE NEARBY ×{hud.scavengerPacksNearby}
          </div>
        )}
        {hud.scavengerFeedbackAt && now - hud.scavengerFeedbackAt < 2100 && (
          <div className="rounded-md bg-black/80 border border-emerald-400/50 px-3 py-1 text-emerald-200 text-xs font-semibold">
            {hud.scavengerAmmoGained ? `AMMO RECOVERED +${hud.scavengerAmmoGained}` : "AMMO FULL"}
          </div>
        )}
      </div>
      {/* A discreet finish banner keeps the winning death fall and TAB scoreboard visible. */}
      {hud.matchEnding && <div className="absolute bottom-[17%] left-1/2 -translate-x-1/2 z-40 pointer-events-none text-center">
        <div className="bg-black/65 border border-amber-400/40 rounded-xl px-6 py-3 shadow-xl backdrop-blur-sm">
          <div className="text-2xl font-black tracking-widest text-amber-300">{hud.matchEnding}</div>
        </div>
      </div>}
      {hud.quickMeleeAt && now - hud.quickMeleeAt < 350 && <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
        <svg width="170" height="170" viewBox="0 0 170 170" style={{opacity:Math.max(0,1-(now-hud.quickMeleeAt)/350)}}>
          <path d="M140 34 Q105 105 28 137" fill="none" stroke="#f4e0c2" strokeWidth="8" strokeLinecap="round"/>
          <path d="M148 42 Q110 111 40 147" fill="none" stroke="#e6a74c" strokeWidth="3" strokeLinecap="round"/>
        </svg>
      </div>}
      {/* top right: exit + ping */}
      <div className={`absolute right-4 z-[45] flex items-center gap-2 pointer-events-auto ${isTouch ? "top-[190px]" : "top-4"}`}>
        {showPing && (
          <div className="bg-black/55 backdrop-blur px-3 py-1.5 rounded-lg border border-white/10 text-xs text-white/60 flex items-center gap-1">
            <Zap className="w-3 h-3" /> {hud.ping}ms
          </div>
        )}
        <button onClick={onExit} className="bg-black/55 hover:bg-rose-900/70 backdrop-blur px-3 py-1.5 rounded-lg border border-white/10 text-white/80 hover:text-white text-xs flex items-center gap-1 transition-colors">
          <LogOut className="w-3 h-3" /> Menu
        </button>
      </div>

      {hud.radar && <Minimap radar={hud.radar} compact={isTouch} objective={hud.operationWaypoint} intel={hud.operation?.intel ? undefined:hud.operationIntel} bomb={hud.searchDestroy?.bomb.status==="dropped" ? {x:hud.searchDestroy.bomb.pos[0],z:hud.searchDestroy.bomb.pos[2]} : undefined} hardpoint={hud.radar.hardpoint} mode={mode} />}

      {/* bottom left: health + regen cooldown + sprint indicator (desktop only —
          mobile uses the centered bottom cluster below). */}
      {!isTouch && !hud.spectatorTargetName && (
      <div className="absolute bottom-6 left-6">
        <div className="flex items-center gap-2 mb-1">
          <Heart className={`w-4 h-4 ${healthPct > 0.5 ? "text-emerald-400" : healthPct > 0.25 ? "text-amber-400" : "text-rose-500 animate-pulse"}`} />
          <span className="text-white text-2xl font-bold tabular-nums">{hud.health}</span>
          <span className="text-white/40 text-xs">HP</span>
          {/* Sprinting indicator (pulsing chevron) */}
          {hud.sprinting && (
            <span className="ml-2 flex items-center gap-0.5 text-cyan-300 text-xs font-bold uppercase tracking-wider animate-pulse">
              <ChevronUp className="w-3 h-3" /> Sprint
            </span>
          )}
          {/* Regen cooldown indicator: small badge showing seconds until regen starts */}
          {regenWaiting && (
            <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
              <Clock className="w-2.5 h-2.5" /> {regenSec}s
            </span>
          )}
        </div>
        <div className="w-56 h-2 bg-black/60 rounded-full overflow-hidden border border-white/10 relative">
          <div className={`h-full transition-all duration-200 ${healthPct > 0.5 ? "bg-emerald-500" : healthPct > 0.25 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${healthPct * 100}%` }} />
          {/* Regen cooldown shimmer overlay — shows a thin amber line at the right edge
              of the health bar while waiting for regen to kick in. */}
          {regenWaiting && (
            <div className="absolute inset-0 pointer-events-none" style={{
              background: `linear-gradient(90deg, transparent ${healthPct * 100}%, rgba(251,191,36,0.4) ${healthPct * 100}%, rgba(251,191,36,0.4) ${(healthPct + 0.04) * 100}%, transparent ${(healthPct + 0.04) * 100}%)`,
            }} />
          )}
        </div>
        {/* Regen status text under the bar */}
        {regenWaiting && (
          <div className="text-rose-300/80 text-[10px] mt-0.5 uppercase tracking-wider font-bold">Regen in {regenSec}s</div>
        )}
        {/* Sprint stamina bar: drains while sprinting, regens after a delay.
            Cyan when active, amber when exhausted (below resume threshold). */}
        <div className="mt-2 flex items-center gap-1.5">
          <Zap className={`w-3 h-3 ${(hud.stamina ?? 100) < 25 ? "text-amber-400" : "text-cyan-400"}`} />
          <div className="w-40 h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-150 ${(hud.stamina ?? 100) < 25 ? "bg-amber-500" : "bg-cyan-400"}`}
              style={{ width: `${hud.stamina ?? 100}%` }}
            />
          </div>
          {(hud.staminaCooldownMs ?? 0) > 0 && (hud.stamina ?? 100) < 100 && (
            <span className="text-amber-300/70 text-[9px] uppercase tracking-wider">+{(hud.staminaCooldownMs ?? 0) / 1000 | 0}s</span>
          )}
        </div>
      </div>
      )}

      {/* Most Wanted: the mark is public information. The banner names the
          operative and what dropping them pays — the mark's own copy is a
          warning, never a substituted name. */}
      {mode === "bounty" && hud.bountyTargetId && (
        <div
          className={`absolute left-1/2 top-[16%] z-30 -translate-x-1/2 rounded-lg border px-4 py-1.5 text-center shadow-xl ${
            hud.bountyIsSelf ? "border-rose-400/70 bg-rose-950/85" : "border-amber-300/50 bg-black/80"
          }`}
          data-testid="bounty-banner"
          role="status"
          aria-live="polite"
        >
          <span className={`block text-[9px] font-black uppercase tracking-[0.25em] ${hud.bountyIsSelf ? "text-rose-200" : "text-amber-300/80"}`}>
            Most Wanted
          </span>
          <span className="flex items-baseline justify-center gap-2">
            <span className={`text-sm font-bold tracking-wide ${hud.bountyIsSelf ? "text-white" : "text-white/90"}`}>
              {hud.bountyIsSelf ? "You" : hud.bountyTargetName}
            </span>
            <span className={`rounded px-1.5 py-0.5 tabular-nums text-[11px] font-black ${hud.bountyIsSelf ? "bg-rose-400/25 text-rose-200" : "bg-amber-400/20 text-amber-300"}`}>
              +{Math.round(hud.bountyValue ?? 0)} PTS
            </span>
          </span>
          {hud.bountyIsSelf && hud.bountyKillValue !== undefined && (
            <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-wider text-rose-200/80">
              Your kills pay +{hud.bountyKillValue}
            </span>
          )}
          {!hud.bountyIsSelf && hud.bountyScore !== undefined && (
            <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-wider text-white/40">
              Your bounty: {hud.bountyScore} pts
            </span>
          )}
        </div>
      )}

      {mode==="frontier"&&hud.weaponPickupPrompt&&<div className="absolute bottom-[22%] left-1/2 z-30 -translate-x-1/2 rounded-lg border border-cyan-300/50 bg-black/80 px-4 py-2 text-center text-xs font-black tracking-wider text-cyan-100 shadow-xl" role="status" aria-live="polite">{hud.weaponPickupPrompt}</div>}

      {/* bottom right: ammo + weapon + slot indicator (desktop only — mobile
          uses the centered bottom cluster below). */}
      {!isTouch && !hud.spectatorTargetName && hud.mechArmor===undefined && (
      <div className="absolute bottom-6 right-6 text-right">
        <div className="text-white/60 text-xs uppercase tracking-widest mb-0.5 flex items-center justify-end gap-1.5">
          {/* Category color dot — matches the 3D accent band on the weapon model */}
          {(() => { const ca = combatIdentity(hud.weaponId); return (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-white/15 bg-black/40" style={{ color: ca.color }}>
              <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: ca.color, boxShadow: `0 0 4px ${ca.color}` }} />
              <span className="text-[9px] font-bold tracking-wider">{ca.label}</span>
            </span>
          ); })()}
          <CrosshairIcon className="w-3 h-3 text-amber-400" />
          {hud.weaponName}
        </div>
        {/* Shoulder hardware (V) and the tactical gadget (G) share one row:
            the fire-mode / special cluster sits LEFT of the tactical cluster,
            and both are identified by their own gear icon instead of a letter.
            The catalog "Special" tag is an Armory label only, so no bare
            SPECIAL text is rendered in combat. */}
        {hud.heat !== undefined ? (
          <HeatReadout hud={hud} />
        ) : hud.weaponId === "wonder_turret" ? (
          <div className="flex flex-col items-end">
            <span className={`text-lg font-black tracking-widest ${hud.ammo > 0 ? "text-emerald-300" : "text-violet-300"}`}>
              {hud.turretDeployPending ? "PLANTING TURRET…" : hud.turretDeployFailed ? "PLANT FAILED — RETRY" : hud.ammo > 0 ? "TURRET READY" : "TURRET CHARGING"}
            </span>
            <span className="text-[11px] text-white/55">{hud.ammo} deployment charge · Fire to plant</span>
          </div>
        ) : hud.akimbo ? (
          mode === "frontier" ? (
            <div className="flex flex-col items-end">
              <span className="mb-0.5 text-[9px] font-bold tracking-widest text-amber-300/65">MAG / RESERVE</span>
              <div className="flex items-end justify-end gap-1">
                <span className="text-4xl font-bold tabular-nums text-white">{frontierCurrentMagazine}</span>
                <span className="text-white/40 text-lg mb-1">/ {frontierReserve}</span>
              </div>
              <div className="mt-1 flex gap-2 text-[10px] text-white/55 tabular-nums">
                <span>LEFT <b className="text-white/85">{hud.akimboLeftAmmo ?? 0}/{hud.akimboHandMagSize ?? 0}</b></span>
                <span>RIGHT <b className="text-white/85">{hud.akimboRightAmmo ?? 0}/{hud.akimboHandMagSize ?? 0}</b></span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-end">
              <div className="flex items-end gap-3">
                <span className="text-xs text-white/60">{isTouch ? "LEFT" : "LMB · LEFT"} <b className="text-white text-2xl tabular-nums">{hud.akimboLeftAmmo ?? 0}</b><span className="text-white/40">/{hud.akimboHandMagSize ?? 6}</span></span>
                <span className="text-xs text-white/60">{isTouch ? "RIGHT" : "RMB · RIGHT"} <b className="text-white text-2xl tabular-nums">{hud.akimboRightAmmo ?? 0}</b><span className="text-white/40">/{hud.akimboHandMagSize ?? 6}</span></span>
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-col items-end">
            {mode === "frontier" && <span className="mb-0.5 text-[9px] font-bold tracking-widest text-amber-300/65">MAG / RESERVE</span>}
            <div className="flex items-end justify-end gap-1">
              <span className={`text-4xl font-bold tabular-nums ${lowAmmo ? "text-rose-400 animate-pulse" : ammoPct < 0.5 ? "text-amber-300" : "text-white"}`}>{hud.ammo}</span>
              <span className="text-white/40 text-lg mb-1">/ {mode === "frontier"
                ? Math.max(0,(hud.frontierAmmoRemaining ?? (hud.magSize + Math.max(1,Math.floor(hud.magSize*3*0.65)))) - hud.ammo)
                : hud.magSize}</span>
            </div>
          </div>
        )}
        {/* Gun Game rolls a fresh kit per tier, and the roll is optional (none,
            some or all four slots). The list stays beside the ammo for the whole
            tier, in light text: an FYI, not a fixed loadout. */}
        {mode === "gungame" && (
          <GunGameAttachmentFyi names={hud.gungameAttachmentNames} launcherReport={hud.gungameLauncherReport} />
        )}
        {hud.reloading && <div className="text-amber-400 text-xs animate-pulse mt-1">{hud.heat !== undefined ? "VENTING…" : "RELOADING…"}</div>}
        {hud.riotShieldHp!==undefined&&<div className="text-sky-200 text-xs mt-1">
          SHIELD {Math.ceil(hud.riotShieldHp)} / 250 · {hud.riotShieldHp<=0
            ? `BROKEN · REBUILDING ${((hud.riotShieldRechargeMs??0)/1000).toFixed(1)}s`
            : hud.riotShieldRaised?"FRONT COVER · P-9 LOWERED":"LEFT COVER · HOLD ADS TO BRACE"}
        </div>}
        {hud.wonderRechargeMs !== undefined && <div className="text-violet-300 text-[11px] mt-1">{hud.wonderRechargeMs > 0 ? `CHARGING · ${(hud.wonderRechargeMs / 1000).toFixed(1)}s` : hud.weaponId === "wonder_turret" ? "PLANT WITH FIRE" : "WONDER CHARGE READY"} · {hud.weaponId === "wonder_turret" ? "Placed turret lasts 25s" : "No reserve ammo"}</div>}
        {mode !== "gungame" && mode !== "frontier" &&
          (hud.specialActionId || hud.specialAttachmentName || hud.equipmentName) && (
          <div className="mt-1 flex flex-wrap items-start justify-end gap-x-4 gap-y-1">
            <SpecialActionReadout hud={hud} isTouch={isTouch} />
            {hud.equipmentName && <TacticalReadout hud={hud} isTouch={isTouch} />}
          </div>
        )}
        {hud.meleeWeaponId === "baton" && hud.weaponId !== "baton" && mode !== "gungame" && (
          <div className="text-amber-300 text-[10px] mt-1">
            F · THROWING KNIFE {hud.meleeKnifeCharges ?? 1}/1
          </div>
        )}
        {hud.weaponId === "baton" && (
          <div className="text-amber-200/80 text-[10px] mt-1">
            {mode==="gungame"
              ? hud.ammo>=1?"KNIFE READY":`+1 KNIFE IN ${((hud.knifeRechargeMs??0)/1000).toFixed(1)}s`
              : "ONE PER LIFE · REFILL ON DEATH"}
          </div>
        )}
        {hud.wonderRechargeMs === undefined && hud.heat === undefined && hud.weaponId!=="baton" && lowAmmo && !hud.reloading && <div className="text-rose-400 text-[10px] mt-1 flex items-center justify-end gap-1"><AlertTriangle className="w-2.5 h-2.5" /> LOW AMMO — RELOAD</div>}
        {/* Weapon slot indicator: 3 mini-slots showing 1=primary, 2=secondary, 3=melee.
            The active slot is highlighted; others are dim. Weapon name shows under each.
            Gun Game issues ONE tier weapon per spawn, so the armory slots would
            advertise guns the player is not carrying — show only the tier gun. */}
        <div className="mt-2 flex items-center justify-end gap-1.5">
          {mode === "gungame" ? (
            <SlotPip n={1} name={hud.weaponName} active color="violet" weaponId={hud.weaponId} />
          ) : (
            <>
              <SlotPip n={1} name={hud.emptyPrimary ? "Empty" : hud.primaryName} active={slotNum === 1} color="emerald" weaponId={hud.emptyPrimary ? undefined : hud.primaryWeaponId} />
              <SlotPip n={2} name={hud.secondaryName} active={slotNum === 2} color="amber" weaponId={hud.secondaryWeaponId} />
              <SlotPip n={3} name={hud.meleeName} active={slotNum === 3} color="rose" weaponId={hud.meleeWeaponId} />
              {hud.wonderWeaponId && <SlotPip n={4} name={hud.wonderName??"Wonder"} active={slotNum===4} color="violet" weaponId={hud.wonderWeaponId} status={wonderSlotStatus} chargeProgress={wonderSlotProgress} />}
            </>
          )}
        </div>
      </div>
      )}

      {/* ── Mobile bottom-center cluster ──
          On touch devices the bottom-left/bottom-right corners are occupied by
          the on-screen controls (Jump + weapon swap on the left; Fire + ADS +
          Reload on the right). So the health / stamina / ammo readouts move to
          a single compact pill centered at the bottom of the screen. The health
          regen countdown is intentionally omitted (per the mobile UI spec). */}
      {isTouch && !hud.spectatorTargetName && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none">
          {/* Top row: weapon name + ammo (compact, single line) */}
          <div className="bg-black/55 backdrop-blur px-2.5 py-0.5 rounded-full border border-white/10 flex items-center gap-1.5">
            {/* Category color dot — matches the 3D accent band on the weapon model */}
            {(() => { const ca = combatIdentity(hud.weaponId); return (
              <span className="inline-flex items-center gap-0.5" title={ca.label}>
                <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: ca.color, boxShadow: `0 0 4px ${ca.color}` }} />
                <span className="text-[9px]" style={{color:ca.color}}>{ca.label}</span>
              </span>
            ); })()}
            <CrosshairIcon className="w-2.5 h-2.5 text-amber-400" />
            <span className="text-white/70 text-[10px] uppercase tracking-wider font-semibold">{hud.weaponName}</span>
            <span className="text-white/20">·</span>
            {hud.heat !== undefined ? (
              <span className={`tabular-nums font-bold text-xs ${hud.overheated ? "text-rose-400" : "text-cyan-300"}`}>
                {Math.round(hud.heat)}% HEAT
              </span>
            ) : hud.weaponId === "wonder_turret" ? (
              <span className={`text-[10px] font-bold ${hud.ammo > 0 ? "text-emerald-300" : "text-violet-300"}`}>
                {hud.turretDeployPending ? "PLANTING…" : hud.turretDeployFailed ? "RETRY PLANT" : hud.ammo > 0 ? "PLANT READY" : "RECHARGING"}
              </span>
            ) : (
              <>{mode === "frontier" && <span className="text-amber-300/70 text-[8px] font-bold">MAG/RES</span>}<span className={`tabular-nums font-bold text-xs ${lowAmmo ? "text-rose-400 animate-pulse" : ammoPct < 0.5 ? "text-amber-300" : "text-white"}`}>{mode === "frontier" ? frontierCurrentMagazine : hud.ammo}</span><span className="text-white/40 text-[9px]">/{mode === "frontier" ? frontierReserve : hud.magSize}</span></>
            )}
            {hud.equipmentName && mode !== "gungame" && mode !== "frontier" &&
              <span className="inline-flex items-center gap-0.5 text-[9px]"><EquipmentIcon id={hud.equipmentId} className="h-2.5 w-2.5" dim={!hud.equipmentCharges}/><span className="tabular-nums font-black text-cyan-300">{hud.equipmentCharges ?? 0}</span></span>}
            {hud.meleeWeaponId==="baton" && hud.weaponId!=="baton" && mode!=="gungame" &&
              <span className="text-amber-300 text-[9px]">F {hud.meleeKnifeCharges ?? 1}/1</span>}
            {hud.weaponId==="baton" && <span className="text-amber-300 text-[9px]">
              {mode==="gungame" ? `${Math.ceil((hud.knifeRechargeMs??0)/1000)}s recharge` : "per life"}
            </span>}
            {hud.reloading && <span className="ml-1 text-amber-400 text-[9px] uppercase font-bold animate-pulse">{hud.heat !== undefined ? "VENT" : "RLD"}</span>}
            {hud.wonderRechargeMs !== undefined && <span className="ml-1 text-violet-300 text-[9px] font-mono">{hud.wonderRechargeMs > 0 ? `${Math.ceil(hud.wonderRechargeMs / 1000)}s` : "READY"}</span>}
            {hud.wonderWeaponId && slotNum!==4 && <span className="ml-1 inline-flex items-center gap-1 text-violet-300 text-[9px] font-mono"><WonderChargePip progress={wonderSlotProgress ?? 0} /> W4 {wonderSlotStatus}</span>}
          </div>
          {/* Bottom row: health + stamina bars (small, side by side) */}
          <div className="flex items-center gap-2">
            {/* Health */}
            <div className="flex items-center gap-1">
              <Heart className={`w-2.5 h-2.5 ${healthPct > 0.5 ? "text-emerald-400" : healthPct > 0.25 ? "text-amber-400" : "text-rose-500"}`} />
              <div className="w-20 h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/10">
                <div className={`h-full transition-all duration-200 ${healthPct > 0.5 ? "bg-emerald-500" : healthPct > 0.25 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${healthPct * 100}%` }} />
              </div>
              <span className="text-white/80 text-[10px] font-bold tabular-nums w-5">{hud.health}</span>
            </div>
            {/* Stamina */}
            <div className="flex items-center gap-1">
              <Zap className={`w-2.5 h-2.5 ${(hud.stamina ?? 100) < 25 ? "text-amber-400" : "text-cyan-400"}`} />
              <div className="w-14 h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/10">
                <div
                  className={`h-full transition-all duration-150 ${(hud.stamina ?? 100) < 25 ? "bg-amber-500" : "bg-cyan-400"}`}
                  style={{ width: `${hud.stamina ?? 100}%` }}
                />
              </div>
            </div>
            {/* Sprinting chevron pip (replaces the old dedicated Sprint button feedback) */}
            {hud.sprinting && (
              <span className="flex items-center gap-0.5 text-cyan-300 text-[9px] font-bold uppercase tracking-wider animate-pulse">
                <ChevronUp className="w-2.5 h-2.5" />
              </span>
            )}
          </div>
        </div>
      )}

      {/* respawn / S&D spectator overlay */}
      {!hud.alive && (
        <div className={`absolute inset-0 ${mode==="searchdestroy"?"bg-black/10 pointer-events-none":"bg-black/50"} flex flex-col items-center justify-center`}>
          {mode!=="searchdestroy"&&<div className="text-rose-500 text-5xl font-black tracking-widest mb-2" style={{ textShadow: "0 0 20px rgba(239,68,68,0.6)" }}>ELIMINATED</div>}
          {mode==="searchdestroy"&&hud.spectatorTargetName&&(
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-full border border-white/15 bg-black/85 px-3 py-2 pointer-events-auto shadow-xl">
              <button type="button" aria-label="Spectate previous teammate" title="Previous teammate (←)" onClick={()=>onSpectatorCycle?.(-1)}
                className="rounded-full p-2 text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"><ChevronLeft className="h-5 w-5"/></button>
              <div className="min-w-28 text-center">
                <div className="text-[10px] font-bold tracking-widest text-white/50">SPECTATING</div>
                <div className="max-w-40 truncate text-sm font-bold text-white">{hud.spectatorTargetName}</div>
                <div className="flex items-center justify-center gap-2 text-[10px] text-white/65"><span>HP {Math.ceil(hud.spectatorTargetHealth??0)}/{hud.spectatorTargetMaxHealth??100}</span><span>·</span><span className="max-w-28 truncate">{weaponById(hud.spectatorTargetWeaponId??"")?.name??"Weapon"}</span></div>
                <div className="text-[10px] text-white/45">{hud.spectatorTargetIndex} / {hud.spectatorTargetCount}</div>
              </div>
              <button type="button" aria-label="Spectate next teammate" title="Next teammate (→)" onClick={()=>onSpectatorCycle?.(1)}
                className="rounded-full p-2 text-white hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"><ChevronRight className="h-5 w-5"/></button>
            </div>
          )}
          {mode==="searchdestroy"&&!hud.spectatorTargetName&&<div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-sm text-white/60">No living teammates</div>}
          {mode==="searchdestroy"&&hud.spectatorTargetName&&<div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] tracking-wide text-white/45">{isTouch?"Tap arrows to switch":"Use ← / → to switch teammates"}</div>}
          {mode==="searchdestroy"&&hud.spectatorTargetName&&<div className="fixed bottom-28 left-1/2 z-[90] -translate-x-1/2 rounded-xl border border-white/15 bg-black/85 px-4 py-2 shadow-xl text-center pointer-events-none"><div className="text-[9px] uppercase tracking-[0.18em] text-white/45">Spectated operative</div><div className="flex items-center justify-center gap-3"><span className="text-lg font-black text-white">{Math.ceil(hud.spectatorTargetHealth??0)} <span className="text-xs text-white/45">HP</span></span><span className="text-white/20">|</span><span className="text-sm font-bold text-amber-100">{weaponById(hud.spectatorTargetWeaponId??"")?.name??"Weapon"}</span><span className="text-white/20">|</span><span className="text-sm font-bold text-white">{hud.spectatorTargetAmmo===undefined?"AMMO —":`AMMO ${hud.spectatorTargetAmmo}`}</span></div></div>}
          {mode!=="searchdestroy" && (hud.lastDeath?.weaponId === LAVA_DEATH_SOURCE ? (
            <div className="my-4 px-6 py-3 rounded-xl border border-amber-500/40 bg-black/75 text-amber-200">Fell into the lava moat</div>
          ) : hud.lastDeath && (
            <div className="my-4 px-6 py-3 rounded-xl border border-white/20 bg-black/75 text-center max-w-[88vw]">
              <div className="text-white/65 uppercase text-xs tracking-widest">Eliminated by</div>
              <div className="text-white font-bold text-lg">{hud.lastDeath.killer}</div>
              <div className="text-amber-200 text-sm">{deathCauseLabel(hud.lastDeath.weaponId)}</div>
              {hud.lastDeath.attachments.length > 0 && (
                <div className="text-white/60 text-xs mt-1 flex flex-col gap-0.5">
                  {hud.lastDeath.attachments.map((id, i) => (
                    <span key={i}>{ATTACHMENTS.find(a => a.id === id)?.name ?? id}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {mode === "survival" ? (
            <div className="text-white/70 text-lg">{hud.operation ? (hud.survivalWaitingForWave ? "Returning after your partner clears the stage" : "Operations deployment ended") : (hud.survivalWaitingForWave ? "Returning after your partner clears the wave" : "Survival run ended")}</div>
          ) : hud.respawnIn < 0 ? (
              <div className="text-amber-200 text-lg font-bold tracking-widest">{mode==="searchdestroy"?"TEAMMATE VIEW · WAIT FOR NEXT ROUND":"ELIMINATED · WAIT FOR NEXT ROUND"}</div>
            ) : (
              hud.respawnReady ? (
                <div className="flex flex-col items-center gap-2">
                  <button type="button" onClick={()=>onRespawn?.()}
                    className="pointer-events-auto rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-6 py-2 text-lg font-black tracking-[0.18em] text-emerald-100 shadow-lg hover:bg-emerald-500/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
                    {isTouch ? "TAP TO RESPAWN" : "CLICK TO RESPAWN"}
                  </button>
                  <div className="text-[11px] text-white/45">{isTouch ? "Tap anywhere to redeploy" : "Click or press SPACE"}</div>
                </div>
              ) : (
                <div className="text-white/70 text-lg">Respawning in <span className="text-white font-bold text-2xl">{hud.respawnIn}</span>s</div>
              )
            )}
        </div>
      )}

      {mode === "survival" && hud.survivalDowned && (
        <div className="absolute left-1/2 top-1/3 -translate-x-1/2 z-40 rounded-xl border border-amber-400/50 bg-black/80 px-7 py-5 text-center">
          <div className="text-amber-300 text-2xl font-black tracking-wider">DOWNED {hud.survivalDownedLeft!==undefined ? "· "+hud.survivalDownedLeft+"s" : ""}</div>
          <div className="text-white/75 text-sm mt-1">Secondary weapon only · Cannot move</div>
          <div className="text-white/50 text-xs mt-2">
            {hud.survivalDownedLeft!==undefined
              ? "Eliminate an enemy within 30 seconds to self-revive with 35 HP."
              : hud.operation ? "Your teammate can bring you back by clearing this stage." : "Your teammate can bring you back by clearing this wave."}
          </div>
        </div>
      )}

      {/* ---- Round 18-b: Survival wave banner ----
          Shows "WAVE N — X enemies incoming" for ~3.5s when a new wave starts.
          Triggered by `survivalWaveBannerAt` (a timestamp set by the engine
          when startSurvivalWave fires, or when the online snapshot's wave
          number increases). The banner fades in/out via CSS animation. */}
      {mode === "survival" && !hud.operation && hud.survivalWaveBannerAt && (performance.now() - hud.survivalWaveBannerAt < 3500) && (
        <div
          key={hud.survivalWaveBannerAt}
          className="absolute left-1/2 -translate-x-1/2 top-1/4 pointer-events-none z-30"
          style={{ animation: "waveBannerFade 3.5s ease-out forwards" }}
        >
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 px-6 py-3 rounded-xl bg-black/70 backdrop-blur border-2 border-amber-500/50" style={{ boxShadow: "0 0 30px rgba(245,158,11,0.4)" }}>
              <Siren className="w-6 h-6 text-amber-400 animate-pulse" />
              <div className="flex flex-col">
                <span className="text-amber-300 font-black text-2xl tracking-wider uppercase leading-none">
                  Wave {hud.survivalWave ?? 1}
                </span>
                <span className="text-rose-300 font-bold text-sm uppercase tracking-wider mt-0.5">
                  {hud.survivalEnemiesLeft ?? 0} enemies incoming
                  {hud.survivalSpecialistHints?.map(hint=><div key={hint} className="text-xs mt-1 text-cyan-100">{hint}</div>)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- Pre-match countdown overlay ----
          Shown when the engine is in the pre-match freeze phase. A big number
          (5..4..3..2..1) pulses in the center with a "GET READY" label and the
          match mode name. When the countdown reaches 0, the engine plays a
          "GO!" SFX and normal gameplay begins. The 3D scene is visible behind
          this overlay (at reduced opacity) so the player can look around and
          orient themselves during the freeze. */}
      {(hud.preMatchCountdown ?? 0) > 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px]">
          <div className="text-amber-300/80 text-sm font-bold tracking-[0.4em] uppercase mb-2" style={{ animation: "countdownPulse 1s ease-in-out infinite" }}>
            Get Ready
          </div>
          <div
            key={hud.preMatchCountdown}
            className="text-white font-black leading-none mb-3"
            style={{
              fontSize: "9rem",
              textShadow: "0 0 40px rgba(245,158,11,0.7), 0 0 80px rgba(244,63,94,0.4)",
              animation: "countdownPop 0.5s ease-out",
            }}
          >
            {hud.preMatchCountdown}
          </div>
          <div className="text-white/50 text-xs uppercase tracking-[0.3em] font-semibold">
            {matchInfo.title}
            <span className="mx-2 text-white/20">·</span>
            <span className="text-cyan-300">{displayMapLabel(hud.mapName ?? "Compound")}</span>
          </div>
        </div>
      )}

      {/* scoreboard — shown only when the player explicitly holds Tab. Previously
          this also auto-showed when the pointer was unlocked (e.g., after pressing
          Escape), which caused the scoreboard to overlap the "CLICK TO PLAY"
          re-engage overlay. Now the two states are mutually exclusive: Escape
          shows the click-to-play overlay; Tab shows the scoreboard.
          In TDM mode, the scoreboard is split into two side-by-side team panels
          (Red / Blue) so friendlies and enemies are visually grouped. In all
          other modes (ffa / gungame / survival) it remains a single flat table. */}
      {(showScoreboard||hud.controllerScoreboard) && hud.alive !== undefined && (hud.pointerLocked || !!hud.matchEnding) && (
        (mode === "tdm" || mode === "killconfirmed" || mode === "ctf" || mode === "searchdestroy" || mode === "hardpoint" || mode === "frontier") ? (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] max-w-[94vw]">
            <div className="bg-black/80 backdrop-blur-md border border-white/10 rounded-xl overflow-hidden">
              {/* header bar */}
              <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex items-center gap-2">
                <Users className="w-4 h-4 text-white/70" />
                <span className="text-white font-bold tracking-wider uppercase text-sm">{mode === "ctf" ? "Capture the Flag · Captures" : mode === "killconfirmed" ? "Kill Confirmed · Points" : mode === "searchdestroy" ? "Search & Destroy · Eliminations" : mode === "hardpoint" ? "Hardpoint · Objective Time" : mode === "frontier" ? "Frontier · Eliminations" : "Team Deathmatch · Kills"}</span>
                <span className="ml-auto text-white/40 text-xs">Hold TAB</span>
              </div>
              <div className="px-4 py-2 border-b border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
                  {scoreboardRuleLabels.map((label) => <span key={label}>{label}</span>)}
                </div>
                {/* team panels */}
              <div ref={scoreboardScrollRef} className="flex flex-col sm:flex-row gap-2 p-2 max-h-[50vh] overflow-y-auto custom-scroll pointer-events-auto">
                <TeamPanel team="red" score={Math.round(hud.teamScores.red)} rows={hud.scoreboard.filter(r => r.team === "red")} selfTeam={selfTeam} limit={hud.scoreLimit} scoreLabel={scoreColumnLabel} teamAlive={hud.teamAlive?.red} isAttacker={mode==="searchdestroy"&&hud.searchDestroy?.attackerTeam==="red"} mode={mode} />
                <TeamPanel team="blue" score={Math.round(hud.teamScores.blue)} rows={hud.scoreboard.filter(r => r.team === "blue")} selfTeam={selfTeam} limit={hud.scoreLimit} scoreLabel={scoreColumnLabel} teamAlive={hud.teamAlive?.blue} isAttacker={mode==="searchdestroy"&&hud.searchDestroy?.attackerTeam==="blue"} mode={mode} />
              </div>
            </div>
          </div>
        ) : (
          <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${mode==="survival"?"w-[780px]":"w-[520px]"} max-w-[92vw]`}>
            <div className="bg-black/80 backdrop-blur-md border border-white/10 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex items-center gap-2">
                <Users className="w-4 h-4 text-white/70" />
                <span className="text-white font-bold tracking-wider uppercase text-sm">{matchInfo.title}</span>
                <span className="ml-auto text-white/40 text-xs">Hold TAB</span>
              </div>
              <div className="px-4 py-2 border-b border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
                  {scoreboardRuleLabels.map((label) => <span key={label}>{label}</span>)}
                </div>
                <div ref={scoreboardScrollRef} className="max-h-[50vh] overflow-y-auto custom-scroll pointer-events-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-white/40 text-xs uppercase">
                      <th className="text-left px-4 py-1.5 font-medium">Player</th>
                      <th className="text-center px-2 py-1.5 font-medium w-14">K</th>
                      <th className="text-center px-2 py-1.5 font-medium w-14">D</th>
                      <th className="text-center px-4 py-1.5 font-medium w-16">{mode === "bounty" ? "PTS" : "Score"}</th>
                      {mode==="survival" && !hud.operation && <th className="text-left px-3 py-1.5 font-medium">Active upgrades</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {hud.scoreboard.filter(r=>mode!=="survival"||!r.isBot).sort((a, b) => b.score - a.score).map((r) => (
                      <tr key={r.id} className={`border-t border-white/5 ${r.isSelf ? "bg-emerald-500/10" : ""}`}>
                        <td className="px-4 py-1.5">
                          <span className={`inline-block w-2 h-2 rounded-full mr-2 ${
                            isFreeForAllMode(mode) ? (r.isSelf ? "bg-emerald-400" : "bg-rose-400/70") : teamDot(r.team)
                          }`} />
                          <span className={r.isSelf ? "text-emerald-300 font-semibold" : "text-white/90"}>{r.name}</span>
                          {r.isBot && <span className="ml-1.5 text-white/30 text-xs">BOT</span>}
                        </td>
                        <td className="text-center px-2 py-1.5 text-white tabular-nums">{r.kills}</td>
                        <td className="text-center px-2 py-1.5 text-white/50 tabular-nums">{r.deaths}</td>
                        <td className="text-center px-4 py-1.5 text-white font-bold tabular-nums">{r.score}</td>
                        {mode==="survival" && !hud.operation && (
                          <td className="px-3 py-2">
                            <div className="flex max-w-[390px] flex-wrap gap-1">
                              {Object.entries(hud.survivalPlayerRanks?.[r.id]??
                                (r.isSelf?hud.survivalUpgradeRanks??{}:{}))
                                .filter(([,rank])=>(rank??0)>0)
                                .map(([id,rank])=>{
                                  const def=SURVIVAL_UPGRADES.find(u=>u.id===id);
                                  const previous={ [id]: Math.max(0,(rank??0)-1) };
                                  return <span key={id}
                                    title={def?survivalUpgradeValueText(def.id,previous as Record<SurvivalUpgradeId,number>):id}
                                    className="inline-flex rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                                    {def?.name??id} ×{rank}
                                  </span>;
                                })}
                              {!Object.values(hud.survivalPlayerRanks?.[r.id]??
                                (r.isSelf?hud.survivalUpgradeRanks??{}:{})).some(v=>(v??0)>0) &&
                                <span className="text-xs text-white/35">No upgrades</span>}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}
      <style>{`
        .custom-scroll::-webkit-scrollbar{width:6px}.custom-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.15);border-radius:3px}
        @keyframes eliminationPop { from { opacity: 0; transform: translate(-50%,8px) scale(.9); } to { opacity: 1; transform: translate(-50%,0) scale(1); } }
        @keyframes killstreakPop { 0% { transform: translate(-50%, 10px) scale(0.7); opacity: 0; } 60% { transform: translate(-50%, 0) scale(1.15); opacity: 1; } 100% { transform: translate(-50%, 0) scale(1); opacity: 1; } }
        @keyframes killfeedSlide { from { transform: translateX(-8px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes dmgDirFade { 0% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes countdownPop { 0% { transform: scale(2.2); opacity: 0; } 50% { transform: scale(1); opacity: 1; } 100% { transform: scale(1); opacity: 0.85; } }
        @keyframes countdownPulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
        @keyframes waveBannerFade { 0% { transform: translate(-50%, -10px) scale(0.85); opacity: 0; } 15% { transform: translate(-50%, 0) scale(1); opacity: 1; } 80% { transform: translate(-50%, 0) scale(1); opacity: 1; } 100% { transform: translate(-50%, -8px) scale(0.95); opacity: 0; } }
      `}</style>
    </div>
  );
}

function teamColor(t: string) {
  return teamIdentity(t)?.textClass ?? "text-white/80";
}
function teamDot(t: string) {
  return teamIdentity(t)?.dotClass ?? "bg-white/60";
}

// ---- TDM scoreboard team panel ----
// Renders one half of a team-mode scoreboard: a colored header
// (Alpha/Bravo identity + the team's total score) followed by a compact table of
// that team's players sorted by score (desc). The local player's row is
// highlighted emerald (same as the FFA table). Every player whose team matches
// `selfTeam` (i.e. friendlies — which in a team panel is either everyone or
// no-one) gets a small Shield icon prefix so allies are visually distinct.
function TeamPanel({ team, score, rows, selfTeam, scoreLabel, limit, teamAlive, isAttacker, mode }: { team: "red" | "blue"; score: number; rows: ScoreRow[]; selfTeam?: string; scoreLabel: string; limit?: number; teamAlive?: number; isAttacker?: boolean; mode: GameMode }) {
  const identity = TEAM_IDENTITIES[team];
  const accent = identity.borderClass;
  const headerBg = identity.backgroundClass;
  const headerText = identity.textClass;
  const dotColor = identity.dotClass;
  const allyColor = identity.allyTextClass;
  const sorted = [...rows].sort((a, b) => b.score - a.score || b.kills - a.kills);
  return (
    <div className={`flex-1 rounded-lg border ${accent} overflow-hidden`}>
      <div className={`px-3 py-2 ${headerBg} flex items-center gap-2`}>
        <span className={`inline-block w-2.5 h-2.5 rounded-full ${dotColor}`} />
        <span className={`${headerText} font-bold uppercase tracking-wider text-xs`}>{identity.label}</span>{mode==="searchdestroy"&&<span className="text-white/45 text-[10px] uppercase">{isAttacker?"Attackers":"Defenders"} · {teamAlive??0} alive</span>}
        <span className="ml-auto text-white font-black text-lg tabular-nums">{score}{limit !== undefined && limit > 0 && <span className="text-white/50 text-xs font-normal">/{limit}</span>}</span>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-white/40 text-[10px] uppercase">
            <th className="text-left px-3 py-1 font-medium">Player</th>
            <th className="text-center px-1 py-1 font-medium w-10">K</th>
            <th className="text-center px-1 py-1 font-medium w-10">D</th>
            <th className="text-center px-3 py-1 font-medium w-12">{scoreLabel}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id} className={`border-t border-white/5 ${r.isSelf ? "bg-emerald-500/15" : ""}`}>
              <td className="px-3 py-1.5">
                <span className="flex items-center gap-1">
                  {r.team === selfTeam && (
                    <Shield className={`w-3 h-3 shrink-0 ${allyColor}`} aria-label="Ally" />
                  )}
                  <span className={r.isSelf ? "text-emerald-300 font-semibold" : "text-white/90"}>{r.name}</span>{mode==="searchdestroy"&&r.isBombCarrier&&<Bomb className="w-3.5 h-3.5 text-amber-300" aria-label="Bomb carrier" /> }
                  {r.isBot && <span className="ml-1 text-white/30 text-[10px]">BOT</span>}
                </span>
              </td>
              <td className="text-center px-1 py-1.5 text-white tabular-nums">{r.kills}</td>
              <td className="text-center px-1 py-1.5 text-white/50 tabular-nums">{r.deaths}</td>
              <td className={mode==="searchdestroy" ? "text-center px-3 py-1.5 text-amber-200 font-black text-base tabular-nums bg-amber-400/10" : "text-center px-3 py-1.5 text-white font-bold tabular-nums"}>{r.score}</td>
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={4} className="px-3 py-3 text-center text-white/30 text-xs italic">No players</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---- Weapon slot indicator pip ----
// Small badge showing the slot number (1/2/3) + a short weapon name. The active
// slot is highlighted with the slot's accent color; inactive slots are dim.
function WonderChargePip({progress}:{progress:number}) {
  const pct=Math.round(Math.max(0,Math.min(1,progress))*100);
  return <span role="img" aria-label={pct===100?"Wonder ready":`Wonder charging ${pct}%`}
    className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
    style={{background:`conic-gradient(#22c55e ${pct}%, #080a0b ${pct}% 100%)`,boxShadow:pct===100?"0 0 7px #22c55e88":"none"}} />;
}
function SlotPip({ n, name, active, color, weaponId, status, chargeProgress }: { n: number; name: string; active: boolean; color: "emerald" | "amber" | "rose" | "violet"; weaponId?: string; status?: string; chargeProgress?: number }) {
  const colorClasses = {
    emerald: active ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200" : "border-white/10 bg-black/40 text-white/40",
    amber: active ? "border-amber-400/70 bg-amber-500/20 text-amber-200" : "border-white/10 bg-black/40 text-white/40",
    rose: active ? "border-rose-400/70 bg-rose-500/20 text-rose-200" : "border-white/10 bg-black/40 text-white/40",
    violet: active ? "border-violet-400/70 bg-violet-500/20 text-violet-200" : "border-white/10 bg-black/40 text-white/40",
  };
  // Category dot — shows the weapon's category color (matches the 3D band).
  const catDot = weaponId ? (() => {
    const ca = combatIdentity(weaponId);
    return <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ background: ca.color, boxShadow: active ? `0 0 4px ${ca.color}` : "none", opacity: active ? 1 : 0.5 }} />;
  })() : null;
  return (
    <div className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-colors ${colorClasses[color]}`}>
      <span className="tabular-nums opacity-80">{n}</span>
      {chargeProgress !== undefined ? <WonderChargePip progress={chargeProgress} /> : catDot}
      <span className="truncate max-w-[60px] text-[9px]">{name.split(" ")[0]}</span>
      {status && <span className="text-[9px] tabular-nums text-violet-300/90 ml-0.5 whitespace-nowrap">{status}</span>}
    </div>
  );
}

// ---- Gun Game progression indicator ----
// Shows only the current weapon tier, weapon name and a compact progress bar.
// Rank and kills belong to the primary HUD row, not this secondary strip.
function GunGameProgress({ index, total, currentWeaponId, compact }: { index: number; total: number; currentWeaponId: string; compact?: boolean }) {
  const tier = total > 0 ? Math.max(1, Math.min(total, index + 1)) : 0;
  const pct = total > 0 ? Math.min(100, tier / total * 100) : 0;
  const final = total > 0 && tier === total;
  return (
    <div className={`rounded-lg bg-black/60 backdrop-blur border border-purple-500/30 flex flex-col items-center ${compact ? "gap-0.5 px-2 py-1" : "gap-1 px-3 py-1.5"}`}>
      <div className={`flex items-center justify-center gap-2 max-w-[85vw] ${compact ? "text-[10px]" : "text-xs"}`}>
        <span className="font-black tabular-nums text-purple-200 whitespace-nowrap">Tier {tier}/{total}</span>
        <span className="text-white/25">·</span>
        <span className="font-semibold text-white/85 truncate">{weaponById(currentWeaponId).name}</span>
        {final && <span className="text-amber-300 font-black uppercase text-[9px]">Final</span>}
      </div>
      <div className={`rounded-full bg-white/15 overflow-hidden ${compact ? "w-36 h-1" : "w-52 h-1.5"}`}
           role="progressbar" aria-label="Gun Game weapon progression" aria-valuemin={0} aria-valuemax={total} aria-valuenow={tier}>
        <div className="h-full rounded-full bg-purple-400 transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ---- Scope / Reticle overlay ----
// Renders the appropriate reticle based on the equipped sight type. For 1x sights
// (iron/red_dot/holo/laser) we render the standard crosshair. For magnified sights
// (acog/hunter/thermal/nvg) we render a scope circle + reticle, with tinted overlays
// for thermal (amber). NVG color grading happens inside the 3D-rendered scope
// lens, preserving enemy green against desaturated world colors.
function ScopeOrCrosshair({
  hud, crosshairColor, crosshairSize, reticleStyle, dynamicGap, showHit, hitMarkerAge, scopeOverlay,
}: {
  hud: HudState;
  crosshairColor: string;
  crosshairSize: number;
  reticleStyle: string;
  dynamicGap: number;   // gap from center (drives spread visualization)
  showHit: boolean;
  hitMarkerAge: number;
  scopeOverlay: boolean;
}) {
  const sightType = hud.sightType ?? "iron";
  const adsP = hud.adsProgress ?? 0;
  // Dedicated flag from the engine: true when the local player is ADS-ing with
  // a sniper-class weapon (regardless of which sight attachment is equipped).
  // When set, we force the sniper-scope overlay + mil-dot reticle.
  const isSniperScoped = !!hud.scoped;
  const isMagnified = sightType === "acog" || sightType === "hunter" || sightType === "thermal" || sightType === "nvg" || sightType === "sniper_scope" || sightType === "rangefinder" || sightType === "hybrid";
  // Show the scope overlay only when meaningfully ADS (>0.5) AND the setting is on.
  // The dedicated `scoped` flag also triggers it for snipers with non-scope sights.
  const showScope = scopeOverlay && (isMagnified || isSniperScoped) && adsP > 0.5;
  const compactReflex = hud.sightAttachmentId === "sight_compact_reflex";
  // Reticle color per sight type. Snipers (scoped flag) use the dark sniper crosshair.
  const reticleColor =
    sightType === "thermal" ? "#ffb347" :
    sightType === "threat_reflex" ? "#ff9f2e" :
    sightType === "rangefinder" ? "#38bdf8" :
    sightType === "hybrid" ? "#34d399" :
    sightType === "nvg" ? "#7dff8a" :
    sightType === "red_dot" ? "#ff3b3b" :
    sightType === "holo" ? "#22ff66" :
    sightType === "acog" ? "#ff2222" :
    sightType === "hunter" ? "#1a1a1a" :
    sightType === "sniper_scope" || isSniperScoped ? "#1a1a1a" :
    crosshairColor;
  // When ADS with a magnified sight, the crosshair gap closes (tighter grouping).
  // Otherwise, dynamicGap drives the spread visualization (sprint = wide, still = tight).
  const gap = adsP > 0.3 ? Math.max(1, dynamicGap * (1 - adsP * 0.7)) : dynamicGap;

  if (!showScope) {
    // Standard crosshair (1x sights, hipfire, or when scope overlay is disabled).
    // The crosshair uses a 0×0 container positioned at the exact screen center
    // (left:50%, top:50%, no translate needed since width/height are 0). Each arm
    // is positioned with explicit `left`/`right`/`top`/`bottom` offsets so the
    // inner edge of every arm is EXACTLY `gap` pixels from center — guaranteed
    // equidistant on all 4 sides. The old transform-based approach could produce
    // subpixel asymmetry because the Tailwind -translate-x-1/2 classes were
    // silently overridden by the inline `transform` property.
    return (
      <div className="absolute" style={{ left: '50%', top: '50%', width: 0, height: 0, pointerEvents: 'none' }}>
          {/* Optic housing is rendered on the 3D weapon. Only the illuminated reticle stays screen-centred. */}
          {/* Red-dot and laser optics use a crisp dot; holographic optics use a ring-and-dot reticle.
              Reticle opacity follows engine ADS progress exactly in both directions. */}
          {(sightType === "red_dot" || sightType === "holo" || sightType === "laser" || sightType === "threat_reflex") && adsP > 0.01 ? (
            sightType === "threat_reflex" ? (
              <svg className="absolute" style={{transform:"translate(-50%,-50%)",opacity:adsP,filter:"drop-shadow(0 0 4px " + reticleColor + ")"}} width="22" height="22" viewBox="0 0 22 22">
                <polygon points="11,2 20,11 11,20 2,11" fill="none" stroke={reticleColor} strokeWidth="1.2"/>
                <circle cx="11" cy="11" r="1.4" fill="#fff3d6"/>
              </svg>
            ) : sightType === "holo" ? (
              <svg className="absolute" style={{transform:"translate(-50%,-50%)",opacity:adsP,filter:"drop-shadow(0 0 3px " + reticleColor + ")"}} width="18" height="18" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="4.1" fill="none" stroke={reticleColor} strokeWidth="1.15"/>
                <circle cx="9" cy="9" r="1.15" fill={reticleColor}/>
                <path d="M9 0.8V4 M9 14V17.2 M0.8 9H4 M14 9H17.2" stroke={reticleColor} strokeWidth="0.85" strokeLinecap="round"/>
              </svg>
            ) : (
              <div className="absolute rounded-full"
                style={{width: hud.sightAttachmentId === "sight_compact_reflex" ? 3 : 4, height: hud.sightAttachmentId === "sight_compact_reflex" ? 3 : 4, background: reticleColor, boxShadow:"0 0 6px " + reticleColor, opacity:adsP, transform:"translate(-50%, -50%)"}} />
            )) : reticleStyle!=="classic" ? (
            <CosmeticCrosshair styleId={reticleStyle} color={crosshairColor} size={crosshairSize} gap={gap}/>
          ) : (
            <>
              {/* Center dot (2×2, centered on the 0×0 origin via translate) */}
              <div className="absolute rounded-full" style={{ width: 2, height: 2, background: crosshairColor, transform: 'translate(-50%, -50%)' }} />
              {/* LEFT arm: right edge at -gap from center, extends left by crosshairSize */}
              <div className="absolute" style={{ width: crosshairSize, height: 1.5, background: crosshairColor, right: gap, top: -0.75 }} />
              {/* RIGHT arm: left edge at +gap from center, extends right by crosshairSize */}
              <div className="absolute" style={{ width: crosshairSize, height: 1.5, background: crosshairColor, left: gap, top: -0.75 }} />
              {/* TOP arm: bottom edge at -gap from center, extends up by crosshairSize */}
              <div className="absolute" style={{ width: 1.5, height: crosshairSize, background: crosshairColor, left: -0.75, bottom: gap }} />
              {/* BOTTOM arm: top edge at +gap from center, extends down by crosshairSize */}
              <div className="absolute" style={{ width: 1.5, height: crosshairSize, background: crosshairColor, left: -0.75, top: gap }} />
            </>
          )}
          {showHit && (
            <svg className="absolute" style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)', opacity: 1 - hitMarkerAge / 220 }} width="34" height="34" viewBox="0 0 34 34">
              <path d="M5 5 L12 12 M29 5 L22 12 M5 29 L12 22 M29 29 L22 22" stroke="#ef4444" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            </svg>
          )}
      </div>
    );
  }

  // Magnified scope overlay: circular vignette + reticle, with tint for thermal/NVG.
  // Fade-in starts a touch earlier when the dedicated `scoped` flag is set so the
  // sniper scope overlay is visible as soon as the player is meaningfully scoped.
  const scopeOpacity = Math.min(1, (adsP - 0.5) / 0.45);  // 0..1 fade-in
  const tintBg =
    sightType === "thermal" ? "rgba(255,140,30,0.10)" :
    "rgba(0,0,0,0)";
  return (
    <>
      {/* The renderer grades NVG only inside the lens; thermal keeps its HUD tint. */}
      {sightType === "thermal" && !isSniperScoped && (
        <div className="absolute inset-0 pointer-events-none" style={{ background: tintBg, opacity: scopeOpacity }} />
      )}
      {/* Scope vignette: black ring around the visible circle */}
      <div className="absolute inset-0 pointer-events-none" style={{ opacity: scopeOpacity }}>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: "min(70vh, 70vw)", height: "min(70vh, 70vw)",
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
            border: `2px solid ${reticleColor}40`,
          }}
        />
      </div>
      {/* Reticle: crosshair lines + center mark + (for hunter/sniper) mil-dot ticks */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ opacity: scopeOpacity }}>
        <svg width="min(70vh, 70vw)" height="min(70vh, 70vw)" viewBox="-100 -100 200 200" className="block">
          {/* Crosshair lines (broken at center for acog chevron) */}
          {sightType === "acog" ? (
            <>
              {/* ACOG: vertical line top + chevron at center + stadia lines */}
              <line x1="0" y1="-90" x2="0" y2="-12" stroke={reticleColor} strokeWidth="0.6" />
              <line x1="0" y1="6" x2="0" y2="90" stroke={reticleColor} strokeWidth="0.6" />
              <path d="M-3,1 L0,-3 L3,1" fill="none" stroke={reticleColor} strokeWidth="0.75" strokeLinecap="round" strokeLinejoin="round"/>
              <line x1="-30" y1="0" x2="-15" y2="0" stroke={reticleColor} strokeWidth="0.4" />
              <line x1="15" y1="0" x2="30" y2="0" stroke={reticleColor} strokeWidth="0.4" />
            </>
          ) : sightType === "hybrid" ? (
            <>
              {/* Hybrid 2.5x: crisp dual-ring tactical reticle + center chevron */}
              <circle cx="0" cy="0" r="24" fill="none" stroke={reticleColor} strokeWidth="0.6" strokeDasharray="6 4" />
              <line x1="-88" y1="0" x2="-24" y2="0" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="24" y1="0" x2="88" y2="0" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="0" y1="-88" x2="0" y2="-24" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="0" y1="24" x2="0" y2="88" stroke={reticleColor} strokeWidth="0.55" />
              <path d="M-4,2 L0,-2.5 L4,2" fill="none" stroke={reticleColor} strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="0" cy="0" r="1.0" fill={reticleColor} />
            </>
          ) : sightType === "rangefinder" ? (
            <>
              {/* Rangefinder 5x: ballistic stadia reticle + live crosshair distance telemetry */}
              <line x1="-90" y1="0" x2="-10" y2="0" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="10" y1="0" x2="90" y2="0" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="0" y1="-90" x2="0" y2="-10" stroke={reticleColor} strokeWidth="0.55" />
              <line x1="0" y1="10" x2="0" y2="90" stroke={reticleColor} strokeWidth="0.55" />
              {[18, 34, 50].map((y, idx) => (
                <line key={y} x1={-(9 - idx * 2)} y1={y} x2={9 - idx * 2} y2={y} stroke={reticleColor} strokeWidth="0.6" />
              ))}
              <circle cx="0" cy="0" r="1.5" fill={reticleColor} />
              <text x="16" y="-14" fill={reticleColor} fontSize="7.5" fontFamily="monospace" fontWeight="700">
                {hud.aimDistanceMeters != null ? `${hud.aimDistanceMeters.toFixed(1)}m` : "---.-m"}
              </text>
            </>
          ) : sightType === "hunter" || sightType === "sniper_scope" || isSniperScoped ? (
            <>
              {/* Hunter 6x / Sniper Scope 6x: thin crosshair + mil-dot ticks */}
              <line x1="-90" y1="0" x2="90" y2="0" stroke={reticleColor} strokeWidth="0.4" />
              <line x1="0" y1="-90" x2="0" y2="90" stroke={reticleColor} strokeWidth="0.4" />
              {[-60, -40, -20, 20, 40, 60].map((d) => (
                <circle key={d} cx={d} cy="0" r="0.8" fill={reticleColor} />
              ))}
              {[-60, -40, -20, 20, 40, 60].map((d) => (
                <circle key={`v${d}`} cx="0" cy={d} r="0.8" fill={reticleColor} />
              ))}
              <circle cx="0" cy="0" r="1.2" fill={reticleColor} />
            </>
          ) : sightType === "thermal" ? (
            <>
              {/* Thermal: white-hot crosshair with thicker center */}
              <line x1="-90" y1="0" x2="-8" y2="0" stroke={reticleColor} strokeWidth="0.8" />
              <line x1="8" y1="0" x2="90" y2="0" stroke={reticleColor} strokeWidth="0.8" />
              <line x1="0" y1="-90" x2="0" y2="-8" stroke={reticleColor} strokeWidth="0.8" />
              <line x1="0" y1="8" x2="0" y2="90" stroke={reticleColor} strokeWidth="0.8" />
              <circle cx="0" cy="0" r="2.5" fill={reticleColor} />
            </>
          ) : (
            <>
              {/* NVG: green phosphor crosshair + circle */}
              <line x1="-90" y1="0" x2="90" y2="0" stroke={reticleColor} strokeWidth="0.5" />
              <line x1="0" y1="-90" x2="0" y2="90" stroke={reticleColor} strokeWidth="0.5" />
              <circle cx="0" cy="0" r="40" stroke={reticleColor} strokeWidth="0.4" fill="none" />
              <circle cx="0" cy="0" r="1.5" fill={reticleColor} />
            </>
          )}
        </svg>
      </div>
      {/* Hit marker still shows on top of the scope */}
      {showHit && (
        <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" width="34" height="34" viewBox="0 0 34 34" style={{ opacity: (1 - hitMarkerAge / 220) * scopeOpacity }}>
          <path d="M5 5 L12 12 M29 5 L22 12 M5 29 L12 22 M29 29 L22 22" stroke="#ef4444" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      )}
    </>
  );
}

/** Cosmetic hipfire drawings share the same exact viewport centre and do NOT
 * override the functional sight-specific ADS or magnified optic reticles. */
export function CosmeticCrosshair({styleId,color,size,gap}:{
  styleId:string;color:string;size:number;gap:number;
}){
  const half=Math.max(12,Math.round(size+gap+5));
  const stroke=Math.max(1.3,Math.min(2.6,size/5));
  const common={stroke:color,strokeWidth:stroke,strokeLinecap:"round" as const,fill:"none"};
  const n=Math.max(4,gap),r=Math.max(4,size);
  return <svg aria-hidden="true" className="absolute pointer-events-none" width={half*2} height={half*2}
      viewBox={`${-half} ${-half} ${half*2} ${half*2}`}
      style={{left:0,top:0,transform:"translate(-50%,-50%)",filter:`drop-shadow(0 0 2px ${color}66)`}}>
      {styleId==="dot" ? <circle cx="0" cy="0" r={Math.max(1.6,r/4)} fill={color}/> :
       styleId==="reticle_orbit"?<><circle r={n+r*.55} {...common}/><circle r="1.5" fill={color}/>
         <path d={`M ${-n-r-3} 0 h 4 M ${n+r-1} 0 h 4 M 0 ${-n-r-3} v 4 M 0 ${n+r-1} v 4`} {...common}/></>:
       styleId==="reticle_chevron"?<><path d={`M ${-r*.75} ${-n} L 0 ${-n-r*.7} L ${r*.75} ${-n}`} {...common}/>
         <path d={`M ${-n-r} 0 h ${r*.7} M ${n+r*.3} 0 h ${r*.7}`} {...common}/><circle r="1.2" fill={color}/></>:
       styleId==="reticle_nova"?<><path d={`M 0 ${-n-r} L ${r*.25} ${-r*.25} L ${n+r} 0 L ${r*.25} ${r*.25} L 0 ${n+r} L ${-r*.25} ${r*.25} L ${-n-r} 0 L ${-r*.25} ${-r*.25} Z`} {...common}/><circle r="1.3" fill={color}/></>:
       styleId==="reticle_pulse"?<><path d={`M 0 ${-n-r} L ${n+r} 0 L 0 ${n+r} L ${-n-r} 0 Z`} {...common}/>
         <path d={`M 0 ${-n} L ${n} 0 L 0 ${n} L ${-n} 0 Z`} {...common}/><circle r="1.4" fill={color}/></>:
       styleId==="reticle_spire"?<><path d={`M 0 ${-n-r} V ${-n} M ${-n-r} 0 h ${r*.65} M ${n+r*.35} 0 h ${r*.65}`} {...common}/><circle r="1.5" fill={color}/></>:
       styleId==="reticle_trident"?<><path d={`M ${-n-r} ${-n-r*.7} L ${-r} ${-n} L 0 ${-n-r*.5} L ${r} ${-n} L ${n+r} ${-n-r*.7} M 0 ${-n-r*.5} V ${-n-r}`} {...common}/><circle r="1.5" fill={color}/></>:
       styleId==="reticle_eclipse"?<><circle r={n+r*.55} strokeDasharray="8 5" {...common}/><circle r="1.5" fill={color}/></>:
       styleId==="reticle_helix"?<><path d={`M ${-n-r} ${-r} L ${-n*.7} 0 L ${-n-r} ${r} M ${n+r} ${-r} L ${n*.7} 0 L ${n+r} ${r}`} {...common}/><circle r="1.5" fill={color}/></>:
       <circle r="1.8" fill={color}/>}
     </svg>;
}

/* ─────────────────────────── Combat gear read-outs ─────────────────────────── */
/** Heat / vent bar. With Precision Charge equipped this is also the charge bar:
 * the emitter's charge IS its heat, so the track changes colour and reads out
 * the charge instead of stacking a second, competing gauge on top of itself.
 * A full charge blacks the bar out behind a reload-style cooldown. */
/** S&D plant / defuse / pickup prompt with its hold bar.
 *
 *  Both holds get a bar: the old markup only ever drew a "planting" bar, so a
 *  defender holding E on the bomb saw nothing at all. It is anchored with
 *  `absolute` against the HUD root (a screen-sized box) rather than `fixed`,
 *  because `fixed` inside the centred top column resolves against that column and
 *  lands off the top of the viewport.
 */
function SearchDestroyInteractionOverlay({ hud, isTouch }: { hud: HudState; isTouch: boolean }) {
  const interaction = hud.searchDestroyInteraction;
  if (!interaction) return null;
  const defuse = interaction.kind === "defuse";
  const tone = defuse
    ? { border: "border-sky-300/55", text: "text-sky-100", fill: "bg-sky-400", glow: "shadow-sky-950/40" }
    : { border: "border-amber-300/55", text: "text-amber-100", fill: "bg-amber-400", glow: "shadow-amber-950/40" };
  const holding = interaction.progress > 0;
  return (
    <div
      // Touch sits above the HOLD · INTERACT pad in GameCanvas (bottom-36);
      // desktop clears the ammo cluster.
      className={`absolute left-1/2 z-[90] flex -translate-x-1/2 flex-col items-center gap-1.5 ${isTouch ? "bottom-[13rem]" : "bottom-[9rem]"}`}
      data-testid="sd-interaction"
      data-kind={interaction.kind}
      role="status"
      aria-live="polite"
    >
      {holding && (
        <div
          className={`w-64 max-w-[86vw] rounded-lg border ${tone.border} bg-black/85 px-4 py-2 shadow-xl ${tone.glow}`}
          role="progressbar"
          aria-label={interaction.title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(interaction.progress)}
        >
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className={`text-[11px] font-black tracking-[0.16em] ${tone.text}`}>{interaction.title}</span>
            <span className="text-[10px] font-bold tabular-nums text-white/65">{interaction.secondsLeft}s</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded bg-white/15">
            <div
              className={`h-full ${tone.fill} transition-[width] duration-100`}
              style={{ width: `${Math.min(100, Math.max(0, interaction.progress))}%` }}
            />
          </div>
        </div>
      )}
      <div className={`rounded-lg border ${tone.border} bg-black/85 px-4 py-2 text-center text-xs font-black tracking-wider ${tone.text} shadow-lg`}>
        {/* The prompt names the control the player actually has. */}
        {isTouch ? interaction.label.replace("HOLD E", "HOLD · INTERACT") : interaction.label}
      </div>
    </div>
  );
}

/** The Gun Game tier kit, permanently on screen. A tier rolls its own
 *  attachments (none, some or all four slots), so the player needs the list for
 *  the whole tier — not just for the seconds after a swap — to know what the gun
 *  in their hands actually has fitted. Pure render: no timers, no pre-match
 *  hiding. Also carries the launcher-shot verdict: the local client always draws
 *  its own warhead, so only the server echo can prove a rocket did anything. */
function GunGameAttachmentFyi({ names, launcherReport }: {
  names?: string[];
  launcherReport?: GungameLauncherReport;
}) {
  if (!names?.length && !launcherReport) return null;
  return (
    <div className="mt-1 max-w-[15rem] text-right leading-snug" data-testid="gungame-attachments">
      {names?.length ? (
        <>
          <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-white/35">
            {names.length > 1 ? "Attachments" : "Attachment"}
          </span>
          <div className="flex flex-col items-end gap-0.5">
            {names.map((name, i) => (
              <span key={i} className="block text-[11px] font-medium text-white/75">
                {name}
              </span>
            ))}
          </div>
        </>
      ) : null}
      {launcherReport ? (
        <span
          className={`mt-0.5 block text-[10px] font-bold uppercase tracking-wider ${
            launcherReport.rejected ? "text-rose-400"
              : launcherReport.confirmed ? "text-emerald-300/80" : "text-white/45"
          }`}
          data-testid="gungame-launcher-report"
        >
          {launcherReport.rejected ? `${launcherReport.weapon}: shot dropped by server`
            : launcherReport.confirmed ? `${launcherReport.weapon}: splash confirmed` : `${launcherReport.weapon}: firing…`}
        </span>
      ) : null}
    </div>
  );
}

function HeatReadout({ hud }: { hud: HudState }) {
  const precision = hud.precisionCharge;
  const chargeCooldown = hud.precisionChargeCooldownMs ?? 0;
  const locked = !!hud.overheated || chargeCooldown > 0;
  const charge = Math.max(0, Math.min(1, precision ?? 0));
  const overdrive = hud.weaponId === "lmg_hv";
  const barText = hud.overheated ? "OVERHEATED"
    : chargeCooldown > 0 ? `CHARGED SHOT COOLING · ${(chargeCooldown / 1000).toFixed(1)}s`
    : precision !== undefined ? (charge >= 1 ? "CHARGE 100% · LETHAL" : `CHARGE ${Math.round(charge * 100)}%`)
    : overdrive ? `OVERDRIVE ${Math.round(hud.heat ?? 0)}%`
    : `HEAT ${Math.round(hud.heat ?? 0)}%`;
  // Venting is a weapon mechanic, not an instruction: the on-screen key legend
  // already binds R, so the gauge never prints "R to vent". Only the conversion
  // modes keep a line, because their input window is not discoverable elsewhere.
  const hintText = precision !== undefined && chargeCooldown <= 0
    ? hud.weaponId === "rifle_electron" ? "Hold ADS to charge" : undefined
    : undefined;
  return (
    <div className="mt-1" data-testid="heat-readout">
      <div className={`text-lg font-black tracking-widest ${locked ? "text-rose-400" : charge >= 1 ? "text-amber-200" : "text-cyan-300"}`}>
        {barText}
      </div>
      <div className="relative ml-auto h-2 w-44 overflow-hidden rounded-full bg-white/15" data-testid="precision-charge-overlay">
        {/* One track, one fill: on the emitter the amber IS the heat. */}
        <div className={`h-full transition-all duration-100 ${hud.overheated
          ? "bg-rose-500" : precision !== undefined ? "bg-amber-300" : "bg-cyan-400"}`}
          style={{ width: `${Math.max(0, Math.min(100, precision !== undefined ? charge * 100 : hud.heat ?? 0))}%` }} />
        {chargeCooldown > 0 && <div className="absolute inset-0 bg-black/45" />}
      </div>
      {precision !== undefined && hud.precisionChargeReady && (
        <div className="text-[10px] font-bold tracking-widest text-amber-200/90 mt-0.5">
          PRECISION CHARGE READY
        </div>
      )}
      {hintText && <div className="text-[10px] text-white/50 mt-1">{hintText}</div>}
    </div>
  );
}

/** Tactical (G) cluster: the equipped gadget's icon, its live charge count and
 * — while the Tactician perk is refilling a spent charge — a reloading pie
 * around that same icon.
 *
 * No word is printed next to the glyph: the icon already says which gadget is
 * carried. Timed replenishment is drawn as a filling ring (identical language to
 * the special-action cooldown ring) instead of a "+1 in Xs" countdown, so the
 * whole read stays inside one small cluster. */
function TacticalReadout({ hud, isTouch }: { hud: HudState; isTouch: boolean }) {
  const charges = hud.equipmentCharges ?? 0;
  const recharge = Math.max(0, Math.min(1, hud.equipmentRechargeProgress ?? 0));
  const recharging = recharge > 0;
  const maxCharges = equipmentById(hud.equipmentId).charges;
  return (
    <div className={`flex items-center gap-1 text-[10px] font-semibold ${charges ? "text-cyan-200" : "text-white/35"}`}
      data-testid="tactical-readout" data-tactician-recharging={recharging ? "true" : undefined}>
      <RechargePie progress={recharge} active={recharging} maxCharges={maxCharges}>
        <EquipmentIcon id={hud.equipmentId} className="h-4 w-4" dim={!charges && !recharging} />
      </RechargePie>
      <span className="rounded border border-cyan-400/40 bg-cyan-500/10 px-1 tabular-nums font-black text-cyan-100">
        ×{charges}
      </span>
    </div>
  );
}

/** Reloading pie drawn around a gear glyph.
 *
 * The ring fills clockwise from empty to a complete disc as the stock comes
 * back. It is decorative state, never a second ability button: the icon inside
 * stays the same size and the ring is clipped to the badge bounds. */
function RechargePie({ progress, active, maxCharges, children }: {
  progress: number; active: boolean; maxCharges: number; children: ReactNode;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  if (!active) return <span className="relative inline-flex h-5 w-5 items-center justify-center">{children}</span>;
  return (
    <span className="relative inline-flex h-5 w-5 items-center justify-center"
      role="img" aria-label={`Tactical recharging ${pct}%, ${maxCharges} per life`}
      style={{
        background: `conic-gradient(#22d3ee ${pct}%, #0b0d10 ${pct}% 100%)`,
        borderRadius: "9999px",
        boxShadow: "0 0 7px #22d3ee66",
      }}>
      <span className="absolute inset-[2px] rounded-full bg-black/80" />
      <span className="relative inline-flex items-center justify-center">{children}</span>
    </span>
  );
}

/** Circular cooldown badge wrapped around a gear icon.
 *
 * Same read as the Wonder Weapon pip: the ring fills from empty to a complete
 * green circle as the ability recharges. Used for abilities that have a
 * cooldown rather than charges (bayonet charge, Flash Breacher rearm). */
function CooldownRing({ progress, ready, children }: { progress: number; ready: boolean; children: ReactNode }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <span className="relative inline-flex h-5 w-5 items-center justify-center"
      role="img" aria-label={ready ? "Ready" : `Recharging ${pct}%`}>
      <span className="absolute inset-0 rounded-full"
        style={{
          background: `conic-gradient(${ready ? "#22c55e" : "#f0abfc"} ${pct}%, #0b0d10 ${pct}% 100%)`,
          boxShadow: ready ? "0 0 7px #22c55e88" : "none",
        }} />
      <span className="absolute inset-[2px] rounded-full bg-black/75" />
      <span className="relative inline-flex items-center justify-center">{children}</span>
    </span>
  );
}

/** V cluster: the shoulder attachment's icon, its fire-mode state and the
 * remaining uses. Rendered to the LEFT of the tactical cluster and never as
 * bare "SPECIAL" copy. Abilities with a cooldown (bayonet charge, Flash
 * Breacher rearm) show a recharge ring around their icon instead of a text
 * countdown; only consumables (MGL-1, smoke) show an ammo count.
 *
 * "Special Action" is deliberately NOT printed. Every shoulder attachment is a
 * permanent change to the weapon once it is bolted on, so the word says nothing
 * the player can act on — only the state that changes mid-match earns a read-out.
 * Alt-fire launchers print their ACTIVE round as a glyph (grenade / smoke)
 * instead of the generic words "Alt Fire". */
function SpecialActionReadout({ hud, isTouch }: { hud: HudState; isTouch: boolean }) {
  if (!hud.specialActionId && !hud.specialAttachmentName) return null;
  const ammo = hud.specialAmmo;
  const bayonet = hud.specialActionId === "grip_bayonet_charge";
  const altFire = hud.specialActionId === "barrel_mgl_falcon" || hud.specialActionId === "barrel_smoke_launcher";
  // The bayonet charge has a COOLDOWN, not charges: its icon carries a recharge
  // ring and no counter. Suppression and the Flash Breacher intentionally have
  // no HUD element at all — their state lives on the weapon/body in the world.
  const ringProgress = bayonet ? (hud.specialCooldownProgress ?? 1) : undefined;
  const ringReady = (ringProgress ?? 1) >= 1;
  const icon = <AttachmentIcon id={hud.specialActionId} name={hud.specialAttachmentName} />;
  // Which round the launcher will fire. This swaps with the V toggle, so the
  // player reads the live mode from the picture instead of a text label.
  const activeModeId = hud.specialMode
    ? "barrel_mgl_falcon"
    : altFire ? "barrel_smoke_launcher" : null;
  return (
    <div className="flex items-center gap-1.5" data-testid="special-action-readout"
      data-special-mode={altFire ? (hud.specialMode ? "grenade" : "smoke") : undefined}>
      {ringProgress === undefined ? icon
        : <CooldownRing progress={ringProgress} ready={ringReady}>{icon}</CooldownRing>}
      {altFire ? (
        <span className="inline-flex items-center rounded border border-amber-300/40 bg-black/45 px-1 py-0.5"
          data-testid="alt-fire-mode-icon" title={hud.specialMode ? "Grenade round loaded" : "Standard rounds"}>
          <AttachmentIcon id={activeModeId!} className="h-3.5 w-3.5" />
        </span>
      ) : null}
      {ammo !== undefined && <span className="rounded border border-fuchsia-400/40 bg-fuchsia-500/10 px-1 tabular-nums font-black text-fuchsia-100 text-[10px]">×{ammo}</span>}
    </div>
  );
}
