import { cloneElement, useEffect, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import type { Room } from "colyseus.js";
import { JOBS, readDrakGearJson, canTwoWeaponAttack, fullCasterSlots, DRAK_SPELLS, type DrakSpellId, type JobId, type Player, type WorldState } from "@game/shared";
import { useStore } from "../store";
import { mobileAbilityIndices } from "./drakMobileCombat";
import { useCombatPress } from "./useCombatPress";

const WIZARD_SLOTS:Readonly<Record<number,{spellId:DrakSpellId;slot:0|1|2|3;label:string}>>={
 0:{spellId:"fire_bolt",slot:0,label:"Fire Bolt"},1:{spellId:"acid_splash",slot:0,label:"Acid"},2:{spellId:"magic_missile",slot:1,label:"Missile I"},
 5:{spellId:"magic_missile",slot:2,label:"Missile II"},6:{spellId:"magic_missile",slot:3,label:"Missile III"}
};
export function Hotbar({ room, mobileCombat=false, mobileLayout=false, mobileBlocked=false, active=true }: { room: Room<WorldState>; mobileCombat?: boolean; mobileLayout?:boolean; mobileBlocked?:boolean; active?: boolean }) {
  const [, setTick] = useState(0);
  const targetId = useStore((s) => s.targetMonsterId);
  const inventoryOpen = useStore(s=>s.inventoryOpen);
  const lastCastRef = useRef<Map<string, number>>(new Map());
  const wizardProfile=useStore(s=>s.characters?.find(c=>c.id===s.characterId)?.drakWizardProfile);
  const [wizardReadyAt,setWizardReadyAt]=useState(0);
  const lastRequest=useRef(0);

  useEffect(() => {
    // 200ms = 5Hz. Matches other UI panels + CLAUDE.md polling rule.
    // Skill cooldowns 800ms+ still get 4-75 visible frames; sweep stays readable.
    if(!active)return;
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => {
    const onCast = (e: Event) => {
      const detail = (e as CustomEvent<{ skillId: string }>).detail;
      if (detail?.skillId) lastCastRef.current.set(detail.skillId, performance.now());
    };
    window.addEventListener("local-cast", onCast);
    return () => window.removeEventListener("local-cast", onCast);
  }, []);

  const me: Player | undefined = room.state.players.get(room.sessionId);
  const job = me ? JOBS[me.job as JobId] : null;
  const jobId = me?.job;
  const isWizard=!!me?.drakRulesLevel&&jobId==="wizard";
  useEffect(()=>{setWizardReadyAt(0);lastRequest.current=0;},[room,isWizard]);
  useEffect(()=>{if(active&&isWizard)room.send("drakProfileRequest",{});},[room,isWizard,active]);
  useEffect(()=>room.onMessage("drakCombatFeedback",v=>{if(v?.kind==="spell"&&Number.isFinite(v.remainingMs))setWizardReadyAt(Date.now()+Math.max(0,v.remainingMs));}),[room]);
  useEffect(()=>{if(!active||!isWizard||wizardProfile)return;const id=setInterval(()=>room.send("drakProfileRequest",{}),1000);return()=>clearInterval(id);},[room,isWizard,wizardProfile,active]);
  function wizardSlotReady(idx:number){
    const def=WIZARD_SLOTS[idx];
    if(!def||!wizardProfile||!me||me.dead||me.drakRestKind||!targetId||Date.now()<wizardReadyAt)return false;
    const known=wizardProfile.spells.known.includes(def.spellId);
    return known&&(def.slot===0||(wizardProfile.spells.prepared.includes(def.spellId)&&fullCasterSlots(wizardProfile.level)[def.slot-1]>wizardProfile.spells.spent[def.slot-1]));
  }
  function castWizardSlot(idx:number){
    if(!wizardSlotReady(idx)||!wizardProfile||!targetId||Date.now()-lastRequest.current<350)return;
    const def=WIZARD_SLOTS[idx];lastRequest.current=Date.now();
    room.send("drakCastSpell",{targetId,spellId:def.spellId,slot:def.slot,expectedRevision:wizardProfile.spells.revision});
  }

  // Reset cooldown tracker when the player advances/changes class. Without
  // this, a same-id skill across two jobs (e.g. Swordsman bash @1500ms vs
  // Knight bash @700ms) would inherit the previous job's last-cast timestamp
  // and show a phantom cooldown.
  useEffect(() => {
    lastCastRef.current.clear();
  }, [jobId]);

  useEffect(() => {
    if(!active)return;
    const onKey = (e: KeyboardEvent) => {
      if (["INPUT","TEXTAREA","SELECT"].includes((e.target as HTMLElement)?.tagName)||useStore.getState().inventoryOpen) return;
      if (!job || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if(isWizard){const n=Number(e.code.match(/^Digit([1-7])$/)?.[1]);if(Number.isInteger(n)){e.preventDefault();if(n===4||n===5){const kind=n===4?"short":"long";room.send("drakRecovery",me?.drakRestKind===kind?"cancel":kind);}else castWizardSlot(n-1);}return;}
      if(me?.drakRulesLevel){if(e.code==="Digit6"&&targetId){e.preventDefault();room.send("attack",{targetId});return;}if(e.code==="Digit5"&&targetId){e.preventDefault();room.send("drakOffHand",targetId);return;}if(e.code==="Digit4"&&me.drakRulesLevel>=2&&targetId){e.preventDefault();room.send("drakActionSurge",targetId);return;}const key=e.code==="Digit1"?"second_wind":e.code==="Digit2"?"short":e.code==="Digit3"?"long":null;if(key){e.preventDefault();room.send("drakRecovery",key);}return;}
      // Layout-independent: derive digit from e.code ("Digit1"..."Digit9")
      const codeMatch = e.code.match(/^Digit(\d)$/);
      const n = codeMatch ? parseInt(codeMatch[1], 10) : parseInt(e.key, 10);
      if (n >= 1 && n <= 4) {
        const skill = job.skills.find((s) => s.hotkey === n);
        if (skill && targetId && me && me.mp >= skill.manaCost &&
            performance.now() - (lastCastRef.current.get(skill.id) ?? -Infinity) >= skill.cooldownMs) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent("local-cast", { detail: { skillId: skill.id } }));
          room.send("skill", { skillId: skill.id, targetId });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [room, job, targetId, me,isWizard,wizardProfile,wizardReadyAt,active]);

  if (!active || !me || !job) return null;
  const gear=me.drakRulesLevel?readDrakGearJson(me.drakVisualGearJson):null;
  const dual=!!gear&&canTwoWeaponAttack(gear);
  const offHandReady=dual&&me.drakOffHandUntil>Date.now()&&me.drakBonusReadyAt<=Date.now();

  function cast(skillId: string) {
    if (!targetId) return;
    const skill = job?.skills.find((s) => s.id === skillId);
    if (skill) {
      const last = lastCastRef.current.get(skillId) ?? -Infinity;
      if (performance.now() - last < skill.cooldownMs) return; // still cooling down
      lastCastRef.current.set(skillId, performance.now());
    }
    window.dispatchEvent(new CustomEvent("local-cast", { detail: { skillId } }));
    room.send("skill", { skillId, targetId });
  }

  const slots=Array.from({length:12},(_,idx) => {
      // Keep numeric slot positions and desktop keys. Rest is presented in Menu on mobile.
      if(mobileLayout&&me.drakRulesLevel&&(isWizard?idx===3||idx===4:idx===1||idx===2))return <button type="button" key={idx} disabled className="drak-slot drak-empty" title="Rest available in Menu"><span className="drak-slot-key">{idx+1}</span></button>;
      if(isWizard){
        const def=WIZARD_SLOTS[idx];
        if(def){
          const slots=wizardProfile?fullCasterSlots(wizardProfile.level):[0,0,0];
          const count=def.slot===0?"∞":Math.max(0,slots[def.slot-1]-(wizardProfile?.spells.spent[def.slot-1]??0));
          return <button type="button" key={idx} disabled={!wizardSlotReady(idx)} className="drak-slot drak-recovery-slot" title={DRAK_SPELLS[def.spellId].name+(def.slot?" · Slot "+def.slot:" · Cantrip")} aria-label={def.label} data-spell={def.spellId} data-spell-rank={def.slot} onClick={()=>castWizardSlot(idx)}><span className="drak-slot-key">{idx+1}</span><span>{def.label}</span><span className="drak-slot-count">{count}</span></button>;
        }
        if(idx===3||idx===4){
          const kind=idx===3?"short":"long",active=me.drakRestKind===kind;
          const blocked=me.dead||(!active&&!!me.drakRestKind)||(idx===4&&!active&&me.drakLongRestReadyAt>Date.now());
          return <button type="button" key={idx} disabled={blocked} className="drak-slot drak-recovery-slot" title={active?"Cancel rest":kind+" rest"} onClick={()=>room.send("drakRecovery",active?"cancel":kind)}><span className="drak-slot-key">{idx+1}</span><span>{active?"Stop":idx===3?"Short":"Long"}</span><span className="drak-slot-count">{idx===3?Math.max(0,me.drakRulesLevel-me.drakHitDiceSpent):me.drakLongRestReadyAt>Date.now()?Math.ceil((me.drakLongRestReadyAt-Date.now())/60000)+"m":""}</span></button>;
        }
        return <button type="button" key={idx} disabled className="drak-slot drak-empty" title="Unassigned ability slot"><span className="drak-slot-key">{idx+1}</span></button>;
      }
      if(me.drakRulesLevel&&idx<3){
        const kinds=["second_wind","short","long"] as const,kind=kinds[idx];
        const name=["Second Wind","Short Rest","Long Rest"][idx];
        const active=me.drakRestKind===kind;
        const blocked=me.dead||(!active&&!!me.drakRestKind)||(idx===0&&(me.drakSecondWindSpent||me.hp>=me.maxHp||me.drakBonusReadyAt>Date.now()))||(idx===2&&!active&&me.drakLongRestReadyAt>Date.now());
        return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={blocked} title={active?"Cancel "+name:name} aria-label={active?"Cancel "+name:name} onClick={()=>room.send("drakRecovery",active?"cancel":kind)}><span className="drak-slot-key">{idx+1}</span><span>{active?"Stop":["Wind","Short","Long"][idx]}</span><span className="drak-slot-count">{idx===0?(me.drakSecondWindSpent?0:1):idx===1?Math.max(0,me.drakRulesLevel-me.drakHitDiceSpent):me.drakLongRestReadyAt>Date.now()?Math.ceil((me.drakLongRestReadyAt-Date.now())/60000)+"m":""}</span></button>;
      }
      if(me.drakRulesLevel>=2&&idx===3)return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={me.dead||!!me.drakRestKind||me.drakActionSurgeSpent||!targetId} title="Action Surge: extra attack during recovery; once per rest" aria-label="Action Surge" onClick={()=>room.send("drakActionSurge",targetId)}><span className="drak-slot-key">4</span><span>Surge</span><span className="drak-slot-count">{me.drakActionSurgeSpent?0:1}</span></button>;
      if(me.drakRulesLevel&&idx===4)return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={!offHandReady||me.dead||!!me.drakRestKind||!targetId} title={dual?"Off-hand strike after a main-hand attack; costs bonus action":"Equip two light melee weapons"} aria-label="Off-hand attack" onClick={()=>room.send("drakOffHand",targetId)}><span className="drak-slot-key">5</span><span>Offhand</span><span className="drak-slot-count">{offHandReady?1:0}</span></button>;
      if(me.drakRulesLevel&&idx===5)return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={me.dead||!!me.drakRestKind||!targetId} title="Basic attack" onClick={()=>room.send("attack",{targetId})}><span className="drak-slot-key">6</span><span>Attack</span></button>;
      const skill = me.drakRulesLevel?undefined:job.skills.find(s=>s.hotkey===idx+1);
      if(!skill) return <button type="button" key={idx} disabled className="drak-slot drak-empty" title="Unassigned ability slot"><span className="drak-slot-key">{idx+1}</span></button>;
      const last=lastCastRef.current.get(skill.id) ?? -Infinity;
      const remaining=Math.max(0,skill.cooldownMs-(performance.now()-last));
      const disabled=me.mp<skill.manaCost || !targetId || remaining>0;
      return <button type="button" key={idx} className="drak-slot" disabled={disabled} onClick={()=>cast(skill.id)} title={skill.name+" — "+skill.desc} aria-label={skill.name}>
        <span className="drak-slot-key">{skill.hotkey}</span><span>{skill.icon}</span>
        <span className="drak-slot-count">{skill.manaCost}</span>
        {remaining>0 && <span className="absolute inset-0 grid place-items-center bg-black/75 text-white text-xs">{(remaining/1000).toFixed(1)}</span>}
      </button>;
    });
  // The compact arc is a second projection of the SAME slot elements/handlers,
  // not a second combat engine or an additional cooldown tracker. Keep the
  // original slot indices and desktop keys intact. Mobile rests live in Menu.
  const mount=mobileCombat?document.getElementById("game-canvas"):null;
  const target=targetId?room.state.monsters.get(targetId):undefined;
  const arc=mount?mobileAbilityIndices(isWizard?"wizard":me.drakRulesLevel?"fighter":"legacy",me.drakRulesLevel,job.skills.map(s=>s.hotkey-1)).map(idx=>{
    const button=slots[idx];
    const label=button.props["aria-label"]??button.props.title??"Ability";
    const needsTarget=isWizard||!me.drakRulesLevel||idx!==0;
    const remaining=isWizard?Math.max(0,wizardReadyAt-Date.now()):
      me.drakRulesLevel&&(idx===0||idx===4)?Math.max(0,me.drakBonusReadyAt-Date.now()):0;
    const blocked=!!button.props.disabled||mobileBlocked||me.dead||inventoryOpen||!!me.drakRestKind||
      (needsTarget&&(!target||target.dead));
    return <MobileCombatAbility key={idx} button={button} index={idx} label={label} blocked={blocked} remaining={remaining}/>;
  }):null;
  return <>
    <div className="drak-slot-row" aria-label="Ability slots">{slots}</div>
    {mount&&arc?.length?createPortal(<div className="drak-combat-arc" role="group" aria-label="Combat abilities" data-no-screen-joy>{arc}</div>,mount):null}
  </>;
}

function MobileCombatAbility({button,index,label,blocked,remaining}:{button:ReactElement<any>;index:number;label:string;blocked:boolean;remaining:number}){
  // Non-primary touch pointers must work while the other thumb holds the stick.
  const press=useCombatPress(true,blocked,()=>button.props.onClick?.());
  const spell=button.props["data-spell"] as string|undefined;
  const rank=button.props["data-spell-rank"] as number|undefined;
  const art=spell==="fire_bolt"?"flame":spell==="acid_splash"?"acid":spell==="magic_missile"?"missile":undefined;
  return cloneElement(button,{
    ...press,"aria-label":"Combat: "+label,"data-combat-slot":index,
    className:button.props.className+" drak-combat-ability",
    disabled:blocked,
    "data-spell-art":art,
    children:<>{art?<><span className="drak-spell-glyph" aria-hidden="true">{art==="flame"?"":art==="acid"?"":""}</span><small className="drak-spell-rank">{rank?["","I","II","III"][rank]:art==="flame"?"Fire":"Acid"}</small>{button.props.children}</>:button.props.children}{remaining>0&&<span className="drak-combat-countdown" aria-label="Recovering">{(remaining/1000).toFixed(1)}</span>}</>
  });
}
