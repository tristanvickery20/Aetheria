import {lazy,Suspense,useEffect,useState} from "react";
import type {Room} from "colyseus.js";
import type {WorldState} from "@game/shared";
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
 const useDrak=!!(character?.drakGear&&character.drakProfile&&token)&&!legacy;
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
 return <div className="drak-world-inventory" role="dialog" aria-modal="true" data-no-screen-joy onPointerDown={e=>e.stopPropagation()}>
  <Suspense fallback={<div className="drak-frame p-4">Opening character &amp; inventory… <button onClick={toggle}>Close</button></div>}>
   <DrakInventory key={character.id} character={character} token={token} onClose={toggle} onLegacy={()=>setLegacy(true)}
     onUpdate={gear=>{const state=useStore.getState();state.setCharacters((state.characters??[]).map(c=>c.id===character.id?{...c,drakGear:gear}:c));}}/>
  </Suspense>
 </div>;
}
