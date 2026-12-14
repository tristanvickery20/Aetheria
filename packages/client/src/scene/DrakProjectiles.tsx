import {useEffect,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import type {Room} from "colyseus.js";
import type {WorldState} from "@game/shared";
import * as THREE from "three";
import {groundHeight} from "./chunkWorld";

type Flight={ax:number;ay:number;az:number;bx:number;by:number;bz:number;start:number;duration:number};
const CAP=12;
const SPELL_COLORS:Readonly<Record<string,string>>={fire_bolt:"#e68c38",acid_splash:"#89b84d",magic_missile:"#a99cf0"};
const UP=new THREE.Vector3(0,1,0);
/** Bounded visual-only projectile pool. Server has already resolved the hit.
 * No per-frame React updates, mesh creation, or unbounded particles. */
export function DrakProjectiles({room}:{room:Room<WorldState>}){
 const meshes=useRef<(THREE.Mesh|null)[]>([]);
 const flights=useRef<(Flight|null)[]>(Array(CAP).fill(null));
 const cursor=useRef(0);
 const dir=useRef(new THREE.Vector3());
 useEffect(()=>{
  flights.current.fill(null);
  return room.onMessage("drakProjectile",m=>{
   if(!m?.from||!m?.to||![m.from.x,m.from.z,m.to.x,m.to.z].every(Number.isFinite))return;
   const d=Math.hypot(m.to.x-m.from.x,m.to.z-m.from.z);
   if(d>24.01)return;
   const self=room.state.players.get(room.sessionId);
   if(!self||Math.hypot(m.from.x-self.pos.x,m.from.z-self.pos.z)>40)return;
   const index=cursor.current++%CAP;
   flights.current[index]={ax:m.from.x,ay:groundHeight(room.state.mapId,m.from.x,m.from.z)+1.2,az:m.from.z,
    bx:m.to.x,by:groundHeight(room.state.mapId,m.to.x,m.to.z)+.65,bz:m.to.z,start:performance.now(),duration:Math.max(100,Math.min(450,d*20))};
   const mesh=meshes.current[index];if(mesh){const color=typeof m.spellId==="string"&&Object.hasOwn(SPELL_COLORS,m.spellId)?SPELL_COLORS[m.spellId]:null;mesh.scale.set(color?3:1,color?.length? .45:m.bolt?.65:1,color?3:1);(mesh.material as THREE.MeshBasicMaterial).color.set(color??"#bca17b");}
  });
 },[room]);
 useFrame(()=>{
  const now=performance.now();
  for(let i=0;i<CAP;i++){
   const mesh=meshes.current[i],f=flights.current[i];if(!mesh)continue;
   if(!f){mesh.visible=false;continue;}
   const t=(now-f.start)/f.duration;
   if(t>=1){flights.current[i]=null;mesh.visible=false;continue;}
   mesh.visible=true;mesh.position.set(f.ax+(f.bx-f.ax)*t,f.ay+(f.by-f.ay)*t,f.az+(f.bz-f.az)*t);
   dir.current.set(f.bx-f.ax,f.by-f.ay,f.bz-f.az).normalize();mesh.quaternion.setFromUnitVectors(UP,dir.current);
  }
 });
 return <group>{Array.from({length:CAP},(_,i)=><mesh key={i} visible={false} ref={el=>{meshes.current[i]=el;}}><cylinderGeometry args={[.025,.025,.65,5]}/><meshBasicMaterial color="#bca17b"/></mesh>)}</group>;
}
