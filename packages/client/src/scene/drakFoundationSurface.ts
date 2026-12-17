import type {Room} from "colyseus.js";
import {drakFoundationSurface,drakTerrain,type WorldState} from "@game/shared";
// Foundation coordinates/heights are immutable after placement. Refresh the
// per-room index on structure count changes or a bounded reconciliation tick.
// No full structure scan for each actor/frame, no change to terrain samples.
type Index={mapId:string;count:number;checked:number;decks:Map<string,number>};
const indexes=new WeakMap<Room<WorldState>,Index>();
export function buildingSurfaceHeight(room:Room<WorldState>,x:number,z:number){
 const mapId=room.state.mapId,ground=drakTerrain.groundHeight(mapId,x,z);
 if(mapId!=="field")return ground;
 const count=room.state.structures.length,now=performance.now();
 let index=indexes.get(room);
 if(!index||index.mapId!==mapId||index.count!==count||now-index.checked>500){
  const decks=new Map<string,number>();
  for(const p of room.state.structures){if(p.buildKind==="foundation"&&Number.isFinite(p.y))decks.set(p.ix+":"+p.iz,p.y);}
  index={mapId,count,checked:now,decks};indexes.set(room,index);
 }
 return drakFoundationSurface(index.decks,x,z,ground);
}
