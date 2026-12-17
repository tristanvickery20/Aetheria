import {useEffect,useRef,useState,type PointerEvent} from "react";
import {type GearStateV1} from "@game/shared";
import {ItemArt} from "./DrakBagItems";
import {assignQuickbar,loadQuickbar,saveQuickbar,quickbarAssignable,quickbarName,type QuickbarItem} from "./drakQuickbarAssignments";
type Props={id:string;gear:GearStateV1;potions:number;selected:QuickbarItem|null;onDeselect:()=>void};
export function DrakQuickbarEditor({id,gear,potions,selected,onDeselect}:Props){
 const [slots,setSlots]=useState(()=>loadQuickbar(id,gear)),[from,setFrom]=useState<number|null>(null),[notice,setNotice]=useState(""),[drag,setDrag]=useState<{x:number;y:number}|null>(null);
 const strip=useRef<HTMLDivElement>(null),gesture=useRef<{id:number;item:QuickbarItem}|null>(null);
 useEffect(()=>{const sync=(e:Event)=>{if((e as CustomEvent).detail?.id===id)setSlots(loadQuickbar(id,gear));};window.addEventListener("drak-quickbar-changed",sync);return()=>window.removeEventListener("drak-quickbar-changed",sync);},[id,gear]);
 useEffect(()=>{setFrom(null);if(selected)setNotice("");},[selected]);
 const owned=(item:QuickbarItem)=>item==="hp_potion"?potions:(gear.bag[item]??0)+Object.values(gear.slots).filter(v=>v===item).length;
 const eligible=quickbarAssignable(selected)&&owned(selected)>0;
 function commit(to:number,item:QuickbarItem|null,source?:number){
  const live=loadQuickbar(id,gear);if(source===undefined&&item!==null&&(!quickbarAssignable(item)||!owned(item))){setNotice("Select an owned tool, weapon, food or building kit.");return;}
  if(source!==undefined&&(source<0||source>=live.length||!Number.isInteger(source)))return;
  const next=assignQuickbar(live,to,item,source);
  if(saveQuickbar(id,next)){setSlots(next);setNotice("Assignments saved on this device.");setFrom(null);onDeselect();}else setNotice("Unable to save assignments on this device.");
 }
 const targetAt=(x:number,y:number)=>{const e=document.elementFromPoint(x,y)?.closest("[data-assign-slot]");if(!e||!strip.current?.contains(e))return null;const i=Number(e.getAttribute("data-assign-slot"));return Number.isInteger(i)&&i>=0&&i<12?i:null;};
 function finish(e:PointerEvent<HTMLButtonElement>,cancel=false){const g=gesture.current;if(!g||g.id!==e.pointerId)return;gesture.current=null;setDrag(null);if(!cancel){const to=targetAt(e.clientX,e.clientY);if(to!==null)commit(to,g.item);}}
 return <section className="du-quickbar" aria-label="Assignable hotbar">
  <div className="du-assign-help"><span role="status">{notice||(eligible?quickbarName(selected)+" · tap a slot or drag":from!==null?"Choose another slot to swap":"Select an item to assign · swipe slots")}</span><button type="button" disabled={!eligible} className="du-drag-handle" aria-label="Drag selected item to hotbar" onPointerDown={e=>{if(!eligible||e.button!==0)return;gesture.current={id:e.pointerId,item:selected};e.currentTarget.setPointerCapture(e.pointerId);setDrag({x:e.clientX,y:e.clientY});}} onPointerMove={e=>{if(gesture.current?.id===e.pointerId)setDrag({x:e.clientX,y:e.clientY});}} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}>Drag</button><button type="button" aria-label="Clear slot" disabled={from===null} onClick={()=>{if(from!==null)commit(from,null);}}>Clear</button><button type="button" onClick={()=>{onDeselect();setFrom(null);setNotice("");}}>Cancel</button></div>
  <div className="du-bar-wrap"><button type="button" className="du-page" aria-label="Previous hotbar slots" onClick={()=>strip.current?.scrollBy({left:-strip.current.clientWidth,behavior:"smooth"})}>‹</button><div ref={strip} className="du-slot-row">{slots.map((item,i)=><button type="button" key={i} data-assign-slot={i} data-item={item??""} aria-label={"Assign slot "+(i+1)+": "+quickbarName(item)} aria-pressed={from===i} className={"du-assign-slot"+(from===i?" chosen":"")} draggable={!!item} onDragStart={e=>e.dataTransfer.setData("application/x-drak-slot",String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData("application/x-drak-slot"),value=e.dataTransfer.getData("application/x-drak-item");if(raw!==""&&/^([0-9]|1[01])$/.test(raw)){const source=Number(raw);commit(i,loadQuickbar(id,gear)[source],source);}else if(quickbarAssignable(value))commit(i,value);}} onClick={()=>{setNotice("");if(eligible)commit(i,selected);else if(from!==null&&from!==i)commit(i,slots[from],from);else setFrom(i);}}><small>{i+1}</small>{item&&<><ItemArt id={item}/><span className="du-slot-qty">{owned(item)}</span></>}</button>)}</div><button type="button" className="du-page" aria-label="Next hotbar slots" onClick={()=>strip.current?.scrollBy({left:strip.current.clientWidth,behavior:"smooth"})}>›</button></div>
  {drag&&<div className="du-drag-ghost" style={{left:drag.x,top:drag.y}}><ItemArt id={selected}/></div>}
 </section>;
}
