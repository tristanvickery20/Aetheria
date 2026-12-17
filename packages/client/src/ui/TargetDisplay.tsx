// Top-center target window. Shows whichever entity the player has selected:
//   • Monster → icon, name, level, HP bar
//   • Other player → name, job, HP
//   • NPC → name + role
// Disappears smoothly when no target.

import { useEffect, useState } from "react";
import type { Room } from "colyseus.js";
import { MONSTERS, NPCS, type WorldState, type MapId, type Monster, type Player } from "@game/shared";
import { useStore } from "../store";
import { useT } from "../locales/useT";

type TargetInfo =
  | { kind: "mob"; name: string; level: number; hp: number; maxHp: number; icon: string; resource?: boolean; torpor?: number; subdued?: boolean; affinity?: number }
  | { kind: "player"; name: string; level: number; job: string; hp: number; maxHp: number }
  | { kind: "npc"; name: string; role: string; icon: string }
  | null;

export function TargetDisplay({ room }: { room: Room<WorldState> }) {
  const t = useT();
  const targetMonsterId = useStore((s) => s.targetMonsterId);
  const activeNpcId = useStore((s) => s.activeNpcId);
  const targetPlayerId = useStore((s) => s.targetPlayerId);
  const [, setTick] = useState(0);

  // Refresh 5×/s so HP bar tracks live damage
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, []);

  let info: TargetInfo = null;

  // Mob target → top priority
  if (targetMonsterId) {
    const m = room.state.monsters.get(targetMonsterId) as Monster | undefined;
    if (m && !m.dead) {
      const cfg = (MONSTERS as any)[m.kind];
      info = {
        kind: "mob",
        name: cfg?.name ?? m.kind,
        level: (m as any).level ?? cfg?.level ?? 1,
        hp: m.hp,
        resource:m.id.startsWith("rn1:"),
        ...(["wolf","chicken"].includes(m.kind)&&room.state.players.get(room.sessionId)?.drakRulesLevel?{...(m.kind==="wolf"?{torpor:m.drakTorpor,subdued:m.drakSubdued}:{}),affinity:m.drakTameProgress}:{}),
        maxHp: m.maxHp,
        icon: cfg?.icon ?? "👾",
      };
    }
  }
  // NPC dialog open → second priority
  if (!info && activeNpcId) {
    const npc = NPCS.find((n) => n.id === activeNpcId && n.mapId === (room.state.mapId as MapId));
    if (npc) {
      info = { kind: "npc", name: npc.name, role: npc.kind, icon: (npc as any).icon ?? "👤" };
    }
  }
  // Targeted player
  if (!info && targetPlayerId) {
    const p = room.state.players.get(targetPlayerId) as Player | undefined;
    if (p) {
      info = {
        kind: "player",
        name: p.name,
        level: p.level,
        job: p.job,
        hp: p.hp, maxHp: p.maxHp,
      };
    }
  }

  if (!info) return null;

  const hpPct = info.kind === "mob" || info.kind === "player"
    ? Math.max(0, Math.min(1, info.hp / info.maxHp)) * 100
    : 0;
  const hpColor = info.kind === "mob" ? "#ef4444"
    : info.kind === "player" ? "#60a5fa"
    : "#a3e635";

  return (
    <div className="drak-target drak-frame select-none">
      <div className="drak-identity">
        <div className="drak-medallion" aria-hidden="true">{info.kind === "mob" ? "♞" : "♟"}</div>
        <div className="drak-identity-main">
          <div className="drak-name">{info.name}</div>
          <div className="drak-detail">{info.kind === "npc" ? info.role : info.kind==="mob"&&info.resource ? "Resource · Attack to gather" : `Level ${info.level} · ${info.kind === "player" ? info.job : t("targetDisplay.monster")}`}</div>
          {info.kind !== "npc" && <div className="drak-vital" data-gothic-meter={info.kind==="mob"?"health":"mana"}>
            <i style={{width:`${hpPct}%`,background:`linear-gradient(180deg,${hpColor},#40151b)`}}/>
            <span>{Math.floor(info.hp)} / {info.maxHp}</span>
          </div>}
          {info.kind==="mob"&&info.torpor!==undefined&&<>
            <div className="drak-detail">{info.subdued?"Unconscious":"Torpor"} </div>
            <div className="drak-vital" data-gothic-meter="torpor"><i style={{width:`${Math.max(0,Math.min(100,info.torpor))}%`,background:"#8873ad"}}/><span>{info.torpor}%</span></div>

          </>}
            {info.kind==="mob"&&info.affinity!==undefined&&(info.torpor===undefined||info.subdued)&&<div className="drak-vital" data-gothic-meter="taming"><i style={{width:`${Math.max(0,Math.min(100,info.affinity??0))}%`,background:"#59885a"}}/><span>Taming {info.affinity??0}%</span></div>}
        </div>
      </div>
    </div>
  );
}
