import type {BuildPiece} from "@game/shared";
type Preview=Omit<BuildPiece,"id">;
let current:Preview|null=null;
const subscribers=new Set<()=>void>();
export function setBuildPreview(value:Preview|null){
 if(JSON.stringify(current)===JSON.stringify(value))return;
 current=value;for(const fn of subscribers)fn();
}
export function getBuildPreview(){return current;}
export function subscribeBuildPreview(fn:()=>void){subscribers.add(fn);return ()=>{subscribers.delete(fn);};}
