import {useEffect,useState,type ReactNode} from "react";
import type {Room} from "colyseus.js";
import {drakItem,readDrakGear,type DrakTradeOffer,type DrakTradeView,type DrakItemId,type WorldState} from "@game/shared";
import {useStore} from "../store";
import {GameFrame} from "./GameFrame";

const errors:Record<string,string>={range:"Both Fighters must be alive and within 4 units.",busy:"A trade or merchant transaction is already in progress.",stale:"Inventory or offer changed. Review and submit again.",funds:"Not enough gold.",not_owned:"An offered item is no longer in the bag.",capacity:"Inventory or gold limit reached.",expired:"Trade expired.",disconnect:"Partner disconnected.",cancelled:"Trade cancelled.",invalid:"Invalid or empty offer.",unavailable:"Trade unavailable."};
export function DrakTradeWindow({room}:{room:Room<WorldState>}){
 const target=useStore(s=>s.targetPlayerId),character=useStore(s=>s.characters?.find(c=>c.id===s.characterId));
 const gear=character?.drakGear,me=room.state.players.get(room.sessionId);
 const [invite,setInvite]=useState<{id:string;fromName:string}|null>(null);
 const [waiting,setWaiting]=useState<{id:string;partner:string}|null>(null);
 const [view,setView]=useState<DrakTradeView|null>(null);
 const [notice,setNotice]=useState("");
 const [items,setItems]=useState<DrakTradeOffer["items"]>([]);
 const [gold,setGold]=useState("0");
 const [pending,setPending]=useState(false);
 useEffect(()=>{
  const close=(msg:string)=>{setView(null);setInvite(null);setWaiting(null);setPending(false);setNotice(msg);};
  const off=[
   room.onMessage("drakTrade:invite",m=>{setInvite(m);setNotice("");}),
   room.onMessage("drakTrade:waiting",m=>{setWaiting(m);setNotice("");}),
   room.onMessage("drakTrade:state",(m:DrakTradeView)=>{setView(m);setInvite(null);setWaiting(null);setPending(false);}),
   room.onMessage("drakTrade:done",()=>close("Trade complete. Items and gold saved.")),
   room.onMessage("drakTrade:cancelled",m=>close(errors[m?.reason]??"Trade cancelled.")),
   room.onMessage("drakTrade:error",m=>{setPending(false);setNotice(errors[m?.reason]??"Trade unavailable.");}),
  ];
  return()=>off.forEach(f=>f?.());
 },[room]);
 const tradeId=view?.id;
 useEffect(()=>{if(!tradeId)return;let active=true;const s=useStore.getState();if(!s.token||!s.characterId)return;
  const id=s.characterId;
  void fetch("/api/auth/characters/"+encodeURIComponent(id)+"/drak-gear",{headers:{Authorization:"Bearer "+s.token}}).then(async r=>{
   if(!r.ok||!active)return;const fresh=readDrakGear((await r.json()).gear),latest=useStore.getState();
   if(active&&fresh&&latest.characterId===id)latest.setCharacters((latest.characters??[]).map(c=>c.id===id&&(!c.drakGear||fresh.revision>c.drakGear.revision)?{...c,drakGear:fresh}:c));
  }).catch(()=>{});return()=>{active=false;};
 },[tradeId]);
 const acknowledged=JSON.stringify(view?.me??null);
 useEffect(()=>{if(view){setItems(view.me.items);setGold(String(view.me.gold));}},[tradeId,acknowledged]);
 useEffect(()=>{if(!pending)return;const timer=setTimeout(()=>{setPending(false);setNotice("No response yet. Review the current trade before retrying.");},5000);return()=>clearTimeout(timer);},[pending]);
 useEffect(()=>{if(!notice||view)return;const t=setTimeout(()=>setNotice(""),7000);return()=>clearTimeout(t);},[notice,view]);
 const cancel=(id:string)=>room.send("drakTrade:cancel",{id});
 const add=(id:DrakItemId,delta:number)=>setItems(old=>{const n=Math.max(0,Math.min(gear?.bag[id]??0,(old.find(i=>i.itemId===id)?.qty??0)+delta));return [...old.filter(i=>i.itemId!==id),...(n?[{itemId:id,qty:n}]:[])];});
 const amount=Number(gold),validGold=gold.trim()!==""&&Number.isSafeInteger(amount)&&amount>=0&&amount<=(me?.zeny??0);
 const dirty=!!view&&(amount!==view.me.gold||items.length!==view.me.items.length||items.some(i=>!view.me.items.some(j=>i.itemId===j.itemId&&i.qty===j.qty))||gear?.revision!==view.me.gearRevision);
 const submit=()=>{if(!view||!gear||pending||!validGold)return;setNotice("");setPending(true);room.send("drakTrade:offer",{id:view.id,version:view.version,offer:{items,gold:amount,gearRevision:gear.revision}});};
 const modal=(title:string,children:ReactNode)=><div data-no-screen-joy className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-3"><div className="w-[36rem] max-w-[96vw] max-h-[90dvh] overflow-y-auto"><GameFrame title={title}>{children}</GameFrame></div></div>;
 if(invite)return modal("Trade invitation",<><p className="text-sm">{invite.fromName} wants to trade.</p><div className="flex gap-2 mt-3"><button className="flex-1 bg-emerald-800 rounded p-2" onClick={()=>room.send("drakTrade:accept",{id:invite.id})}>Accept</button><button className="flex-1 bg-rose-800 rounded p-2" onClick={()=>cancel(invite.id)}>Decline</button></div></>);
 if(waiting)return modal("Trade requested",<><p>Waiting for {waiting.partner}.</p><button className="mt-2 bg-slate-700 rounded p-2" onClick={()=>cancel(waiting.id)}>Cancel</button></>);
 if(!view)return <>{target&&target!==room.sessionId&&<button data-no-screen-joy className="absolute top-[5.5rem] left-1/2 -translate-x-1/2 drak-frame px-3 py-1 z-30" onClick={()=>room.send("drakTrade:request",{toSid:target})}>Trade</button>}{notice&&<div className="drak-rest-feedback" role="status">{notice}</div>}</>;
 const summary=(name:string,offer:DrakTradeOffer,confirmed:boolean)=><div className="bg-black/40 border border-amber-900 rounded p-2 min-w-0"><strong className="text-amber-200 text-xs">{name} {confirmed?"· Confirmed":""}</strong><p className="text-yellow-200 text-xs">{offer.gold} gold</p>{offer.items.length?offer.items.map(i=><div key={i.itemId} className="text-xs">{drakItem(i.itemId)?.name} ×{i.qty}</div>):<p className="text-xs text-slate-400">No items</p>}</div>;
 return modal("Trading with "+view.partner,<div className="space-y-2 text-sm">
  <div className="grid grid-cols-2 gap-2">{summary("Your offer",view.me,view.meConfirmed)}{summary(view.partner,view.them,view.themConfirmed)}</div>
  <p className="text-xs text-slate-300">Only bag items can be traded. Any offer change clears both confirmations.</p>
  <div className="flex items-center gap-2"><label htmlFor="drak-trade-gold" className="text-xs">Offer gold</label><input id="drak-trade-gold" type="number" min="0" max={me?.zeny??0} value={gold} disabled={view.committing||pending} onChange={e=>setGold(e.target.value)} className="min-w-0 w-24 bg-black/60 border border-amber-900 rounded p-1"/><span className="text-xs">{me?.zeny??0} available</span></div>
  <div className="max-h-[22dvh] overflow-y-auto space-y-1">{Object.entries(gear?.bag??{}).map(([raw,qty])=>{const id=raw as DrakItemId,n=items.find(i=>i.itemId===id)?.qty??0;return <div key={id} className="flex gap-2 items-center bg-slate-800/70 rounded p-1"><span className="flex-1 text-xs">{drakItem(id)?.name} ({qty})</span><button disabled={view.committing||pending||n===0} className="bg-slate-700 rounded px-2 py-1" onClick={()=>add(id,-1)}>−</button><span>{n}</span><button disabled={view.committing||pending||n>=(qty??0)} className="bg-slate-700 rounded px-2 py-1" onClick={()=>add(id,1)}>+</button></div>;})}</div>
  {notice&&<p role="status" className="text-rose-300 text-xs">{notice}</p>}
  <div className="flex flex-wrap gap-2"><button disabled={!dirty||!gear||!validGold||pending||view.committing} className="flex-1 bg-slate-700 rounded p-2 disabled:opacity-40" onClick={submit}>Update offer</button><button disabled={dirty||pending||view.meConfirmed||view.committing} className="flex-1 bg-emerald-800 rounded p-2 disabled:opacity-40" onClick={()=>{setNotice("");setPending(true);room.send("drakTrade:confirm",{id:view.id,version:view.version});}}>{view.committing?"Saving…":view.meConfirmed?"Confirmed":"Confirm trade"}</button><button disabled={view.committing} className="bg-rose-800 rounded p-2 disabled:opacity-40" onClick={()=>cancel(view.id)}>Cancel</button></div>
 </div>);
}
