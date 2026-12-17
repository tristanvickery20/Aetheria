import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {DRAK_TAME_FEED_MS,DRAK_TAME_REACH,type WorldState} from "@game/shared";
import {useStore} from "../store";
import {GothicActionButton,type GothicActionIcon} from "./GothicActionButton";
import {tameInteraction,tameFailure,canOpenTamingPanel,nearbyTameTarget,type TameAction} from "./drakMobileTaming";
import {DrakTamingPanel} from "./DrakTamingPanel";

function TameButton({label,icon,berry=false,primary=false,disabled=false,activate}:{label:string;icon:string;berry?:boolean;primary?:boolean;disabled?:boolean;activate:()=>void}){
 const art:GothicActionIcon=label==="Subdue"?"subdue":label==="Feed"?(berry?"feed-berry":"feed"):label==="Inspect"||label==="Target nearby"?"inspect":"cancel";
 return <GothicActionButton primary={primary} label={label} caption={label==="Target nearby"?"Target":label==="Cancel target"?"Cancel":label} icon={art} disabled={disabled} onAction={activate} className={"drak-tame-button"+(primary?" drak-tame-primary":"")}/>;
}
type Pending={id:string;action:TameAction;name:string;sentAt:number};
type Notice={id:string;text:string;owned?:boolean;until:number};
export function MobileTamingActions({room,active,blocked}:{room:Room<WorldState>;active:boolean;blocked:boolean}){
 const id=useStore(s=>s.targetMonsterId);
 const gear=useStore(s=>s.characters?.find(c=>c.id===s.characterId)?.drakGear);
 const modal=useStore(s=>!!s.activeModal||!!s.activeNpcId||s.inventoryOpen);
 const [notice,setNotice]=useState<Notice|null>(null);
 const [,refresh]=useState(0);
 useEffect(()=>{if(!active)return;const timer=setInterval(()=>refresh(n=>n+1),100);return()=>clearInterval(timer);},[active]);
 const [panelId,setPanelId]=useState<string|null>(null);
 const [panelKind,setPanelKind]=useState<"Chicken"|"Wolf">("Wolf");
 const [waiting,setWaiting]=useState(false),[revision,setRevision]=useState<number|null>(null);
 const [digest,setDigest]=useState<{id:string;until:number}|null>(null),[recover,setRecover]=useState(0);
 const pending=useRef<Pending|null>(null);
 // The existing ContextBar refresh supplies the live creature projection.
 useEffect(()=>{
  pending.current=null;setWaiting(false);setRevision(null);setNotice(null);setDigest(null);setRecover(0);setPanelId(null);
  const receive=(action:TameAction,v:any)=>{
   const p=pending.current;
   if(!p||p.action!==action||v?.monsterId!==p.id)return;
   pending.current=null;setWaiting(false);
   const now=Date.now();
   if(!v.ok){
    if(v.reason==="digesting")setDigest({id:p.id,until:now+DRAK_TAME_FEED_MS});
    setNotice({id:p.id,text:tameFailure(String(v.reason))+(v.reason==="range"&&Number.isFinite(v.distance)?" · "+v.distance.toFixed(2)+"m":""),until:now+5500});return;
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
 const canOpen=active&&canOpenTamingPanel(actor,target,gear,room.state.mapId,blocked||modal);
 useLayoutEffect(()=>{
  if(!active||blocked||modal||!actor||actor.dead){if(panelId)setPanelId(null);return;}
  if(panelId&&id&&id!==panelId){setPanelId(null);return;}
  if(panelId&&!id&&!notice?.owned&&!pending.current)setPanelId(null);
 },[active,blocked,modal,!!actor,actor?.dead,panelId,id,notice?.owned]);
 function closePanel(){setPanelId(null);}
 const nearby=active&&!blocked&&!modal&&!id?nearbyTameTarget(actor,room.state.monsters.values()):null;
 function selectNearby(){const s=useStore.getState(),me=room.state.players.get(room.sessionId);if(!active||blocked||s.inventoryOpen||s.activeModal||s.activeNpcId||document.querySelector(".drak-mode-dialog:modal"))return;const next=nearbyTameTarget(me,room.state.monsters.values());if(next){s.setTarget(next);setNotice(null);}}
 const panelTarget=panelId?room.state.monsters.get(panelId):undefined;
 const panelOwned=!!(panelId&&notice?.id===panelId&&notice.owned);
 const panelState=tameInteraction(actor,panelTarget,gear,room.state.mapId,blocked||modal||id!==panelId,waiting||syncing,!!digest&&digest.id===panelId&&digest.until>now,recover>now);
 function activate(fromPanel=false){
  const s=useStore.getState(),liveGear=s.characters?.find(c=>c.id===s.characterId)?.drakGear,me=room.state.players.get(room.sessionId),targetId=s.targetMonsterId;
  if(!active||blocked||s.inventoryOpen||s.activeModal||s.activeNpcId||pending.current||!liveGear||!targetId||targetId!==state.targetId||document.querySelector(".drak-mode-dialog:modal"))return;
  const fresh=tameInteraction(me,room.state.monsters.get(targetId),liveGear,room.state.mapId,false,revision!==null&&liveGear.revision<revision,!!digest&&digest.id===targetId&&digest.until>Date.now(),recover>Date.now());
  if(!fresh.available||fresh.action!==state.action||fromPanel&&(targetId!==panelId||fresh.action!=="feed")){setNotice({id:targetId,text:fresh.reason||"Target changed · inspect again",until:Date.now()+3500});return;}
  pending.current={id:targetId,action:fresh.action,name:fresh.name,sentAt:Date.now()};setWaiting(true);setNotice(null);
  if(fresh.action==="subdue")room.send("drakSubdue",{monsterId:targetId});
  else room.send("feedAnimal",{monsterId:targetId,gearRevision:liveGear.revision});
 }
 function cancel(){useStore.getState().setTarget(null);setNotice(null);setPanelId(null);}
 if(!active)return null;
 // A pending command is never replayed or locally refunded. Only its matching
 // server receipt (or reconnect) releases the command lock.
 const status=pending.current&&now-pending.current.sentAt>10000?"No receipt yet · Reconnect to reconcile":currentNotice?.owned?"Taming complete":state.reason|| (state.action==="subdue"?"Ready to Subdue":"Ready to feed");
 return <><div className="drak-tame-arc" role="group" aria-label="Taming actions" data-no-screen-joy>
  <TameButton label={id?"Cancel target":"Target nearby"} icon={id?"×":"⌕"} disabled={blocked||modal||(!id&&!nearby)} activate={id?cancel:selectNearby}/>
  <TameButton label="Inspect" icon="⌕" disabled={!canOpen} activate={()=>{if(canOpen&&id){setPanelKind(state.name==="Chicken"?"Chicken":"Wolf");setPanelId(id);}}}/>
  <TameButton key={(state.targetId??"none")+state.action} label={state.action==="subdue"?"Subdue":"Feed"} icon={state.action==="subdue"?"✊":"+"} berry={state.name==="Chicken"} primary disabled={!state.available} activate={()=>activate()}/>
  <div className="drak-tame-status" role="status" data-creature={state.name} data-targeted={!!state.targetId} data-notice={!!currentNotice} data-unconscious={state.unconscious} data-progress={state.progress} data-food={state.quantity} data-in-range={state.inRange} data-distance={state.distance??""}>
   {state.targetId&&<><span className="drak-tame-food">{state.foodLabel}: {state.quantity} · 1/feed</span><span className="drak-tame-distance" data-in-range={state.inRange}>{state.distance?.toFixed(2)??"—"} / {DRAK_TAME_REACH}m{state.inRange&&state.action==="feed"&&state.name==="Chicken"&&(state.distance??0)>2?" · approach closer":""}</span></>}
   <span className="drak-tame-reason">{status}</span>{currentNotice&&<strong data-owned={!!currentNotice.owned}>{currentNotice.text}</strong>}
  </div>
 </div>
 {panelId&&gear&&<DrakTamingPanel key={panelId} gear={gear} food={panelKind==="Wolf"?"wolf_meat":"berry"} name={panelKind} hp={panelTarget&&!panelTarget.dead?panelTarget.hp:null} maxHp={panelTarget?.maxHp??null} unconscious={!!panelTarget?.drakSubdued&&!panelTarget.dead} torpor={panelTarget?.drakTorpor??null} progress={panelState.progress} quantity={gear.bag[panelKind==="Wolf"?"wolf_meat":"berry"]??0} available={panelState.available&&panelState.action==="feed"&&!panelOwned} distance={panelState.distance} passive={panelKind==="Chicken"} status={panelOwned?"Taming complete":pending.current&&now-pending.current.sentAt>10000?"No receipt yet · Reconnect to reconcile":panelState.reason||(panelState.action==="subdue"?"Close to subdue":"Ready to feed")} notice={notice?.id===panelId&&(panelOwned||notice.until>now)?notice.text:""} owned={panelOwned} onFeed={()=>activate(true)} onClose={closePanel}/>}
 </>;
}
