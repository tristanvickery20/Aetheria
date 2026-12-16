import {drakItem,type DrakItemId} from "@game/shared";
export function ItemArt({id}:{id?:DrakItemId}){
 const item=drakItem(id);
 if(!item)return <span className="di-empty" aria-hidden="true">◇</span>;
 const kind=item.kind;
 // Simple original vector silhouettes, not final item illustrations.
 return <svg className="di-art" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
 {kind==="weapon"?(item.mode==="ranged"?<><path d="M8 6Q35 20 8 34L15 20Z"/><path d="M5 20H35M30 16L35 20L30 24"/></>:<><path d="M8 32L29 7L36 4L33 12L12 34Z" fill="#908b82"/><path d="M7 23L17 33M5 35L9 31"/></>):kind==="armor"?<><path d="M12 5L17 8H23L28 5L35 12L29 21L26 17L28 35H12L14 17L11 21L5 12Z" fill="#514b43"/><path d="M17 8L20 15L23 8M14 24H26"/></>:kind==="shield"?<><path d="M8 7L20 3L32 7V20Q31 30 20 36Q9 30 8 20Z" fill="#534332"/><path d="M20 7V31M12 14H28"/></>:kind==="supply"?<><path d="M8 11H32V34H8Z" fill="#514b43"/><path d="M14 11V6H26V11M8 17H32M18 17V23H22V17"/></>:<><path d="M12 7H28L32 17L27 34H13L8 17Z" fill="#514b43"/><path d="M8 17H32"/></>}
 </svg>;
}

/** Shared gothic bag rendering. Selection is presentation only. */
export function DrakBagItems({items,selected,view,onSelect,pad=true,accessible=false}:{items:[DrakItemId,number][];selected:DrakItemId|null;view:"grid"|"list";onSelect:(id:DrakItemId)=>void;pad?:boolean;accessible?:boolean}){
 return <div className={"di-items "+view}>{items.map(([id,qty])=><button type="button" key={id} className={selected===id?"chosen":""} title={drakItem(id)?.name} aria-label={accessible?(drakItem(id)?.name??id)+" · Quantity "+qty:undefined} aria-pressed={accessible?selected===id:undefined} data-item={accessible?id:undefined} onClick={()=>onSelect(id)}><ItemArt id={id}/><small>{drakItem(id)?.name}</small><span className="di-qty">{qty}</span></button>)}{pad&&view==="grid"&&Array.from({length:Math.max(0,24-items.length)},(_,i)=><div className="di-placeholder" aria-hidden="true" key={"empty"+i}/>)}</div>;
}
