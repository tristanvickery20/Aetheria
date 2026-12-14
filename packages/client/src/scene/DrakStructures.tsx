import {useEffect,useState,useRef} from "react";
import type {Room} from "colyseus.js";
import {readBuildProjection,drakBuildTransform,DRAK_BUILD_GRID,DRAK_BUILD_HEIGHT,type BuildPiece,type WorldState} from "@game/shared";
/** Original placeholder geometry. Bounded local rendering, no per-frame state. */
export function DrakStructures({room}:{room:Room<WorldState>}){
 const [pieces,setPieces]=useState<BuildPiece[]>([]),last=useRef("");
 useEffect(()=>{
  const refresh=()=>{
   const me=room.state.players.get(room.sessionId);
   const next=me&&room.state.mapId==="field"?Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p).filter(p=>{const t=drakBuildTransform(p);return Math.hypot(t.x-me.pos.x,t.z-me.pos.z)<=40;}):[];
   const key=next.map(p=>p.id).join("|");if(last.current!==key){last.current=key;setPieces(next);}
  };
  refresh();const id=setInterval(refresh,400);return()=>clearInterval(id);
 },[room]);
 const w=DRAK_BUILD_GRID,h=DRAK_BUILD_HEIGHT;
 return <group>{pieces.map(p=>{
  const t=drakBuildTransform(p);
  return <group key={p.id} position={[t.x,t.y,t.z]} rotation={[0,t.yaw,0]}>
   {(p.kind==="foundation"||p.kind==="roof")?<mesh position={[0,-.08,0]}><boxGeometry args={[w,.16,w]}/><meshStandardMaterial color="#735134"/></mesh>:
    p.kind==="wall"?<mesh position={[0,h/2,0]}><boxGeometry args={[w,h,.18]}/><meshStandardMaterial color="#8b6846"/></mesh>:
    p.kind==="doorway"?<>{[-1.4,1.4].map(x=><mesh key={x} position={[x,h/2,0]}><boxGeometry args={[1.2,h,.18]}/><meshStandardMaterial color="#8b6846"/></mesh>)}<mesh position={[0,h-.2,0]}><boxGeometry args={[1.6,.4,.18]}/><meshStandardMaterial color="#8b6846"/></mesh></>:
    <mesh position={[0,h/2-.2,0]}><boxGeometry args={[1.55,h-.4,.12]}/><meshStandardMaterial color="#4d3323" transparent opacity={.65}/></mesh>}
  </group>;
 })}</group>;
}
