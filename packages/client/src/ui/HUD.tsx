import { useEffect, useState } from "react";
import type { Room } from "colyseus.js";
import { parseAppearance, drakRaceName, drakSpell, type Player, type WorldState } from "@game/shared";
import { useStore } from "../store";
import { drakHeading } from "../scene/drakHeading";

import { useT } from "../locales/useT";
import { useMobileModeLayout } from "./MobileModePicker";

/**
 * Minimal top-left vitals: HP + SP only (per user spec).
 * Hunger/thirst/stamina as tiny icon badges below.
 * EXP moved to BottomBar.
 */
export function HUD({ room }: { room: Room<WorldState> }) {
  const t = useT();
  const mobile = useMobileModeLayout();
  const [, setTick] = useState(0);
  const [combat,setCombat]=useState<{text:string;until:number}|null>(null);
  const [incoming,setIncoming]=useState<{text:string;until:number}|null>(null);
  const [readyAt,setReadyAt]=useState(0);
  const [restFeedback,setRestFeedback]=useState<{text:string;until:number}|null>(null);
  useEffect(()=>{setRestFeedback(null);return room.onMessage("drakRestFeedback",v=>{if(typeof v?.text==="string")setRestFeedback({text:v.text,until:Date.now()+4500});});},[room]);
  useEffect(()=>{setCombat(null);setIncoming(null);setReadyAt(0);return room.onMessage("drakCombatFeedback",v=>{
    if(!v||typeof v!=="object")return;
    const reasons:Record<string,string>={out_of_range:"Move within weapon range",offhand_equipment:"Equip two light melee weapons.",offhand_requires_attack:"Main-hand attack first.",bonus_recovering:"Bonus action recovering.",line_of_sight:"Shot blocked. Find a clear line of sight.",no_ammo:"No ammunition. Buy arrows or bolts from Mira.",ammo_conflict:"Inventory changed. Try again.",ammo_unavailable:"Unable to confirm ammunition.",unsupported_weapon:"Equip a supported weapon",stunned:"Cannot attack while stunned",action_recovering:"Action recovering",surge_spent:"Action Surge spent. Rest to recover it.",surge_requires_recovery:"Attack first, then use Action Surge during recovery",use_weapon_attack:"Use your equipped weapon attack",legacy_skill_unavailable:"Legacy abilities unavailable",use_spell:"Select a spell on the ability bar",not_prepared:"Spell not prepared",no_spell_slot:"No spell slots remaining",stale_revision:"Spell state changed. Try again.",profile_conflict:"Character state changed. Try again.",hands_occupied:"Free a hand or use a focus",untrained_armor:"Remove untrained armor",spell_unavailable:"Spell unavailable",cast_committed_target_unavailable:"Spell spent; target no longer available"};
    let text="";
    if(v.kind==="attack"||v.kind==="incoming"){
      const modifier=v.attackTotal-v.natural;
      text=(v.kind==="attack"?(v.offHand?"Off-hand":v.surge?"Surge":v.ranged?"Ranged":"You"):String(v.enemy??"Wolf"))+" · d20: "+v.natural+(modifier>=0?" + ":" − ")+Math.abs(modifier)+" = "+v.attackTotal+" vs AC "+v.ac+(v.mode==="disadvantage"?" · Disadvantage":"")+(v.hit?" · "+v.damage+" damage"+(v.critical?" · Critical":""):" · Miss");
      if(v.kind==="attack"&&Array.isArray(v.rolls)&&v.rolls.length>1)text=(v.surge?"Surge":"Extra Attack")+" · "+v.rolls.map((r:any)=>"d20 "+r.natural+" = "+r.attackTotal+(r.hit?" ("+r.damage+" dmg)":" miss")).join(" / ");
      (v.kind==="incoming"?setIncoming:setCombat)({text,until:Date.now()+4500});
    }else if(v.kind==="spell"){
      const spell=drakSpell(v.spellId),r=v.roll;
      text=(spell?.name??"Spell")+" · "+(v.damage>0?v.damage+" damage":"No damage");
      if(r)text+=" · d20 "+r.natural+" = "+r.total+(spell?.kind==="save"?" vs DC ":" vs AC ")+r.dc;
      setCombat({text,until:Date.now()+4500});
    }else{
      text=reasons[v.reason]??"";
      // Repeated presses during recovery should not erase the previous roll.
      if(text&&v.reason!=="action_recovering")setCombat({text,until:Date.now()+3000});
    }
    if(Number.isFinite(v.remainingMs)&&v.remainingMs>0)setReadyAt(Date.now()+v.remainingMs);
  });},[room]);
  const [block,setBlock]=useState<{reason:string;x:number;z:number;until:number}|null>(null);
  useEffect(()=>room.onMessage("movementBlock",v=>{if(v&&typeof v.reason==="string"&&Number.isFinite(v.x)&&Number.isFinite(v.z))setBlock({...v,until:Date.now()+3000});}),[room]);
  // Mobile: shrink HUD card (still show all bars + pills — user expects to see them)


  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 300);
    return () => clearInterval(id);
  }, []);

  const me: Player | undefined = room.state.players.get(room.sessionId);
  if (!me) return null;

  const hungerWarn = me.hunger < 25;
  const thirstWarn = me.thirst < 25;

  return (
    <>
{/* ── TOP-LEFT: HP / SP card ── */}
      <div className="drak-player pointer-events-none select-none">
        <div className="drak-frame drak-identity">
          <div className="drak-medallion" aria-hidden="true">♜</div>
          <div className="drak-identity-main">
            <div className="drak-name">{me.name}</div>
            <div className="drak-detail">Level {me.drakRulesLevel||me.level} · {me.job}{parseAppearance(me.appearance).race ? " · "+drakRaceName(parseAppearance(me.appearance).race):""}</div>
            <Bar icon="HP" value={me.hp} max={me.maxHp} color="#a3282b" />
            {me.drakRulesLevel?<div className="drak-detail">AC {me.drakArmorClass} · {me.job==="wizard"?"Wizard":"Fighter"}</div>:<Bar icon="MP" value={me.mp} max={me.maxMp} color="#235a87" />}
          </div>
        </div>
        <div className="drak-survival-bars mt-1 flex gap-1">
          <Pill meter="hunger" icon="🍗" value={me.hunger} warn={hungerWarn} color="#a3e635" warnColor="#fb923c" />
          <Pill meter="thirst" icon="💧" value={me.thirst} warn={thirstWarn} color="#38bdf8" warnColor="#fb923c" />
          <Pill meter="stamina" icon="⚡" value={me.stamina} max={me.maxStamina} color="#fde047" />
</div>
        {/* Gold + unspent stat points — sit directly under the HUD card */}
        <div className="drak-player-extra mt-1 flex items-center gap-1">
          <div className="bg-black/55 backdrop-blur-md border border-amber-400/30 rounded px-1.5 py-0.5 flex items-center" style={{ fontSize: 9 }}>
            <span className="text-yellow-300 font-bold">💰{me.zeny}</span>
          </div>
          {(me.statPoints > 0) && (
            <div className="bg-amber-500/20 border border-amber-400 rounded px-1.5 py-0.5 text-amber-200 animate-pulse" style={{ fontSize: 9 }}>
              ⚡{me.statPoints} stat
            </div>
          )}
        </div>
        {/* Build mode toggle */}
        {!mobile&&<BuildModeButton />}

      </div>

      {!mobile&&<DrakCompass />}
      {(me.drakRestKind||restFeedback&&restFeedback.until>Date.now())&&<div className="drak-rest-feedback" role="status">{me.drakRestKind?(me.drakRestKind==="short"?"Short rest":"Long rest")+" · "+Math.max(0,Math.ceil((me.drakRestUntil-Date.now())/1000))+"s · tap rest again to cancel":restFeedback?.text}</div>}
      {(combat&&combat.until>Date.now()||incoming&&incoming.until>Date.now()||readyAt>Date.now())&&<div className="drak-combat-feedback" role="status">{combat&&combat.until>Date.now()?combat.text:""}{incoming&&incoming.until>Date.now()&&<span>{incoming.text}</span>}{readyAt>Date.now()&&<span>Attack ready in {((readyAt-Date.now())/1000).toFixed(1)}s</span>}</div>}
      {block&&block.until>Date.now()&&<div className="drak-movement-block" role="status">{({status:"Movement restricted by status",obstacle:"Obstacle contact",boundary:"Map boundary",unknown:"Movement stalled"} as Record<string,string>)[block.reason]??"Movement stalled"} · {block.x}, {block.z}</div>}
      {/* World status chips */}
      <div className="absolute top-[76px] left-2 pointer-events-none select-none flex flex-col items-start gap-1 drak-world-status">
        <div className="flex gap-1 flex-wrap justify-end max-w-[8rem]">
{room.state.isNight && (
            <StatusChip icon="🌙" color="#a855f7" title={t('hud.night')} pulse />
          )}
          {room.state.season && room.state.season !== "none" && (
            <StatusChip
              icon={room.state.season === "christmas" ? "🎄" : room.state.season === "halloween" ? "🎃" : "💦"}
              color="#ec4899"
              title={room.state.season === "christmas" ? t('hud.seasonChristmas') : room.state.season === "halloween" ? t('hud.seasonHalloween') : t('hud.seasonSongkran')}
              pulse
            />
          )}
          {room.state.weather === "rainy" && <StatusChip icon="🌧" color="#38bdf8" title={t('hud.rainyWeather')} />}
          {hungerWarn && <StatusChip icon="🍗" color="#fb923c" title={t('hud.hungry')} pulse />}
          {thirstWarn && <StatusChip icon="💧" color="#60a5fa" title={t('hud.thirsty')} pulse />}
        </div>
      </div>
    </>
  );
}

function StatusChip({ icon, color, title, pulse }: { icon: string; color: string; title: string; pulse?: boolean }) {
  return (
    <div
      title={title}
      className={`flex items-center justify-center rounded-full backdrop-blur-md ${pulse ? "animate-pulse" : ""}`}
      style={{
        width: 22, height: 22, fontSize: 12,
        background: `${color}20`,
        border: `1px solid ${color}80`,
        boxShadow: `0 0 6px ${color}40`,
      }}
    >{icon}</div>
  );
}

function DrakCompass() {
  const bearing = drakHeading.degrees;
  const points = ["N","NE","E","SE","S","SW","W","NW"];
  return <div className="drak-frame drak-compass" aria-label={`Compass ${Math.round(bearing)} degrees`}>
    <div className="drak-compass-track">
      {points.map((label,i) => {
        const delta = ((i*45-bearing+540)%360)-180;
        if(Math.abs(delta)>95) return null;
        return <div key={label} className="drak-compass-mark" style={{left:`${50+delta/1.9}%`}}>{label}<small>◆</small></div>;
      })}
      <div className="drak-compass-center">▼</div>
    </div>
  </div>;
}

function Bar({ icon, value, max, color }: { icon: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
  return <div className="drak-vital" data-gothic-meter={icon==="HP"?"health":icon==="MP"?"mana":undefined} aria-label={`${icon} ${Math.floor(value)} of ${max}`}>
    <i style={{width:`${pct}%`,background:`linear-gradient(180deg,${color} 0%,${color} 55%,#181018)`}}/>
    <span>{Math.floor(value)} / {max}</span>
  </div>;
}

function Pill({ meter, icon, value, max = 100, color, warn, warnColor }: { meter: "hunger"|"thirst"|"stamina"; icon: string; value: number; max?: number; color: string; warn?: boolean; warnColor?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  const fill = warn && warnColor ? warnColor : color;
  // Compact pill: 8px tall, 7px text overlaid.
  return (
    <div
      className={`drak-survival-meter relative flex-1 h-[8px] bg-black/65 border border-black rounded overflow-hidden ${warn ? "animate-pulse" : ""}`} data-meter={meter} data-warning={!!warn} aria-label={`${meter} ${Math.floor(value)} of ${max}`}
      style={{ borderColor: warn && warnColor ? `${warnColor}80` : undefined }}
    >
      <div className="drak-survival-fill absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: fill }} />
      <div className="absolute inset-0 flex items-center justify-between px-1 pointer-events-none leading-none">
        <span style={{ fontSize: 6 }} className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">{icon}</span>
        <span style={{ fontSize: 7 }} className="font-bold text-white tabular-nums drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">{Math.floor(value)}</span>
      </div>
    </div>
  );
}

export function BuildModeButton() {
  const t = useT();
  const buildMode = useStore((s) => s.buildMode);
  const selectedStructItemId = useStore((s) => s.selectedStructItemId);
  const toggleBuildMode = useStore((s) => s.toggleBuildMode);
  const setSelectedStructItem = useStore((s) => s.setSelectedStructItem);

  return (
    <div className={`drak-build-toggle mt-1 flex flex-col gap-1 pointer-events-auto ${buildMode?"drak-build-active":""}`}>
      {/* Toggle build mode on/off */}
<button
        onClick={toggleBuildMode}
        className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-bold border transition-all ${
          buildMode
            ? "bg-cyan-500/30 border-cyan-400 text-cyan-300 shadow-[0_0_8px_cyan]"
            : "bg-black/55 border-amber-400/40 text-amber-300 hover:border-amber-400/80"
        }`}
      >
        🏠 {buildMode ? t('hud.exitBuildMode') : t('hud.buildMode')}
      </button>
      {buildMode && (
        <div className="flex gap-1">
          <button
            onClick={() => setSelectedStructItem(null)}
            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded text-xs font-bold border transition-all ${
              selectedStructItemId === null
                ? "bg-rose-500/30 border-rose-400 text-rose-300"
                : "bg-black/55 border-slate-600 text-slate-300 hover:border-rose-400/60"
            }`}
          >
            🔨 {t('hud.build')}
          </button>
          <button
            onClick={() => setSelectedStructItem("__destroy__")}
            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded text-xs font-bold border transition-all ${
              selectedStructItemId === "__destroy__"
                ? "bg-rose-500/30 border-rose-400 text-rose-300"
                : "bg-black/55 border-slate-600 text-slate-300 hover:border-rose-400/60"
            }`}
          >
            💥 {t('hud.destroy')}
          </button>
        </div>
      )}
      {buildMode && selectedStructItemId && selectedStructItemId !== "__destroy__" && (
        <div className="text-[9px] text-cyan-300/70 px-1">
          {t('hud.buildModeHint1')}
        </div>
      )}
      {buildMode && selectedStructItemId === "__destroy__" && (
        <div className="text-[9px] text-rose-300/70 px-1">
          {t('hud.buildModeHint2')}
        </div>
      )}
    </div>
  );
}
