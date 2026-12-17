import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {MOBILE_MODES,type MobileModeAction,type MobileModeState,type MobileContextMode} from "./drakMobileModes";
// Browser chrome can shrink an iPhone's landscape viewport below 300px.
// Keep the layout independent of height, and keep MobileHud.css in sync.
export const TOUCH_QUERY="(hover: none) and (pointer: coarse)";
export const MOBILE_LAYOUT_QUERY=TOUCH_QUERY+" and (orientation: landscape) and (min-width: 568px)";
function useMediaQuery(query:string){
 const [matches,setMatches]=useState(()=>typeof window!=="undefined"&&window.matchMedia(query).matches);
 useEffect(()=>{const media=window.matchMedia(query);const sync=()=>setMatches(media.matches);sync();media.addEventListener("change",sync);return()=>media.removeEventListener("change",sync);},[query]);
 return matches;
}
export function useTouchInput(){return useMediaQuery(TOUCH_QUERY);}
export function useMobileModeLayout(){return useMediaQuery(MOBILE_LAYOUT_QUERY);}
const labels:Record<MobileContextMode,{name:string;icon:string;short:string}>={
 exploration:{name:"Exploration",icon:"◈",short:"Explore"},combat:{name:"Combat",icon:"⚔",short:"Combat"},
 construction:{name:"Construction",icon:"⚒",short:"Build"},taming:{name:"Taming",icon:"✋",short:"Tame"}
};
function ModeDialog({state,open,onAction}:{state:MobileModeState;open:boolean;onAction:(action:MobileModeAction)=>void}){
 const ref=useRef<HTMLDialogElement>(null),cancelRef=useRef<HTMLButtonElement>(null);
 // Keep one native dialog mounted. Avoid top-layer churn from StrictMode
 // effect replay on every open, and establish modality before paint.
 useLayoutEffect(()=>{const d=ref.current;if(!d)return;if(open&&!d.open){d.showModal();cancelRef.current?.focus();}else if(!open&&d.open)d.close();},[open]);
 // The native top layer is released on DOM removal. Do not close from a passive
 // StrictMode cleanup, which can race the layout effect that opens this dialog.
 return <dialog ref={ref} className="drak-mode-dialog" aria-label="Choose gameplay mode" data-no-screen-joy
  onClose={()=>{if(open&&!ref.current?.open)onAction({type:"cancel"});}} onCancel={e=>{e.preventDefault();onAction({type:"cancel"});}} onKeyDown={e=>e.stopPropagation()}>
  <h2>Choose mode</h2><p>Current: {labels[state.confirmed].name}</p>
  <div className="drak-mode-options">{MOBILE_MODES.map(mode=><button key={mode} type="button" aria-pressed={state.draft===mode} onClick={()=>onAction({type:"choose",mode})}><span aria-hidden="true">{labels[mode].icon} </span>{labels[mode].name}</button>)}</div>
  <div className="drak-mode-confirm"><button type="button" ref={cancelRef} onClick={()=>onAction({type:"cancel"})}>Cancel</button><button type="button" disabled={state.draft===state.confirmed} onClick={()=>onAction({type:"confirm"})}>Confirm mode</button></div>
 </dialog>;
}
export function MobileModePicker({state,disabled,onAction}:{state:MobileModeState;disabled:boolean;onAction:(action:MobileModeAction)=>void}){
 const label=labels[state.confirmed];
 return <>
 <button type="button" className="drak-mobile-mode-launcher" data-no-screen-joy data-mode={state.confirmed} aria-label="Change mode" title={"Mode: "+label.name} aria-haspopup="dialog" aria-expanded={state.draft!==null} disabled={disabled} onClick={()=>onAction({type:"open"})}><span aria-hidden="true">{label.icon}</span><small>{label.short}</small></button>
 <ModeDialog state={state} open={state.draft!==null&&!disabled} onAction={onAction}/>
 </>;
}
