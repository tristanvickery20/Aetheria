import {useEffect,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {drakFoodNutrition,type GearStateV1,type DrakItemId,type WorldState} from "@game/shared";
export function DrakFoodControls({room,gear,itemId}:{room:Room<WorldState>;gear:GearStateV1;itemId:DrakItemId}){
 const nutrition=drakFoodNutrition(itemId);
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[,tick]=useState(0);
 const pending=useRef(""),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(!nutrition)return;const id=setInterval(()=>tick(n=>n+1),500);return()=>clearInterval(id);},[nutrition]);
 useEffect(()=>{
  if(!nutrition)return;
  const off=room.onMessage("drakFoodResult",v=>{
   if(!v||v.requestId!==pending.current)return;
   pending.current="";setBusy(false);if(timer.current)clearTimeout(timer.current);
   const reasons:Record<string,string>={full:"Already full.",stale:"Inventory changed. Refresh before retrying.",not_owned:"No food left.",busy:"Another action is pending.",unavailable:"Cannot eat right now.",conflict:"Inventory changed."};
   setNotice(v.ok?"Restored "+Math.round(v.restored)+" hunger.":reasons[v.reason]??"Unable to eat.");
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);};
 },[room,nutrition]);
 if(!nutrition)return null;
 const me=room.state.players.get(room.sessionId);
 if(!me)return null;
 return <div className="di-inspect"><p>Hunger {Math.floor(me.hunger)}/100 · Restores up to {nutrition} hunger. No HP recovery.</p>
 <button disabled={busy||me.dead||!!me.drakRestKind||me.hunger>=100||!gear.bag[itemId]} onClick={()=>{
  if(pending.current)return;
  const requestId=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  pending.current=requestId;setBusy(true);setNotice("Eating…");
  timer.current=setTimeout(()=>{if(pending.current===requestId){pending.current="";setBusy(false);setNotice("Result unavailable. Check saved inventory before retrying.");}},10000);
  room.send("drakFood",{itemId,gearRevision:gear.revision,requestId});
 }}>Eat one</button><p role="status">{notice}</p></div>;
}
