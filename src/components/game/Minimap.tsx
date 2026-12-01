"use client";
import type { HudState } from "@/lib/fps-engine";
import type { GameMode } from "@/lib/game-protocol";
import { unionRegionOutlinePath } from "@/lib/region-outline";

// The HUD refreshes frequently, but region geometry changes only with the map.
const cachedOutlines=new Map<string,string>();
function outlineForRegions(regions: NonNullable<NonNullable<HudState["radar"]>["regions"]>):string {
  const key=JSON.stringify(regions),hit=cachedOutlines.get(key);
  if(hit!==undefined)return hit;
  const outline=unionRegionOutlinePath(regions);
  if(cachedOutlines.size>=16)cachedOutlines.clear();
  cachedOutlines.set(key,outline);
  return outline;
}
/** North-up tactical radar: allies persist, enemy positions track movement only while nearby gunfire reveals them. */
export function Minimap({ radar, compact, objective, intel, bomb, hardpoint, mode }: { radar: NonNullable<HudState["radar"]>; compact?: boolean; objective?: {x:number;z:number}; intel?: {x:number;z:number}; bomb?: {x:number;z:number}; hardpoint?: {x:number;z:number;nextX?:number;nextZ?:number;owner?:"red"|"blue"|"contested"|"neutral"}; mode: GameMode }) {
  const clamp = (n: number) => Math.max(2, Math.min(98, n));
  const selfX = clamp(50 + 50 * radar.playerX / Math.max(1, radar.size));
  const selfZ = clamp(50 + 50 * radar.playerZ / Math.max(1, radar.size));
  const bombX = bomb ? clamp(50 + 50 * bomb.x / Math.max(1,radar.size)) : undefined;
  const bombZ = bomb ? clamp(50 + 50 * bomb.z / Math.max(1,radar.size)) : undefined;
  const heading = 180 - radar.yaw * (180 / Math.PI);
  const showAllies = ["tdm", "ctf", "hardpoint", "searchdestroy", "frontier", "survival"].includes(mode);
  const showPoint = !!objective || !!intel || !!hardpoint;
  const showBomb = mode === "searchdestroy" && !!bomb;
  // Same palette the world-space ring uses (TEAM_IDENTITIES): teal Alpha,
  // violet Bravo, yellow neutral/contested.
  const hardpointOwnerStroke = hardpoint?.owner === "red" ? "#2dd4bf"
    : hardpoint?.owner === "blue" ? "#a78bfa" : "#facc15";
  return (
    <div className={`absolute top-14 right-4 overflow-hidden rounded-xl border border-white/25 bg-zinc-950/90 backdrop-blur-md shadow-xl ${compact ? "w-32 h-32" : "w-44 h-44"}`}
      aria-label="Minimap">
      <svg viewBox="0 0 100 100" className="w-full h-full" role="img" aria-label={`Minimap: ${showAllies ? "green allies, " : ""}red temporarily tracked enemies, ${showPoint ? "objective points, " : ""}${showBomb ? "dropped bomb, " : ""}yellow player`}>
        <rect x="1" y="1" width="98" height="98" rx="3" fill="#101923" stroke="#64748b" strokeWidth="1" />
        {[20, 40, 60, 80].map(v => <g key={v} stroke="#475569" strokeOpacity="0.35" strokeWidth="0.55"><path d={`M${v} 0 V100 M0 ${v} H100`} /></g>)}
        {/* Draw the playable area as a single translucent fill, without internal join lines. */}
        <g opacity=".24" fill="#155e50">
          {radar.regions?.map((r,i)=><rect key={i} x={r.x} y={r.z} width={r.w} height={r.h}/>)}
        </g>
        <path d={outlineForRegions(radar.regions ?? [])} fill="none"
          stroke="#2dd4bf" strokeOpacity=".48" strokeWidth=".45"/>
        <g fill="#f97316" opacity=".75">
          {radar.lava?.map((r,i) => <rect key={i} x={r.x} y={r.z} width={r.w} height={r.h} />)}
        </g>
        {radar.cover.map((wall, i) => <rect key={i} x={wall.x} y={wall.z} width={wall.w} height={wall.h} rx="0.6" fill="#64748b" fillOpacity="0.42" stroke="#94a3b8" strokeOpacity="0.36" strokeWidth="0.3" />)}
        {radar.markers.map(marker => marker.kind === "ally" ? (
          <circle key={marker.id} cx={clamp(marker.x)} cy={clamp(marker.z)} r="2.7" fill="#34d399" stroke="#064e3b" strokeWidth="0.9" />
        ) : (
          <g key={marker.id}>
            <circle cx={clamp(marker.x)} cy={clamp(marker.z)} r="5" fill="#fb7185" fillOpacity="0.2" stroke="#fb7185" strokeWidth="0.8" />
            <path transform={`translate(${clamp(marker.x)} ${clamp(marker.z)})`} d="M0,-3 L3,0 L0,3 L-3,0 Z" fill="#fb7185" stroke="white" strokeWidth=".4"/>
          </g>
        ))}
        {objective&&<text x={clamp(objective.x)} y={clamp(objective.z)+2} textAnchor="middle" fill="#fbbf24" stroke="#111" strokeWidth=".3" fontSize="8">◆</text>}
        {hardpoint?.nextX!==undefined&&hardpoint.nextZ!==undefined&&<g transform={`translate(${clamp(hardpoint.nextX)} ${clamp(hardpoint.nextZ)})`}>
          <circle r="4.8" fill="#f59e0b" fillOpacity=".18" stroke="#fbbf24" strokeWidth="1" strokeDasharray="2 1.5"/>
          <text y="2.1" textAnchor="middle" fill="#fbbf24" stroke="#111" strokeWidth=".35" fontSize="6.5" fontWeight="bold">H</text>
        </g>}
        {/* A held point is drawn in its owner's identity colour (teal Alpha,
            violet Bravo) and yellow while neutral or contested, so the radar
            answers "who owns the hill" without any text. */}
        {hardpoint&&<g transform={`translate(${clamp(hardpoint.x)} ${clamp(hardpoint.z)})`}>
          <circle r="5.5" fill={hardpointOwnerStroke} fillOpacity=".2" stroke={hardpointOwnerStroke} strokeWidth="1.1"/>
          <path d="M0,-3.4 L3.4,0 L0,3.4 L-3.4,0 Z" fill={hardpointOwnerStroke} stroke="#0b1220" strokeWidth=".6"/>
        </g>}
        {intel&&<text x={clamp(intel.x)} y={clamp(intel.z)+2} textAnchor="middle" fill="#fff" stroke="#111" strokeWidth=".3" fontSize="8">◇</text>}
        {bombX!==undefined&&bombZ!==undefined&&<g transform={`translate(${bombX} ${bombZ})`}><path d="M0,-5 L5,0 L0,5 L-5,0 Z" fill="#fb923c" stroke="#fff" strokeWidth="1"/><circle r="1.2" fill="#111827"/></g>}
        <g transform={`translate(${selfX} ${selfZ}) rotate(${heading})`}>
          <path d="M0,-5 L3.6,4 L0,1.7 L-3.6,4 Z" fill="#fde68a" stroke="#111827" strokeWidth="0.8" />
        </g>
        <text x="50" y="8" textAnchor="middle" fontSize="5.5" fill="#cbd5e1" fontWeight="bold">N</text>
      </svg>
      <div className="absolute bottom-1 left-1.5 flex flex-wrap gap-x-1.5 gap-y-0.5 text-[8px] font-semibold tracking-widest text-white/65">
        {showAllies && <span>○ ALLY</span>}
        <span>◇ ENEMY</span>
        {showPoint && <span>◆ POINT</span>}
        {showBomb && <span>✹ BOMB</span>}
        <span>▲ YOU</span>
      </div>
    </div>
  );
}
