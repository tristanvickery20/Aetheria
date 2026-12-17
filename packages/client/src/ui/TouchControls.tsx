import { useEffect, useRef, useState } from "react";
import type { Room } from "colyseus.js";
import { joystickVector, MONSTERS, MAPS, NPCS, biomeAt, drakResourceNode, type Player, type WorldState, type MapId } from "@game/shared";
import {gatherAvailability,nearestOwnedDrop,potionQuantity} from "./drakMobileExploration";
import { useStore } from "../store";
import { useT } from "../locales/useT";
import { AutoPotionPoller, useAutoPotionDialog, loadAutoPotion } from "./AutoPotion";
import { useMobileModeLayout, useTouchInput } from "./MobileModePicker";
import { useCombatPress } from "./useCombatPress";
import {GothicActionButton} from "./GothicActionButton";

/** Virtual joystick + radial action buttons. Works for touch AND mouse. */
export function TouchControls({ room }: { room: Room<WorldState> }) {
  const t = useT();
  const isTouch = useTouchInput();

  return (
    <>
      {isTouch ? <VirtualJoystick /> : <JoystickHint />}
      <ActionButtons room={room} />
      <AutoPotionPoller room={room} />
    </>
  );
}

/**
 * Subtle bottom-left circle hint that the player can drag finger there to move.
 * Doesn't intercept input (pointer-events: none) — purely visual indicator.
 * The actual whole-screen drag is handled by <ScreenJoystick/>.
 */
function JoystickHint() {
  const t = useT();
  const knobRef = useRef<HTMLDivElement>(null);
  // Knob follows BOTH (a) finger drag via "virtual-stick" events from
  // ScreenJoystick, AND (b) WASD / arrow keys via local keydown tracking.
  useEffect(() => {
    const KNOB_TRAVEL = 30;
    const stick = { x: 0, y: 0 };          // last drag value (from screen joystick)
    const keys: Record<string, boolean> = {};

    function applyVisual() {
      if (!knobRef.current) return;
      // Derive WASD vector
      let kx = 0, ky = 0;
      if (keys.left)  kx -= 1;
      if (keys.right) kx += 1;
      if (keys.up)    ky -= 1;
      if (keys.down)  ky += 1;
      if (kx || ky) {
        const m = Math.hypot(kx, ky) || 1;
        kx /= m; ky /= m;
      }
      // Combine drag + keys (drag wins if non-zero)
      const x = (stick.x || stick.y) ? stick.x : kx;
      const y = (stick.x || stick.y) ? stick.y : ky;
      knobRef.current.style.transform = `translate(calc(-50% + ${x * KNOB_TRAVEL}px), calc(-50% + ${y * KNOB_TRAVEL}px))`;
    }

    const onStick = (e: Event) => {
      const d = (e as CustomEvent<{ x: number; y: number }>).detail;
      stick.x = d.x; stick.y = d.y;
      applyVisual();
    };

    function keyForCode(code: string): keyof typeof keys | null {
      if (code === "KeyW" || code === "ArrowUp")    return "up";
      if (code === "KeyS" || code === "ArrowDown")  return "down";
      if (code === "KeyA" || code === "ArrowLeft")  return "left";
      if (code === "KeyD" || code === "ArrowRight") return "right";
      return null;
    }
    const onDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.tagName === "INPUT" || t?.tagName === "TEXTAREA") return;
      const k = keyForCode(e.code);
      if (!k) return;
      keys[k] = true;
      applyVisual();
    };
    const onUp = (e: KeyboardEvent) => {
      const k = keyForCode(e.code);
      if (!k) return;
      keys[k] = false;
      applyVisual();
    };
    const onBlur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
      applyVisual();
    };

    window.addEventListener("virtual-stick", onStick);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("virtual-stick", onStick);
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
  const stop = (e: React.PointerEvent | React.MouseEvent) => { e.stopPropagation(); };
  return (
    <div
      className="absolute select-none"
      onPointerDown={stop}
      onClick={stop}
      style={{
        // Mirror Attack button: same insets from corner (2.5rem from left + bottom)
        left: "2.5rem",
        bottom: "2.5rem",
        width: 110,
        height: 110,
        borderRadius: "50%",
        background: "radial-gradient(circle, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.18) 70%, transparent 100%)",
        border: "1px dashed rgba(255,255,255,0.18)",
        boxShadow: "inset 0 0 24px rgba(0,0,0,0.3)",
        touchAction: "none",
      }}
    >
      <div
        ref={knobRef}
        className="absolute top-1/2 left-1/2 pointer-events-none"
        style={{
          width: 40, height: 40,
          transform: "translate(-50%, -50%)",
          borderRadius: "50%",
          border: "1px dashed rgba(255,255,255,0.35)",
          background: "rgba(255,255,255,0.08)",
          transition: "transform 60ms linear",
        }}
      />
    </div>
  );
}

/** Reports stick direction via a window event the input loop listens to. */
function VirtualJoystick() {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const base = baseRef.current!;
    const knob = knobRef.current!;
    let pointer: number | null = null;
    let touchId: number | null = null;
    function move(x: number, y: number) {
      const r = base.getBoundingClientRect();
      const radius = Math.max(16, Math.min(r.width,r.height)*0.36);
      let dx = x-r.left-r.width/2, dy = y-r.top-r.height/2;
      const d=Math.hypot(dx,dy);
      if(d>radius){dx*=radius/d;dy*=radius/d;}
      knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
      window.dispatchEvent(new CustomEvent("virtual-stick",{detail:joystickVector(dx,dy,radius)}));
    }
    function end() {
      const old=pointer;pointer=null;touchId=null;
      if(old!==null&&base.hasPointerCapture(old)){try{base.releasePointerCapture(old);}catch{/* pointer already ended */}}
      knob.style.transform="translate(-50%,-50%)";
      window.dispatchEvent(new CustomEvent("virtual-stick",{detail:{x:0,y:0}}));
    }
    function down(e: PointerEvent) {
      if(pointer!==null || e.button!==0)return;
      e.preventDefault(); e.stopPropagation();
      pointer=e.pointerId;
      try{base.setPointerCapture(e.pointerId);}catch{/* window release listeners remain active */}
      move(e.clientX,e.clientY);
    }
    function update(e: PointerEvent) {
      if(e.pointerId!==pointer)return;
      e.preventDefault();move(e.clientX,e.clientY);
    }
    function up(e: PointerEvent) {if(e.pointerId===pointer)end();}
    // Safari may cancel implicit capture or miss a release on the original
    // element during a HUD/layout change. Observe the owning touch as well.
    function touchStart(e: TouchEvent){
      if(touchId===null&&e.changedTouches.length===1)touchId=e.changedTouches[0].identifier;
    }
    function touchEnd(e: TouchEvent){
      if(pointer!==null&&(e.touches.length===0||touchId!==null&&!Array.from(e.touches).some(t=>t.identifier===touchId)))end();
      else if(pointer===null)touchId=null;
    }
    function visibility(){if(document.hidden)end();}
    base.addEventListener("touchstart",touchStart,{passive:true});
    window.addEventListener("touchend",touchEnd,true);
    window.addEventListener("touchcancel",touchEnd,true);
    window.addEventListener("pointerup",up,true);
    window.addEventListener("pointercancel",up,true);
    window.addEventListener("pagehide",end);
    document.addEventListener("visibilitychange",visibility);
    base.addEventListener("pointerdown",down);
    base.addEventListener("pointermove",update);
    base.addEventListener("pointerup",up);
    base.addEventListener("pointercancel",up);
    base.addEventListener("lostpointercapture",up);
    window.addEventListener("drak-taming-open",end);
    window.addEventListener("blur",end);
    return ()=>{
      base.removeEventListener("touchstart",touchStart);
      window.removeEventListener("touchend",touchEnd,true);
      window.removeEventListener("touchcancel",touchEnd,true);
      window.removeEventListener("pointerup",up,true);
      window.removeEventListener("pointercancel",up,true);
      window.removeEventListener("pagehide",end);
      document.removeEventListener("visibilitychange",visibility);
      base.removeEventListener("pointerdown",down);
      base.removeEventListener("pointermove",update);
      base.removeEventListener("pointerup",up);
      base.removeEventListener("pointercancel",up);
      base.removeEventListener("lostpointercapture",up);
      window.removeEventListener("drak-taming-open",end);
      window.removeEventListener("blur",end);
      end();
    };
  }, []);

  return (
    <div
      ref={baseRef}
      data-no-screen-joy
      className="drak-joystick absolute rounded-full select-none touch-none virtual-joystick-base" aria-label="Movement joystick"
      style={{
        background: "radial-gradient(circle, #ae906a22, #080707aa 72%)",
        border: "2px solid #8c7657",
        boxShadow: "inset 0 0 20px #0009",
      }}
    >
      <div
        ref={knobRef}
        className="absolute top-1/2 left-1/2"
        style={{
          width: "42%", height: "42%",
          transform: "translate(-50%, -50%)",
          borderRadius: "50%",
          background: "radial-gradient(circle at 30% 30%, #b69b78, #59412c 70%, #181313)",
          border: "2px solid #bda280",
          boxShadow: "0 2px 5px #000b",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

/** Bottom-right action buttons. Big = Attack. Small fan = pickup/potion/skills. */
export function ActionButtons({ room,contextual=false,blocked=false,active=true }: { room: Room<WorldState>;contextual?:boolean;blocked?:boolean;active?:boolean }) {
  const t=useT();
  const targetId=useStore(s=>s.targetMonsterId);
  const mobile=useMobileModeLayout();
  const inventoryOpen=useStore(s=>s.inventoryOpen);
  const gear=useStore(s=>s.characters?.find(c=>c.id===s.characterId)?.drakGear);
  const [,setTick]=useState(0);
  const [attackReadyAt,setAttackReadyAt]=useState(0);
  useEffect(()=>{setAttackReadyAt(0);return room.onMessage("drakCombatFeedback",v=>{if(v?.kind==="attack"&&Number.isFinite(v.remainingMs))setAttackReadyAt(Date.now()+Math.max(0,v.remainingMs));});},[room]);
  useEffect(()=>{const id=setInterval(()=>setTick(t=>t+1),300);return()=>clearInterval(id);},[]);
  const me=room.state.players.get(room.sessionId);
  const target=targetId?room.state.monsters.get(targetId):undefined;
  const attackRemaining=Math.max(0,attackReadyAt-Date.now());
  const node=mobile&&!contextual&&me?.drakRulesLevel&&target?drakResourceNode(room.state.mapId,target.id):null;
  const gather=node&&target&&me?gatherAvailability(node,target,me,gear,inventoryOpen):null;
  const attackUnavailable=mobile&&(!me||me.dead||inventoryOpen||!target||target.dead||!!gather&&!gather.available||contextual&&(blocked||!!me.drakRestKind||attackRemaining>0));
  function sendAttack(){
    if(mobile&&(document.querySelector(".drak-tame-arc")||contextual&&(blocked||useStore.getState().inventoryOpen||useStore.getState().activeModal||useStore.getState().activeNpcId||room.state.players.get(room.sessionId)?.dead||room.state.players.get(room.sessionId)?.drakRestKind)))return;
    if(!room.state.players.get(room.sessionId))return;
    const tid=useStore.getState().targetMonsterId;
    if(mobile&&gather){
      const live=tid?room.state.monsters.get(tid):undefined,p=room.state.players.get(room.sessionId),s=useStore.getState();
      const n=live?drakResourceNode(room.state.mapId,live.id):null;
      if(!n||!live||!p||tid!==targetId||!gatherAvailability(n,live,p,s.characters?.find(c=>c.id===s.characterId)?.drakGear,s.inventoryOpen).available)return;
    }
    if(tid&&!room.state.monsters.get(tid)?.dead&&room.state.monsters.has(tid))room.send("attack",{targetId:tid});
  }
  // Drak mobile primary is rendered by its confirmed mode; desktop and legacy actors retain their original path.
  if(!active||mobile&&me?.drakRulesLevel&&!contextual)return null;
  if(contextual)return <div className="drak-attack absolute select-none touch-none" data-no-screen-joy data-tutorial-target="attack"><GothicActionButton primary label="Attack" icon="attack" className="drak-primary" disabled={attackUnavailable} reason={attackUnavailable?"Attack unavailable or recovering":"Attack selected target"} countdown={attackRemaining} onAction={sendAttack}/></div>;
  return <>
    {!mobile&&<UtilityActions room={room}/>}
    <div className="drak-attack absolute select-none touch-none action-btn-attack" data-no-screen-joy data-tutorial-target="attack">
      <ActionBtn label={gather?"⛏":"⚔"} name={gather?"Gather":t('touch.attack')} hint={gather?gather.reason:t('touch.attackHint')} size="lg" primary mobilePress={mobile} disabled={attackUnavailable} onClick={sendAttack}/>
      {gather?<span className="drak-gather-label" role="status">{gather.available?"Gather":gather.short}</span>:mobile&&attackRemaining>0&&<span className="drak-primary-countdown" aria-label="Attack recovery">{(attackRemaining/1000).toFixed(1)}</span>}
    </div>
  </>;
}


/** One authoritative dispatch path shared by the existing Menu/desktop Tools
 * and contextual exploration controls. Inventory indices are resolved at tap. */
function sendWorldUtility(room:Room<WorldState>,action:"pickup"|"potion",expectedDrop?:string){
 const me=room.state.players.get(room.sessionId);if(!me)return;
 if(action==="pickup"){
  const drop=nearestOwnedDrop(room.state.drops.values(),me.pos,room.sessionId);
  if(drop&&(!expectedDrop||expectedDrop===drop.id))room.send("pickup",{dropId:drop.id});
 }else{
  const i=Array.from(me.inventory).findIndex(s=>s.itemId==="hp_potion");
  if(i>=0)room.send("useItem",{invIndex:i});
 }
}
function nearbyNpc(room:Room<WorldState>,me:Player){
 return NPCS.filter(n=>n.mapId===room.state.mapId&&Math.hypot(n.x-me.pos.x,n.z-me.pos.z)<=3.5)
  .sort((a,b)=>Math.hypot(a.x-me.pos.x,a.z-me.pos.z)-Math.hypot(b.x-me.pos.x,b.z-me.pos.z))[0];
}
/** Rendered only from the confirmed Exploration projection. No menu or new mode. */
export function MobileExplorationActions({room,blocked}:{room:Room<WorldState>;blocked:boolean}){
 const npcOpen=useStore(s=>!!s.activeNpcId||!!s.activeModal);
 const targetId=useStore(s=>s.targetMonsterId);
 const inventoryOpen=useStore(s=>s.inventoryOpen);
 const gear=useStore(s=>s.characters?.find(c=>c.id===s.characterId)?.drakGear);
 const me=room.state.players.get(room.sessionId);
 const drop=me?nearestOwnedDrop(room.state.drops.values(),me.pos,room.sessionId):undefined;
 const npc=me&&!drop?nearbyNpc(room,me):undefined;
 const qty=me?potionQuantity(me.inventory):0;
 const target=targetId?room.state.monsters.get(targetId):undefined;
 const node=target?drakResourceNode(room.state.mapId,target.id):null;
 const gather=node&&target&&me?gatherAvailability(node,target,me,gear,inventoryOpen):null;
 const unavailable=blocked||npcOpen||!me||me.dead||!!me.drakRestKind;
 const interact=()=>{
  const current=room.state.players.get(room.sessionId),s=useStore.getState();
  if(unavailable||!current||current.dead||current.drakRestKind||s.inventoryOpen||s.activeNpcId)return;
  if(drop){sendWorldUtility(room,"pickup",drop.id);return;}
  if(npc&&nearbyNpc(room,current)?.id===npc.id)useStore.setState({activeNpcId:npc.id});
 };
 const potion=()=>{
  const current=room.state.players.get(room.sessionId),s=useStore.getState();
  if(unavailable||!current||current.dead||current.drakRestKind||s.inventoryOpen||s.activeNpcId||current.hp>=current.maxHp||!potionQuantity(current.inventory))return;
  sendWorldUtility(room,"potion");
 };
 const gatherPress=()=>{const s=useStore.getState(),live=targetId?room.state.monsters.get(targetId):undefined,p=room.state.players.get(room.sessionId),n=live?drakResourceNode(room.state.mapId,live.id):null;if(unavailable||s.inventoryOpen||s.activeModal||s.activeNpcId||s.targetMonsterId!==targetId||!n||!live||!p||!gatherAvailability(n,live,p,s.characters?.find(c=>c.id===s.characterId)?.drakGear,s.inventoryOpen).available)return;room.send("attack",{targetId});};
 return <><div className="drak-attack absolute select-none touch-none" data-no-screen-joy data-tutorial-target="attack"><GothicActionButton primary label={gather?"Gather":"Interact"} icon={gather?"gather":"interact"} className="drak-primary" disabled={unavailable||(gather?!gather.available:!drop&&!npc)} reason={gather?.reason??(drop?"Pick up loot":npc?"Talk to "+npc.name:"Select a resource or approach a person")} onAction={gather?gatherPress:interact}/></div><div className="drak-exploration-arc" role="group" aria-label="Exploration actions" data-no-screen-joy>
  <div className="drak-explore-action"><GothicActionButton className="drak-touch-button" label={drop?"Pickup":npc?"Talk":"Nearby interaction"} caption={drop?"Pickup":npc?"Talk":"Interact"} icon="interact" reason={drop?"Pick up nearby loot":npc?"Talk to "+npc.name:"No nearby loot or person"} disabled={unavailable||(!drop&&!npc)} onAction={interact}/></div>
  <div className="drak-explore-action"><GothicActionButton className="drak-touch-button" label={"Potion · "+qty} caption={"Potion "+qty} icon="use" reason={qty===0?"No healing potions":me&&me.hp>=me.maxHp?"Health full":"Drink healing potion"} disabled={unavailable||qty===0||!me||me.hp>=me.maxHp} onAction={potion}/></div>
 </div></>;
}

/** Same utility actions and eligibility in desktop Tools or existing mobile Menu. */
export function UtilityActions({room,mobileMenu=false,onAction}:{room:Room<WorldState>;mobileMenu?:boolean;onAction?:()=>void}){
  const t=useT();
  const targetId=useStore(s=>s.targetMonsterId);
  const sessionId=room.sessionId;
  const [,setTick]=useState(0);
  const potionDialog=useAutoPotionDialog();
  const [utilityOpen,setUtilityOpen]=useState(false);
  useEffect(()=>{if(!mobileMenu&&!utilityOpen)return;const id=setInterval(()=>setTick(n=>n+1),300);return()=>clearInterval(id);},[mobileMenu,utilityOpen]);
  const me:Player|undefined=room.state.players.get(sessionId);
  // Detect biome spell availability
  let biomeSpellIcon: string | null = null;
  if (me && !me.drakRulesLevel && targetId) {
    const mapDef = MAPS[room.state.mapId as MapId];
    const biome = biomeAt(me.pos.x, me.pos.z, mapDef.size / 2);
    const map: Record<string, string> = {
      lake: "❄", forest: "🌿", mountains: "🪨", swamp: "☠", wilderness: "🌑",
    };
    biomeSpellIcon = map[biome] ?? null;
  }

  // Detect nearby tame-able animal (within 2.5m)
  let nearAnimalId: string | null = null;
  if (me && !me.dead && (me.drakRulesLevel ? !me.drakInCombat : !me.petKind)) {
    let nd = 2.5;
    for (const [, m] of room.state.monsters) {
      if (m.dead) continue;
      const cfg = (MONSTERS as any)[m.kind];
      if(me.drakRulesLevel?!(m.kind==="chicken"||m.kind==="wolf"&&m.drakSubdued):cfg?.aggroRange!==-1)continue;
      const d = Math.hypot(m.pos.x - me.pos.x, m.pos.z - me.pos.z);
      if (d < nd) { nd = d; nearAnimalId = m.id; }
    }
  }

  function send(action: "pickup" | "potion") {sendWorldUtility(room,action);}



  const wrap=(run:()=>void)=>()=>{run();if(mobileMenu)onAction?.();};
  const content=<>
        <ActionBtn label="↺" name="Camera" hint="Recenter camera behind character" size="sm" onClick={wrap(()=>window.dispatchEvent(new Event("drak-camera-recenter")))}/>
        <ActionBtn
          label={me?.flying ? "🪂" : "🪽"} name={me?.flying ? t('touch.flyLand') : t('touch.fly')}
          hint={me?.flying ? t('touch.flyLandHint') : t('touch.flyHint')}
          size="sm" variant={me?.flying ? "bot-on" : undefined}
          onClick={wrap(() => room.send("toggleFly", {}))}
        />
        <ActionBtn label="🤚" name={t('touch.pickup')} hint={t('touch.pickupHint')} size="sm" onClick={wrap(() => send("pickup"))} />
        {me?.drakRulesLevel?<ActionBtn label="🧪" name="Potion" hint="Drink healing potion" size="sm" onClick={wrap(()=>send("potion"))}/>:<ActionBtn
          label={loadAutoPotion().enabled ? "🧪" : "🚫"}
          name="auto-pot"
          hint={t('touch.autoPotionHint')}
          size="sm"
          variant={loadAutoPotion().enabled ? "bot-on" : undefined}
          onClick={potionDialog.open}
        />}

        {me?.petKind && !me.drakRulesLevel && (
          <ActionBtn
            label={me.mounted ? "🚶" : "🐎"} name={me.mounted ? t('touch.dismount') : t('touch.mount')}
            hint={me.mounted ? t('touch.dismountHint') : t('touch.mountHint')}
            size="sm" variant={me.mounted ? "bot-on" : undefined}
            onClick={wrap(() => room.send("mount", {}))}
          />
        )}
        {!mobileMenu&&me?.drakRulesLevel&&me.job==="fighter"&&targetId&&room.state.monsters.get(targetId)?.kind==="wolf"&&!room.state.monsters.get(targetId)?.drakSubdued&&!room.state.monsters.get(targetId)?.dead&&(
          <ActionBtn label="✊" name="Subdue" hint="Nonlethal melee strike" size="sm" onClick={wrap(()=>room.send("drakSubdue",{monsterId:targetId}))}/>
        )}
        {nearAnimalId && (!mobileMenu||!me?.drakRulesLevel) && (
          <ActionBtn
            label={room.state.monsters.get(nearAnimalId)?.kind==="wolf"?"🍖":"🌾"} name={room.state.monsters.get(nearAnimalId)?.kind==="wolf"?"Feed meat":t('touch.feed')} hint={t('touch.feedHint')}
            size="sm" variant="bot-on"
            onClick={wrap(() => {
              if(!me?.drakRulesLevel){room.send("feedAnimal",{monsterId:nearAnimalId});return;}
              const s=useStore.getState(),gear=s.characters?.find(c=>c.id===s.characterId)?.drakGear;
              if(gear)room.send("feedAnimal",{monsterId:nearAnimalId,gearRevision:gear.revision});
            })}
          />
        )}
        {biomeSpellIcon && targetId && (
          <ActionBtn
            label={biomeSpellIcon} name={t('touch.biomeSpell')} hint={t('touch.biomeSpellHint')}
            size="sm" variant="bot-on"
            onClick={wrap(() => room.send("biomeSpell", { targetId }))}
          />
        )}
  </>;
  return <>
    {mobileMenu?<div className="drak-menu-utilities" role="group" aria-label="World utilities">{content}</div>:<>
      <div className="drak-utility-toggle" data-no-screen-joy><button type="button" className="drak-frame" onClick={()=>setUtilityOpen(v=>!v)} aria-expanded={utilityOpen}>Tools {utilityOpen?"−":"+"}</button></div>
      {utilityOpen&&<div className="drak-utility drak-frame absolute flex flex-wrap gap-1.5 justify-end select-none touch-none" data-no-screen-joy>{content}</div>}
    </>}
    {potionDialog.render}
  </>;
}

function ActionBtn({ label, name, hint, size, primary, variant, disabled, onClick, mobilePress=false }: { label: string; name?: string; hint?: string; size?: "sm" | "md" | "lg"; primary?: boolean; variant?: "bot-on" | "bot-off"; disabled?: boolean; onClick: () => void; mobilePress?: boolean }) {
  const press=useCombatPress(mobilePress,!!disabled,onClick);
  // Shrink on mobile (landscape OR portrait) — uses MIN of w/h
  const isMobile = true; // unified compact sizing across screen sizes
  const dim = isMobile
    ? (size === "lg" ? 76 : size === "sm" ? 36 : 44)   // Attack 76px (was 64)
    : (size === "lg" ? 80 : size === "sm" ? 44 : 56);

  let bg: string;
  let border: string;
  let glow: string;
  let pulse = false;

  if (primary) {
    // Translucent orange gradient (Attack) so the scene behind shows through
    bg = "radial-gradient(circle at 30% 30%, rgba(251,146,60,0.78) 0%, rgba(194,65,12,0.78) 60%, rgba(124,45,18,0.78) 100%)";
    border = "#fb923c";
    glow = "rgba(251,146,60,0.5)";
  } else if (variant === "bot-on") {
    bg = "radial-gradient(circle at 30% 30%, #34d399 0%, #047857 60%, #064e3b 100%)";
    border = "#34d399";
    glow = "rgba(52,211,153,0.7)";
    pulse = true;
  } else if (variant === "bot-off") {
    bg = "radial-gradient(circle at 30% 30%, #334155 0%, #1e293b 60%, #0f172a 100%)";
    border = "#475569";
    glow = "rgba(100,116,139,0.2)";
  } else {
    bg = "radial-gradient(circle at 30% 30%, #475569 0%, #1e293b 60%, #0f172a 100%)";
    border = "#64748b";
    glow = "rgba(100,116,139,0.3)";
  }

  return (
    <button
      {...press}

      disabled={disabled}
      className={`drak-touch-button relative active:scale-95 transition-transform ${primary?"drak-primary":""} ${pulse ? "animate-pulse" : ""}`}
      style={{
        width: dim, height: dim,
        borderRadius: "50%",
        background: bg,
        border: primary ? `2px solid ${border}` : "1px solid #000",
        boxShadow: disabled
          ? "0 0 0 rgba(0,0,0,0)"
          : `0 0 12px ${glow}, inset 0 1px 0 rgba(255,255,255,0.15), 0 3px 8px rgba(0,0,0,0.5)`,
        color: "#fff",
        opacity: disabled ? 0.35 : 1,
        fontSize: isMobile ? (size === "lg" ? 26 : 18) : (size === "lg" ? 36 : 24),
        textShadow: "0 2px 4px rgba(0,0,0,0.6)",
      }}
      title={hint}
      aria-label={name || hint || label}
    >
      {label}
      {name && !primary && (
        <span
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[8px] text-white/50 bg-black/20 px-1 rounded-full whitespace-nowrap pointer-events-none"
          style={{
            border: "1px solid rgba(255,255,255,0.1)",
            textShadow: "0 1px 1px rgba(0,0,0,0.6)",
          }}
        >
          {name}
        </span>
      )}
    </button>
  );
}
