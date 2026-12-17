import {useLayoutEffect,useRef,useState} from "react";
import {drakItem,type DrakItemId,type GearStateV1} from "@game/shared";
import {DrakBagItems} from "./DrakBagItems";
import {useCombatPress} from "./useCombatPress";
import "./DrakInventory.css";
import "./UnifiedInventory.css";
import "./DrakTamingPanel.css";

type Props={gear:GearStateV1;food:DrakItemId;name:string;hp:number|null;maxHp:number|null;unconscious:boolean;passive:boolean;distance:number|null;torpor:number|null;progress:number;quantity:number;available:boolean;status:string;notice:string;owned:boolean;onFeed:()=>void;onClose:()=>void};
export function DrakTamingPanel({gear,food,name,hp,maxHp,unconscious,passive,distance,torpor,progress,quantity,available,status,notice,owned,onFeed,onClose}:Props){
 const ref=useRef<HTMLDialogElement>(null),closeRef=useRef<HTMLButtonElement>(null);
 const [selected,setSelected]=useState<DrakItemId|null>(food);
 const [query,setQuery]=useState("");
 const suitable=selected===food;
 const ready=available&&suitable&&!owned;
 const press=useCombatPress(true,!ready,onFeed);
 useLayoutEffect(()=>{
  const d=ref.current;if(!d)return;
  if(!d.open){d.showModal();window.dispatchEvent(new Event("drak-taming-open"));closeRef.current?.focus();}
  return()=>{if(d.open)d.close();};
 },[]);
 const items=(Object.entries(gear.bag) as [DrakItemId,number][]).filter(([id,qty])=>qty>0&&!!drakItem(id)&&drakItem(id)!.name.toLowerCase().includes(query.toLowerCase()));
 const item=drakItem(selected);
 const foodName=drakItem(food)?.name??"Suitable food";
 return <dialog ref={ref} className="drak-taming-dialog" aria-label="Creature taming" data-no-screen-joy onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>e.stopPropagation()}>
  <main className="di-screen du-screen dt-screen">
   <header className="di-nav dt-nav"><strong>CREATURE INSPECTION</strong><button ref={closeRef} type="button" aria-label="Close taming" onClick={onClose}>Close ×</button></header>
   <div className="dt-columns">
    <section className="di-panel dt-bag" aria-label="Player inventory">
     <h2>Player inventory</h2><div className="di-tools"><input aria-label="Search player inventory" placeholder="Search items…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
     <div className="dt-bag-scroll"><DrakBagItems items={items} selected={selected} view="grid" pad={false} accessible onSelect={setSelected}/>{!items.length&&<p className="di-muted">No matching items.</p>}</div>
     <div className="di-inspect dt-selection"><strong>{item?.name??"Select food"}</strong><p>In your bag: {selected?gear.bag[selected]??0:0} · {suitable?"Suitable food":"Not suitable for this creature"}</p></div>
    </section>
    <section className="di-panel dt-creature" aria-label="Selected creature">
     <h2>Selected creature</h2><div className="dt-identity"><strong>{name}</strong><span>{owned?"Tamed":unconscious?"Unconscious":hp===null?"Unavailable":passive?"Passive":"Awake"}</span></div>
     <div className="dt-meter"><span>Health <b>{hp===null?"—":hp+" / "+maxHp}</b></span><progress aria-label="Creature health" max={Math.max(1,maxHp??1)} value={hp??0}/></div>
     {!passive&&<div className="dt-meter"><span>Torpor <b>{torpor===null?"—":torpor+"%"}</b></span><progress aria-label="Creature torpor" max={100} value={torpor??0}/></div>}
     <div className="dt-meter"><span>Taming <b>{owned?100:progress}%</b></span><progress aria-label="Creature taming progress" max={100} value={owned?100:progress}/></div>
     <div className="di-inspect dt-requirement"><strong>Required: {foodName}</strong><p>1 per feed · Available: <b data-food-count={quantity}>{quantity}</b></p>{distance!==null&&<p>Distance: {distance.toFixed(2)} / 2.5m</p>}</div>
     <div className="dt-feedback" role="status" aria-live="polite" data-owned={owned}><strong>{owned?"Taming complete":!quantity?"Suitable food missing":!suitable?"Select the required food":status}</strong>{notice&&<span>{notice}</span>}</div>
    </section>
   </div>
   <footer className="dt-footer"><span className="di-muted">{owned?"Ownership saved":available?"Confirm one feed":"Close to move or subdue"}</span><button type="button" className="dt-feed" aria-label="Feed selected creature" disabled={!ready} {...press}>{owned?"Tamed":"Feed 1 "+foodName}</button></footer>
  </main>
 </dialog>;
}
