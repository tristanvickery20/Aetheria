import {useEffect,useState,useRef} from "react";
import type {Room} from "colyseus.js";
import {drakItem,readDrakStorage,drakBuildTransform,readBuildProjection,DRAK_STORAGE_REACH,DRAK_STORAGE_STACK,DRAK_STORAGE_TYPES,type DrakStorage,type DrakItemId,type GearStateV1,type WorldState,type BuildPiece} from "@game/shared";
export function DrakStoragePanel({room,ownerId,gear}:{room:Room<WorldState>;ownerId:string;gear:GearStateV1}){
 const [id,setId]=useState(""),[storage,setStorage]=useState<DrakStorage|null>(null),[item,setItem]=useState(""),[quantity,setQuantity]=useState("1"),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[,tick]=useState(0);
 const pending=useRef<{requestId:string;id:string}|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{const i=setInterval(()=>tick(n=>n+1),500);return()=>clearInterval(i);},[]);
 useEffect(()=>{
  const off=room.onMessage("drakStorageResult",v=>{
   const p=pending.current;if(!p||v?.requestId!==p.requestId)return;
   pending.current=null;setBusy(false);if(timer.current)clearTimeout(timer.current);
   if(!v.ok){setStorage(null);setNotice(String(v.reason??"Storage unavailable")+". Refresh chest before retrying.");return;}
   const next=readDrakStorage(v.storage);
   if(v.id!==p.id||!next){setStorage(null);setNotice("Invalid chest response.");return;}
   setStorage(next);setNotice("Saved chest contents.");
  });
  return()=>{off?.();if(timer.current)clearTimeout(timer.current);pending.current=null;};
 },[room]);
 const me=room.state.players.get(room.sessionId);
 const nearby=me&&room.state.mapId==="field"?Array.from(room.state.structures).map(readBuildProjection).filter((p):p is BuildPiece=>!!p).filter(p=>{const t=drakBuildTransform(p);return p.kind==="storage"&&p.ownerId===ownerId&&Math.hypot(t.x-me.pos.x,t.z-me.pos.z)<=DRAK_STORAGE_REACH;}):[];
 const active=nearby.find(p=>p.id===id);
 function send(action:"read"|"transfer",direction?:"deposit"|"withdraw"){
  if(!active||pending.current||me?.dead)return;
  const qty=Number(quantity);
  if(action==="transfer"&&(!storage||!drakItem(item)||!Number.isSafeInteger(qty)||qty<1||qty>DRAK_STORAGE_STACK))return;
  const requestId=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  pending.current={id,requestId};setBusy(true);setNotice("Checking saved contents…");
  timer.current=setTimeout(()=>{if(pending.current?.requestId===requestId){pending.current=null;setBusy(false);setStorage(null);setNotice("Result unavailable. Refresh before retrying.");}},10000);
  room.send("drakStorage",{action,id,requestId,...(action==="transfer"?{direction,itemId:item,qty,storageRevision:storage?.revision,gearRevision:gear.revision}:{})});
 }
 if(!nearby.length)return null;
 const ids=Array.from(new Set([...Object.keys(gear.bag),...Object.keys(storage?.items??{})])).filter(v=>!!drakItem(v)) as DrakItemId[];
 const qty=Number(quantity),validQty=Number.isSafeInteger(qty)&&qty>=1&&qty<=DRAK_STORAGE_STACK;
 return <div className="di-inspect"><h2>Nearby storage</h2><p>Owner only · {DRAK_STORAGE_TYPES} item types · {DRAK_STORAGE_STACK} per type.</p>
 <select value={id} disabled={busy} onChange={e=>{setId(e.target.value);setStorage(null);setNotice("");}}><option value="">Select chest</option>{nearby.map(p=><option key={p.id} value={p.id}>Chest ({p.ix*4}, {p.iz*4})</option>)}</select>
 <button disabled={!active||busy} onClick={()=>send("read")}>Open / refresh</button>
 {active&&storage&&<><p>{Object.entries(storage.items).map(([key,n])=>(drakItem(key)?.name??key)+" ×"+n).join(" · ")||"Empty chest"}</p>
 <label>Item <select value={item} disabled={busy} onChange={e=>setItem(e.target.value)}><option value="">Choose item</option>{ids.map(i=><option value={i} key={i}>{drakItem(i)?.name} (bag {gear.bag[i]??0}, chest {storage.items[i]??0})</option>)}</select></label>
 <label>Quantity <input type="number" min={1} max={DRAK_STORAGE_STACK} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
 <button disabled={busy||!validQty||!item||(gear.bag[item as DrakItemId]??0)<qty} onClick={()=>send("transfer","deposit")}>Deposit</button>
 <button disabled={busy||!validQty||!item||(storage.items[item as DrakItemId]??0)<qty} onClick={()=>send("transfer","withdraw")}>Withdraw</button></>}
 <p role="status">{notice}</p></div>;
}
