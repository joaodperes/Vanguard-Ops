"use client";
import {formatCredits} from "@/lib/format-credits";

import { achievementTitle, achievementRequirement, titledDisplayName } from "@/lib/achievement-titles";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useGame } from "@/lib/game-store";
import { Auth } from "@/components/screens/Auth";
import { MainMenu } from "@/components/screens/MainMenu";
import { SiteNav } from "@/components/game/SiteNav";
import { MenuAmbience } from "@/components/game/MenuAmbience";
import { saveAccountOperation } from "@/lib/operations-client";
import { loadTutorialProgress, shouldOfferTutorial } from "@/lib/tutorial";
import type { LoadoutWire } from "@/lib/game-protocol";
import { perkById } from "@/lib/perks";
import { isPrimaryWeaponCategory, weaponById } from "@/lib/game-data";
import type { MatchEndResult } from "@/lib/fps-engine";
import { toast } from "sonner";

import { releaseRoomSession, roomSend } from "@/lib/room-session";
import { resolveAuthBoot, type ProfileProbe, type SessionProbe } from "@/lib/auth-boot";

const ScreenLoading = () => (
  <div className="min-h-[60vh] flex items-center justify-center text-white/50 text-sm tracking-widest uppercase">
    Loading…
  </div>
);

const Operations = dynamic(() => import("@/components/screens/Operations").then((m) => m.Operations), { ssr: false, loading: ScreenLoading });
const Play = dynamic(() => import("@/components/screens/Play").then((m) => m.Play), { ssr: false, loading: ScreenLoading });
const Armory = dynamic(() => import("@/components/screens/Armory").then((m) => m.Armory), { ssr: false, loading: ScreenLoading });
const FiringRange = dynamic(() => import("@/components/screens/FiringRange").then((m) => m.FiringRange), { ssr: false, loading: ScreenLoading });
const Profile = dynamic(() => import("@/components/screens/Profile").then((m) => m.Profile), { ssr: false, loading: ScreenLoading });
const Shop = dynamic(() => import("@/components/screens/Shop").then((m) => m.Shop), { ssr: false, loading: ScreenLoading });
const Settings = dynamic(() => import("@/components/screens/Settings").then((m) => m.Settings), { ssr: false, loading: ScreenLoading });
const Results = dynamic(() => import("@/components/screens/Results").then((m) => m.Results), { ssr: false, loading: ScreenLoading });
const Tutorial = dynamic(() => import("@/components/screens/Tutorial").then((m) => m.Tutorial), { ssr: false, loading: ScreenLoading });
const GameCanvas = dynamic(() => import("@/components/game/GameCanvas").then((m) => m.GameCanvas), { ssr: false, loading: ScreenLoading });

export default function Page() {
  const { screen, profile, refreshProfile, playerKey, playConfig, setScreen, setMatchResult, matchResult, authState, setSession, setAuthState, setPlayerKey, roomConnect, setRoomConnect } = useGame();
  const roundSerial = useGame(s => s.roundSerial);
  useEffect(() => {
    if (screen !== "playing" && screen !== "results") releaseRoomSession();
  }, [screen]);
  const [booted, setBooted] = useState(false);
  const tutorialOffered = useRef(new Set<string>());
  const inviteHandled = useRef(false);
  useEffect(() => {
    if (inviteHandled.current || !booted || !profile || profile.playerKey !== playerKey || screen === "auth") return;
    if (new URLSearchParams(window.location.search).get("room")) {
      inviteHandled.current = true;
      setScreen("play");
    }
  }, [booted, profile, playerKey, screen, setScreen]);

  useEffect(() => {
    // Boot: resolve the session, then prove the profile behind it exists. The
    // first paint is the sign-in screen unless BOTH succeed — a hub with a
    // blank profile is never shown, and a guest never lands in the game
    // without choosing to.
    (async () => {
      let session: SessionProbe = "error";
      let profile: ProfileProbe = "skipped";
      let account: { playerKey: string; email: string; name: string } | null = null;
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json().catch(() => null);
        if (res.ok && data?.authenticated) {
          session = "authenticated";
          account = { playerKey: data.playerKey, email: data.email, name: data.name };
        } else if (data?.expired) {
          session = "expired";
        } else if (res.ok || res.status === 401) {
          session = "guest";
        }
      } catch {
        session = "error";
      }

      if (session === "authenticated" && account) {
        // Adopt the account's playerKey, then load its profile before the hub.
        try { localStorage.setItem("vanguard_player_key", account.playerKey); } catch {}
        setPlayerKey(account.playerKey);
        setSession(account);
        const loaded = await refreshProfile();
        profile = loaded.ok ? "loaded" : loaded.authRequired ? "authRequired" : "error";
      }

      const decision = resolveAuthBoot({ session, profile });
      if (decision.discardSession) {
        // The cookie cannot be trusted: clear it on the server and drop the
        // account key so a guest can never read someone else's profile.
        void fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        const guestKey = `p_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36).slice(-4)}`;
        try { localStorage.setItem("vanguard_player_key", guestKey); } catch {}
        setPlayerKey(guestKey);
      }
      setAuthState(decision.authState);
      setScreen(decision.screen);
      if (decision.notice) toast.error(decision.notice);
      setBooted(true);
    })();
  }, []);

  // The hub is never painted without a profile, so if one goes missing while
  // the game is up (dropped session, DB restart) retry briefly and then hand
  // the player back to the sign-in screen instead of leaving them in an empty
  // shell.
  useEffect(() => {
    if (!booted || screen === "auth" || profile) return;
    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const attempt = async () => {
      if (cancelled) return;
      const res = await refreshProfile();
      if (cancelled || res.ok) return;
      if (++tries >= 3) {
        setAuthState("guest");
        setScreen("auth");
        toast.error("We could not load your profile — please sign in again.");
        return;
      }
      timer = setTimeout(attempt, 1200 * tries);
    };
    timer = setTimeout(attempt, 500);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [booted, screen, profile, playerKey, refreshProfile, setAuthState, setScreen]);

  // Ensure a player profile exists once auth is resolved (account or guest).
  useEffect(() => {
    if (!booted || authState === "checking") return;
    if (screen === "auth") return; // wait for the user to choose
    const name = authState === "authenticated" ? (useGame.getState().session?.name ?? "Recruit") : "Recruit";
    fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerKey, name }),
    }).then(() => refreshProfile()).catch(() => {});
  }, [booted, authState, screen, playerKey]);

  useEffect(() => {
    if (screen === "tutorial") { tutorialOffered.current.add(playerKey); return; }
    if (!booted || screen !== "menu" || !profile || profile.playerKey !== playerKey || tutorialOffered.current.has(playerKey)) return;
    tutorialOffered.current.add(playerKey);
    if (!new URLSearchParams(window.location.search).has("room") && shouldOfferTutorial(profile, loadTutorialProgress(playerKey))) setScreen("tutorial");
  }, [booted, screen, profile, playerKey, setScreen]);

  const handleMatchEnd = async (r: MatchEndResult) => {
    if(r.operation){
      let operationFirstClearRewards:Awaited<ReturnType<typeof saveAccountOperation>>=[];
      let operationRewardSyncPending=false;
      if(r.won&&r.completed){
        try{operationFirstClearRewards=await saveAccountOperation(playerKey,r.operation,r.deaths);await refreshProfile();}
        catch(error){operationRewardSyncPending=true;toast.error(error instanceof Error?error.message:"Unable to sync campaign progress.");}
      }
      setMatchResult({...r,operationFirstClearRewards,operationRewardSyncPending});setScreen("results");roomSend({t:"readyNextRound"});return;
    }
    try {
      const res = await fetch("/api/match/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerKey,
          matchRunId: r.matchRunId,
          onlineMatchToken: r.onlineMatchToken,
          kills: r.kills, deaths: r.deaths, headshots: r.headshots, assists:r.assists??0,
          won: r.won, mode: r.mode, score: r.score,
          online: playConfig.online,
          completed: r.completed === true,
          durationSec: r.durationSec ?? 0,
          placement: r.placement ?? 1,
          weaponId: r.weaponId ?? "rifle_ar",
          multikills: r.multikills ?? 0,
          // 19a+19b: forward the match-high kill streak so applyMatchResult
          // can update the player's lifetime bestKillstreak (Triple Threat /
          // Killstreak King / Untouchable Force achievements).
          bestStreak: r.bestStreak ?? 0,
          maxNoDeathStreak: r.maxNoDeathStreak ?? 0,
          defenseKills: r.defenseKills ?? 0,
          flagReturns: r.flagReturns ?? 0,
          maxScoreDeficit: r.maxScoreDeficit ?? 0,
          participants: r.participants ?? 0,
           confirmations: r.confirmations ?? 0,
           denials: r.denials ?? 0,
          survivalWaves: r.survivalWaves ?? 0,
          survivalTier: r.survivalTier ?? "default",
          killDifficulties: r.killDifficulties ?? [],
          perWeaponKills: r.perWeaponKills,
          perWeaponActions: r.perWeaponActions,
          perAttachmentKills: r.perAttachmentKills,
          modeStats: r.modeStats,
          mapId: r.mapId,
        }),
      });
      const rewards = await res.json();
      setMatchResult({ ...r, rewards });
      await refreshProfile();
      setScreen("results");
      if (rewards.leveledUp) toast.success(`Level Up! → Level ${rewards.newLevel}`);
      for (const perkId of rewards.newUnlocks?.perks ?? []) toast.success(`Perk available: ${perkById(perkId).name}`, { description: `Level ${perkById(perkId).unlockLevel} · Equip in Armory` });
      if (rewards.newAchievements?.length) {
        for (const a of rewards.newAchievements) {
          const title = achievementTitle(a.id);
          const requirement = achievementRequirement(a.id, a.description);
          toast.success(`Achievement: ${a.title}`, { description: `${requirement ? `${requirement} · ` : ""}+${a.rewardXp} XP · +${formatCredits(a.rewardCredits)} CR${title ? ` · Title unlocked: ${title}` : ""}` });
        }
      }
      if (rewards.newPrestiges?.length) {
        for (const id of rewards.newPrestiges) {
          toast.success("WEAPON PRESTIGE EARNED", {
            description: `${weaponById(id).name} · Viridian Blight camo earned`,
            duration: 6500,
          });
        }
      }
      if (rewards.challengeAwards?.length) {
        for (const c of rewards.challengeAwards) toast.success(`Challenge Complete: ${c.title}`, { description: `+${c.rewardXp} XP · +${formatCredits(c.rewardCredits)} CR` });
      }
    } catch {
      setMatchResult({ ...r });
      setScreen("results");
    } finally {
      roomSend({ t: "readyNextRound" });
    }
  };

  if (!booted || authState === "checking" || (!profile && screen !== "auth")) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-lg bg-gradient-to-br from-amber-500 to-rose-600 animate-pulse" />
          <div className="text-white/60 text-sm tracking-widest uppercase">Initializing Vanguard…</div>
        </div>
      </div>
    );
  }

  // Show the auth screen until the user signs in or chooses guest.
  if (authState !== "authenticated" && authState !== "guest") {
    return <Auth />;
  }
  if (screen === "auth") {
    return <Auth />;
  }

  // Build loadout wire from profile
  const loadoutWire: LoadoutWire | null = profile?.loadout
    ? {
        weaponId: profile.loadout.weapon.id,
        perkId: profile.loadout.perkId,
        wonderWeaponId: profile.loadout.perkId === "wonder_weapon" ? profile.loadout.wonderWeaponId : undefined,
        wonderModuleId: profile.loadout.wonderModuleId,
        wonderSkinId: profile.loadout.wonderSkinId,
        wonderKillEffectId: profile.loadout.wonderKillEffectId,
        secondaryWeaponId: profile.loadout.perkId === "well_prepared" || !isPrimaryWeaponCategory(profile.loadout.secondary?.category ?? "sidearm")
          ? (profile.loadout.secondary?.id ?? "pistol_side") : "pistol_side",
        meleeWeaponId: profile.loadout.melee?.id ?? "knife_tactical",
        equipmentId: profile.loadout.equipmentId,
        weaponSkinId: profile.loadout.weaponSkin.id,
        secondaryWeaponSkinId: profile.loadout.secondaryWeaponSkin?.id ?? "default",
        meleeWeaponSkinId: profile.loadout.meleeWeaponSkin?.id ?? "default",
        playerSkinId: profile.loadout.playerSkin.id,
        nameplateId: profile.selectedNameplate,
        primaryReticleId: profile.loadout.primaryReticle,
        secondaryReticleId: profile.loadout.secondaryReticle,
        primaryCharmId: profile.loadout.primaryCharm,
        secondaryCharmId: profile.loadout.secondaryCharm,
        meleeCharmId: "none",
        attachments: {
          sight: profile.loadout.attachments.sight,
          barrel: profile.loadout.attachments.barrel,
          grip: profile.loadout.attachments.grip,
          magazine: profile.loadout.attachments.magazine,
        },
        // Sidearms support attachments — pass the secondary's attachment map
        // so the engine + server validate secondary-slot shots with the right
        // effective stats (suppressor, extended mag, etc.). Melee attachments
        // are always empty (melee weapons don't take attachments) but we pass
        // them for forward-compat.
        secondaryAttachments: {
          sight: profile.loadout.secondaryAttachments.sight,
          barrel: profile.loadout.secondaryAttachments.barrel,
          grip: profile.loadout.secondaryAttachments.grip,
          magazine: profile.loadout.secondaryAttachments.magazine,
        },
        meleeAttachments: {
          sight: profile.loadout.meleeAttachments.sight,
          barrel: profile.loadout.meleeAttachments.barrel,
          grip: profile.loadout.meleeAttachments.grip,
          magazine: profile.loadout.meleeAttachments.magazine,
        },
      }
    : null;

  return (
    <>
      <div className="dark min-h-screen bg-[#0a0a0a] text-white">
      <MenuAmbience active={screen !== "playing" && screen !== "range"} />
      {screen !== "playing" && <SiteNav />}
      {screen === "menu" && <MainMenu />}
      {screen === "play" && <Play />}
      {screen === "operations" && <Operations />}
      {screen === "armory" && <Armory />}
      {screen === "range" && <FiringRange />}
      {screen === "profile" && <Profile />}
      {screen === "shop" && <Shop />}
      {screen === "settings" && <Settings />}
      {screen === "tutorial" && <Tutorial key={playerKey} />}
      {screen === "results" && <Results />}
      {screen === "playing" && loadoutWire && profile && (
        <GameCanvas
          key={roundSerial}
          loadout={loadoutWire}
          mode={playConfig.mode}
          botCount={playConfig.botCount}
          botDifficulty={playConfig.botDifficulty}
          operationId={playConfig.operationId}
          survivalTier={playConfig.survivalTier ?? "default"}
          online={playConfig.online}
          playerName={titledDisplayName(profile.name,profile.selectedTitle)}
          playerKey={playerKey}
          scoreLimit={playConfig.scoreLimit}
          timeLimitMin={playConfig.timeLimit}
          mapId={playConfig.mapId}
          timeOfDay={playConfig.timeOfDay}
          roomConnect={roomConnect}
          onMatchEnd={handleMatchEnd}
          onExitWithStats={handleMatchEnd}
          onExit={() => { setRoomConnect(null); setScreen(playConfig.operationId ? "operations" : "play"); }}
        />
      )}
      {screen === "playing" && !loadoutWire && (
        <div className="min-h-screen flex items-center justify-center bg-black text-white/60">
          Loading loadout… <button className="ml-3 underline" onClick={() => setScreen("menu")}>back</button>
        </div>
      )}
      <span className="hidden">{matchResult ? "" : ""}</span>
      </div>
    </>
  );
}
