import { useEffect, useRef, useState } from "react";
import type { Room } from "colyseus.js";
import { JOBS, readDrakGearJson, canTwoWeaponAttack, type JobId, type Player, type WorldState } from "@game/shared";
import { useStore } from "../store";

export function Hotbar({ room }: { room: Room<WorldState> }) {
  const [, setTick] = useState(0);
  const targetId = useStore((s) => s.targetMonsterId);
  const lastCastRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    // 200ms = 5Hz. Matches other UI panels + CLAUDE.md polling rule.
    // Skill cooldowns 800ms+ still get 4-75 visible frames; sweep stays readable.
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, []);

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

  // Reset cooldown tracker when the player advances/changes class. Without
  // this, a same-id skill across two jobs (e.g. Swordsman bash @1500ms vs
  // Knight bash @700ms) would inherit the previous job's last-cast timestamp
  // and show a phantom cooldown.
  useEffect(() => {
    lastCastRef.current.clear();
  }, [jobId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (!job || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if(me?.drakRulesLevel){if(e.code==="Digit5"&&targetId){e.preventDefault();room.send("drakOffHand",targetId);return;}if(e.code==="Digit4"&&me.drakRulesLevel>=2&&targetId){e.preventDefault();room.send("drakActionSurge",targetId);return;}const key=e.code==="Digit1"?"second_wind":e.code==="Digit2"?"short":e.code==="Digit3"?"long":null;if(key){e.preventDefault();room.send("drakRecovery",key);}return;}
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
  }, [room, job, targetId, me]);

  if (!me || !job) return null;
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

  return <div className="drak-slot-row" aria-label="Ability slots">
    {Array.from({length:12},(_,idx) => {
      if(me.drakRulesLevel&&idx<3){
        const kinds=["second_wind","short","long"] as const,kind=kinds[idx];
        const name=["Second Wind","Short Rest","Long Rest"][idx];
        const active=me.drakRestKind===kind;
        const blocked=me.dead||(!active&&!!me.drakRestKind)||(idx===0&&(me.drakSecondWindSpent||me.hp>=me.maxHp||me.drakBonusReadyAt>Date.now()))||(idx===2&&!active&&me.drakLongRestReadyAt>Date.now());
        return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={blocked} title={active?"Cancel "+name:name} aria-label={active?"Cancel "+name:name} onClick={()=>room.send("drakRecovery",active?"cancel":kind)}><span className="drak-slot-key">{idx+1}</span><span>{active?"Stop":["Wind","Short","Long"][idx]}</span><span className="drak-slot-count">{idx===0?(me.drakSecondWindSpent?0:1):idx===1?Math.max(0,me.drakRulesLevel-me.drakHitDiceSpent):me.drakLongRestReadyAt>Date.now()?Math.ceil((me.drakLongRestReadyAt-Date.now())/60000)+"m":""}</span></button>;
      }
      if(me.drakRulesLevel>=2&&idx===3)return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={me.dead||!!me.drakRestKind||me.drakActionSurgeSpent||!targetId} title="Action Surge: extra attack during recovery; once per rest" aria-label="Action Surge" onClick={()=>room.send("drakActionSurge",targetId)}><span className="drak-slot-key">4</span><span>Surge</span><span className="drak-slot-count">{me.drakActionSurgeSpent?0:1}</span></button>;
      if(me.drakRulesLevel&&idx===4)return <button type="button" key={idx} className="drak-slot drak-recovery-slot" disabled={!offHandReady||me.dead||!!me.drakRestKind||!targetId} title={dual?"Off-hand strike after a main-hand attack; costs bonus action":"Equip two light melee weapons"} aria-label="Off-hand attack" onClick={()=>room.send("drakOffHand",targetId)}><span className="drak-slot-key">5</span><span>Offhand</span><span className="drak-slot-count">{offHandReady?1:0}</span></button>;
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
    })}
  </div>;
}
