import type {BuildPiece} from "@game/shared";
type Preview={piece:Omit<BuildPiece,"id">;valid:boolean};
let current:Preview|null=null;
const subscribers=new Set<()=>void>();
export function setBuildPreview(value:Omit<BuildPiece,"id">|null,valid=true){
 const next=value?{piece:value,valid}:null;
 if(JSON.stringify(current)===JSON.stringify(next))return;
 current=next;for(const fn of subscribers)fn();
}
export function getBuildPreview(){return current;}
export function subscribeBuildPreview(fn:()=>void){subscribers.add(fn);return ()=>{subscribers.delete(fn);};}
let aiming=false;
let direction:{x:number;z:number}|null=null;
export function setBuildAiming(active:boolean){aiming=active;if(!active)direction=null;}
export function isBuildAiming(){return aiming;}
export function setBuildAimDirection(x:number,z:number){if(aiming)direction={x,z};}
export function getBuildAimDirection(){return direction;}
