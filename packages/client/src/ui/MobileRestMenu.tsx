import {useEffect,useState} from "react";
import type {Room} from "colyseus.js";
import type {WorldState} from "@game/shared";

/** Presentation relocation only. Server drakRecovery remains authoritative. */
export function MobileRestMenu({room}:{room:Room<WorldState>}){
 const [,tick]=useState(0);
 useEffect(()=>{const id=setInterval(()=>tick(n=>n+1),300);return()=>clearInterval(id);},[]);
 const me=room.state.players.get(room.sessionId);
 if(!me?.drakRulesLevel)return null;
 const now=Date.now();
 return <section className="drak-menu-recovery drak-frame" aria-label="Rest">
  <strong>Recovery</strong>
  <div className="drak-rest-options">{(["short","long"] as const).map(kind=>{
   const active=me.drakRestKind===kind;
   const disabled=me.dead||(!active&&!!me.drakRestKind)||(kind==="long"&&!active&&me.drakLongRestReadyAt>now);
   const label=kind==="short"?"Short rest":"Long rest";
   const detail=active?Math.max(0,Math.ceil((me.drakRestUntil-now)/1000))+"s remaining":kind==="short"?Math.max(0,me.drakRulesLevel-me.drakHitDiceSpent)+" hit dice":me.drakLongRestReadyAt>now?Math.ceil((me.drakLongRestReadyAt-now)/60000)+"m cooldown":"";
   return <button key={kind} type="button" disabled={disabled} aria-label={active?"Cancel "+label:label} onClick={()=>{const live=room.state.players.get(room.sessionId);if(!live||live.dead)return;const resting=live.drakRestKind===kind;if(!resting&&(live.drakRestKind||kind==="long"&&live.drakLongRestReadyAt>Date.now()))return;room.send("drakRecovery",resting?"cancel":kind);}}><span>{active?"Cancel "+label:label}</span>{detail&&<small>{detail}</small>}</button>;
  })}</div>
 </section>;
}
