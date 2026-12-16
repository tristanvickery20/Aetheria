import {useState} from "react";
import {drakQuickAction,drakItem,type DrakItemId,type GearStateV1} from "@game/shared";
import {loadQuickbar,saveQuickbar} from "./drakQuickbarAssignments";
export function DrakQuickbarAssign({id,gear,itemId}:{id:string;gear:GearStateV1;itemId:DrakItemId}){
 const [slots,setSlots]=useState(()=>loadQuickbar(id,gear)),[slot,setSlot]=useState("0");
 if(!drakQuickAction(itemId))return null;
 const update=(value:DrakItemId|null)=>{const next=slots.slice();next[Number(slot)]=value;saveQuickbar(id,next);setSlots(next);};
 return <div><label>Exploration slot <select value={slot} onChange={e=>setSlot(e.target.value)}>{slots.map((v,i)=><option key={i} value={i}>{i+1}: {drakItem(v)?.name??"Empty"}</option>)}</select></label><button onClick={()=>update(itemId)}>Assign</button><button onClick={()=>update(null)}>Clear</button></div>;
}
