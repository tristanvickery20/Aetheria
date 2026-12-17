import {useEffect,useRef,useState} from "react";
import {useStore} from "../store";
import {GothicActionButton,type GothicActionIcon} from "./GothicActionButton";
import {buildPlacementReason,buildReceiptReady} from "./drakMobileConstruction";
import type {Room} from "colyseus.js";
import {createBuildPreviewPublisher,setBuildAiming,getBuildAimDirection} from "../scene/drakBuildPreview";
import {DRAK_BUILD_KITS,DRAK_BUILD_GRID,drakAimPlacement,drakBuildWorldContext,planDrakBuildKit,readBuildProjection,drakBuildTransform,drakBuildObstacles,type BuildPiece,type BuildKind,type BuildEdge,type GearStateV1,type DrakItemId,type WorldState} from "@game/shared";
function BuildButton({label,icon,disabled,action,pressed,primary=false}:{label:string;icon:string;disabled?:boolean;action:()=>void;pressed?:boolean;primary?:boolean}){
 const art:GothicActionIcon=primary?"place":label==="Rotate"?"rotate":label.includes("snap")?"snap":label==="Cancel"?"cancel":"near-far";
 return <GothicActionButton primary={primary} label={label} icon={art} disabled={disabled} pressed={pressed} onAction={action} className={"drak-build-button"+(primary?" drak-build-confirm":"")}/>;
}
export function DrakBuildControls({room,gear,itemId,ownerId,aiming=false,compact=false,blocked=false,onCancel}:{room:Room<WorldState>;gear:GearStateV1;itemId:DrakItemId;ownerId:string;aiming?:boolean;compact?:boolean;blocked?:boolean;onCancel?:()=>void}){
 const kind=(Object.keys(DRAK_BUILD_KITS) as BuildKind[]).find(k=>DRAK_BUILD_KITS[k]===itemId);
 const [edge,setEdge]=useState<BuildEdge>("north"),[support,setSupport]=useState(""),[dx,setDx]=useState(0),[dz,setDz]=useState(0);
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[,refresh]=useState(0);
 const [distance,setDistance]=useState(4),[rotation,setRotation]=useState(0);
 const [locked,setLocked]=useState<{x:number;z:number}|null>(null);
 const [receipt,setReceipt]=useState<{revision:number;structureId:string}|null>(null);
 const [uncertain,setUncertain]=useState<number|null>(null);
 const [publisher]=useState(createBuildPreviewPublisher);
 useEffect(()=>{if(!kind||!aiming)return;setBuildAiming(true);return()=>setBuildAiming(false);},[kind,aiming]);
 const request=useRef(""),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(!kind)return;const id=setInterval(()=>refresh(n=>n+1),aiming?150:500);return()=>clearInterval(id);},[kind,aiming]);
 useEffect(()=>{
  if(!kind)return;
  const off=room.onMessage("drakBuildResult",v=>{
   if(v?.requestId!==request.current)return;
   request.current="";if(timer.current)clearTimeout(timer.current);setBusy(false);
   if(compact&&v.ok&&Number.isSafeInteger(v.gearRevision)&&typeof v.structureId==="string"){setReceipt({revision:v.gearRevision,structureId:v.structureId});setLocked(null);}
   setNotice(v.ok?"Piece placed and saved.":compact?buildPlacementReason(String(v.reason??"invalid")):String(v.reason??"Placement failed"));
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);};
 },[room,kind,compact]);
 const me=room.state.players.get(room.sessionId);
 const available=!!me&&room.state.mapId==="field";
 const position=me?.pos??{x:0,z:0};
 const pieces=Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p);
 const choices=pieces.filter(p=>p.ownerId===ownerId&&p.kind===(kind==="door"?"doorway":"foundation")&&Math.hypot(p.ix*DRAK_BUILD_GRID-position.x,p.iz*DRAK_BUILD_GRID-position.z)<10);
 const base=choices.find(p=>p.id===support);
 const manualPlacement=kind==="foundation"&&!base?{kind,ix:Math.round(position.x/DRAK_BUILD_GRID)+dx,iz:Math.round(position.z/DRAK_BUILD_GRID)+dz}:{kind,supportId:base?.id??"",edge};
 // Local validation is advisory; server owns position, occupancy and terrain.
 const world=drakBuildWorldContext(ownerId,room.state.mapId,position);
 const ctx={...world,actorBlocked:(piece:Omit<BuildPiece,"id">)=>drakBuildObstacles(piece).some(o=>Array.from(room.state.players.values()).some(a=>!a.dead&&Math.hypot(a.pos.x-o.x,a.pos.z-o.z)<o.r+.3))};
 const direction=getBuildAimDirection()??{x:Math.sin(me?.rotY??0),z:Math.cos(me?.rotY??0)};
 const aimPoint={x:position.x+direction.x*distance,z:position.z+direction.z*distance};
 const aim=kind&&aiming?drakAimPlacement(kind,compact&&locked?locked:aimPoint,pieces,ctx,rotation):null;
 const placement=aiming?aim?.command??null:manualPlacement;
 const cmd={placement,gearRevision:gear.revision};
 const plan=planDrakBuildKit(cmd,gear,pieces,ctx);
 const t=plan.ok?drakBuildTransform(plan.piece):null;
 const waiting=compact&&(busy||!buildReceiptReady(receipt,gear.revision,pieces.map(p=>p.id))||(uncertain!==null&&gear.revision<=uncertain));
 const unavailable=compact&&(blocked||!me||me.dead||me.hp<=0||me.drakInCombat||!!me.drakRestKind||me.mounted||me.flying);
 const preview=kind&&available&&!me?.dead&&!me?.drakInCombat&&!unavailable?(plan.ok?plan.piece:aim?.ghost??null):null;
 // Publish a replacement directly; only release this publisher on unmount.
 useEffect(()=>()=>publisher.clear(),[publisher]);
 useEffect(()=>{publisher.publish(preview,plan.ok&&!waiting);},[publisher,JSON.stringify(preview),plan.ok,waiting]);
 if(!kind)return null;
 function confirm(){
  if(request.current||!plan.ok||!me||me.dead||me.drakInCombat||unavailable||waiting)return;
  if(compact){
   const s=useStore.getState(),live=room.state.players.get(room.sessionId),liveGear=s.characters?.find(c=>c.id===ownerId)?.drakGear;
   if(!live||!liveGear||liveGear.revision!==gear.revision||s.inventoryOpen||s.activeNpcId||document.querySelector(".drak-mode-dialog:modal")||live.dead||live.hp<=0||live.drakInCombat||live.drakRestKind||live.mounted||live.flying)return;
   const livePieces=Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p);
   const fresh=planDrakBuildKit(cmd,liveGear,livePieces,{...ctx,...drakBuildWorldContext(ownerId,room.state.mapId,live.pos)});
   if(!fresh.ok||JSON.stringify(fresh.piece)!==JSON.stringify(plan.piece)){setNotice("Aim changed. Check preview.");return;}
  }
  const id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  request.current=id;setBusy(true);setNotice("Placing…");
  timer.current=setTimeout(()=>{if(request.current===id){request.current="";setBusy(false);if(compact)setUncertain(gear.revision);setNotice(compact?"Result unavailable. Check saved kits.":"Result unavailable. Check your saved kit before retrying.");}},10000);
  room.send("drakPlace",{...cmd,requestId:id});
 }
 if(compact){
  const qty=gear.bag[itemId]??0,rotate=kind==="wall"||kind==="doorway";
  const valid=available&&!unavailable&&!waiting&&plan.ok;
  const feedback=waiting?"Waiting for saved placement":unavailable?(me?.drakInCombat?"Combat · placement paused":"Building unavailable"):!available?"Field only":qty===0?"No kits left":!aim?"Aim at a nearby owned support":!plan.ok?buildPlacementReason(plan.reason):"Ready to place";
  const disabled=!!waiting||!!unavailable||!available||qty===0;
  return <div className="drak-build-arc" role="group" aria-label="Construction placement" data-no-screen-joy>
   <BuildButton label="Rotate" icon="↻" disabled={disabled||!rotate} action={()=>setRotation(r=>(r+1)%4)}/>
   <BuildButton label={locked?"Unlock snap":"Lock snap"} icon={locked?"🔒":"⌖"} pressed={!!locked} disabled={disabled||(!locked&&!aim)} action={()=>setLocked(v=>v?null:aimPoint)}/>
   <BuildButton label="Near" icon="−" disabled={disabled||distance<=2} action={()=>{setLocked(null);setDistance(d=>Math.max(2,d-1));}}/>
   <BuildButton label="Far" icon="+" disabled={disabled||distance>=6} action={()=>{setLocked(null);setDistance(d=>Math.min(6,d+1));}}/>
   <BuildButton label="Cancel" icon="×" action={()=>onCancel?.()}/>
   <BuildButton label="Place" icon="✓" primary disabled={!valid} action={confirm}/>
   <div className="drak-build-status" role="status" data-valid={valid?"true":"false"} data-kind={kind} data-distance={distance} data-rotation={rotation} data-locked={!!locked} data-reason={valid?"ready":unavailable?"unavailable":waiting?"waiting":!available?"map":qty===0?"kit_required":!aim?"support":!plan.ok?plan.reason:"unavailable"}><strong>{kind==="roof"?"Ceiling / roof":kind} · {qty} left · {distance}m</strong><span>{feedback}{notice&&notice!=="Placing…"?" · "+notice:""}</span></div>
  </div>;
 }
 if(!available||!me)return <p>Building is available in the field.</p>;
 const options=[-1,0,1];
 return <div className="di-inspect"><h2>Place {kind}</h2>
  {aiming?<><p>Turn the camera to aim. Green = valid, red = blocked. Move closer if needed.</p><div className="drak-aim-actions"><button disabled={busy||distance<=2} onClick={()=>setDistance(d=>Math.max(2,d-1))}>Near</button><span>{distance} m</span><button disabled={busy||distance>=6} onClick={()=>setDistance(d=>Math.min(6,d+1))}>Far</button>{(kind==="wall"||kind==="doorway")&&<button disabled={busy} onClick={()=>setRotation(r=>(r+1)%4)}>Rotate edge</button>}</div></>:<><p>Choose a grid cell or snap to your nearby foundation. The server rechecks placement.</p>
  <label>Support <select value={support} onChange={e=>setSupport(e.target.value)}><option value="">{kind==="foundation"?"New foundation":"Choose a support"}</option>{choices.map(p=><option key={p.id} value={p.id}>{p.kind} ({p.ix*4}, {p.iz*4}) {p.edge??""}</option>)}</select></label>
  {kind==="foundation"&&!base?<div><label>East/west <select value={dx} onChange={e=>setDx(Number(e.target.value))}>{options.map(n=><option key={n} value={n}>{n}</option>)}</select></label><label>North/south <select value={dz} onChange={e=>setDz(Number(e.target.value))}>{options.map(n=><option key={n} value={n}>{n}</option>)}</select></label></div>:kind!=="roof"&&kind!=="door"&&kind!=="workbench"&&kind!=="campfire"&&kind!=="storage"&&kind!=="forge"&&<label>Edge <select value={edge} onChange={e=>setEdge(e.target.value as BuildEdge)}>{["north","east","south","west"].map(e=><option key={e}>{e}</option>)}</select></label>}
  </>}
  <p>{t?"Placement at "+t.x+", "+t.z:aiming&&!aim?"Aim at a nearby owned support":"Cannot place: "+(!plan.ok?plan.reason:"invalid")}</p>
  {kind==="door"&&<p>Doors start open. Click or tap your placed door to open or close it.</p>}
  <button disabled={busy||!plan.ok||me.dead||me.drakInCombat} onClick={confirm}>Place one kit</button>
  <p role="status">{notice}</p>
 </div>;
}
