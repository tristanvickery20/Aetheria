import type {GearStateV1} from "@game/shared";
/** Single-process preview notifications. Persisted gear is always the source of truth. */
type Listener=(id:string,gear:GearStateV1)=>void;
const listeners=new Set<Listener>();
export const subscribeDrakGear=(listener:Listener)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
export function publishDrakGear(id:string,gear:GearStateV1){
 for(const listener of listeners)try{listener(id,gear);}catch(e){console.error("[Drak gear notification]",e);}
}
export function publicDrakGear(gear:GearStateV1):string{
 return JSON.stringify({version:gear.version,revision:gear.revision,slots:gear.slots,grip:gear.grip,bag:{}});
}
