import {useEffect,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {drakFoodValue,type GearStateV1,type DrakItemId,type WorldState} from "@game/shared";
export function DrakFoodControls({room,gear,itemId}:{room:Room<WorldState>;gear:GearStateV1;itemId:DrakItemId}){
 const value=drakFoodValue(itemId);
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[,tick]=useState(0);
 const pending=useRef(""),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(!value)return;const id=setInterval(()=>tick(n=>n+1),500);return()=>clearInterval(id);},[value]);
 useEffect(()=>{
  if(!value)return;
  const off=room.onMessage("drakFoodResult",m=>{
   if(!pending.current||m?.requestId!==pending.current)return;
   pending.current="";if(timer.current)clearTimeout(timer.current);setBusy(false);
   setNotice(m.ok?"Hunger restored by "+Math.round(m.restored)+".":String(m.reason??"Unable to eat"));
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);pending.current="";};
 },[room,value]);
 if(!value)return null;
 const me=room.state.players.get(room.sessionId);
 const hunger=me?.hunger??100;
 return <div><p>Hunger: {Math.floor(hunger)}/100 · Restores up to {value}. No HP healing.</p>
 <button disabled={busy||!me||me.dead||!!me.drakRestKind||me.flying||me.mounted||hunger>=99||!(gear.bag[itemId]??0)} onClick={()=>{
  if(pending.current)return;
  const requestId=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  pending.current=requestId;setBusy(true);setNotice("Eating…");
  timer.current=setTimeout(()=>{if(pending.current===requestId){pending.current="";setBusy(false);setNotice("Result unavailable. Check saved inventory before retrying.");}},10000);
  room.send("drakEat",{itemId,gearRevision:gear.revision,requestId});
 }}>Eat one</button><p role="status">{notice}</p></div>;
}
