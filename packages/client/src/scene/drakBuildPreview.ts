import type {BuildPiece} from "@game/shared";
type Preview={piece:Omit<BuildPiece,"id">;valid:boolean};
let current:Preview|null=null;
const subscribers=new Set<()=>void>();
export function setBuildPreview(value:Omit<BuildPiece,"id">|null,valid=true){
 const next=value?{piece:value,valid}:null;
 if(JSON.stringify(current)===JSON.stringify(next))return;
 current=next;for(const fn of subscribers)fn();
}
// Separate UI lifetimes so a retired panel cannot erase its successor\'s ghost.
let previewOwner:symbol|null=null;
export function createBuildPreviewPublisher(){
 const owner=Symbol("build-preview");
 const clear=()=>{if(previewOwner===owner){previewOwner=null;setBuildPreview(null);}};
 return {publish(value:Omit<BuildPiece,"id">|null,valid=true){
  if(!value){clear();return;}
  previewOwner=owner;setBuildPreview(value,valid);
 },clear};
}
export function getBuildPreview(){return current;}
export function subscribeBuildPreview(fn:()=>void){subscribers.add(fn);return ()=>{subscribers.delete(fn);};}
let aiming=false;
let direction:{x:number;z:number}|null=null;
export function setBuildAiming(active:boolean){aiming=active;if(!active)direction=null;}
export function isBuildAiming(){return aiming;}
export function setBuildAimDirection(x:number,z:number){if(aiming)direction={x,z};}
export function getBuildAimDirection(){return direction;}
