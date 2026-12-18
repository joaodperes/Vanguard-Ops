"use client";
import { createElement, useEffect, useRef, useState, useCallback } from "react";
import { io as ioClient, type Socket } from "socket.io-client";
import { useGame } from "@/lib/game-store";
import { waitForAttachmentSaves } from "@/lib/attachment-save-queue";
import { displayLabel, displayMapLabel, weaponCategoryLabel, contentLabel } from "@/lib/display-labels";
import { TEAM_IDENTITIES } from "@/lib/team-identity";
import { BOUNTY_SCORING_LABELS, type BountyScoring } from "@/lib/bounty-rules";
import { resolveGameServerConnection } from "@/lib/game-network";
import { formatPlantTimer } from "@/lib/scoreboard-rules";
import { MAP_FOOTPRINT, type MapPace } from "@/lib/map-footprint";
import { MAP_BLUEPRINTS } from "@/lib/map-blueprints";
import {
  MATCH_MODES, RARITY_COLORS, weaponById, WEAPONS,
} from "@/lib/game-data";
import {
  MAP_LIST, getMap, recommendedTeamSize, teamSizesForMap, roomCapacity, mapAllowedForMode, resolveRoomSelection, isFreeForAllMode,
  KC_TAG_LIFETIME_OPTIONS_MS, KC_TAG_LIFETIME_INFINITE_MS,
  type MapId, type GameMode, type TeamSize, type RoomSummary, type CreateRoomConfig,
  type S2C, type C2S, type BotDifficulty,
} from "@/lib/game-protocol";
import {
  ArrowLeft, Swords, Users, Shield, Skull, Bot, Lock, KeyRound, Plus, ListVideo,
  RefreshCw, Map as MapIcon, ChevronRight,
  Zap, Crosshair, UserCircle, DoorOpen, Globe, Wifi, WifiOff, Radio, Check, Gauge, Loader2,
  Target, Clock, Trophy, AlertTriangle, Sun, Moon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { getMapIcon } from "./map-icons";
import { SURVIVAL_TIERS, SURVIVAL_TIER_INFO, ZERO_SURVIVAL_PROGRESS, survivalUnlocked, type SurvivalProgress } from "@/lib/survival";

// Bot difficulty options shown in the Create Room tab. "mixed" rolls a random
// difficulty per bot at spawn time. Colors avoid indigo/blue per project rules.
const BOT_DIFFICULTY_OPTIONS: { id: BotDifficulty | "none"; label: string; desc: string; color: string }[] = [
  { id: "none", label: "No bots", desc: "Leave unoccupied player slots open for humans", color: "#94a3b8" },
  { id: "easy", label: "Easy", desc: "Slow reactions, frequent misses", color: "#22c55e" },
  { id: "normal", label: "Normal", desc: "Balanced — recommended", color: "#facc15" },
  { id: "hard", label: "Hard", desc: "Quick reflexes, tight bursts", color: "#f97316" },
  { id: "veteran", label: "Veteran", desc: "Snap aim, controlled spray", color: "#ef4444" },
  { id: "mixed", label: "Mixed", desc: "Random skill per bot — variety", color: "#a855f7" },
];

// ============================================================================
// useLobby — a lightweight socket that ONLY browses rooms (listRooms/roomList).
// It never joins a match. The engine creates its own socket when "playing"
// starts and sends createRoom/joinRoom there.
// ============================================================================
function useLobby(active: boolean) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [status, setStatus] = useState<"connecting" | "connected" | "error">("connecting");
  const socketRef = useRef<Socket | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!active) {
      // tear down when tab not active (status is unobserved in this state)
      if (socketRef.current) { socketRef.current.disconnect(); socketRef.current = null; }
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      return;
    }
    const { socketUrl, socketPath } = resolveGameServerConnection(window.location);
    const sock = ioClient(socketUrl, {
      path: socketPath,
      transports: ["polling", "websocket"],
      withCredentials: true,
      reconnection: true, reconnectionAttempts: 10, reconnectionDelay: 1200, timeout: 8000,
    });
    socketRef.current = sock;
    // status is updated only via async socket callbacks (React-recommended).
    sock.on("connect", () => {
      setStatus("connected");
      sock.emit("message", { t: "listRooms" } as C2S);
    });
    sock.on("message", (msg: S2C) => {
      if (msg.t === "roomList") setRooms(msg.rooms);
    });
    sock.on("connect_error", () => setStatus("error"));
    sock.on("reconnect_attempt", () => setStatus("connecting"));
    sock.on("disconnect", () => setStatus("connecting"));
    // poll every 4.5s for a fresh list
    pollRef.current = setInterval(() => {
      if (sock.connected) sock.emit("message", { t: "listRooms" } as C2S);
    }, 4500);
    return () => {
      sock.disconnect();
      if (pollRef.current) clearInterval(pollRef.current);
      socketRef.current = null;
      pollRef.current = null;
    };
  }, [active]);

  const refresh = useCallback(() => {
    if (socketRef.current?.connected) socketRef.current.emit("message", { t: "listRooms" } as C2S);
  }, []);

  return { rooms, status, refresh };
}

// ============================================================================
// Play screen
// ============================================================================
export function Play() {
  const { profile, playerKey, setScreen, roomConfig, setRoomConfig, setRoomConnect, setPlayConfig } = useGame();
  const [tab, setTab] = useState<"create" | "browse">(() => {
    if (typeof window === "undefined") return "create";
    const params = new URLSearchParams(window.location.search);
    return params.has("room") || params.get("browse") === "1" ? "browse" : "create";
  });
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("browse") === "1") {
      url.searchParams.delete("browse");
      window.history.replaceState(window.history.state, "", url.toString());
    }
  }, []);
  const [mapPaceFilter, setMapPaceFilter] = useState<"all" | MapPace>("all");
  const lobby = useLobby(tab === "browse");
  const [survivalProgress,setSurvivalProgress]=useState<SurvivalProgress>(ZERO_SURVIVAL_PROGRESS);
  useEffect(()=>{
    let cancelled=false;
    fetch(`/api/survival/progress?playerKey=${encodeURIComponent(playerKey)}`)
      .then(r=>r.ok?r.json():ZERO_SURVIVAL_PROGRESS)
      .then(d=>{if(!cancelled)setSurvivalProgress(d);})
      .catch(()=>{});
    return ()=>{cancelled=true;};
  },[playerKey]);
  // LAN / Tailscale players should probe the same endpoint that the game
  // engine and room browser use, rather than assuming a sandbox proxy.
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    const checkServer = async () => {
      const { probeUrls } = resolveGameServerConnection(window.location);
      const isSocketIoResponse = (ct: string, text: string) => {
        const isHtml = ct.includes("text/html") || text.startsWith("<!DOCTYPE") || text.startsWith("<html");
        return !isHtml && (ct.includes("text/plain") || text.startsWith("0{") || text.startsWith("0["));
      };

      for (const url of probeUrls) {
        try {
          const res = await fetch(url, { method: "GET" });
          if (cancelled) return;
          const ct = res.headers.get("content-type") || "";
          const text = await res.text();
          if (cancelled) return;
          if (res.ok && isSocketIoResponse(ct, text)) {
            setServerOnline(true);
            return;
          }
        } catch {
          // Try the next endpoint. Sandbox proxies may not all be available.
        }
      }
      if (!cancelled) setServerOnline(false);
    };
    checkServer();
    const interval = setInterval(checkServer, 15000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  const launchInProgress = useRef(false);
  const appliedDefaultDifficultyFor = useRef<string | null>(null);
  // Apply the profile preference once when this player's room-creation screen
  // opens. Later manual selections remain untouched while the screen is open.
  useEffect(() => {
    if (!profile || profile.playerKey !== playerKey || appliedDefaultDifficultyFor.current === playerKey) return;
    appliedDefaultDifficultyFor.current = playerKey;
    setRoomConfig({ botDifficulty: profile.defaultBotDifficulty ?? "normal" });
  }, [profile, playerKey, setRoomConfig]);

  // Read the actual persisted loadout AFTER pending Armory edits complete.
  // This protects every weapon and both offline/online match launch paths from
  // using a stale React profile while a sight/attachment removal is saving.
  const prepareMatchLoadout = async (): Promise<boolean> => {
    if (launchInProgress.current) return false;
    launchInProgress.current = true;
    try {
      await waitForAttachmentSaves();
      const res = await fetch(`/api/profile?playerKey=${encodeURIComponent(playerKey)}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not verify your saved loadout");
      const freshProfile = await res.json();
      if (!freshProfile?.loadout) throw new Error("No saved loadout found");
      useGame.getState().setProfile(freshProfile);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load saved attachments");
      return false;
    } finally {
      launchInProgress.current = false;
    }
  };

  const equipped = profile?.loadout;
  const equippedWeapon = equipped ? weaponById(equipped.weapon.id) : WEAPONS[0];

  // ---- Create Room: launch the match via the engine ----
  const handleCreate = async () => {
    const mode = roomConfig.mode;
    if ((mode === "ctf" || mode === "hardpoint") && roomConfig.scoreLimit === 0 && roomConfig.timeLimit === 0) {
      toast.error(mode === "ctf" ? "Capture the Flag requires a capture target or a time limit." : "Hardpoint requires a capture score target or a time limit.");
      return;
    }
    const { mapId: selectedMap, teamSize } = resolveRoomSelection(mode, roomConfig.mapId, roomConfig.teamSize);
    if (mode === "survival" && !survivalUnlocked(roomConfig.survivalTier,survivalProgress)) {
      toast.error("This Survival tier is locked. Clear the previous milestone first.");
      return;
    }
    // Last-line defense against a stale/invalid selection. The same normalized
    // pair is used for the server payload and for the local player/bot count.
    if (selectedMap !== roomConfig.mapId || teamSize !== roomConfig.teamSize)
      setRoomConfig({ mapId: selectedMap, teamSize });
    const cfg = MATCH_MODES[mode];
    const cap = roomCapacity(mode, teamSize, roomConfig.survivalPlayers);
    const config: CreateRoomConfig = {
      mode,
      mapId: selectedMap,
      timeOfDay: roomConfig.timeOfDay,
      teamSize,
      fillWithBots: mode === "survival" ? false : roomConfig.fillWithBots,
      password: roomConfig.password.trim() ? roomConfig.password.trim() : null,
      roomName: roomConfig.roomName.trim() || undefined,
      botDifficulty: roomConfig.botDifficulty,
      gungamePreset: roomConfig.mode === "gungame" ? roomConfig.gungamePreset : undefined,
      gungameMultiplier: roomConfig.mode === "gungame" ? roomConfig.gungameMultiplier : undefined,
      survivalPlayers: roomConfig.survivalPlayers,
      survivalTier: mode === "survival" ? roomConfig.survivalTier : undefined,
      // Round 19i: Pass custom limits for FFA/TDM.
      scoreLimit: (mode === "ffa" || mode === "tdm" || mode === "killconfirmed" || mode === "ctf" || mode === "hardpoint" || mode === "bounty") ? roomConfig.scoreLimit : undefined,
      timeLimit: (mode === "ffa" || mode === "tdm" || mode === "killconfirmed" || mode === "ctf" || mode === "hardpoint" || mode === "bounty") ? roomConfig.timeLimit : undefined,
      tagLifetimeMs: mode === "killconfirmed" ? roomConfig.tagLifetimeMs : undefined,
      ctfFlagResetMs: mode === "ctf" ? roomConfig.ctfFlagResetMs : undefined,
      denialScoreEnabled: mode === "killconfirmed" ? roomConfig.denialScoreEnabled : undefined, 
      bountyRules: mode === "bounty" ? roomConfig.bountyRules ?? "standard" : undefined,
      searchDestroyRoundTimeSeconds: mode === "searchdestroy" ? roomConfig.searchDestroyRoundTimeSeconds : undefined,
      searchDestroyRoundsToWin: mode === "searchdestroy" ? roomConfig.searchDestroyRoundsToWin : undefined,
    };
    if (!(await prepareMatchLoadout())) return;
    setRoomConnect({ kind: "create", config, roomName: config.roomName || `${profile?.name ?? "Host"}'s Room` });
    setPlayConfig({
      operationId:undefined,
      mode,
      mapId: selectedMap,
      timeOfDay: roomConfig.timeOfDay,
      online: true,
      botCount: config.fillWithBots ? Math.max(0, cap - 1) : 0,
      scoreLimit: cfg.defaultScoreLimit,
      timeLimit: cfg.defaultTimeLimit,
      botDifficulty: roomConfig.botDifficulty,
      survivalTier: mode === "survival" ? roomConfig.survivalTier : undefined,
    });
    setScreen("playing");
    toast.success(`Creating room "${config.roomName || `${profile?.name ?? "Host"}'s Room`}"…`);
  };

  // ---- Join Room from the browser ----
  // For team-based rooms, the caller passes the chosen team (red/blue/auto). For FFA /
  // survival, team is undefined (the server assigns automatically).
  const handleJoin = async (room: RoomSummary, password: string | null, team?: "red" | "blue" | "auto") => {
    const cfg = MATCH_MODES[room.mode];
    if (!(await prepareMatchLoadout())) return;
    setRoomConnect({ kind: "join", roomId: room.id, password, roomName: room.name, team });
    setPlayConfig({
      mode: room.mode,
      mapId: room.mapId,
      timeOfDay: room.timeOfDay,
      online: true,
      botCount: 0,
      scoreLimit: cfg.defaultScoreLimit,
      timeLimit: cfg.defaultTimeLimit,
      botDifficulty: "normal",  // joiners inherit the room's difficulty (server-authoritative)
      survivalTier: room.survivalTier ?? "default",
      operationId: room.operationId,
    });
    setScreen("playing");
    toast.success(`Joining "${room.name}"…`);
  };

  const cap = roomCapacity(roomConfig.mode, roomConfig.teamSize, roomConfig.survivalPlayers);

  return (
    <div className="min-h-screen flex flex-col">
      {/* <button onClick={()=>setScreen("operations")} className="mx-auto mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-5 py-3 text-amber-200">Operations campaign · Solo / 2-player co-op →</button> */}
      {/* header */}
      <header className="border-b border-white/10 bg-black/40 backdrop-blur sticky top-14 z-30">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setScreen("menu")} className="text-white/70 hover:text-white hover:bg-white/5">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back
          </Button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center shadow-lg shadow-amber-900/40">
              <Swords className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-black tracking-[0.18em] text-white text-sm leading-none">DEPLOY</div>
              <div className="text-[10px] tracking-[0.25em] text-amber-400/80 leading-none mt-0.5">ROOM LOBBY</div>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-xs text-white/40">
            {serverOnline === null ? (
              <>
                <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                <span className="hidden sm:inline">Checking server…</span>
              </>
            ) : serverOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Server online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden sm:inline text-rose-400">Server unreachable — offline play only</span>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 py-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as "create" | "browse")}>
          <TabsList className="bg-black/40 border border-white/10 p-1 h-auto">
            <TabsTrigger value="create" className="data-[state=active]:bg-amber-500/20 data-[state=active]:text-amber-200 px-5 py-2 text-sm">
              <Plus className="w-4 h-4 mr-2" /> Create a Room
            </TabsTrigger>
            <TabsTrigger value="browse" className="data-[state=active]:bg-cyan-500/20 data-[state=active]:text-cyan-200 px-5 py-2 text-sm">
              <ListVideo className="w-4 h-4 mr-2" /> Room Browser
              {lobby.rooms.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-500/30 text-cyan-200 text-[10px] font-bold">
                  {lobby.rooms.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ============== CREATE A ROOM ============== */}
          <TabsContent value="create" className="mt-5">
            {/* The Game Mode panel defines the row height; other mode settings scroll within it on desktop. */}
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                {/* Game mode */}
                <Section className="h-full" icon={<Swords className="w-4 h-4 text-amber-400" />} title="Game Mode" hint="Choose the match type">
                  <p className="text-xs text-white/50 mb-3">Choose a mode, then create a room with your preferred settings or browse active rooms.</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(["ffa", "tdm", "killconfirmed", "ctf", "survival", "gungame", "searchdestroy", "hardpoint", "bounty"] as GameMode[]).map((m) => (
                      <ModePickCard key={m} mode={m} selected={roomConfig.mode === m} onSelect={(mode) => setRoomConfig({ mode, fillWithBots: roomConfig.fillWithBots, mapId: mapAllowedForMode(mode,roomConfig.mapId)?roomConfig.mapId:mode==="ctf"?"forest_warfare":mode==="hardpoint"||mode==="searchdestroy"?"whiteout_depot":"compound", scoreLimit: MATCH_MODES[mode].defaultScoreLimit, timeLimit: MATCH_MODES[mode].defaultTimeLimit * 60, searchDestroyRoundTimeSeconds: 120, searchDestroyRoundsToWin: 6, bountyRules: "standard" })} />
                    ))}
                  </div>

                </Section>
                {(roomConfig.mode === "ffa" || roomConfig.mode === "tdm" || roomConfig.mode === "killconfirmed" || roomConfig.mode === "ctf" || roomConfig.mode === "hardpoint" || roomConfig.mode === "bounty" || roomConfig.mode === "searchdestroy") && (
                  <div className="relative min-h-0">
                    <Section className="h-full" icon={<Target className="w-4 h-4 text-rose-400" />} title="Match Limits" hint={roomConfig.mode === "searchdestroy" ? "Configure match time and round wins" : roomConfig.mode === "killconfirmed" ? "Choose tag and time limits" : "Set the score target and/or time limit (at least one required)"}>
                    <div className={roomConfig.mode === "ctf" ? "grid grid-cols-1 sm:grid-cols-2 gap-3 items-start" : "grid grid-cols-1 gap-3 items-start"}>
                      {roomConfig.mode !== "searchdestroy" && <>
                      <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                        <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Trophy className="w-3 h-3" /> {roomConfig.mode === "ctf" ? "Flag Captures to Win" : roomConfig.mode === "hardpoint" ? "Capture Score Target" : roomConfig.mode === "killconfirmed" ? "Confirmed Tags Target" : roomConfig.mode === "bounty" ? "Bounty Points Target" : "Kill Target"}</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {(roomConfig.mode === "ctf" ? [0, 1, 2, 3, 5, 7] : roomConfig.mode === "hardpoint" ? [0, 100, 150, 200, 250, 300] : roomConfig.mode === "killconfirmed" ? [0, 15, 30, 40, 50, 75, 100] : roomConfig.mode === "bounty" ? [0, 50, 75, 100, 150, 200] : [0, 15, 25, 30, 40, 50, 60, 75, 100]).map((s) => (
                            <button key={s} onClick={() => setRoomConfig({ scoreLimit: s, ...(roomConfig.mode === "ctf" && s === 0 && roomConfig.timeLimit === 0 ? { timeLimit: 600 } : {}) })}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${roomConfig.scoreLimit === s ? "bg-rose-500/20 text-rose-300 border border-rose-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                              {s === 0 ? "No limit" : s}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                        <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Time Limit</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {(roomConfig.mode === "killconfirmed" ? [0, 300, 600, 900, 1200] : [0, 180, 300, 360, 480, 600, 900]).map((t) => (
                            <button key={t} onClick={() => setRoomConfig({ timeLimit: t, ...(roomConfig.mode === "ctf" && t === 0 && roomConfig.scoreLimit === 0 ? { scoreLimit: 3 } : {}) })}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${roomConfig.timeLimit === t ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                              {t === 0 ? "No limit" : `${t / 60}m`}
                            </button>
                          ))}
                        </div>
                      </div>
                      </>}
                      {roomConfig.mode === "searchdestroy" && (
                        <> 
                          <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                            <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Plant Timer</Label>
                            <div className="flex flex-wrap gap-1.5">{[60,90,120,150,180,240,300].map(seconds=><button key={seconds} type="button" aria-pressed={roomConfig.searchDestroyRoundTimeSeconds===seconds} onClick={()=>setRoomConfig({searchDestroyRoundTimeSeconds:seconds})} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${roomConfig.searchDestroyRoundTimeSeconds===seconds?"bg-cyan-500/20 text-cyan-300 border border-cyan-500/40":"bg-zinc-900/50 text-white/50 border border-white/10"}`}>{formatPlantTimer(seconds)}</button>)}</div>
                            <p className="text-white/35 text-[11px] mt-1.5">Attackers must plant before this timer expires.</p>
                          </div>
                          <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                            <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Trophy className="w-3 h-3" /> Round Wins</Label>
                            <div className="flex flex-wrap gap-1.5">{[3,4,5,6,7,8].map(wins=><button key={wins} type="button" aria-pressed={roomConfig.searchDestroyRoundsToWin===wins} onClick={()=>setRoomConfig({searchDestroyRoundsToWin:wins})} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${roomConfig.searchDestroyRoundsToWin===wins?"bg-rose-500/20 text-rose-300 border border-rose-500/40":"bg-zinc-900/50 text-white/50 border border-white/10"}`}>{wins}</button>)}</div>
                            <p className="text-white/35 text-[11px] mt-1.5">Teams switch sides halfway; the match ends at the selected wins.</p>
                          </div>
                        </>
                      )}
                      {roomConfig.mode === "ctf" && (
                        <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                          <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Dropped Flag Reset</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {([{ms:0,label:"Instant"},{ms:10000,label:"10s"},{ms:30000,label:"30s"},{ms:60000,label:"1m"},{ms:120000,label:"2m"},{ms:-1,label:"No limit"}] as const).map(({ms,label}) => (
                              <button key={ms} type="button" onClick={() => setRoomConfig({ctfFlagResetMs:ms})}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${roomConfig.ctfFlagResetMs === ms ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                                {label}
                              </button>
                            ))}
                          </div>
                          <p className="text-white/35 text-[11px] leading-snug mt-2">Only changes dropped-flag recovery; a match still requires a capture target or time limit.</p>
                        </div>
                      )}
                      {roomConfig.mode === "killconfirmed" && (
                        <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                          <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Tag Lifetime</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {KC_TAG_LIFETIME_OPTIONS_MS.map((ms) => (
                              <button key={ms} type="button" onClick={() => setRoomConfig({ tagLifetimeMs: ms })}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${roomConfig.tagLifetimeMs === ms ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                                {ms === KC_TAG_LIFETIME_INFINITE_MS ? "Infinite" : `${ms / 1000}s`}
                              </button>
                            ))}
                          </div>
                          <p className="text-white/35 text-[11px] leading-snug mt-2">{roomConfig.tagLifetimeMs === KC_TAG_LIFETIME_INFINITE_MS ? "Unclaimed dogtags stay until collected." : "Unclaimed dogtags expire after this time."}</p>
                        </div>
                      )}
                      {roomConfig.mode === "killconfirmed" && (
                        <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                          <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Shield className="w-3 h-3" /> Denial Scoring</Label>
                          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Denial Scoring">
                            {([{ enabled: false, label: "Off" }, { enabled: true, label: "+1 Point" }] as const).map((option) => (
                              <button key={option.label} type="button" aria-pressed={roomConfig.denialScoreEnabled === option.enabled}
                                onClick={() => setRoomConfig({ denialScoreEnabled: option.enabled })}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${roomConfig.denialScoreEnabled === option.enabled ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                                {option.label}
                              </button>
                            ))}
                          </div>
                          <p className="text-white/35 text-[11px] leading-snug mt-2">Off: deny only. +1: recovering allied tags also scores.</p>
                        </div>
                      )}
                      {roomConfig.mode === "bounty" && (
                        <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3">
                          <Label className="text-white/60 text-xs mb-1.5 flex items-center gap-1.5"><Crosshair className="w-3 h-3" /> Scoring</Label>
                          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Most Wanted scoring">
                            {(Object.entries(BOUNTY_SCORING_LABELS) as [BountyScoring, { label: string; hint: string }][]).map(([key, option]) => (
                              <button key={key} type="button" aria-pressed={(roomConfig.bountyRules ?? "standard") === key}
                                onClick={() => setRoomConfig({ bountyRules: key })}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${(roomConfig.bountyRules ?? "standard") === key ? "bg-rose-500/20 text-rose-300 border border-rose-500/40" : "bg-zinc-900/50 text-white/50 border border-white/10 hover:border-white/20"}`}>
                                {option.label}
                              </button>
                            ))}
                          </div>
                          <p className="text-white/35 text-[11px] leading-snug mt-2">{BOUNTY_SCORING_LABELS[roomConfig.bountyRules ?? "standard"].hint}</p>
                        </div>
                      )}
                      {(roomConfig.scoreLimit === 0 && roomConfig.timeLimit === 0) && (
                        <div className={`${roomConfig.mode === "ctf" ? "sm:col-span-2 " : ""}text-rose-400 text-xs font-semibold flex items-center gap-1.5`}>
                          <AlertTriangle className="w-3 h-3" /> At least one limit must be set for the match to end.
                        </div>
                      )}
                    </div>
                    </Section>
                  </div>
                )}
                {roomConfig.mode === "survival" && (
                  <div className="relative min-h-0">
                    <Section className="lg:absolute lg:inset-0 lg:overflow-y-auto" icon={<Skull className="w-4 h-4 text-amber-400" />} title="Survival Difficulty" > 
                    {/* hint="Unlock tougher endless modes by clearing the preceding milestone"> */}
                    <div className="grid sm:grid-cols-2 gap-3">
                      {SURVIVAL_TIERS.map(tier=>{
                        const info=SURVIVAL_TIER_INFO[tier];
                        const unlocked=survivalUnlocked(tier,survivalProgress);
                        const selected=roomConfig.survivalTier===tier;
                        const progress=tier==="hard" ? "Unlock: win Standard (wave 30)" : tier==="elite" ? "Unlock: clear Hard wave 20" : tier==="nightmare" ? "Unlock: clear Elite wave 20" : "Available from the start";
                        return (
                          <button key={tier} type="button" disabled={!unlocked} onClick={()=>setRoomConfig({survivalTier:tier})}
                            className={`text-left p-3 rounded-xl border transition-colors ${selected ? "border-amber-400/70 bg-amber-500/10" : unlocked ? "border-white/10 bg-black/30 hover:border-white/30" : "border-white/5 bg-black/20 opacity-50 cursor-not-allowed"}`}>
                            <div className="flex items-center justify-between font-bold text-sm" style={{color:info.color}}>{info.label}{!unlocked && <Lock className="w-3.5 h-3.5" />}</div>
                            <p className="text-white/60 text-xs mt-1 leading-relaxed">{info.description}</p>
                            <div className="text-[10px] text-white/40 mt-2">{unlocked?"Unlocked":progress}</div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 text-xs text-white/50">
                      Standard wins: {survivalProgress.defaultWins} · Hard best: {survivalProgress.hardBest} · Elite best: {survivalProgress.eliteBest} · Nightmare best: {survivalProgress.nightmareBest}
                    </div>
                    </Section>
                  </div>
                )}
                {roomConfig.mode === "gungame" && (
                  <div className="relative min-h-0">
                    <Section
                      className="h-full lg:absolute lg:inset-0 lg:overflow-y-auto"
                      icon={<Target className="w-4 h-4 text-purple-400" />}
                      title="Match Limits"
                      hint="Configure the weapon pool and match length"
                    >
                      <div className="space-y-4">
                        <div>
                          <div className="text-white font-semibold text-sm mb-1">Weapon Pool</div>
                          <div className="rounded-xl border border-white/5 bg-black/20 p-3">
                            <div className="flex flex-wrap gap-2">
                              {([
                                {id:"all",label:"All Weapons"},
                                {id:"cqc",label:"Close Quarters"},
                                {id:"long_range",label:"Long Range"},
                                {id:"assault",label:"AR Only"},
                                {id:"smg",label:"SMG Only"},
                                {id:"shotgun",label:"Shotgun Only"},
                                {id:"dmr",label:"DMR Only"},
                                {id:"sniper",label:"Sniper Only"},
                                {id:"lmg",label:"LMG Only"},
                              ] as const).map(o => (
                                <button type="button" key={o.id} onClick={() => setRoomConfig({gungamePreset:o.id})}
                                  aria-pressed={roomConfig.gungamePreset === o.id}
                                  className={`px-3 py-2 rounded-lg border text-xs font-semibold ${roomConfig.gungamePreset === o.id ? "bg-purple-500/20 border-purple-400/60 text-purple-200" : "bg-black/20 border-white/10 text-white/50 hover:text-white"}`}>
                                  {o.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div>
                          <div className="text-white font-semibold text-sm mb-2">Weapon List Multiplier</div>
                          <div className="rounded-xl border border-white/5 bg-black/20 p-3">
                            <div className="flex flex-wrap gap-2">
                              {([1,2,3,4,5] as const).map(n => (
                                <button type="button" key={n} onClick={() => setRoomConfig({gungameMultiplier:n})}
                                  className={`min-w-11 px-3 py-2 rounded-lg border text-xs font-bold ${roomConfig.gungameMultiplier === n ? "bg-purple-500/20 border-purple-400/60 text-purple-200" : "bg-black/20 border-white/10 text-white/50 hover:text-white"}`}>
                                  {n}×
                                </button>
                              ))}
                            </div>
                            <p className="text-white/40 text-xs mt-2">{30 * roomConfig.gungameMultiplier} weapon tiers total; default is 1× (30 tiers).</p>
                          </div>
                        </div>
                      </div>
                    </Section>
                  </div>
                )}
              </div>
              {/* Map selection spans alongside team size and bot fill. */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {/* Map choice */}
                <Section icon={<MapIcon className="w-4 h-4 text-cyan-400" />} title="Map Choice">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter maps by size and combat pace">
                      {([
                        ["all", "All sizes"], ["compact", "Compact"],
                        ["balanced", "Balanced"], ["tactical", "Tactical"],
                      ] as const).map(([value, label]) => (
                        <button
                          key={value} type="button"
                          aria-pressed={mapPaceFilter === value}
                          onClick={() => setMapPaceFilter(value)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            mapPaceFilter === value
                              ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
                              : "border-white/10 bg-black/30 text-white/55 hover:border-white/30"
                          }`}
                        >{label}</button>
                      ))}
                    </div>
                    <div className="inline-flex items-center rounded-lg border border-white/10 bg-black/40 p-0.5" role="group" aria-label="Time of day">
                      <button
                        type="button"
                        aria-pressed={roomConfig.timeOfDay === "day"}
                        onClick={() => setRoomConfig({ timeOfDay: "day" })}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          roomConfig.timeOfDay === "day"
                            ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                            : "text-white/50 hover:text-white/80 border border-transparent"
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" /> Day
                      </button>
                      <button
                        type="button"
                        aria-pressed={roomConfig.timeOfDay === "night"}
                        onClick={() => setRoomConfig({ timeOfDay: "night" })}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          roomConfig.timeOfDay === "night"
                            ? "bg-cyan-400/20 text-cyan-200 border border-cyan-400/40"
                            : "text-white/50 hover:text-white/80 border border-transparent"
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5" /> Night
                      </button>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {MAP_LIST.filter((m) => mapAllowedForMode(roomConfig.mode, m.id) && (roomConfig.mode === "ctf" || mapPaceFilter === "all" || (MAP_BLUEPRINTS.maps[m.id]?.pace ?? MAP_FOOTPRINT[m.id]?.pace ?? "balanced") === mapPaceFilter)).map((m) => {
                      const selected = roomConfig.mapId === m.id;
                      const Icon = getMapIcon(m.id);
                      return (
                        <button
                          key={m.id}
                          onClick={() => setRoomConfig({ mapId: m.id as MapId })}
                          className={`relative flex h-full w-full flex-col text-left p-3 rounded-xl border transition-all overflow-hidden group ${
                            selected
                              ? "border-cyan-400/60 bg-cyan-500/10 shadow-lg shadow-cyan-500/10"
                              : "border-white/10 bg-zinc-900/50 hover:border-white/25 hover:bg-zinc-900/80"
                          }`}
                        >
                          <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl opacity-30 pointer-events-none" style={{ background: m.accentColor }} />
                          <div className="relative flex flex-1 items-start gap-2 w-full">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${m.accentColor}20`, color: m.accentColor }}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col flex-1 min-w-0">
                              <div className="flex items-start gap-1.5 mb-0.5">
                                <span className="text-white font-bold text-sm leading-snug min-w-0 break-words">{displayMapLabel(m.name)}</span>
                                {selected && (
                                  <span className="ml-auto text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold shrink-0">
                                    Selected
                                  </span>
                                )}
                              </div>
                              <div className="mt-auto pt-2 flex flex-wrap items-center gap-2 text-[10px] text-white/40">
                                {/* Size/pace lives in the filter above; the card
                                    only carries the biome and the capacity. */}
                                {m.biome && <span className="rounded px-1.5 py-0.5 font-semibold capitalize" style={{color:m.accentColor,background:`${m.accentColor}20`}}>{displayLabel(m.biome)}</span>}
                                {/* Capacity follows the map: the largest legal
                                    team size here is what this arena can hold.
                                    This chip is the only player-count label the
                                    grid carries — no suggested-size duplicates. */}
                                {roomConfig.mode !== "survival" && <span className="rounded px-1.5 py-0.5 font-semibold text-amber-200 bg-amber-400/15">{isFreeForAllMode(roomConfig.mode) ? `Up to ${teamSizesForMap(m.id,roomConfig.mode).at(-1)!*2} players` : `Up to ${teamSizesForMap(m.id,roomConfig.mode).at(-1)}v${teamSizesForMap(m.id,roomConfig.mode).at(-1)}`}</span>}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Section>
                <div className="min-w-0 space-y-5">
                {/* Team size */}
                <Section
                  icon={<Users className="w-4 h-4 text-rose-400" />}
                  title={isFreeForAllMode(roomConfig.mode) ? "Player Slots" : roomConfig.mode === "survival" ? "Squad Size" : "Team Size"}
                  hint={
                    isFreeForAllMode(roomConfig.mode)
                      ? "Total combatants in the match (no teams)"
                      : roomConfig.mode === "survival"
                      ? "" //Play solo or as a duo; duo waves spawn 1.75× as many enemies
                      : "Players per team · Alpha vs Bravo"
                  }
                >
                  {roomConfig.mode === "survival" ? (
                    <div className="grid grid-cols-2 gap-3">
                      {([1, 2] as const).map(n => <button key={n} type="button"
                        onClick={() => setRoomConfig({ survivalPlayers: n })}
                        className={`p-4 rounded-xl border text-center transition-colors ${roomConfig.survivalPlayers === n ? "border-amber-400 bg-amber-500/10 text-amber-200" : "border-white/10 bg-zinc-900/50 text-white/60 hover:border-white/25"}`}>
                        <div className="text-lg font-bold">{n === 1 ? "Solo" : "2-Player Co-op"}</div>
                        <div className="text-xs opacity-70">{n === 1 ? "1× wave enemies" : "1.75× wave enemies"}</div>
                      </button>)}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {teamSizesForMap(roomConfig.mapId,roomConfig.mode).map((ts) => {
                        const selected = roomConfig.teamSize === ts;
                        const total = ts * 2;
                        const label = isFreeForAllMode(roomConfig.mode) ? `${total} players` : `${ts}v${ts}`;
                        return (
                          <button
                            key={ts}
                            onClick={() => setRoomConfig({ teamSize: ts })}
                            className={`relative p-4 rounded-xl border text-center transition-all overflow-hidden ${
                              selected
                                ? "border-rose-400/60 bg-rose-500/10 shadow-lg shadow-rose-500/10"
                                : "border-white/10 bg-zinc-900/50 hover:border-white/25 hover:bg-zinc-900/80"
                            }`}
                          >
                            <div className={`text-2xl font-black ${selected ? "text-rose-200" : "text-white"}`}>{label}</div>
                            <div className="text-[10px] uppercase tracking-wider text-white/40 mt-1">
                              {ts === recommendedTeamSize(roomConfig.mapId,roomConfig.mode) ? "Recommended" : isFreeForAllMode(roomConfig.mode) ? "Free-for-all" : `${total} total slots`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Section>
                {/* Bot difficulty (FFA / TDM / Gun Game only — survival scales per wave) */}
                {roomConfig.mode !== "survival" && (
                  <Section icon={<Gauge className="w-4 h-4 text-rose-400" />} title="Bot Fill & Difficulty" hint="Play without bots or choose their skill. Only active bot matches use difficulty-based rewards.">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {BOT_DIFFICULTY_OPTIONS.map((d) => {
                        const selected = d.id === "none" ? !roomConfig.fillWithBots : roomConfig.fillWithBots && roomConfig.botDifficulty === d.id;
                        return (
                          <button
                            key={d.id}
                            onClick={() => setRoomConfig(d.id === "none" ? { fillWithBots: false } : { fillWithBots: true, botDifficulty: d.id })}
                            className={`text-left p-3 rounded-xl border transition-all ${
                              selected ? "border-white/40 bg-white/10" : "border-white/10 bg-black/30 hover:border-white/25"
                            }`}
                            style={selected ? { boxShadow: `0 0 14px ${d.color}40` } : {}}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              <span className="w-2 h-2 rounded-full" style={{ background: d.color, boxShadow: `0 0 6px ${d.color}` }} />
                              <span className="text-white font-semibold text-sm">{d.label}</span>
                              {selected && <Check className="w-3 h-3 text-emerald-400 ml-auto" />}
                            </div>
                            <div className="text-white/40 text-xs leading-snug">{d.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </Section>
                )}
                </div>
              </div>
              {/* Identity, live summary, loadout and deployment share one full-width panel. */}
              <section className="relative rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-900 via-zinc-900/80 to-black p-5 sm:p-6 overflow-hidden">
                <div className="absolute -top-24 -right-16 w-56 h-56 rounded-full blur-3xl opacity-20 pointer-events-none" style={{ background: MATCH_MODES[roomConfig.mode].accentColor }} />
                <div className="relative flex items-center gap-2 mb-5">
                  <DoorOpen className="w-5 h-5 text-amber-400" />
                  <h3 className="text-white font-bold text-sm uppercase tracking-wider">Room Setup</h3>
                </div>
                <div className="relative grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(260px,0.95fr)] gap-6">
                  <div className="min-w-0">
                    <h4 className="text-white/60 font-semibold text-xs uppercase tracking-widest flex items-center gap-1.5 mb-3"><KeyRound className="w-3.5 h-3.5 text-amber-400" /> Room Identity</h4>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <Label htmlFor="room-name" className="text-white/60 text-xs uppercase tracking-wider mb-1.5 block">Room Name</Label>
                      <Input
                        id="room-name"
                        value={roomConfig.roomName}
                        onChange={(e) => setRoomConfig({ roomName: e.target.value.slice(0, 32) })}
                        placeholder={`${profile?.name ?? "Host"}'s Room`}
                        className="bg-black/40 border-white/10 text-white placeholder:text-white/30 focus-visible:border-amber-500/50"
                      />
                    </div>
                    <div>
                      <Label htmlFor="room-pass" className="text-white/60 text-xs uppercase tracking-wider mb-1.5 block flex items-center gap-1.5">
                        <Lock className="w-3 h-3" /> Password <span className="text-white/30 normal-case tracking-normal">(optional)</span>
                      </Label>
                      <Input
                        id="room-pass"
                        type="text"
                        value={roomConfig.password}
                        onChange={(e) => setRoomConfig({ password: e.target.value.slice(0, 32) })}
                        placeholder="Leave empty for open room"
                        className="bg-black/40 border-white/10 text-white placeholder:text-white/30 focus-visible:border-amber-500/50"
                      />
                    </div>
                  </div>
                  </div>
                  <div className="min-w-0 lg:border-l lg:border-white/10 lg:pl-6">
                    <h4 className="text-white/60 font-semibold text-xs uppercase tracking-widest mb-3">Match at a Glance</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
<SummaryRow label="Host" value={profile?.name ?? "Recruit"} />
                    <SummaryRow label="Mode" value={contentLabel("mode", roomConfig.mode)} accent={MATCH_MODES[roomConfig.mode].accentColor} />
                    {roomConfig.mode === "killconfirmed" && <SummaryRow label="Tag Lifetime" value={roomConfig.tagLifetimeMs === KC_TAG_LIFETIME_INFINITE_MS ? "Infinite" : `${roomConfig.tagLifetimeMs / 1000}s`} />}
                    {roomConfig.mode === "killconfirmed" && <SummaryRow label="Denial Scoring" value={roomConfig.denialScoreEnabled ? "+1 Point" : "Off"} />}
                    <SummaryRow
                      label={isFreeForAllMode(roomConfig.mode) ? "Slots" : roomConfig.mode === "survival" ? "Squad" : "Teams"}
                      value={roomConfig.mode === "survival" ? `${roomConfig.survivalPlayers} player${roomConfig.survivalPlayers === 2 ? "s" : ""}` : isFreeForAllMode(roomConfig.mode) ? `${cap} players` : `${roomConfig.teamSize}v${roomConfig.teamSize}`}
                    />
                    {roomConfig.mode === "survival" && <SummaryRow label="Survival Tier" value={SURVIVAL_TIER_INFO[roomConfig.survivalTier].label} accent={SURVIVAL_TIER_INFO[roomConfig.survivalTier].color} />}
                    <SummaryRow label="Map" value={contentLabel("map", roomConfig.mapId)} accent={MAP_LIST.find((m) => m.id === roomConfig.mapId)?.accentColor} />
                    <SummaryRow label="Lighting" value={roomConfig.timeOfDay === "night" ? "Night" : "Day"} accent={roomConfig.timeOfDay === "night" ? "#38bdf8" : "#f59e0b"} />
                    <SummaryRow
                      label="Bots"
                      value={
                        roomConfig.mode === "survival" ? "Per wave"
                        : roomConfig.fillWithBots ? `Fill (${Math.max(0, cap - 1)} ready)`
                        : "Off"
                      }
                      accent={roomConfig.fillWithBots && roomConfig.mode !== "survival" ? "#22c55e" : undefined}
                    />
                    {roomConfig.mode !== "survival" && roomConfig.fillWithBots && (
                      <SummaryRow
                        label="Difficulty"
                        value={BOT_DIFFICULTY_OPTIONS.find((d) => d.id === roomConfig.botDifficulty)?.label ?? "Normal"}
                        accent={BOT_DIFFICULTY_OPTIONS.find((d) => d.id === roomConfig.botDifficulty)?.color}
                      />
                    )}
                    {roomConfig.mode === "gungame" && (
                      <>
                        <SummaryRow label="Weapon Pool" value={({all:"All Weapons",cqc:"Close Quarters",long_range:"Long Range",assault:"AR Only",smg:"SMG Only",shotgun:"Shotgun Only",dmr:"DMR Only",sniper:"Sniper Only",lmg:"LMG Only"} as const)[roomConfig.gungamePreset]} accent="#a855f7" />
                        <SummaryRow label="Gun Game" value={`${30 * roomConfig.gungameMultiplier} tiers · ${roomConfig.gungameMultiplier} ${roomConfig.gungameMultiplier === 1 ? "cycle" : "cycles"}`} accent="#a855f7" />
                      </>
                    )}
                    <SummaryRow label="Password" value={roomConfig.password.trim() ? "Protected" : "Open"} accent={roomConfig.password.trim() ? "#f59e0b" : undefined} />
                    </div>
                  </div>
                  <div className="min-w-0 flex flex-col lg:col-span-2 xl:col-span-1 xl:border-l xl:border-white/10 xl:pl-6">
                    <h4 className="text-white/60 font-semibold text-xs uppercase tracking-widest mb-3">Ready to Deploy</h4>
{/* equipped loadout mini */}
                    <div className="mt-4 pt-4 border-t border-white/10">
                      <div className="text-white/40 text-[10px] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <Crosshair className="w-3 h-3" /> Equipped Weapon
                      </div>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-black/40 border border-white/5">
                        <div className="w-8 h-8 rounded flex items-center justify-center" style={{ background: `${RARITY_COLORS[equipped?.weaponSkin.rarity ?? "common"]}20` }}>
                          <Crosshair className="w-4 h-4 text-white/70" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-white text-sm font-semibold truncate">{equippedWeapon.name}</div>
                          <div className="text-white/40 text-[10px] uppercase">{weaponCategoryLabel(equippedWeapon.category)}</div>
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => setScreen("armory")} className="text-white/50 hover:text-white h-7 px-2 text-xs">
                          Edit
                        </Button>
                      </div>
                    </div>
                    <div className="mt-auto">
<Button
                      onClick={handleCreate}
                      disabled={serverOnline === false || (roomConfig.mode === "survival" && !survivalUnlocked(roomConfig.survivalTier,survivalProgress))}
                      className="w-full mt-5 h-11 bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white font-bold tracking-wide disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {serverOnline === false ? (
                        <><WifiOff className="w-4 h-4 mr-1.5" /> Server Unreachable</>
                      ) : serverOnline === null ? (
                        <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Checking…</>
                      ) : (
                        <><Plus className="w-4 h-4 mr-1.5" /> Create Room</>
                      )}
                    </Button>
                    <div className="text-center text-[10px] text-white/40 mt-2">
                      {serverOnline === false
                        ? "Game server is offline — play offline vs bots instead"
                        : "Opens a lobby — deploy when your squad is ready"}
                    </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </TabsContent>

          {/* ============== ROOM BROWSER ============== */}
          <TabsContent value="browse" className="mt-5">
            <RoomBrowser lobby={lobby} onJoin={handleJoin} />
          </TabsContent>
        </Tabs>
      </main>

    </div>
  );
}

// ============================================================================
// Room Browser
// ============================================================================
function RoomBrowser({
  lobby, onJoin,
}: {
  lobby: { rooms: RoomSummary[]; status: string; refresh: () => void };
  onJoin: (room: RoomSummary, password: string | null, team?: "red" | "blue" | "auto") => void;
}) {
  // Pending join flow. For TDM rooms we show a team-selection dialog (and a
  // password field if the room is protected). For FFA/survival we either join
  // immediately (open room) or show just the password dialog (protected room).
  const [pending, setPending] = useState<{ room: RoomSummary; needsTeam: boolean } | null>(null);
  const [pwInput, setPwInput] = useState("");
  const [teamChoice, setTeamChoice] = useState<"red" | "blue" | "auto">("auto");

  const { rooms, status, refresh } = lobby;
  const [inviteId, setInviteId] = useState(() => typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("room") : null);
  const invitedRoom = rooms.find(r => r.id === inviteId);
  const dismissInvite = () => {
    const url = new URL(window.location.href); url.searchParams.delete("room");
    window.history.replaceState(null, "", url); setInviteId(null);
  };

  const submitJoin = (room: RoomSummary) => {
    const needsTeam = room.mode === "tdm" || room.mode === "killconfirmed" || room.mode === "ctf";
    if (room.hasPassword || needsTeam) {
      setPending({ room, needsTeam });
      setPwInput("");
      setTeamChoice("auto");
    } else {
      onJoin(room, null);
    }
  };

  const confirmJoin = () => {
    if (!pending) return;
    const pw = pending.room.hasPassword ? (pwInput || null) : null;
    onJoin(pending.room, pw, pending.needsTeam ? teamChoice : undefined);
    setPending(null);
    setPwInput("");
    setTeamChoice("auto");
  };

  return (
    <div>
      {inviteId && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 mb-4 space-y-2" role="status">
        <p className="text-sm text-amber-100">{invitedRoom ? `Room invitation: ${invitedRoom.name}` : status === "connecting" ? "Finding your invited room…" : "This invitation is unavailable: the room may be full, closed, or between rounds. Refresh to try again."}</p>
        {invitedRoom && <Button onClick={() => { submitJoin(invitedRoom); dismissInvite(); }}>Join invited room</Button>}
        <Button variant="ghost" onClick={dismissInvite}>Dismiss</Button>
      </div>}
      {/* status bar */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
            status === "connected" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            : status === "connecting" ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
            : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              status === "connected" ? "bg-emerald-400 animate-pulse"
              : status === "connecting" ? "bg-amber-400 animate-pulse"
              : "bg-rose-400"
            }`} />
            {status === "connected" ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}
          </span>
          <span className="text-white/40">{rooms.length} active room{rooms.length === 1 ? "" : "s"}</span>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} className="ml-auto border-white/10 text-white/70 hover:text-white hover:bg-white/5 h-8">
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
        </Button>
      </div>

      {/* room list */}
      {rooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-zinc-900/30 p-12 text-center">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-white/5 flex items-center justify-center">
            <Radio className="w-6 h-6 text-white/40" />
          </div>
          <div className="text-white font-semibold mb-1">No active rooms right now</div>
          <div className="text-white/50 text-sm mb-4">Be the first — create a room and invite friends to the lobby.</div>
          <div className="text-[10px] text-white/30 uppercase tracking-wider">Switch to the Create tab to start a room</div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {rooms.map((r) => (
            <RoomCard key={r.id} room={r} onJoin={() => submitJoin(r)} />
          ))}
        </div>
      )}

      {/* join dialog: team selection (TDM) + optional password */}
      <Dialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <DialogContent className="bg-zinc-950 border-white/15 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {pending?.needsTeam ? <Shield className="w-4 h-4 text-rose-400" /> : <Lock className="w-4 h-4 text-amber-400" />}
              {pending?.needsTeam ? "Choose Your Team" : "Password Required"}
            </DialogTitle>
            <DialogDescription className="text-white/50">
              Joining <span className="text-white font-semibold">{pending?.room.name}</span>
              {pending?.needsTeam ? " — pick a side for the team objective match." : "."}
            </DialogDescription>
          </DialogHeader>

          {pending?.needsTeam && (
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "red" as const, label: TEAM_IDENTITIES.red.label, color: TEAM_IDENTITIES.red.hex, desc: "Alpha squad" },
                { id: "blue" as const, label: TEAM_IDENTITIES.blue.label, color: TEAM_IDENTITIES.blue.hex, desc: "Bravo squad" },
                { id: "auto" as const, label: "Auto", color: "#facc15", desc: "Balanced pick" },
              ]).map((t) => {
                const sel = teamChoice === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTeamChoice(t.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      sel ? "border-white/40 bg-white/10" : "border-white/10 bg-black/30 hover:border-white/25"
                    }`}
                    style={sel ? { boxShadow: `0 0 14px ${t.color}40` } : {}}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-2 h-2 rounded-full" style={{ background: t.color, boxShadow: `0 0 6px ${t.color}` }} />
                      <span className="text-white font-semibold text-xs">{t.label}</span>
                      {sel && <Check className="w-3 h-3 text-emerald-400 ml-auto" />}
                    </div>
                    <div className="text-white/40 text-[10px] leading-snug">{t.desc}</div>
                  </button>
                );
              })}
            </div>
          )}

          {pending?.room.hasPassword && (
            <div>
              <Label className="text-white/60 text-xs uppercase tracking-wider mb-1.5 block">Room Password</Label>
              <Input
                autoFocus={!pending?.needsTeam}
                type="password"
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") confirmJoin(); }}
                placeholder="Room password"
                className="bg-black/40 border-white/10 text-white"
              />
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setPending(null)} className="text-white/60 hover:text-white">Cancel</Button>
            <Button onClick={confirmJoin} className="bg-amber-500 hover:bg-amber-400 text-black font-semibold">
              <KeyRound className="w-4 h-4 mr-1.5" /> Join Room
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RoomCard({ room, onJoin }: { room: RoomSummary; onJoin: () => void }) {
  const cfg = MATCH_MODES[room.mode];
  const mapDef = MAP_LIST.find((m) => m.id === room.mapId);
  const full = room.humans >= room.capacity;
  const Icon = room.operationId ? Swords : room.mode === "ffa" ? Users : (room.mode === "tdm" || room.mode === "killconfirmed" || room.mode === "ctf") ? Shield : room.mode === "gungame" ? Swords : Skull;
  const inLobby = room.state === "lobby";

  return (
    <div className="relative rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-900/80 to-black/60 p-4 overflow-hidden hover:border-white/25 transition-colors">
      <div className="absolute -top-12 -right-12 w-28 h-28 rounded-full blur-3xl opacity-20" style={{ background: cfg.accentColor }} />
      <div className="relative">
        <div className="flex items-start gap-2 mb-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${cfg.accentColor}20`, color: cfg.accentColor }}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-white font-bold text-sm truncate">{room.name}</span>
              {room.hasPassword && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
            </div>
            <div className="text-white/40 text-[11px] flex items-center gap-1">
              <UserCircle className="w-3 h-3" /> Host: <span className="text-white/60">{room.hostName}</span>
            </div>
          </div>
          <Badge
            variant="outline"
            className={`text-[9px] uppercase shrink-0 ${
              inLobby
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {inLobby ? "Lobby" : "Live"}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] mb-3">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/40 border border-white/5 text-white/60">
            {createElement(getMapIcon(room.mapId), { className: "w-3 h-3", style: { color: mapDef?.accentColor } })} {contentLabel("map", mapDef?.id ?? room.mapId)}
          </span>
          {room.timeOfDay && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
              room.timeOfDay === "night"
                ? "bg-cyan-500/10 border-cyan-500/25 text-cyan-200"
                : "bg-amber-500/10 border-amber-500/25 text-amber-200"
            }`}>
              {room.timeOfDay === "night" ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              {room.timeOfDay === "night" ? "Night" : "Day"}
            </span>
          )}
          {room.operationId ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-200">Operations campaign</span>
          ) : room.mode === "survival" ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-200">
              <>{SURVIVAL_TIER_INFO[room.survivalTier ?? "default"].label} · {room.survivalTier === "default" || !room.survivalTier ? "30 rounds" : "Endless"}</>
            </span>
          ) : null}
          {room.mode !== "survival" && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/40 border border-white/5 text-white/60">
              <Users className="w-3 h-3" /> {room.mode === "ffa" || room.mode === "gungame" ? `${room.capacity} slots` : `${room.teamSize}v${room.teamSize}`}
            </span>
          )}
          {room.fillWithBots && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300/80">
              <Bot className="w-3 h-3" /> Bots fill
            </span>
          )}
        </div>

        {/* player count bar */}
        <div className="mb-3">
          <div className="flex justify-between text-[10px] text-white/40 mb-1">
            <span className="flex items-center gap-1"><Users className="w-2.5 h-2.5" /> Players</span>
            <span className="tabular-nums text-white/70">{room.humans}/{room.capacity}</span>
          </div>
          <div className="h-1.5 bg-black/60 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${full ? "bg-rose-500" : "bg-gradient-to-r from-emerald-500 to-cyan-500"}`}
              style={{ width: `${Math.min(100, (room.humans / room.capacity) * 100)}%` }}
            />
          </div>
        </div>

        <Button
          onClick={onJoin}
          disabled={full}
          className={`w-full h-9 font-semibold ${
            full
              ? "bg-white/5 text-white/40 cursor-not-allowed"
              : "bg-white/10 hover:bg-white/20 text-white border border-white/10"
          }`}
        >
          {full ? (
            <>Room Full</>
          ) : (
            <>{inLobby ? "Join Lobby" : "Join Match"} <ChevronRight className="w-4 h-4 ml-1" /></>
          )}
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// Small presentational helpers
// ============================================================================
function Section({ icon, title, hint, children, className = "" }: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-zinc-900/40 p-5 ${className}`}>
      <div className="flex items-center gap-2 mb-4">
        {icon}
        <h3 className="text-white font-bold text-sm uppercase tracking-wider">{title}</h3>
        {hint && <span className="ml-auto text-[11px] text-white/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function SummaryRow({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
      <span className="text-white/40 text-xs">{label}</span>
      <span className="text-sm font-medium truncate ml-2 max-w-[60%] text-right" style={{ color: accent ?? "rgba(255,255,255,0.85)" }}>{value}</span>
    </div>
  );
}

function ModePickCard({ mode, selected, onSelect }: { mode: GameMode; selected: boolean; onSelect: (m: GameMode) => void }) {
  const cfg = MATCH_MODES[mode];
  const Icon = mode === "ffa" ? Users : mode === "bounty" ? Crosshair : mode === "tdm" || mode === "ctf" || mode === "hardpoint" ? Shield : mode === "killconfirmed" || mode === "searchdestroy" ? Target : mode === "survival" ? Skull : Swords;
  return (
    <button
      onClick={() => onSelect(mode)}
      className={`relative text-left p-4 rounded-xl border transition-all overflow-hidden ${
        selected
          ? "bg-zinc-900/80 shadow-lg"
          : "border-white/10 bg-zinc-900/50 hover:border-white/25 hover:bg-zinc-900/80"
      }`}
      style={selected ? { borderColor: `${cfg.accentColor}80`, boxShadow: `0 0 20px ${cfg.accentColor}25`, background: `linear-gradient(135deg, ${cfg.accentColor}15, transparent 60%)` } : {}}
    >
      <div className="absolute -top-8 -right-8 w-20 h-20 rounded-full blur-2xl opacity-25" style={{ background: cfg.accentColor }} />
      <div className="relative">
        <div className="flex items-center gap-2 mb-1">
          <span style={{ color: cfg.accentColor }}><Icon className="w-5 h-5" /></span>
          <span className="text-white font-bold text-sm">{cfg.label}</span>

        </div>
        <div className="text-white/50 text-[11px] leading-snug">{cfg.description}</div>
      </div>
    </button>
  );
}
