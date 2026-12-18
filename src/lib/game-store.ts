"use client";
import { create } from "zustand";
import type { PlayerProfileView } from "@/lib/player-service";
import type { GameMode, MapId, TeamSize, CreateRoomConfig, BotDifficulty, TimeOfDay } from "@/lib/game-protocol";
import { recommendedTeamSize, resolveRoomSelection, mapAllowedForMode, teamSizeAllowed, teamSizesForMap } from "@/lib/game-protocol";
import { defaultTimeOfDayForMap } from "@/lib/time-of-day";
import type { ResolvedLoadout } from "@/lib/game-data";
import type { SurvivalTier } from "@/lib/survival";

export type Screen = "operations" | "auth" | "menu" | "play" | "armory" | "loadout" | "profile" | "settings" | "tutorial" | "playing" | "results" | "range" | "shop";

export interface PlayConfig {
  mode: GameMode;
  botCount: number;
  online: boolean;
  scoreLimit: number;
  timeLimit: number; // minutes
  mapId: MapId;
  timeOfDay?: TimeOfDay;
  botDifficulty: BotDifficulty;
  operationId?: string;
  survivalTier?: SurvivalTier;
}

// Room creation form state for the Play screen's "Create a Room" tab.
export interface RoomConfig {
  mode: GameMode;
  teamSize: TeamSize;
  fillWithBots: boolean;
  mapId: MapId;
  timeOfDay: TimeOfDay;
  password: string;   // empty = no password
  roomName: string;   // empty = "<host>'s Room"
  botDifficulty: BotDifficulty;
  // Round 19i: Custom match limits (FFA/TDM only).
  scoreLimit: number;  // kills to win
  timeLimit: number;   // seconds (0 = no time limit)
  tagLifetimeMs: number; // Kill Confirmed dogtag lifetime in ms; -1 means infinite
  ctfFlagResetMs: number; // CTF dropped flag reset timer, -1 = never
  denialScoreEnabled: boolean; // friendly recoveries earn +1 team point
  searchDestroyRoundTimeSeconds: number;
  searchDestroyRoundsToWin: number;
  gungamePreset: "all" | "cqc" | "long_range" | "assault" | "smg" | "shotgun" | "dmr" | "sniper" | "lmg";
  gungameMultiplier: number;
  survivalPlayers: 1 | 2;
  survivalTier: SurvivalTier;
  bountyRules?: import("./bounty-rules").BountyScoring;
}

// When joining/creating a room, the engine needs to know how to connect:
// either create a fresh room or join an existing one by id.
export interface RoomConnect {
  kind: "create" | "join";
  config?: CreateRoomConfig;   // for kind === "create"
  roomId?: string;             // for kind === "join"
  password?: string | null;    // for kind === "join"
  roomName?: string;           // display name (from roomJoined ack)
  team?: "red" | "blue" | "auto";  // requested team for joinRoom (TDM only)
}

export interface SessionInfo {
  email: string;
  name: string;
  playerKey: string;
}

export interface MatchResultView {
  modeStats?: {
    searchDestroy?: { redRounds:number; blueRounds:number; roundsPlayed:number; playerRoundsWon?:number };
    hardpoint?: { redObjectiveSeconds:number; blueObjectiveSeconds:number; contestedSeconds:number; redScore:number; blueScore:number; playerObjectiveSeconds?:number };
    frontier?: { ammoRemaining:number };
  };
  operation?: import("./operations").OperationState;
  operationFirstClearRewards?: import("./operations").OperationFirstClearReward[];
  operationRewardSyncPending?: boolean;
  kills: number; deaths: number; headshots: number; assists?: number; won: boolean; score: number; mode: GameMode;
  standings: { id: string; name: string; team: string; kills: number; deaths: number; score: number; assists?: number; isBot: boolean }[];
  rewards?: {
    xpGained: number; creditsGained: number; completionXp?: number; completionCredits?: number; breakdown?: import("./match-rewards").RewardBreakdown; leveledUp: boolean; newLevel: number;
    newUnlocks: any; newAchievements: any[]; challengeAwards: any[]; challengeProgress?: { id: string; kind: string; title: string; description?: string; before: number; progress: number; goal: number; completed: boolean }[]; bonusXp: number; bonusCredits: number;
  };
  /** Optional objective counters reported by Kill Confirmed matches. */
  confirmations?: number;
  denials?: number;
  durationSec?: number;
  completed?: boolean;
  participants?: number;
  placement?: number;
  multikills?: number;
  survivalWaves?: number;
  operationId?: string;
  survivalTier?: SurvivalTier;
  weaponId?: string;
}

interface GameStore {
  roundSerial: number;
  playerKey: string;
  profile: PlayerProfileView | null;
  screen: Screen;
  rangeWeaponId: string | null;
  setRangeWeaponId: (id: string | null) => void;
  playConfig: PlayConfig;
  matchResult: MatchResultView | null;
  // room lobby (Play screen)
  roomConfig: RoomConfig;
  roomConnect: RoomConnect | null;   // set when entering "playing" via a room
  // auth
  authState: "checking" | "guest" | "authenticated";
  session: SessionInfo | null;
  setSession: (s: SessionInfo | null) => void;
  setAuthState: (s: "checking" | "guest" | "authenticated") => void;
  setPlayerKey: (k: string) => void;
  setProfile: (p: PlayerProfileView | null) => void;
  setScreen: (s: Screen) => void;
  setPlayConfig: (c: Partial<PlayConfig>) => void;
  setRoomConfig: (c: Partial<RoomConfig>) => void;
  setRoomConnect: (r: RoomConnect | null) => void;
  setMatchResult: (r: MatchResultView | null) => void;
  /** Reload the profile for the current playerKey. Reports *why* it failed so
   *  the boot path can tell "sign in again" apart from "try again". */
  refreshProfile: () => Promise<RefreshProfileResult>;
  signOut: () => Promise<void>;
}

export interface RefreshProfileResult {
  ok: boolean;
  /** 401/400: this playerKey belongs to an account and the session is gone. */
  authRequired?: boolean;
  status?: number;
}

function genPlayerKey() {
  return "p_" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
}

function loadPlayerKey(): string {
  if (typeof window === "undefined") return "p_init";
  try {
    let k = localStorage.getItem("vanguard_player_key");
    if (!k) { k = genPlayerKey(); localStorage.setItem("vanguard_player_key", k); }
    return k;
  } catch {
    return genPlayerKey();
  }
}

export const useGame = create<GameStore>((set, get) => ({
  roundSerial: 0,
  playerKey: typeof window !== "undefined" ? loadPlayerKey() : "p_init",
  profile: null,
  screen: "auth",
  rangeWeaponId: null,
  setRangeWeaponId: (id) => set({ rangeWeaponId: id }),
  playConfig: { mode: "ffa", botCount: 5, online: false, scoreLimit: 30, timeLimit: 8, mapId: "compound", timeOfDay: "day", botDifficulty: "normal" },
  matchResult: null,
  roomConfig: { mode: "tdm", teamSize: 5, fillWithBots: true, mapId: "compound", timeOfDay: "day", password: "", roomName: "", botDifficulty: "normal", scoreLimit: 60, timeLimit: 360, tagLifetimeMs: 25000, ctfFlagResetMs: 30000, denialScoreEnabled: false, searchDestroyRoundTimeSeconds: 120, searchDestroyRoundsToWin: 6, gungamePreset: "all", gungameMultiplier: 1, survivalPlayers: 1, survivalTier: "default" },
  roomConnect: null,
  authState: "checking",
  session: null,
  setSession: (s) => set({ session: s, authState: s ? "authenticated" : get().authState }),
  setAuthState: (s) => set({ authState: s }),
  setPlayerKey: (k) => set({ playerKey: k }),
  setProfile: (p) => set({ profile: p }),
  setScreen: (s) => set({ screen: s }),
  setPlayConfig: (c) => set({ playConfig: { ...get().playConfig, ...(c.mode ? {operationId:undefined}:{}), ...c } }),
  setRoomConfig: (c) => set(() => {
    const previous = get().roomConfig;
    const next = { ...previous, ...c };
    // Preserve map-specific recommended sizes when picking a new map.
    if (c.mapId && c.mapId !== previous.mapId && c.teamSize === undefined)
      next.teamSize = recommendedTeamSize(next.mapId, next.mode);
    // Keep the closest supported capacity when ONLY switching mode on an
    // already compatible map; e.g. Blacksite 5v5 -> 8-player FFA (size 4).
    // Direct invalid room selection and map changes still use recommendations.
    if (c.mode && c.mode !== previous.mode && !c.mapId && c.teamSize === undefined &&
        mapAllowedForMode(next.mode, next.mapId) &&
        !teamSizeAllowed(next.mapId, next.teamSize, next.mode)) {
      const options = teamSizesForMap(next.mapId, next.mode);
      next.teamSize = options.filter(size => size <= next.teamSize).at(-1)
        ?? options[0] ?? recommendedTeamSize(next.mapId, next.mode);
    }
    // A mode change may invalidate the map (e.g. Castle -> CTF), and a
    // map change may invalidate the count. Normalize BOTH atomically.
    const selection = resolveRoomSelection(next.mode, next.mapId, next.teamSize);
    if (selection.mapId !== previous.mapId && c.timeOfDay === undefined) {
      next.timeOfDay = defaultTimeOfDayForMap(selection.mapId);
    }
    return { roomConfig: { ...next, ...selection } };
  }),
  setRoomConnect: (r) => set({ roomConnect: r }),
  setMatchResult: (r) => set({ matchResult: r }),
  refreshProfile: async () => {
    const key = get().playerKey;
    try {
      const res = await fetch(`/api/profile?playerKey=${encodeURIComponent(key)}`);
      if (res.ok) {
        const p = await res.json();
        set({ profile: p });
        return { ok: true, status: res.status };
      }
      // A guest may not borrow a key that belongs to a password-protected
      // account, and the server refuses to tell us anything about it.
      const authRequired = res.status === 401 || res.status === 400;
      if (!authRequired) console.error("refreshProfile failed", res.status);
      return { ok: false, authRequired, status: res.status };
    } catch (e) {
      console.error("refreshProfile failed", e);
      return { ok: false };
    }
  },
  signOut: async () => {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    // revert to a fresh guest playerKey
    const guestKey = genPlayerKey();
    try { localStorage.setItem("vanguard_player_key", guestKey); } catch {}
    set({ session: null, authState: "guest", playerKey: guestKey, profile: null, screen: "auth" });
  },
}));

export function resolvedLoadoutFromProfile(profile: PlayerProfileView | null): ResolvedLoadout | null {
  return profile?.loadout ?? null;
}
