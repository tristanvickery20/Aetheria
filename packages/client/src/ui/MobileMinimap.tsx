import {useEffect,useState} from "react";
import type {Room} from "colyseus.js";
import type {MapId,WorldState} from "@game/shared";
import {Minimap} from "./Minimap";

// Keep query identical to MobileHud.css. Only this small subtree reacts to
// orientation changes, not the world Canvas or its input loop.
const QUERY="(hover: none) and (pointer: coarse) and (orientation: landscape) and (min-width: 568px) and (min-height: 300px)";
export function MobileMinimap({room,mapId}:{room:Room<WorldState>;mapId:MapId}){
 const [enabled,setEnabled]=useState(()=>typeof window!=="undefined"&&window.matchMedia(QUERY).matches);
 useEffect(()=>{
  const media=window.matchMedia(QUERY);
  const sync=()=>setEnabled(media.matches);
  sync();media.addEventListener("change",sync);
  return()=>media.removeEventListener("change",sync);
 },[]);
 return enabled?<div className="drak-mobile-minimap" data-no-screen-joy><Minimap room={room} mapId={mapId}/></div>:null;
}
