import {useEffect,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {createBuildPreviewPublisher,setBuildAiming,getBuildAimDirection} from "../scene/drakBuildPreview";
import {DRAK_BUILD_KITS,DRAK_BUILD_GRID,drakAimPlacement,drakBuildWorldContext,planDrakBuildKit,readBuildProjection,drakBuildTransform,type BuildPiece,type BuildKind,type BuildEdge,type GearStateV1,type DrakItemId,type WorldState} from "@game/shared";
export function DrakBuildControls({room,gear,itemId,ownerId,aiming=false}:{room:Room<WorldState>;gear:GearStateV1;itemId:DrakItemId;ownerId:string;aiming?:boolean}){
 const kind=(Object.keys(DRAK_BUILD_KITS) as BuildKind[]).find(k=>DRAK_BUILD_KITS[k]===itemId);
 const [edge,setEdge]=useState<BuildEdge>("north"),[support,setSupport]=useState(""),[dx,setDx]=useState(0),[dz,setDz]=useState(0);
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[,refresh]=useState(0);
 const [distance,setDistance]=useState(4),[rotation,setRotation]=useState(0);
 const [publisher]=useState(createBuildPreviewPublisher);
 useEffect(()=>{if(!kind||!aiming)return;setBuildAiming(true);return()=>setBuildAiming(false);},[kind,aiming]);
 const request=useRef(""),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(!kind)return;const id=setInterval(()=>refresh(n=>n+1),aiming?150:500);return()=>clearInterval(id);},[kind,aiming]);
 useEffect(()=>{
  if(!kind)return;
  const off=room.onMessage("drakBuildResult",v=>{
   if(v?.requestId!==request.current)return;
   request.current="";if(timer.current)clearTimeout(timer.current);setBusy(false);
   setNotice(v.ok?"Piece placed and saved.":String(v.reason??"Placement failed"));
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);};
 },[room,kind]);
 const me=room.state.players.get(room.sessionId);
 const available=!!me&&room.state.mapId==="field";
 const position=me?.pos??{x:0,z:0};
 const pieces=Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p);
 const choices=pieces.filter(p=>p.ownerId===ownerId&&p.kind===(kind==="door"?"doorway":"foundation")&&Math.hypot(p.ix*DRAK_BUILD_GRID-position.x,p.iz*DRAK_BUILD_GRID-position.z)<10);
 const base=choices.find(p=>p.id===support);
 const manualPlacement=kind==="foundation"&&!base?{kind,ix:Math.round(position.x/DRAK_BUILD_GRID)+dx,iz:Math.round(position.z/DRAK_BUILD_GRID)+dz}:{kind,supportId:base?.id??"",edge};
 // Local validation is advisory; server owns position, occupancy and terrain.
 const ctx=drakBuildWorldContext(ownerId,room.state.mapId,position);
 const direction=getBuildAimDirection()??{x:Math.sin(me?.rotY??0),z:Math.cos(me?.rotY??0)};
 const aim=kind&&aiming?drakAimPlacement(kind,{x:position.x+direction.x*distance,z:position.z+direction.z*distance},pieces,ctx,rotation):null;
 const placement=aiming?aim?.command??null:manualPlacement;
 const cmd={placement,gearRevision:gear.revision};
 const plan=planDrakBuildKit(cmd,gear,pieces,ctx);
 const t=plan.ok?drakBuildTransform(plan.piece):null;
 const preview=kind&&available&&!me?.dead&&!me?.drakInCombat?(plan.ok?plan.piece:aim?.ghost??null):null;
 // Publish a replacement directly; only release this publisher on unmount.
 useEffect(()=>()=>publisher.clear(),[publisher]);
 useEffect(()=>{publisher.publish(preview,plan.ok);},[publisher,JSON.stringify(preview),plan.ok]);
 if(!kind)return null;
 if(!available||!me)return <p>Building is available in the field.</p>;
 const options=[-1,0,1];
 return <div className="di-inspect"><h2>Place {kind}</h2>
  {aiming?<><p>Turn the camera to aim. Green = valid, red = blocked. Move closer if needed.</p><div className="drak-aim-actions"><button disabled={busy||distance<=2} onClick={()=>setDistance(d=>Math.max(2,d-1))}>Near</button><span>{distance} m</span><button disabled={busy||distance>=6} onClick={()=>setDistance(d=>Math.min(6,d+1))}>Far</button>{(kind==="wall"||kind==="doorway")&&<button disabled={busy} onClick={()=>setRotation(r=>(r+1)%4)}>Rotate edge</button>}</div></>:<><p>Choose a grid cell or snap to your nearby foundation. The server rechecks placement.</p>
  <label>Support <select value={support} onChange={e=>setSupport(e.target.value)}><option value="">{kind==="foundation"?"New foundation":"Choose a support"}</option>{choices.map(p=><option key={p.id} value={p.id}>{p.kind} ({p.ix*4}, {p.iz*4}) {p.edge??""}</option>)}</select></label>
  {kind==="foundation"&&!base?<div><label>East/west <select value={dx} onChange={e=>setDx(Number(e.target.value))}>{options.map(n=><option key={n} value={n}>{n}</option>)}</select></label><label>North/south <select value={dz} onChange={e=>setDz(Number(e.target.value))}>{options.map(n=><option key={n} value={n}>{n}</option>)}</select></label></div>:kind!=="roof"&&kind!=="door"&&kind!=="workbench"&&kind!=="campfire"&&kind!=="storage"&&kind!=="forge"&&<label>Edge <select value={edge} onChange={e=>setEdge(e.target.value as BuildEdge)}>{["north","east","south","west"].map(e=><option key={e}>{e}</option>)}</select></label>}
  </>}
  <p>{t?"Placement at "+t.x+", "+t.z:aiming&&!aim?"Aim at a nearby owned support":"Cannot place: "+(!plan.ok?plan.reason:"invalid")}</p>
  {kind==="door"&&<p>Doors start open. Click or tap your placed door to open or close it.</p>}
  <button disabled={busy||!plan.ok||me.dead||me.drakInCombat} onClick={()=>{
    if(request.current||!plan.ok||me.dead||me.drakInCombat)return;
    const id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
    request.current=id;setBusy(true);setNotice("Placing…");
    timer.current=setTimeout(()=>{if(request.current===id){request.current="";setBusy(false);setNotice("Result unavailable. Check your saved kit before retrying.");}},10000);
    room.send("drakPlace",{...cmd,requestId:id});
  }}>Place one kit</button>
  <p role="status">{notice}</p>
 </div>;
}
