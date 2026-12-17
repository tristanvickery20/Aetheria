import {lazy,Suspense,useEffect,useState} from "react";
import type {Room} from "colyseus.js";
import {readDrakGear,readDrakProfile,readWizardProfile,type WorldState} from "@game/shared";
import {useStore} from "../store";
import {Inventory} from "./Inventory";
import {useExclusiveModal} from "../hooks/useExclusiveModal";
import {keyEq} from "../utils/keyMatch";
const DrakInventory=lazy(()=>import("./DrakInventory"));

export function WorldInventory({room}:{room:Room<WorldState>}){
 const open=useStore(s=>s.inventoryOpen);
 const toggle=useStore(s=>s.toggleInventory);
 const token=useStore(s=>s.token);
 const character=useStore(s=>s.characters?.find(c=>c.id===s.characterId));
 const [legacy,setLegacy]=useState(false);
 const [featureNotice,setFeatureNotice]=useState("");
 const [gold,setGold]=useState<number|undefined>(undefined);
 const [progress,setProgress]=useState<{level:number;xp:number}|undefined>(undefined);
 useEffect(()=>{if(!open)return;const refresh=()=>{const me=room.state.players.get(room.sessionId);setGold(me?.zeny);if(me?.drakRulesLevel)setProgress(old=>old?.level===me.drakRulesLevel&&old.xp===me.exp?old:{level:me.drakRulesLevel,xp:me.exp});};refresh();const id=setInterval(refresh,200);return()=>clearInterval(id);},[room,open]);
 useEffect(()=>room.onMessage("drakPrivateGear",v=>{
   const gear=readDrakGear(v?.gear),state=useStore.getState();
   if(!gear||v?.characterId!==state.characterId)return;
   state.setCharacters((state.characters??[]).map(c=>c.id===v.characterId&&(!c.drakGear||gear.revision>c.drakGear.revision)?{...c,drakGear:gear}:c));
 }),[room]);
 useEffect(()=>{
  const offProfile=room.onMessage("drakPrivateProfile",v=>{
   const state=useStore.getState();
   if(!v||v.characterId!==state.characterId)return;
   const profile=readDrakProfile(JSON.stringify(v.profile));
   if(profile){state.setCharacters((state.characters??[]).map(c=>c.id===v.characterId?{...c,drakProfile:profile,level:profile.level}:c));return;}
   const character=state.characters?.find(c=>c.id===v.characterId);
   const wizard=character?.drakGear&&readWizardProfile(JSON.stringify(v.profile),character.drakGear);
   if(wizard)state.setCharacters((state.characters??[]).map(c=>c.id===v.characterId&&(!c.drakWizardProfile||wizard.spells.revision>=c.drakWizardProfile.spells.revision)?{...c,drakWizardProfile:wizard,level:wizard.level}:c));
  });
  const offResult=room.onMessage("drakFeatureResult",v=>setFeatureNotice(typeof v?.text==="string"?v.text:"Feature choice unavailable."));
  return()=>{offProfile?.();offResult?.();};
 },[room]);
 useEffect(()=>{if(open){setFeatureNotice("");room.send("drakProfileRequest",{});}},[room,open]);
 const useDrak=!!(character?.drakGear&&(character.drakProfile||character.drakWizardProfile)&&token)&&!legacy;
 useEffect(()=>{if(!open)setLegacy(false);},[open]);
 useExclusiveModal("inventory",open&&useDrak,()=>{if(useStore.getState().inventoryOpen)toggle();});
 useEffect(()=>{
   if(!useDrak)return;
   function key(e:KeyboardEvent){
     if(["INPUT","TEXTAREA","SELECT"].includes((e.target as HTMLElement)?.tagName))return;
     if(keyEq(e,"i")&&!e.repeat)toggle();
   }
   window.addEventListener("keydown",key);
   return ()=>window.removeEventListener("keydown",key);
 },[useDrak,toggle]);
 if(!useDrak)return <Inventory room={room} legacyNotice={legacy}/>;
 if(!open||!character||!token)return null;
 return <div className="drak-world-inventory du-world" role="dialog" aria-label="Character and inventory" aria-modal="true" data-no-screen-joy onPointerDown={e=>e.stopPropagation()}>
  <Suspense fallback={<div className="drak-frame p-4">Opening character &amp; inventory… <button onClick={toggle}>Close</button></div>}>
   <DrakInventory room={room} key={character.id} character={character} token={token} gold={gold} progress={progress} featureNotice={featureNotice} onFeatureChoice={choice=>{setFeatureNotice("Saving choice…");room.send("drakFeatureChoice",choice);}} onClose={toggle} onLegacy={()=>setLegacy(true)}
     onUpdate={gear=>{const state=useStore.getState();state.setCharacters((state.characters??[]).map(c=>c.id===character.id&&(!c.drakGear||gear.revision>=c.drakGear.revision)?{...c,drakGear:gear}:c));}}/>
  </Suspense>
 </div>;
}
