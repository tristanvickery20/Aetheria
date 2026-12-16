import {useEffect,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {DRAK_TAME_FEED_MS,type WorldState} from "@game/shared";
import {useStore} from "../store";
import {useCombatPress} from "./useCombatPress";
import {tameInteraction,tameFailure,type TameAction} from "./drakMobileTaming";

function TameButton({label,icon,primary=false,disabled=false,activate}:{label:string;icon:string;primary?:boolean;disabled?:boolean;activate:()=>void}){
 const press=useCombatPress(true,disabled,activate);
 return <button type="button" {...press} disabled={disabled} aria-label={label} className={"drak-tame-button"+(primary?" drak-tame-primary":"")}><span aria-hidden="true">{icon}</span><small>{label}</small></button>;
}
type Pending={id:string;action:TameAction;name:string;sentAt:number};
type Notice={id:string;text:string;owned?:boolean;until:number};
export function MobileTamingActions({room,active,blocked}:{room:Room<WorldState>;active:boolean;blocked:boolean}){
 const id=useStore(s=>s.targetMonsterId);
 const gear=useStore(s=>s.characters?.find(c=>c.id===s.characterId)?.drakGear);
 const modal=useStore(s=>!!s.activeModal||!!s.activeNpcId||s.inventoryOpen);
 const [notice,setNotice]=useState<Notice|null>(null);
 const [waiting,setWaiting]=useState(false),[revision,setRevision]=useState<number|null>(null);
 const [digest,setDigest]=useState<{id:string;until:number}|null>(null),[recover,setRecover]=useState(0);
 const pending=useRef<Pending|null>(null);
 const [tick,setTick]=useState(0);
 useEffect(()=>{if(!active)return;const timer=setInterval(()=>setTick(n=>n+1),200);return()=>clearInterval(timer);},[active]);
 useEffect(()=>{
  pending.current=null;setWaiting(false);setRevision(null);setNotice(null);setDigest(null);setRecover(0);
  const receive=(action:TameAction,v:any)=>{
   const p=pending.current;
   if(!p||p.action!==action||v?.monsterId!==p.id)return;
   pending.current=null;setWaiting(false);
   const now=Date.now();
   if(!v.ok){
    if(v.reason==="digesting")setDigest({id:p.id,until:now+DRAK_TAME_FEED_MS});
    setNotice({id:p.id,text:tameFailure(String(v.reason)),until:now+5500});return;
   }
   if(action==="subdue"){
    if(Number.isFinite(v.remainingMs))setRecover(now+Math.max(0,v.remainingMs));
    setNotice({id:p.id,text:v.subdued?"Wolf unconscious":v.hit?"Torpor increased":"Subdue missed",until:now+4500});return;
   }
   if(Number.isSafeInteger(v.gearRevision))setRevision(v.gearRevision);
   if(v.petId){setDigest(null);setNotice({id:p.id,text:p.name+" tamed · Ownership saved",owned:true,until:now+10000});}
   else{setDigest({id:p.id,until:now+DRAK_TAME_FEED_MS});setNotice({id:p.id,text:"Fed · "+Math.round(v.progress*100)+"% tamed",until:now+5000});}
  };
  const offFeed=room.onMessage("drakTameResult",v=>receive("feed",v));
  const offStrike=room.onMessage("drakSubdueResult",v=>receive("subdue",v));
  return()=>{offFeed?.();offStrike?.();};
 },[room]);
 const now=Date.now(),syncing=revision!==null&&(!gear||gear.revision<revision);
 const actor=room.state.players.get(room.sessionId),target=id?room.state.monsters.get(id):undefined;
 const state=tameInteraction(actor,target,gear,room.state.mapId,blocked||modal,waiting||syncing,!!digest&&digest.id===id&&digest.until>now,recover>now);
 const currentNotice=notice&&notice.until>now&&(notice.owned||notice.id===id)?notice:null;
 function activate(){
  const s=useStore.getState(),liveGear=s.characters?.find(c=>c.id===s.characterId)?.drakGear,me=room.state.players.get(room.sessionId),targetId=s.targetMonsterId;
  if(!active||blocked||s.inventoryOpen||s.activeModal||s.activeNpcId||pending.current||!liveGear||!targetId||targetId!==state.targetId||document.querySelector(".drak-mode-dialog:modal"))return;
  const fresh=tameInteraction(me,room.state.monsters.get(targetId),liveGear,room.state.mapId,false,revision!==null&&liveGear.revision<revision,!!digest&&digest.id===targetId&&digest.until>Date.now(),recover>Date.now());
  if(!fresh.available||fresh.action!==state.action)return;
  pending.current={id:targetId,action:fresh.action,name:fresh.name,sentAt:Date.now()};setWaiting(true);setNotice(null);
  if(fresh.action==="subdue")room.send("drakSubdue",{monsterId:targetId});
  else room.send("feedAnimal",{monsterId:targetId,gearRevision:liveGear.revision});
 }
 function cancel(){useStore.getState().setTarget(null);setNotice(null);}
 if(!active)return null;
 // A pending command is never replayed or locally refunded. Only its matching
 // server receipt (or reconnect) releases the command lock.
 const status=pending.current&&now-pending.current.sentAt>10000?"No receipt yet · Reconnect to reconcile":state.reason|| (state.action==="subdue"?"Ready to Subdue":"Ready to feed");
 return <div className="drak-tame-arc" role="group" aria-label="Taming actions" data-no-screen-joy>
  <TameButton label="Cancel target" icon="×" disabled={!id||blocked||modal} activate={cancel}/>
  <TameButton key={(state.targetId??"none")+state.action} label={state.action==="subdue"?"Subdue":"Feed"} icon={state.action==="subdue"?"✊":"+"} primary disabled={!state.available} activate={activate}/>
  <div className="drak-tame-status" role="status" data-creature={state.name} data-unconscious={state.unconscious} data-progress={state.progress} data-food={state.quantity}>
   {state.targetId&&<><strong>{state.name} · {state.unconscious?"Unconscious":state.name==="Wolf"?"Awake":"Passive"}</strong>
    {state.torpor!==null&&<div className="drak-tame-meter"><span>Torpor {state.torpor}%</span><progress aria-label="Torpor" max={100} value={state.torpor}/></div>}
    <div className="drak-tame-meter"><span>Taming {state.progress}%</span><progress aria-label="Taming progress" max={100} value={state.progress}/></div>
    <span>{state.foodLabel}: {state.quantity} · 1 per feed</span></>}
   <span>{status}</span>{currentNotice&&<strong data-owned={!!currentNotice.owned}>{currentNotice.text}</strong>}
  </div>
 </div>;
}
