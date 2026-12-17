import {useEffect,useState,useRef,useSyncExternalStore} from "react";
import type {Room} from "colyseus.js";
import {readBuildProjection,drakBuildTransform,DRAK_BUILD_GRID,DRAK_BUILD_HEIGHT,drakFoundationDepth,drakTerrain,type BuildPiece,type WorldState} from "@game/shared";
import {getBuildPreview,subscribeBuildPreview} from "./drakBuildPreview";
function PieceMesh({piece:p,ghost=false,valid=true,onDoor}:{piece:Omit<BuildPiece,"id">;ghost?:boolean;valid?:boolean;onDoor?:()=>void}){
 const t=drakBuildTransform(p),w=DRAK_BUILD_GRID,h=DRAK_BUILD_HEIGHT;
 const depth=p.kind==="foundation"?drakFoundationDepth(p.ix,p.iz,p.y,(x,z)=>drakTerrain.groundHeight("field",x,z)):.16;
 const material=(color:string)=><meshStandardMaterial color={ghost?(valid?"#55d688":"#e85a54"):color} transparent={ghost} opacity={ghost?.55:1} depthWrite={!ghost} emissive={ghost?(valid?"#187e40":"#9c1717"):"#000000"} emissiveIntensity={ghost?.5:0} polygonOffset={ghost} polygonOffsetFactor={ghost?-2:0}/>;
 return <group name={ghost?"drak-build-ghost":("drak-structure-"+p.slot)} position={[t.x,t.y,t.z]} rotation={[0,t.yaw,0]}>
 {(p.kind==="foundation"||p.kind==="roof")?<mesh position={[0,-depth/2,0]}><boxGeometry args={[w,depth,w]}/>{material("#735134")}</mesh>:
 p.kind==="wall"?<mesh position={[0,h/2,0]}><boxGeometry args={[w,h,.18]}/>{material("#8b6846")}</mesh>:
 p.kind==="doorway"?<>{[-1.4,1.4].map(x=><mesh key={x} position={[x,h/2,0]}><boxGeometry args={[1.2,h,.18]}/>{material("#8b6846")}</mesh>)}<mesh position={[0,h-.2,0]}><boxGeometry args={[1.6,.4,.18]}/>{material("#8b6846")}</mesh></>:
 p.kind==="workbench"?<><mesh position={[0,.82,0]}><boxGeometry args={[1.4,.18,.75]}/>{material("#755031")}</mesh>{[-.55,.55].flatMap(x=>[-.25,.25].map(z=><mesh key={x+":"+z} position={[x,.38,z]}><boxGeometry args={[.13,.76,.13]}/>{material("#4d3323")}</mesh>))}</>:
 p.kind==="storage"?<><mesh position={[0,.25,0]}><boxGeometry args={[1.1,.5,.65]}/>{material("#67452c")}</mesh><mesh position={[0,.53,0]}><boxGeometry args={[1.15,.16,.7]}/>{material("#8b6846")}</mesh><mesh position={[0,.44,.34]}><boxGeometry args={[.15,.17,.05]}/>{material("#b49759")}</mesh></>:
 p.kind==="forge"?<><mesh position={[0,.35,0]}><boxGeometry args={[1.1,.7,.9]}/>{material("#615b56")}</mesh><mesh position={[0,.73,0]}><cylinderGeometry args={[.4,.48,.18,8]}/>{material("#33302c")}</mesh><mesh position={[0,.84,0]}><boxGeometry args={[.55,.07,.55]}/><meshStandardMaterial color={ghost?(valid?"#55d688":"#e85a54"):"#ec8544"} emissive={ghost?"#000000":"#9a3210"} emissiveIntensity={ghost?0:.6} transparent={ghost} opacity={ghost?.45:1}/></mesh></>:
 p.kind==="campfire"?<><mesh position={[0,.14,0]}><cylinderGeometry args={[.56,.58,.28,9]}/>{material("#77736e")}</mesh><mesh position={[0,.43,0]}><coneGeometry args={[.26,.65,7]}/><meshStandardMaterial color={ghost?(valid?"#55d688":"#e85a54"):"#ffad39"} emissive={ghost?"#000000":"#c34e15"} emissiveIntensity={ghost?0:.7} transparent={ghost} opacity={ghost?.45:1}/></mesh></>:
 <group position={[-.78,0,0]} rotation={[0,p.doorOpen!==false?Math.PI/2:0,0]}>
 <mesh position={[.78,h/2-.2,0]} onClick={onDoor?e=>{e.stopPropagation();onDoor();}:undefined}><boxGeometry args={[1.55,h-.4,.12]}/>{material("#4d3323")}</mesh>
 </group>}
 </group>;
}
// Keep aim updates local to the ghost, not the entire placed structure tree.
function BuildGhost({room}:{room:Room<WorldState>}){
 const preview=useSyncExternalStore(subscribeBuildPreview,getBuildPreview);
 return preview&&room.state.mapId==="field"?<PieceMesh piece={preview.piece} ghost valid={preview.valid}/>:null;
}
export function DrakStructures({room}:{room:Room<WorldState>}){
 const [pieces,setPieces]=useState<BuildPiece[]>([]),last=useRef("");
 useEffect(()=>{
  const refresh=()=>{
   const me=room.state.players.get(room.sessionId);
   const next=me&&room.state.mapId==="field"?Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p).filter(p=>{const t=drakBuildTransform(p);return Math.hypot(t.x-me.pos.x,t.z-me.pos.z)<=40;}):[];
   const key=next.map(p=>p.id+":"+p.revision+":"+p.doorOpen).join("|");if(last.current!==key){last.current=key;setPieces(next);}
  };
  refresh();const id=setInterval(refresh,400);return()=>clearInterval(id);
 },[room]);
 return <group>{pieces.map(p=><PieceMesh key={p.id} piece={p} onDoor={p.kind==="door"?()=>room.send("drakDoor",{id:p.id,revision:p.revision??0,open:p.doorOpen===false}):undefined}/>)}
 <BuildGhost room={room}/></group>;
}
