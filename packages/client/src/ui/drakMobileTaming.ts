import {DRAK_TAME_REACH,DRAK_WOLF_TAME_FOOD,fighterWeaponRange,type GearStateV1} from "@game/shared";
type Pos={x:number;z:number};
type Actor={job:string;drakRulesLevel:number;dead:boolean;hp:number;drakRestKind:string;drakInCombat:boolean;mounted:boolean;flying:boolean;pos:Pos};
type Target={id:string;kind:string;dead:boolean;hp:number;pos:Pos;drakSubdued:boolean;drakTorpor:number;drakTameProgress:number};
export type TameAction="subdue"|"feed";
export function tameInteraction(actor:Actor|undefined,target:Target|undefined,gear:GearStateV1|undefined|null,map:string,blocked:boolean,waiting:boolean,digesting:boolean,recovering:boolean){
 const eligible=target&&!target.dead&&target.hp>0&&(target.kind==="chicken"||target.kind==="wolf")?target:null;
 const wolf=eligible?.kind==="wolf",action:TameAction=wolf&&!eligible?.drakSubdued?"subdue":"feed";
 const food=wolf?DRAK_WOLF_TAME_FOOD:"berry";
 const quantity=eligible?(gear?.bag[food]??0):0;
 let reason="";
 if(!eligible)reason="Select a living chicken or wolf";
 else if(blocked||!actor||!gear||map!=="field"||!actor.drakRulesLevel||!["fighter","wizard"].includes(actor.job)||actor.dead||actor.hp<=0||actor.drakRestKind||actor.mounted||actor.flying)reason="Taming unavailable";
 else if(waiting)reason="Waiting for server";
 else if(action==="subdue"&&actor.job!=="fighter")reason="Fighter Subdue required";
 else if(Math.hypot(actor.pos.x-eligible.pos.x,actor.pos.z-eligible.pos.z)>DRAK_TAME_REACH)reason="Move closer (2.5m)";
 else if(action==="subdue"&&fighterWeaponRange(gear).ranged)reason="Equip a melee weapon";
 else if(action==="subdue"&&recovering)reason="Strike recovering";
 else if(action==="feed"&&actor.drakInCombat)reason="Leave combat to feed";
 else if(action==="feed"&&!quantity)reason="Suitable food missing";
 else if(action==="feed"&&digesting)reason="Digesting food";
 return {targetId:eligible?.id??null,name:wolf?"Wolf":eligible?"Chicken":"",action,food,quantity,foodLabel:wolf?"Raw wolf meat":"Berries",unconscious:!!wolf&&!!eligible?.drakSubdued,torpor:wolf?Math.max(0,Math.min(100,eligible.drakTorpor)):null,progress:eligible?Math.max(0,Math.min(100,eligible.drakTameProgress)):0,available:!reason,reason};
}
export function tameFailure(reason:string){
 const labels:Record<string,string>={busy:"Creature or character busy",digesting:"Wait for digestion",food:"Suitable food missing",awake:"Wolf woke up",full:"Pet roster full",range:"Move closer",stale:"Inventory changed; try again",consumed:"Creature already tamed",conflict:"Inventory changed; try again",draw_weapon:"Weapon drawing; try again",melee_required:"Equip a melee weapon",line_of_sight:"Find a clear line of sight",action_recovering:"Strike recovering",stunned:"Cannot act while stunned"};
 return labels[reason]??"Taming action unavailable";
}

/** Open the inspection even if food is absent or a receipt is pending. Range
 * and actor eligibility only govern opening; the server governs every feed. */
export function canOpenTamingPanel(actor:Actor|undefined,target:Target|undefined,gear:GearStateV1|undefined|null,map:string,blocked:boolean){
 return !!(actor&&target&&gear&&!blocked&&map==="field"&&actor.drakRulesLevel&&["fighter","wizard"].includes(actor.job)&&!actor.dead&&actor.hp>0&&!actor.drakRestKind&&!actor.mounted&&!actor.flying&&!actor.drakInCombat&&target.kind==="wolf"&&target.drakSubdued&&!target.dead&&target.hp>0&&Math.hypot(actor.pos.x-target.pos.x,actor.pos.z-target.pos.z)<=DRAK_TAME_REACH);
}
