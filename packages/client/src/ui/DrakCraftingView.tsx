import {useState,useRef} from "react";
import {drakEngram,drakItem,type GearStateV1,type DrakStationAccess} from "@game/shared";
import {ItemArt} from "./DrakBagItems";
import {craftingDisciplines,filterRecipes,recipeView,confirmationCurrent,learnFailure,type CraftKnowledge,type CraftConfirmation} from "./drakCraftingProjection";
import "./DrakCraftingView.css";
type Props={embedded?:boolean;engrams?:boolean;gear:GearStateV1;knowledge:CraftKnowledge|null;access:DrakStationAccess;actorReady:boolean;busy:boolean;refreshBlocked:boolean;notice:string;error:string;onCraft:(id:string)=>void;onLearn:(id:string)=>void;onRefresh:()=>void;onInventory:()=>void;onClose:()=>void};
const pretty=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
export function DrakCraftingView({embedded=false,engrams=false,gear,knowledge:k,access,actorReady,busy,refreshBlocked,notice,error,onCraft,onLearn,onRefresh,onInventory,onClose}:Props){
 const [query,setQuery]=useState(""),[discipline,setDiscipline]=useState(embedded&&!engrams?"folders":"all"),[status,setStatus]=useState("all"),[selected,setSelected]=useState<string|null>(null),[confirm,setConfirm]=useState<CraftConfirmation|null>(null);
 const listRef=useRef<HTMLDivElement>(null),detailRef=useRef<HTMLElement>(null);
 const rows=k?filterRecipes(query,discipline==="folders"?"all":discipline,engrams?status:embedded?"learned":status,k):[];
 const folders=embedded&&!engrams&&discipline==="folders"&&!query.trim();
 const chosen=rows.find(d=>d.id===selected)??rows[0];
 const view=k&&chosen?recipeView(chosen.id,gear,k,access,actorReady):null;
 const valid=!!(confirm&&k&&confirmationCurrent(confirm,gear,k,view,busy));
 function reset(){setSelected(null);setConfirm(null);if(listRef.current)listRef.current.scrollTop=0;if(detailRef.current)detailRef.current.scrollTop=0;}
 function choose(id:string){setSelected(id);setConfirm(null);if(detailRef.current)detailRef.current.scrollTop=0;}
 function begin(kind:"learn"|"craft"){if(!view||!k||busy)return;setConfirm({id:view.def.id,kind,gearRevision:gear.revision,knowledgeRevision:k.state.revision,level:k.level});}
 const Root=embedded?"section":"main";
 return <Root className={"di-screen dc-screen"+(embedded?" du-crafting":"")} aria-label={engrams?"Engrams":"Gothic crafting"}>
  {!embedded&&<header className="di-nav dc-nav"><strong>TALES OF DRAK · CRAFTING</strong><div className="dc-nav-actions"><button type="button" onClick={onInventory}>Inventory</button><button type="button" aria-label="Close inventory" onClick={onClose}>Close ×</button></div></header>}
  <div className="dc-filters"><div className="di-tools"><input aria-label="Search recipes" placeholder="Search recipes or materials…" value={query} onChange={e=>{setQuery(e.target.value);reset();}}/></div>
   <label>Discipline<select aria-label="Crafting discipline" value={discipline} onChange={e=>{setDiscipline(e.target.value);reset();}}>{embedded&&!engrams&&<option value="folders">Folders</option>}{craftingDisciplines.map(x=><option key={x} value={x}>{x==="all"?"All disciplines":pretty(x)}</option>)}</select></label>
   {(!embedded||engrams)&&<label>Knowledge<select aria-label="Recipe knowledge filter" value={status} onChange={e=>{setStatus(e.target.value);reset();}}><option value="all">All recipes</option><option value="learned">Learned</option><option value="unlearned">Unlearned</option></select></label>}
  </div>
  <div className="dc-summary"><span>{k?k.points+" recipe points · Level "+k.level:"Loading recipe knowledge…"}</span><span>{k?rows.length+" recipes":""}</span><button type="button" disabled={refreshBlocked} onClick={onRefresh}>Refresh</button></div>
  {folders?<div className="du-folders" aria-label="Crafting discipline folders">{craftingDisciplines.filter(x=>x!=="all").map(x=><button key={x} type="button" data-folder={x} onClick={()=>{setDiscipline(x);reset();}}><svg viewBox="0 0 36 28" aria-hidden="true" fill="currentColor"><path d="M2 4h12l4 5h16v17H2z" fill="#6d5335" stroke="#c1a474" strokeWidth="1.5"/><path d="M2 11h32l-3 15H2z" fill="#9e7b48" stroke="#d7bd87" strokeWidth="1.5"/></svg>{pretty(x)}<small>{rows.filter(d=>d.discipline===x).length} learned</small></button>)}</div>:<><div className="dc-columns">
   <section className="di-panel dc-catalog" aria-label="Recipe catalog"><h2>Recipes</h2><div ref={listRef} className="dc-list">
    {rows.map(d=>{const v=k&&recipeView(d.id,gear,k,access,actorReady);return <button key={d.id} type="button" className={chosen?.id===d.id?"chosen":""} data-recipe={d.id} aria-pressed={chosen?.id===d.id} onClick={()=>choose(d.id)}>{v?.recipe&&<ItemArt id={v.recipe.output.itemId}/>}<span><strong>{d.name}</strong><small>{pretty(d.discipline)} · Level {d.level}</small><small data-known={!!v?.known}>{v?.known?"Learned":"Unlearned · "+d.cost+" pts"}{v?.canCraft?" · Ready":""}</small></span></button>;})}
    {k&&!rows.length&&<p role="status">No matching recipes.</p>}
   </div></section>
   <section ref={detailRef} className="di-panel dc-detail" aria-label="Recipe requirements">
    {view&&k?<><h2>{view.def.name}</h2><div className="dc-identity">{view.recipe&&<ItemArt id={view.recipe.output.itemId}/>}<strong>{view.known?"Learned":"Unlearned"} · {pretty(view.def.discipline)}</strong></div>
     <p>Level {view.def.level} required · {view.def.cost} recipe points{view.def.cost===0?" (known by default)":""}</p>
     {view.def.requires.length>0&&<div className="dc-requirements"><h3>Prerequisite recipes</h3>{view.def.requires.map(id=><div key={id} data-met={!view.missing.includes(id)}>{drakEngram(id)?.name??id} <b>{view.missing.includes(id)?"Missing":"Learned"}</b></div>)}</div>}
     {!view.known&&<p data-met={view.learning.ok}>{view.learning.ok?"Ready to learn":learnFailure(view.learning.reason)}</p>}
     {view.recipe&&view.station?<><div className="dc-requirements"><h3>Output per batch</h3><div>{drakItem(view.recipe.output.itemId)?.name??view.recipe.output.itemId} <b>×{view.recipe.output.qty}</b></div><p className="di-muted">Quantity: 1 batch (current crafting system)</p></div>
      <div className="dc-requirements"><h3>Materials · available / required</h3>{view.materials.map(m=><div key={m.itemId} data-material={m.itemId} data-met={m.have>=m.qty}>{m.name}<b>{m.have} / {m.qty}</b></div>)}</div>
      <div className="dc-requirements"><h3>Crafting station</h3><div data-station={view.recipe.station} data-met={view.station.available}><span>{view.station.name}</span><b>{view.station.available?(view.station.hand?"Available":"Nearby"):"Unavailable"}</b></div>{!view.station.hand&&<p className="di-muted">Server verifies station access and range.</p>}</div>
     </>:<p>Crafting not implemented for this recipe.</p>}
     <div className="dc-reasons" aria-label="Crafting availability">{view.canCraft?<p data-met={true}>Ready to craft</p>:view.reasons.map(reason=><p key={reason} data-met={false}>{reason}</p>)}</div>
    </>:<p>{error?"Recipe knowledge unavailable. Refresh to retry.":k?"Select a recipe.":"Loading recipe knowledge…"}</p>}
   </section>
  </div>
  <footer className="dc-footer">
   <div className="dc-feedback" role="status" aria-live="polite">{notice||"Select a recipe to inspect its requirements."}{error&&<span className="di-error">{error}</span>}</div>
   {view&&k&&<div className="dc-actions">{confirm?<><span className="dc-confirm-text">{valid?(confirm.kind==="learn"?"Permanently learn for "+view.def.cost+" points?":"Craft one batch of "+view.def.name+"?"):"Requirements changed. Cancel and review."}</span><button type="button" onClick={()=>setConfirm(null)}>Cancel</button><button type="button" disabled={!valid} onClick={()=>{if(!valid)return;const c=confirm;setConfirm(null);if(c.kind==="craft")onCraft(c.id);else onLearn(c.id);}}>Confirm {confirm.kind}</button></>:view.known?<button type="button" disabled={busy||!view.canCraft} onClick={()=>begin("craft")}>Craft ×{view.recipe?.output.qty??0}</button>:<button type="button" disabled={busy||!view.learning.ok} onClick={()=>begin("learn")}>Learn · {view.def.cost} pts</button>}</div>}
  </footer></>}
 </Root>;
}
