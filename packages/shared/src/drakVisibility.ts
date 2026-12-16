/** Client presentation only: authoritative entities remain in the room state.
 * Retain already-mounted nearby models, admit nearest first with bounded batch
 * size, and never delay the selected target. No changes to combat or spawning. */
export type SceneEntity={id:string;pos:{x:number;z:number}};
export function selectSceneEntities<T extends SceneEntity>(entities:Iterable<T>,previous:readonly T[],x:number,z:number,selectedId:string|null|undefined,batch=8):T[]{
 const retained=new Set(previous.map(e=>e.id)),next:T[]=[],candidates:{e:T;d:number}[]=[];
 for(const e of entities){
  const d=(e.pos.x-x)**2+(e.pos.z-z)**2;
  if(e.id===selectedId||(retained.has(e.id)&&d<=70*70))next.push(e);
  else if(d<=62*62)candidates.push({e,d});
 }
 candidates.sort((a,b)=>a.d-b.d||a.e.id.localeCompare(b.e.id));
 for(let i=0;i<Math.min(batch,candidates.length);i++)next.push(candidates[i].e);
 // Stable order avoids remounting/reconciliation when the distance order changes.
 next.sort((a,b)=>a.id.localeCompare(b.id));
 return next.length===previous.length&&next.every((e,i)=>e===previous[i])?previous as T[]:next;
}
