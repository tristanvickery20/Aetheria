import type {GearStateV1} from "./drakEquipment.js";
import type {EconomyState} from "./drakRules.js";
export const DRAK_ARENA_LIMIT=10;
export const DRAK_ARENA_PLAYER_SPEED=3.4;
export const DRAK_ARENA_ENEMY_SPEED=2.1;
export type ArenaPoint={x:number;z:number};
export type ArenaActor={id:string;hp:number;maxHp:number;pos:ArenaPoint;economy:EconomyState;cooldowns:Record<"weapon_attack"|"second_wind",number>;secondWind:number;lastSeq:number;gearRevision:number;ac:number;weaponId:string|null;attackBonus:number};
export type ArenaEnemy={id:string;hp:number;maxHp:number;pos:ArenaPoint;ac:number};
export type ArenaHero={id:string;name:string;appearance:string;gear:GearStateV1};
export type ArenaPhase="ready"|"active"|"victory"|"defeat";
export type ArenaSnapshot={actors:ArenaActor[];enemies:ArenaEnemy[];heroes:ArenaHero[];connectedActorIds:string[];phase:ArenaPhase;serverNow:number};
export function arenaDirection(value:unknown):ArenaPoint|null{
 if(!value||typeof value!=="object")return null;
 const {x,z}=value as ArenaPoint;
 if(typeof x!=="number"||typeof z!=="number"||!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>1||Math.abs(z)>1)return null;
 const len=Math.hypot(x,z);
 return len>1?{x:x/len,z:z/len}:{x,z};
}
export function arenaMove(from:ArenaPoint,direction:ArenaPoint,speed:number,dt:number):ArenaPoint{
 const clamp=(n:number)=>Math.max(-DRAK_ARENA_LIMIT,Math.min(DRAK_ARENA_LIMIT,n));
 const step=speed*Math.max(0,Math.min(.15,dt));
 return {x:clamp(from.x+direction.x*step),z:clamp(from.z+direction.z*step)};
}
