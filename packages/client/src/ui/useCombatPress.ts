import {useRef,type PointerEvent,type MouseEvent} from "react";
import {combatGestureAccepted} from "./drakMobileCombat";

// Pointer-up confirmation works for a second touch, unlike relying solely on
// synthetic click. Keep mouse/keyboard/assistive click semantics, and suppress
// the compatibility click after a handled touch so one press sends one action.
export function useCombatPress(enabled:boolean,disabled:boolean,activate:()=>void){
 const pending=useRef<{id:number;x:number;y:number}|null>(null);
 const handled=useRef(-Infinity);
 const allowed=()=>!disabled&&!document.querySelector(".drak-mode-dialog:modal");
 function down(e:PointerEvent<HTMLButtonElement>){
  if(e.pointerType!=="touch"||e.button!==0||!allowed()||pending.current)return;
  pending.current={id:e.pointerId,x:e.clientX,y:e.clientY};
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{/* implicit touch capture is sufficient */}
 }
 function move(e:PointerEvent<HTMLButtonElement>){
  const p=pending.current;
  if(p?.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>12)pending.current=null;
 }
 function cancel(e:PointerEvent<HTMLButtonElement>){
  if(pending.current?.id===e.pointerId)pending.current=null;
 }
 function up(e:PointerEvent<HTMLButtonElement>){
  if(e.pointerType!=="touch")return;
  const p=pending.current;
  handled.current=performance.now();
  if(p?.id!==e.pointerId)return;
  pending.current=null;
  e.preventDefault();
  const b=e.currentTarget;
  const inside=b.contains(document.elementFromPoint(e.clientX,e.clientY));
  if(allowed()&&combatGestureAccepted(p.x,p.y,e.clientX,e.clientY,inside))activate();
 }
 function click(e:MouseEvent<HTMLButtonElement>){
  if(!enabled){if(!disabled)activate();return;}
  // Safari may report a compatibility click as mouse; suppress it regardless
  // of reported pointer type. Keyboard/assistive clicks have detail zero.
  if(e.detail>0&&performance.now()-handled.current<700)return;
  if(allowed())activate();
 }
 return enabled?{onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:cancel,onLostPointerCapture:cancel,onClick:click}:{onClick:click};
}
