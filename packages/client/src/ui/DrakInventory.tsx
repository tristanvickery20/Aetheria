import {useEffect,useRef,useState} from "react";
import {Canvas} from "@react-three/fiber";
import {OrbitControls} from "@react-three/drei";
import {ABILITIES,abilityModifier,chooseFighterFeature,type Ability,type FighterFeatureChoice,fighterArmorClass,fighterWeaponDamageModifier,drakXpProgress,deriveDrakArmor,deriveDrakWeapon,deriveFighterProfile,deriveWizardProfile,fullCasterSlots,DRAK_SPELLS,drakItem,drakRaceName,parseAppearance,canTwoWeaponAttack,changeDrakGear,readDrakGear,DRAK_EQUIPMENT_SLOTS,type DrakItemId,type DrakEquipmentSlot,type GearCommand,type GearStateV1} from "@game/shared";
import {SavedHeroModel} from "../scene/models/SavedHeroModel";
import {type CharacterSummary} from "../store";
import "./DrakInventory.css";
import {DrakBuildControls} from "./DrakBuildControls";
import {DrakStoragePanel} from "./DrakStoragePanel";
import {DrakFoodControls} from "./DrakFoodControls";
import {DrakQuickbarAssign} from "./DrakQuickbarAssign";
import {DrakQuickbarEditor} from "./DrakQuickbarEditor";
import {potionQuantity} from "./drakMobileExploration";
import "./UnifiedInventory.css";
import type {Room} from "colyseus.js";
import {drakWoodworkingNearby,planDrakCraft,drakFixtureNearby,readBuildProjection,type DrakStationAccess,type BuildPiece,type WorldState} from "@game/shared";
import {readDrakKnowledge,knowledgeEntitlement,knowledgeSpent,learnDrakEngram,type DrakKnowledge} from "@game/shared";
import {DrakCraftingView} from "./DrakCraftingView";
import {craftFailure} from "./drakCraftingProjection";

const label=(s:string)=>s.replaceAll("_"," ").replace(/\b\w/g,x=>x.toUpperCase());
const left:DrakEquipmentSlot[]=["head","chest","hands","main_hand","off_hand","legs","wrists"];
const right:DrakEquipmentSlot[]=["neck","ring_left","ring_right","waist","feet","back"];
const messages:Record<string,string>={hands_occupied:"Free the other hand first.",invalid_grip:"This weapon cannot use that grip.",not_owned:"You do not own that item.",invalid_slot:"That item does not fit this slot.",stale_revision:"Gear changed in another session. Refreshed the saved inventory."};
const signed=(n:number)=>n>=0?"+"+n:String(n);
import {ItemArt,DrakBagItems} from "./DrakBagItems";
export default function DrakInventory({character,token,gold,progress,featureNotice,onFeatureChoice,onClose,onUpdate,onLegacy,room}:{room?:Room<WorldState>;character:CharacterSummary;token:string;gold?:number;progress?:{level:number;xp:number};featureNotice?:string;onFeatureChoice?:(choice:FighterFeatureChoice)=>void;onClose:()=>void;onUpdate:(gear:GearStateV1)=>void;onLegacy?:()=>void}){
 const [gear,setGear]=useState<GearStateV1>(character.drakGear!);
 const revision=useRef(gear.revision);
 const [selected,setSelected]=useState<DrakItemId|null>(null);
 const [slot,setSlot]=useState<DrakEquipmentSlot|null>(null);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("all");
 const [view,setView]=useState<"grid"|"list">("grid");
 const [tab,setTab]=useState<"inventory"|"crafting"|"engrams">("inventory");
 const [potionSelected,setPotionSelected]=useState(false);
 const [compactTools,setCompactTools]=useState(false);
 const unified=!!room;
 const inspectRef=useRef<HTMLDivElement>(null),bagRef=useRef<HTMLElement>(null),equipRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(unified&&slot)equipRef.current?.scrollIntoView({block:"nearest"});},[unified,slot]);
 useEffect(()=>{if(bagRef.current)bagRef.current.scrollTop=0;setSelected(null);setPotionSelected(false);setSlot(null);setCompactTools(false);},[tab]);
 const [,setLiveVitals]=useState("");
 useEffect(()=>{if(!room)return;const refresh=()=>{const p=room.state.players.get(room.sessionId);if(p)setLiveVitals([p.hp,p.maxHp,p.dead,p.drakRestKind,potionQuantity(p.inventory)].join(":"));};refresh();const timer=setInterval(refresh,250);return()=>clearInterval(timer);},[room]);
 useEffect(()=>{if(unified&&(selected||potionSelected))inspectRef.current?.scrollIntoView({block:"nearest"});},[unified,selected,potionSelected]);
 const [knowledge,setKnowledge]=useState<{state:DrakKnowledge;level:number;points:number}|null>(null);
 const [knowledgeBusy,setKnowledgeBusy]=useState(false);
 const knowledgePending=useRef(false);
 const knowledgeLatest=useRef(-1);
 const knowledgeEpoch=useRef(0);
 const [knowledgeError,setKnowledgeError]=useState("");
 const [refreshKnowledge,setRefreshKnowledge]=useState(0);
 const [knowledgeLoading,setKnowledgeLoading]=useState(false);
 const [craftRevision,setCraftRevision]=useState<number|null>(null);
 const [craftUncertain,setCraftUncertain]=useState(false);
 const [craftNotice,setCraftNotice]=useState("");
 const [craftBusy,setCraftBusy]=useState(false);
 const craftPending=useRef<string|null>(null);
 const craftTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [,tickCraft]=useState(0);
 useEffect(()=>{if(!room||tab==="inventory")return;const id=setInterval(()=>tickCraft(n=>n+1),500);return()=>clearInterval(id);},[room,tab]);
 useEffect(()=>{
  if(!room)return;
  const off=room.onMessage("drakCraftResult",v=>{
   if(!v||v.requestId!==craftPending.current)return;
   craftPending.current=null;if(craftTimer.current)clearTimeout(craftTimer.current);craftTimer.current=null;setCraftBusy(false);
   if(v.ok&&Number.isSafeInteger(v.gearRevision))setCraftRevision(v.gearRevision);
   setCraftNotice(v.ok?"Crafted "+(drakItem(v.output?.itemId)?.name??"item")+" ×"+v.output?.qty:craftFailure(String(v.reason)));
   if(!v.ok&&["stale","conflict"].includes(v.reason)){setCraftUncertain(true);setCraftNotice(craftFailure(String(v.reason))+" Use Refresh to reconcile saved state.");}
  });
  return()=>{off?.();if(craftTimer.current)clearTimeout(craftTimer.current);craftTimer.current=null;craftPending.current=null;};
 },[room]);
 function stationAccess():DrakStationAccess{
  const p=room?.state.players.get(room.sessionId);if(!room||!p)return {woodworking:false};
  const pieces=Array.from(room.state.structures).map(readBuildProjection).filter((v):v is BuildPiece=>!!v);
  const near=(kind:"workbench"|"campfire"|"forge")=>drakFixtureNearby(pieces,kind,character.id,room.state.mapId,p.pos.x,p.pos.z);
  const woodworking=drakWoodworkingNearby(room.state.mapId,p.pos.x,p.pos.z)||near("workbench");
  return {woodworking,leatherworking:woodworking,cooking:near("campfire"),smithing:near("forge")};
 }
 function craftRecipe(recipeId:string){
  if(!room||!knowledge||craftPending.current||knowledgePending.current||busy||knowledgeLoading||knowledgeError||craftUncertain||craftRevision!==null&&gear.revision<craftRevision)return;
  const p=room.state.players.get(room.sessionId);
  if(!p||p.dead||p.hp<=0||p.drakRestKind||p.mounted||p.flying)return;
  const cmd={recipeId,gearRevision:gear.revision,knowledgeRevision:knowledge.state.revision};
  const preview=planDrakCraft(gear,knowledge.state,knowledge.level,cmd,stationAccess());
  if(!preview.ok)return;
  const requestId=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  craftPending.current=requestId;setCraftBusy(true);setCraftNotice("Crafting…");
  craftTimer.current=setTimeout(()=>{if(craftPending.current===requestId){craftPending.current=null;setCraftBusy(false);setCraftUncertain(true);setCraftNotice("Result unavailable. Refresh saved inventory before retrying.");}},10000);
  room.send("craft",{...cmd,requestId});
 }
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState("");
 const [asiFirst,setAsiFirst]=useState<Ability>("str"),[asiSecond,setAsiSecond]=useState<Ability>("con");
 const endpoint="/api/auth/characters/"+encodeURIComponent(character.id)+"/drak-gear";
 const knowledgeEndpoint="/api/auth/characters/"+encodeURIComponent(character.id)+"/drak-knowledge";
 const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
 const fighter=character.drakProfile?{...character.drakProfile,level:progress?.level??character.drakProfile.level}:null;
 const wizard=character.drakWizardProfile?{...character.drakWizardProfile,level:progress?.level??character.drakWizardProfile.level}:null;
 const profile=(fighter??wizard)!;
 const classId=wizard?"wizard":"fighter";
 const wizardStats=wizard?deriveWizardProfile(wizard,gear):null;
 const xp=progress?.xp??character.exp??0,xpProgress=drakXpProgress(xp,profile.level);
 const asiChoice:FighterFeatureChoice={kind:"asi",choice:[asiFirst,asiSecond]};
 const asiPreview=fighter?chooseFighterFeature(fighter,asiChoice):null;
 const ap=parseAppearance(character.appearance);
 function acceptKnowledge(value:unknown){
  if(!value||typeof value!=="object")throw Error("Invalid saved recipe knowledge");
  const v=value as {state:unknown;level:number;points:number};
  const state=readDrakKnowledge(v.state,v.level);
  if(!state||v.points!==knowledgeEntitlement(v.level)-knowledgeSpent(state))throw Error("Invalid saved recipe knowledge");
  if(state.revision<knowledgeLatest.current)return;
  knowledgeLatest.current=state.revision;setKnowledge({state,level:v.level,points:v.points});
 }
 useEffect(()=>{
  knowledgeEpoch.current++;knowledgeLatest.current=-1;knowledgePending.current=false;setKnowledge(null);setKnowledgeBusy(false);setKnowledgeError("");
 },[knowledgeEndpoint,token]);
 useEffect(()=>{
  if(tab==="inventory")return;
  let active=true;const epoch=knowledgeEpoch.current;
  setKnowledgeError("");setKnowledgeLoading(true);
  fetch(knowledgeEndpoint,{headers}).then(async r=>{if(!r.ok)throw Error("Unable to load saved recipe knowledge");return r.json();}).then(d=>{if(active&&epoch===knowledgeEpoch.current)acceptKnowledge(d);}).catch(e=>{if(active&&epoch===knowledgeEpoch.current)setKnowledgeError(e.message);}).finally(()=>{if(active&&epoch===knowledgeEpoch.current)setKnowledgeLoading(false);});
  return()=>{active=false;};
 },[tab,knowledgeEndpoint,token,profile.level,refreshKnowledge]);
 async function learnRecipe(id:string){
  if(!knowledge||knowledgePending.current||craftPending.current||knowledgeLoading||busy||knowledgeError||craftUncertain||craftRevision!==null&&gear.revision<craftRevision)return;
  const preview=learnDrakEngram(knowledge.state,knowledge.level,{recipeId:id,revision:knowledge.state.revision});
  if(!preview.ok)return;

  knowledgePending.current=true;setKnowledgeBusy(true);setKnowledgeError("");
  const epoch=knowledgeEpoch.current;
  try{
   const r=await fetch(knowledgeEndpoint,{method:"POST",headers,body:JSON.stringify({recipeId:id,revision:knowledge.state.revision})});
   const result=await r.json();
   if(epoch!==knowledgeEpoch.current)return;
   const fresh=await fetch(knowledgeEndpoint,{headers});
   if(!fresh.ok)throw Error("Unable to refresh saved recipe knowledge");
   const saved=await fresh.json();
   if(epoch!==knowledgeEpoch.current)return;
   acceptKnowledge(saved);
   if(!r.ok)throw Error(result.error==="stale"||result.error==="conflict"?"Knowledge changed. Review the refreshed recipes.":String(result.error??"Unable to learn recipe"));
   setCraftNotice("Recipe learned permanently.");
  }catch(e){if(epoch===knowledgeEpoch.current)setKnowledgeError(e instanceof Error?e.message:"Unable to learn recipe");}
  finally{if(epoch===knowledgeEpoch.current){knowledgePending.current=false;setKnowledgeBusy(false);}}
 }
 async function refreshCraft(){
  if(busy||craftPending.current||knowledgePending.current||knowledgeLoading)return;
  setBusy(true);setKnowledgeError("");
  try{const r=await fetch(endpoint,{headers});if(!r.ok)throw Error("Unable to refresh saved inventory");accept((await r.json()).gear);setError("");setCraftUncertain(false);setRefreshKnowledge(n=>n+1);setCraftNotice("Saved inventory refreshed.");}catch(e){setKnowledgeError(e instanceof Error?e.message:"Refresh failed.");}finally{setBusy(false);}
 }
 function accept(value:unknown){const state=readDrakGear(value);if(!state)throw Error("Invalid gear response");if(state.revision<revision.current)return;revision.current=state.revision;setGear(state);onUpdate(state);}
 useEffect(()=>{let active=true;fetch(endpoint,{headers}).then(async r=>{if(!r.ok)throw Error("Unable to load saved gear");return r.json();}).then(d=>{if(active)accept(d.gear);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[endpoint,token]);
 useEffect(()=>{const current=character.drakGear;if(current&&current.revision>revision.current){revision.current=current.revision;setGear(current);}},[character.drakGear]);
 useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!busy)onClose();};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[busy,onClose]);
 async function command(c:GearCommand){
  if(busy)return;setBusy(true);setError("");
  try{
   const r=await fetch(endpoint,{method:"POST",headers,body:JSON.stringify({revision:gear.revision,command:c})});
   const d=await r.json();
   if(!r.ok){
    if(r.status===409){const fresh=await fetch(endpoint,{headers});if(fresh.ok)accept((await fresh.json()).gear);}
    throw Error(messages[d.error]??d.error??"Unable to change gear");
   }
   accept(d.gear);setSelected(null);setSlot(null);
  }catch(e){setError(e instanceof Error?e.message:"Unable to change gear");}finally{setBusy(false);}
 }
 const armor=deriveDrakArmor(gear,classId,profile.scores),weapon=deriveDrakWeapon(gear,classId,profile.scores,profile.level,"main_hand");
 const hp=wizardStats?.maxHp??deriveFighterProfile(fighter!).maxHp,ac=wizardStats?.ac??fighterArmorClass(fighter!,gear),damageMod=fighter?fighterWeaponDamageModifier(fighter,gear):weapon?.damageModifier??0;
 const proficiency=wizardStats?.proficiency??deriveFighterProfile(fighter!).proficiency;
 const damage=weapon?Math.max(0,weapon.dice.count+damageMod)+"–"+Math.max(0,weapon.dice.count*weapon.dice.sides+damageMod):"—";
 const items=Object.entries(gear.bag).filter(([id])=>{const def=drakItem(id);return def&&(filter==="all"||def.kind===filter)&&def.name.toLowerCase().includes(query.toLowerCase());}) as [DrakItemId,number][];
 const selectedItem=drakItem(selected);
 const possible=selected?DRAK_EQUIPMENT_SLOTS.filter(s=>changeDrakGear(gear,gear.revision,{kind:"equip",slot:s,itemId:selected}).ok):[];
 const main=drakItem(gear.slots.main_hand);
 function equipSlot(s:DrakEquipmentSlot){const id=gear.slots[s];return <button key={s} type="button" className={"di-slot "+(slot===s?"chosen":"")} onClick={()=>{setSlot(s);setSelected(null);setPotionSelected(false);}} aria-label={label(s)+": "+(drakItem(id)?.name??"empty")}><span>{label(s)}</span><ItemArt id={id}/><small>{drakItem(id)?.name??"Empty"}</small></button>;}
 const live=room?.state.players.get(room.sessionId);
 const craftingView=tab!=="inventory"?<DrakCraftingView key={tab} embedded={unified} engrams={tab==="engrams"} gear={gear} knowledge={knowledge} access={stationAccess()} actorReady={!!live&&!live.dead&&live.hp>0&&!live.drakRestKind&&!live.mounted&&!live.flying} busy={busy||craftBusy||knowledgeBusy||knowledgeLoading||!!knowledgeError||!!error||craftUncertain||craftRevision!==null&&gear.revision<craftRevision} notice={craftNotice} refreshBlocked={busy||craftBusy||knowledgeBusy||knowledgeLoading} error={knowledgeError||error} onCraft={craftRecipe} onLearn={id=>void learnRecipe(id)} onRefresh={()=>void refreshCraft()} onInventory={()=>setTab("inventory")} onClose={onClose}/>:null;
 if(!unified&&craftingView)return craftingView;
 const potions=live?potionQuantity(live.inventory):0;
 const usePotion=()=>{const p=room?.state.players.get(room.sessionId);if(!room||!p||p.dead||p.drakRestKind||p.hp>=p.maxHp)return;const index=Array.from(p.inventory).findIndex(v=>v.itemId==="hp_potion"&&v.qty>0);if(index>=0)room.send("useItem",{invIndex:index});};
 const tabs=<div className="di-tabs" role="group" aria-label="Inventory tabs">{(["inventory","crafting","engrams"] as const).map(t=><button type="button" key={t} className={tab===t?"chosen":""} aria-pressed={tab===t} onClick={()=>setTab(t)}>{label(t)}</button>)}</div>;
 return <main data-tools-open={compactTools} className={"di-screen"+(unified?" du-screen":"")} aria-label={unified?"Character and inventory":undefined}>
  <header className="di-nav"><strong>{unified?character.name+" · "+(wizard?"Wizard":"Fighter")+" · Lv "+profile.level:"TALES OF DRAK"}</strong>{unified&&<>{tabs}<button className="du-compact-tools" aria-pressed={compactTools} aria-label="Inventory search and filters" onClick={()=>setCompactTools(v=>!v)}>Filter</button></>}{!unified&&<nav aria-label="Character menu"><button className="chosen">Character</button><button type="button" onClick={()=>setTab("crafting")}>Recipes</button>{["Journal","Map","Quests","Codex"].map(x=><button key={x} disabled title="Not connected in this equipment preview">{x}</button>)}</nav>}<button disabled={busy} onClick={onClose} aria-label="Close inventory">×</button></header>
  {!unified&&<p className="di-notice">Saved Drak equipment, wolf loot and gathered materials · Other rewards and supplies are transitioning. {onLegacy&&<button type="button" disabled={busy} onClick={onLegacy}>Legacy supplies &amp; loot</button>}</p>}
  <div className="di-layout">
   <div className="du-character" aria-label="Character"><section className="di-panel di-sheet">
    <h1>{character.name}</h1><p className="di-subtitle">{ap.race?drakRaceName(ap.race):"Human"} · {wizard?"Wizard":"Fighter"}</p><p>Level {profile.level} · {xpProgress.atCap?"Preview level cap":xp+" / "+xpProgress.next+" total XP"}</p><progress aria-label="Level experience" value={xpProgress.fraction} max={1} style={{width:"100%",accentColor:"#b59353"}}/>
    <div className="di-attributes">{ABILITIES.map(a=><div key={a}><small>{a.toUpperCase()}</small><strong>{profile.scores[a]}</strong><span>{signed(abilityModifier(profile.scores[a]))}</span></div>)}</div>
    <div className="di-statline"><div>AC<strong>{ac}</strong></div><div>Max HP<strong>{hp}</strong></div><div>Proficiency<strong>{signed(proficiency)}</strong></div></div>
    <h2>Equipment properties</h2><p>{armor.trained?"Armor proficiency met":"Armor not proficient"}</p><p>{armor.stealthDisadvantage?"Armor imposes stealth disadvantage":"No armor stealth penalty"}</p><p>{armor.strengthRequirementMet?"Strength requirement met":"Strength requirement not met"}</p><p>{canTwoWeaponAttack(gear)?"Eligible for two-weapon attack":"Standard weapon loadout"}</p>
    <h2>Class features</h2>
    {fighter?<><p>Fighting style: {fighter.fightingStyle?label(fighter.fightingStyle):"Unchosen"}</p>
    {!fighter.fightingStyle&&onFeatureChoice&&<div className="di-inspect"><p>Choose one style. This choice is permanent in the current preview.</p>{[
     ["defense","Defense · +1 AC while wearing armor"],
     ["dueling","Dueling · +2 damage with one melee weapon"],
     ["great_weapon_fighting","Great Weapon Fighting · reroll damage dice of 1 or 2 once"]
    ].map(([id,name])=><button key={id} disabled={featureNotice==="Saving choice…"} onClick={()=>{if(window.confirm("Permanently choose "+label(id)+"?"))onFeatureChoice({kind:"style",choice:id});}}>{name}</button>)}</div>}
    <p>Subclass: {fighter.subclass?label(fighter.subclass):profile.level<3?"Unlocks at level 3":"Unchosen"}</p>
    {profile.level>=3&&!fighter.subclass&&onFeatureChoice&&<div className="di-inspect"><p>Champion: weapon critical hits on natural 19–20. Other subclasses are not available yet; you can leave this choice open.</p><button disabled={featureNotice==="Saving choice…"} onClick={()=>{if(window.confirm("Permanently choose Champion? Other subclasses are still pending."))onFeatureChoice({kind:"subclass",choice:"champion"});}}>Choose Champion</button></div>}
    <p>Ability score improvement: {fighter.asiTaken?"Selected":profile.level<4?"Unlocks at level 4":"Available"}</p>
     {profile.level>=4&&!fighter.asiTaken&&onFeatureChoice&&<div className="di-inspect">
      <p>Increase one ability by 2 or two abilities by 1. Maximum score 20. This choice is permanent in the current preview.</p>
      <label>First point <select value={asiFirst} onChange={e=>setAsiFirst(e.target.value as Ability)}>{ABILITIES.map(a=><option key={a} value={a}>{a.toUpperCase()} ({profile.scores[a]})</option>)}</select></label>
      <label>Second point <select value={asiSecond} onChange={e=>setAsiSecond(e.target.value as Ability)}>{ABILITIES.map(a=><option key={a} value={a}>{a.toUpperCase()} ({profile.scores[a]})</option>)}</select></label>
      {asiPreview?<p>{ABILITIES.filter(a=>asiPreview.scores[a]!==profile.scores[a]).map(a=>a.toUpperCase()+" "+profile.scores[a]+" → "+asiPreview.scores[a]).join(" · ")}</p>:<p>Choose abilities that remain at or below 20.</p>}
      <button disabled={!asiPreview||featureNotice==="Saving choice…"} onClick={()=>{if(window.confirm("Permanently apply these two ability points?"))onFeatureChoice(asiChoice);}}>Apply ability points</button>
     </div>}
     {featureNotice&&<p role="status">{featureNotice}</p>}<p>Second Wind · short/long rest</p><p>Action Surge · {profile.level>=2?"Unlocked":"Level 2"}</p><p>Extra Attack · {profile.level>=5?"Two strikes per attack action":"Level 5"}</p>
    </>:wizard&&wizardStats?<><p>Spell attack {signed(wizardStats.spellAttack)} · Save DC {wizardStats.spellDC}</p><p>Spell slots: {fullCasterSlots(wizard.level).map((max,i)=>max?("Tier "+(i+1)+": "+(max-wizard.spells.spent[i])+"/"+max):null).filter(Boolean).join(" · ")}</p><p>Known spells: {wizard.spells.known.map(id=>DRAK_SPELLS[id].name).join(", ")}</p><p>Prepared: {wizard.spells.prepared.map(id=>DRAK_SPELLS[id].name).join(", ")}</p><p className="di-muted">Fixed preview spellbook. Spell selection and Wizard weapon attacks are not yet available.</p></>:null}
    <h2>Conditions & resistances</h2><p className="di-muted">Encounter integration pending.</p>
    <h2>Passive stats</h2><p>Initiative modifier {signed(abilityModifier(profile.scores.dex))}</p><p>Passive Perception {10+abilityModifier(profile.scores.wis)} (untrained baseline)</p>
   </section>
   <section className="di-panel di-center"><h2>Equipment</h2>{unified&&<div className="du-essential" aria-label="Essential character statistics">{ABILITIES.map(a=><span key={a}>{a.toUpperCase()} <b>{profile.scores[a]}</b></span>)}<span>AC <b>{ac}</b></span><span>HP <b>{live?.hp??hp}/{hp}</b></span></div>}<div className="di-doll">
    <div className="di-slots">{(unified?["main_hand","chest","head","hands","legs","wrists","waist"] as DrakEquipmentSlot[]:left).map(equipSlot)}</div>
    <div className="di-model"><Canvas camera={{position:[2.3,1.45,3.4],fov:36}} dpr={unified?1:[1,1.25]} frameloop={unified?"demand":"always"}><color attach="background" args={["#191919"]}/><ambientLight intensity={0.9}/><directionalLight position={[4,5,3]} intensity={1.8}/><directionalLight position={[-3,2,-3]} intensity={0.7}/><SavedHeroModel bodyColor={ap.shirt} appearance={ap} drakGear={gear} isMoving={()=>false}/><OrbitControls target={[0,.9,0]} enablePan={false} minDistance={2} maxDistance={6}/></Canvas></div>
    <div className="di-slots">{(unified?["off_hand","feet","back","neck","ring_left","ring_right"] as DrakEquipmentSlot[]:right).map(equipSlot)}</div>
   </div>
   <p className="di-muted">Drag to rotate · Supported modular models only; other equipment may not be visible.</p>
   <div className="di-statline"><div>AC<strong>{ac}</strong></div><div>{wizard?"Spell attack":"Attack"}<strong>{wizardStats?signed(wizardStats.spellAttack):weapon?signed(weapon.attackBonus):"—"}</strong></div><div>{wizard?"Save DC":"Damage"}<strong>{wizardStats?wizardStats.spellDC:damage}</strong></div></div>
   {main?.kind==="weapon"&&main.properties.includes("versatile")&&<button disabled={busy} onClick={()=>command({kind:"grip",grip:gear.grip==="one"?"two":"one"})}>Grip: {gear.grip==="one"?"One hand":"Two hands"}</button>}
   {slot&&<div ref={equipRef} className="di-inspect du-equipment-inspect"><strong>{label(slot)}</strong><p>{drakItem(gear.slots[slot])?.name??"Empty slot"}</p><button disabled={busy||!gear.slots[slot]} onClick={()=>command({kind:"unequip",slot})}>Unequip</button></div>}
   </section></div>
   <section ref={bagRef} className="di-panel di-bag">
    {!unified&&tabs}
    {craftingView??<>
    <div className="di-tools"><input aria-label="Search items" placeholder="Search items…" value={query} onChange={e=>setQuery(e.target.value)}/>{unified&&<select className="du-category" aria-label="Filter items" value={filter} onChange={e=>setFilter(e.target.value)}>{["all","weapon","armor","shield","held","wearable","supply"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select>}<button onClick={()=>setView(v=>v==="grid"?"list":"grid")}>{view==="grid"?"List":"Grid"}</button></div>
    {!unified&&<div className="di-filters">{["all","weapon","armor","shield","held","wearable","supply"].map(x=><button className={filter===x?"chosen":""} key={x} onClick={()=>setFilter(x)}>{label(x)}</button>)}</div>}
    <DrakBagItems items={items} selected={selected} view={view} accessible={unified} draggableItems={unified} onSelect={id=>{setSelected(id);setSlot(null);setPotionSelected(false);}} extra={unified&&potions>0&&(filter==="all"||filter==="supply")&&"healing potion".includes(query.toLowerCase().trim())?<button type="button" className={potionSelected?"chosen":""} title="Healing potion" aria-label={"Healing potion · Quantity "+potions} aria-pressed={potionSelected} data-item="hp_potion" draggable onDragStart={e=>e.dataTransfer.setData("application/x-drak-item","hp_potion")} onClick={()=>{setPotionSelected(true);setSelected(null);setSlot(null);}}><ItemArt id="hp_potion"/><small>Healing potion</small><span className="di-qty">{potions}</span></button>:null}/>
    {unified&&potionSelected&&<div ref={inspectRef} className="di-inspect du-selection"><strong>Healing potion</strong><p>Restores health using the existing supply inventory. Quantity {potions}</p><button type="button" disabled={!live||live.dead||!!live.drakRestKind||live.hp>=live.maxHp||!potions} onClick={usePotion}>Drink one</button></div>}
    {selected&&selectedItem&&<div ref={inspectRef} className={"di-inspect"+(unified?" du-selection":"")}><strong>{selectedItem.name}</strong><p>{label(selectedItem.kind)} · Qty {gear.bag[selected]??0}</p>{selectedItem.kind==="weapon"&&<p>{selectedItem.dice.count}d{selectedItem.dice.sides} {selectedItem.damageType} · {selectedItem.properties.map(label).join(", ")}</p>}{selectedItem.kind==="armor"&&<p>Base AC {selectedItem.baseAC}</p>}{possible.length?possible.map(s=><button key={s} disabled={busy} onClick={()=>command({kind:"equip",slot:s,itemId:selected})}>Equip {label(s)}</button>):<p className="di-muted">{selectedItem.kind==="supply"?"Supply item.":"No compatible free grip/slot; inspect equipped items first."}</p>}{room&&!unified&&selected&&<DrakQuickbarAssign key={"assign-"+selected} id={character.id} gear={gear} itemId={selected}/>}{selectedItem.kind==="weapon"&&<button disabled={busy} onClick={()=>command({kind:"prefer_weapon",itemId:selected})}>{gear.preferredWeapon===selected?"Preferred weapon":"Set preferred combat weapon"}</button>}{room&&selected&&<DrakFoodControls key={"food-"+selected} room={room} gear={gear} itemId={selected}/>}{room&&selected&&<DrakBuildControls key={selected} room={room} gear={gear} itemId={selected} ownerId={character.id}/>}</div>}
    {room&&tab==="inventory"&&<DrakStoragePanel room={room} ownerId={character.id} gear={gear}/>}
    {onLegacy&&<button type="button" disabled={busy} onClick={onLegacy}>Other supplies &amp; loot</button>}<div className="di-queue"><h2>Crafting status</h2><p role="status">{craftNotice||"Single-batch crafting. Timed queues pending."}</p></div><footer>{gold!==undefined&&<strong>{gold.toLocaleString()} gold · </strong>}{Object.keys(gear.bag).length} item types · Saved revision {gear.revision}</footer></>}
   </section>
  </div>
  {unified&&<DrakQuickbarEditor id={character.id} gear={gear} potions={potions} selected={potionSelected?"hp_potion":selected??(slot?gear.slots[slot]??null:null)} onDeselect={()=>{setSelected(null);setPotionSelected(false);setSlot(null);}}/>}
  {error&&<p className="di-error" role="alert">{error}</p>}{busy&&<p className="di-notice" role="status">Loading or saving equipment…</p>}
 </main>;
}
