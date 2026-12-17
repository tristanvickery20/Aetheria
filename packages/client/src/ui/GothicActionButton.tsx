import {useCombatPress} from "./useCombatPress";
export type GothicActionIcon="attack"|"gather"|"interact"|"use"|"place"|"rotate"|"snap"|"near-far"|"cancel"|"subdue"|"feed"|"feed-berry"|"inspect";
export function GothicActionButton({label,icon,primary=false,disabled=false,pressed,reason,onAction,className="",caption,countdown}:{label:string;icon:GothicActionIcon;primary?:boolean;disabled?:boolean;pressed?:boolean;reason?:string;onAction:()=>void;className?:string;caption?:string;countdown?:number}){
 const press=useCombatPress(true,disabled,onAction);
 return <button type="button" {...press} aria-label={label} aria-pressed={pressed} title={reason||label} data-action-icon={icon} data-primary={primary?"true":undefined} className={className+" drak-gothic-action"+(primary?" drak-context-primary":"")} disabled={disabled}><span className="drak-action-art" aria-hidden="true"/><small>{caption||label}</small>{countdown!==undefined&&countdown>0&&<span className="drak-action-cooldown" aria-label="Recovering">{(countdown/1000).toFixed(1)}</span>}</button>;
}
