import {useCallback,useEffect,useLayoutEffect,useMemo,useReducer,useRef,useState} from "react";
import type {Room} from "colyseus.js";
import {createPortal} from "react-dom";
import {MobileExplorationActions,ActionButtons} from "./TouchControls";
import {GothicActionButton} from "./GothicActionButton";
import {MobileTamingActions} from "./MobileTamingActions";
import {explorationSlotState,potionQuantity} from "./drakMobileExploration";
import {drakItem,drakQuickAction,readDrakGear,drakDisplayedMode,type DrakBarMode,type DrakItemId,type GearStateV1,type WorldState} from "@game/shared";
import {useStore} from "../store";
import {Hotbar} from "./Hotbar";
import {ItemHotbar} from "./ItemHotbar";
import {DrakBuildControls} from "./DrakBuildControls";
import {loadQuickbar} from "./drakQuickbarAssignments";
import {MobileModePicker,useMobileModeLayout} from "./MobileModePicker";
import {initialMobileMode,mobileModeReducer,mobileBarMode} from "./drakMobileModes";
const keys=["1","2","3","4","5","6","7","8","9","0","-","="];
const codes=["Digit1","Digit2","Digit3","Digit4","Digit5","Digit6","Digit7","Digit8","Digit9","Digit0","Minus","Equal"];
export function DrakContextBar({room}:{room:Room<WorldState>}){
 const character=useStore(s=>s.characters?.find(c=>c.id===s.characterId)),token=useStore(s=>s.token),inventoryOpen=useStore(s=>s.inventoryOpen);
 const [,setTick]=useState(0);
 const mobile=useMobileModeLayout();
 useEffect(()=>{const id=setInterval(()=>setTick(n=>n+1),150);return()=>clearInterval(id);},[]);
 const me=room.state.players.get(room.sessionId);
 if(!character?.drakGear||!me?.drakRulesLevel||!token)return <><Hotbar room={room} mobileCombat={mobile&&!me?.drakRulesLevel}/><ItemHotbar room={room}/></>;
 return <Context key={character.id} room={room} id={character.id} gear={character.drakGear} token={token} combat={me.drakInCombat} dead={me.dead} inventoryOpen={inventoryOpen}/>;
}
function MobileQuickbarNotice({notice}:{notice:string}){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{setVisible(!!notice);if(!notice)return;const timer=setTimeout(()=>setVisible(false),4000);return()=>clearTimeout(timer);},[notice]);
 return visible?<span className="drak-mobile-quickbar-notice" role="status">{notice}</span>:null;
}
function Context({room,id,gear,token,combat,dead,inventoryOpen}:{room:Room<WorldState>;id:string;gear:GearStateV1;token:string;combat:boolean;dead:boolean;inventoryOpen:boolean}){
 const automatic:DrakBarMode=combat?"combat":"exploration";
 const [override,setOverride]=useState<DrakBarMode|null>(null);
 const mobile=useMobileModeLayout();
 const [mobileMode,dispatchMode]=useReducer(mobileModeReducer,initialMobileMode);
 const otherModal=useStore(s=>!!s.activeModal||!!s.activeNpcId);
 const modeBlocked=dead||inventoryOpen||otherModal;
 const me=room.state.players.get(room.sessionId);
 const exploring=mobile&&mobileMode.confirmed==="exploration";
 const constructing=mobile&&mobileMode.confirmed==="construction";
 const taming=mobile&&mobileMode.confirmed==="taming";
 const blocked=modeBlocked||!me||!!me.drakRestKind||mobileMode.draft!==null;
 const [slots,setSlots]=useState(()=>loadQuickbar(id,gear));
 const [busy,setBusy]=useState(false);
 const [placing,setPlacing]=useState<DrakItemId|null>(null);
 const [notice,setNotice]=useState("");
 const pending=useRef(false),foodRequest=useRef(""),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const mode=mobile?mobileBarMode(mobileMode.confirmed):drakDisplayedMode(automatic,override);
 useLayoutEffect(()=>{if(!mobile||modeBlocked)dispatchMode({type:"cancel"});},[mobile,modeBlocked]);
 // Combat interrupts placement eligibility, not the player-selected mobile mode or kit.
 useEffect(()=>{setOverride(null);if(combat&&!mobile)setPlacing(null);},[combat,mobile]);
 useEffect(()=>{if(dead||inventoryOpen)setPlacing(null);},[dead,inventoryOpen]);
 useEffect(()=>{if(mobile&&(!constructing||!me||me.drakRestKind||me.mounted||me.flying))setPlacing(null);},[mobile,constructing,!!me,me?.drakRestKind,me?.mounted,me?.flying]);
 useEffect(()=>{
  const fn=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.id===id)setSlots(d.slots);};
  window.addEventListener("drak-quickbar-changed",fn);return()=>window.removeEventListener("drak-quickbar-changed",fn);
 },[id]);
 useEffect(()=>{
  const off=room.onMessage("drakFoodResult",v=>{
   if(!foodRequest.current||v?.requestId!==foodRequest.current)return;
   foodRequest.current="";pending.current=false;setBusy(false);if(timer.current)clearTimeout(timer.current);
   setNotice(v.ok?"Hunger +"+Math.round(v.restored):String(v.reason??"Food unavailable"));
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);};
 },[room]);
 function toggle(){setOverride(mode==="combat"?"exploration":"combat");setPlacing(null);}
 const activate=useCallback(async(i:number)=>{
  const itemId=slots[i];
  if(itemId==="hp_potion"){const s=useStore.getState(),p=room.state.players.get(room.sessionId);if(dead||inventoryOpen||s.inventoryOpen||s.activeModal||s.activeNpcId||pending.current||!p||p.dead||p.drakRestKind||p.hp>=p.maxHp||constructing||taming||mobileMode.draft!==null)return;const invIndex=Array.from(p.inventory).findIndex(v=>v.itemId==="hp_potion"&&v.qty>0);if(invIndex>=0)room.send("useItem",{invIndex});return;}
  const action=drakQuickAction(itemId);
  if(!itemId||!action||dead||inventoryOpen||pending.current||(mobile&&mobileMode.draft!==null))return;
  const me=room.state.players.get(room.sessionId);if(!me||me.drakRestKind)return;
  const owned=(gear.bag[itemId]??0)>0;
  if(exploring&&!explorationSlotState(itemId,gear,{blocked,busy:pending.current,combat,hunger:me.hunger}).available)return;
  if(action.kind==="place"){if(!combat&&owned&&(!mobile||constructing)&&(!mobile||(!me.mounted&&!me.flying)))setPlacing(v=>mobile?itemId:v===itemId?null:itemId);return;}
  if(constructing||taming&&action.kind!=="equip")return;
  setPlacing(null);
  if(action.kind==="eat"){
   if(!owned)return;pending.current=true;setBusy(true);const requestId=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);foodRequest.current=requestId;
   timer.current=setTimeout(()=>{if(foodRequest.current===requestId){foodRequest.current="";pending.current=false;setBusy(false);setNotice("Food result unavailable. Check inventory.");}},10000);
   room.send("drakFood",{itemId,gearRevision:gear.revision,requestId});return;
  }
  const item=drakItem(itemId),slot=item?.kind==="shield"?"off_hand":"main_hand";
  if(!owned||gear.slots[slot]===itemId)return;
  if(combat&&item?.kind==="held"){setNotice("Tools are unavailable during combat.");return;}
  pending.current=true;setBusy(true);
  try{
   const r=await fetch("/api/auth/characters/"+encodeURIComponent(id)+"/drak-gear",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({revision:gear.revision,command:{kind:"equip",slot,itemId}})});
   const d=await r.json(),next=readDrakGear(d.gear);
   if(next){const s=useStore.getState();s.setCharacters((s.characters??[]).map(c=>c.id===id&&(!c.drakGear||next.revision>=c.drakGear.revision)?{...c,drakGear:next}:c));}
   setNotice(r.ok?"Equipped "+(item?.name??itemId):String(d.error??"Equip unavailable"));
  }catch{setNotice("Unable to equip item.");}finally{pending.current=false;setBusy(false);}
 },[room,id,token,slots,gear,dead,inventoryOpen,mobile,mobileMode.draft,exploring,blocked,combat,constructing,taming]);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   if(["INPUT","TEXTAREA","SELECT"].includes((e.target as HTMLElement)?.tagName)||inventoryOpen||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(mobile&&mobileMode.draft!==null)return;
   if(e.code==="KeyB"){if(!mobile){e.preventDefault();toggle();}return;}
   if(e.code==="Escape"&&placing){e.preventDefault();setPlacing(null);return;}
   const i=codes.indexOf(e.code);if(mode==="exploration"&&i>=0){e.preventDefault();void activate(i);}
  };
  window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
 },[mode,override,combat,inventoryOpen,slots,gear,dead,placing,mobile,mobileMode.draft,constructing,activate]);
 // Polling remains at 150ms for nearby loot/NPC, combat, taming and placement.
 // The expensive equipment validation and its JSX depend only on semantic
 // slot inputs, not the actor's continuously changing position or hunger.
 const hungerFull=(me?.hunger??100)>=100;
 const potions=me?potionQuantity(me.inventory):0,healthFull=!me||me.hp>=me.maxHp;
 const explorationRow=useMemo(()=>exploring?<div className="drak-slot-row" aria-label="Exploration quickbar">{slots.map((itemId,i)=>{
  if(itemId==="hp_potion")return <button key={i} type="button" className="drak-slot drak-quick-slot drak-explore-slot" disabled={blocked||busy||!potions||healthFull} data-item="hp_potion" aria-label={"Slot "+(i+1)+": Healing potion · Quantity "+potions} onClick={()=>void activate(i)}><span className="drak-slot-key">{keys[i]}</span><span className="drak-explore-item">Healing potion</span><span className="drak-slot-count">{potions}</span></button>;
  const item=drakItem(itemId),equipped=!!itemId&&Object.values(gear.slots).includes(itemId);
     const state=explorationSlotState(itemId,gear,{blocked,busy,combat,hunger:hungerFull?100:0});
     const buildKit=drakQuickAction(itemId)?.kind==="place";
     if(buildKit){state.available=false;state.status="blocked";state.short="Build mode";state.label=(item?.name??"Kit")+" · Switch to Construction · Quantity "+state.total;}
     return <button key={i} type="button" className={"drak-slot drak-quick-slot drak-explore-slot "+(!item?"drak-empty":equipped||placing===itemId?"drak-quick-active":"")} disabled={!state.available} data-item={itemId??""} data-slot-state={state.status} aria-label={"Slot "+(i+1)+": "+state.label} title={state.label} onClick={()=>void activate(i)}><span className="drak-slot-key">{keys[i]}</span><span className="drak-explore-item">{item?.name??"Empty"}</span><span className="drak-explore-state">{state.short}</span>{item&&<span className="drak-slot-count">{state.total}</span>}</button>;
 })}</div>:null,[exploring,slots,gear,blocked,busy,combat,hungerFull,placing,activate,potions,healthFull]);
 const mount=mobile?document.getElementById("game-canvas"):null;
 return <>
  {mount&&exploring&&createPortal(<MobileExplorationActions room={room} blocked={blocked}/>,mount)}
  {mount&&createPortal(<ActionButtons room={room} contextual active={mode==="combat"} blocked={blocked}/>,mount)}
  {mount&&createPortal(<MobileTamingActions room={room} active={taming} blocked={blocked}/>,mount)}
  {mount&&constructing&&createPortal(placing?<DrakBuildControls key={placing} room={room} gear={gear} itemId={placing} ownerId={id} aiming compact blocked={blocked} onCancel={()=>setPlacing(null)}/>:<div className="drak-build-arc" data-no-screen-joy><GothicActionButton primary label="Place" icon="place" disabled reason="Select a building kit" onAction={()=>{}} className="drak-build-button drak-build-confirm"/></div>,mount)}
  {mobile?<MobileModePicker state={mobileMode} disabled={modeBlocked} onAction={action=>{
    const live=room.state.players.get(room.sessionId),s=useStore.getState();
    if(action.type!=="cancel"&&(!mobile||modeBlocked||!live||live.dead||s.inventoryOpen||s.activeModal||s.activeNpcId)){dispatchMode({type:"cancel"});return;}
    if(action.type==="confirm"&&mobileMode.draft!==null&&mobileMode.draft!==mobileMode.confirmed)setPlacing(null);
    dispatchMode(action);
  }}/>:<div className="drak-mode-switch"><strong>{mode==="exploration"?"Exploration":"Combat"}{override?" · Manual":""}</strong><button onClick={toggle}>Switch (B)</button>{override&&<button onClick={()=>setOverride(null)}>Auto</button>}</div>}
  {(mobile||mode==="combat")&&<Hotbar room={room} mobileLayout={mobile} mobileBlocked={blocked} mobileCombat={mobile&&mode==="combat"} active={mode==="combat"}/>}
  {mode!=="combat"&&<>
   {explorationRow??<div className="drak-slot-row" aria-label="Exploration quickbar">{slots.map((itemId,i)=>{
    if(itemId==="hp_potion")return <button key={i} type="button" className="drak-slot drak-quick-slot" disabled={constructing||taming||blocked||busy||!potions||healthFull} data-item="hp_potion" title="Healing potion" onClick={()=>void activate(i)}><span className="drak-slot-key">{keys[i]}</span><span>Healing potion</span><span className="drak-slot-count">{potions}</span></button>;
    const item=drakItem(itemId),equipped=!!itemId&&Object.values(gear.slots).includes(itemId),qty=itemId?gear.bag[itemId]??0:0;
    if(constructing){
     const kit=drakQuickAction(itemId)?.kind==="place",selected=!!itemId&&placing===itemId;
     const disabled=!kit||!qty||blocked||busy||combat||!!me?.mounted||!!me?.flying;
     return <button key={i} type="button" className={"drak-slot drak-quick-slot drak-construction-slot "+(!item?"drak-empty":selected?"drak-quick-active":"")} data-item={itemId??""} aria-pressed={selected} aria-label={"Slot "+(i+1)+": "+(item?.name??"Empty")+" · "+(kit?"Quantity "+qty:"Not a construction kit")} disabled={disabled} title={item?.name??"Assign from inventory"} onClick={()=>void activate(i)}><span className="drak-slot-key">{keys[i]}</span><span>{item?.name??""}</span>{kit&&<span className="drak-slot-count">{qty}</span>}</button>;
    }

    return <button key={i} type="button" className={"drak-slot drak-quick-slot "+(!item?"drak-empty":equipped||placing===itemId?"drak-quick-active":"")} data-item={itemId??""} disabled={!item||(!equipped&&!qty)||dead||busy||(mobile&&drakQuickAction(itemId)?.kind==="place")||(taming&&(blocked||drakQuickAction(itemId)?.kind!=="equip"))} title={item?.name??"Assign from inventory"} onClick={()=>void activate(i)}><span className="drak-slot-key">{keys[i]}</span><span>{item?.name??""}</span>{qty>0&&<span className="drak-slot-count">{qty}</span>}</button>;
   })}</div>}
   {!mobile?<div className="drak-mode-switch"><button onClick={()=>room.send("drakRecovery","short")}>Short rest</button><button onClick={()=>room.send("drakRecovery","long")}>Long rest</button>{notice&&<span role="status">{notice}</span>}</div>:<MobileQuickbarNotice notice={notice}/> }
   {!mobile&&placing&&!combat&&!inventoryOpen&&<div className="drak-place-overlay drak-frame"><button onClick={()=>setPlacing(null)}>Cancel placement</button><DrakBuildControls key={placing} room={room} gear={gear} itemId={placing} ownerId={id} aiming/></div>}
  </>}
 </>;
}
