import {changeDrakGear,drakItem,drakQuickAction,drakHarvestPower,DRAK_HARVEST_REACH,type GearStateV1,type DrakItemId,type DrakResourceLocation} from "@game/shared";
type Pos={x:number;z:number};
type Drop={id:string;drakOwnerSid:string;pos:Pos};
export function nearestOwnedDrop<T extends Drop>(drops:Iterable<T>,pos:Pos,sessionId:string):T|undefined{
 let nearest:T|undefined,distance=2.5;
 for(const d of drops){if(d.drakOwnerSid&&d.drakOwnerSid!==sessionId)continue;const n=Math.hypot(d.pos.x-pos.x,d.pos.z-pos.z);if(n<distance){nearest=d;distance=n;}}
 return nearest;
}
export function potionQuantity(inventory:Iterable<{itemId:string;qty:number}>){let n=0;for(const item of inventory)if(item.itemId==="hp_potion")n+=item.qty;return n;}
type Context={blocked:boolean;busy:boolean;combat:boolean;hunger:number};
export function explorationSlotState(id:DrakItemId|null,gear:GearStateV1,ctx:Context){
 const item=drakItem(id),action=drakQuickAction(id);
 const bag=id?gear.bag[id]??0:0,equipped=id?Object.values(gear.slots).filter(x=>x===id).length:0,total=bag+equipped;
 let status="ready",short="Ready",available=true;
 if(!item||!action){status="empty";short="Assign";available=false;}
 else if(ctx.blocked||ctx.busy){status="blocked";short="Wait";available=false;}
 else if(action.kind==="equip"){
  const slot=item.kind==="shield"?"off_hand":"main_hand";
  if(gear.slots[slot]===id){status="equipped";short="Equipped";available=false;}
  else if(!bag){status=equipped?"equipped":"missing";short=equipped?"Equipped":"Missing";available=false;}
  else if(ctx.combat&&item.kind==="held"){status="blocked";short="Combat";available=false;}
  else if(!changeDrakGear(gear,gear.revision,{kind:"equip",slot,itemId:id}).ok){status="blocked";short="Blocked";available=false;}
 }
 else if(!bag){status="missing";short="Missing";available=false;}
 else if(action.kind==="eat"&&ctx.hunger>=100){status="blocked";short="Full";available=false;}
 else if(action.kind==="place"&&ctx.combat){status="blocked";short="Combat";available=false;}
 return {total,status,short,available,label:(item?.name??"Empty assignment")+" · "+short+(item?" · Quantity "+total:"")};
}
export function gatherAvailability(node:DrakResourceLocation,target:{dead:boolean;hp:number;resourceRevision:number},me:{pos:Pos;dead:boolean;hp:number;drakRestKind:string;mounted:boolean;flying:boolean},gear:GearStateV1|null|undefined,inventoryOpen:boolean){
 let reason="Gather selected resource",short="Gather";
 if(me.dead||me.hp<=0||me.drakRestKind||me.mounted||me.flying||inventoryOpen){reason="Gathering unavailable";short="Wait";}
 else if(target.dead||target.hp<=0){reason="Resource depleted";short="Depleted";}
 else if(target.resourceRevision<0||!gear){reason="Resource unavailable";short="Wait";}
 else if(Math.hypot(node.x-me.pos.x,node.z-me.pos.z)>DRAK_HARVEST_REACH){reason="Move closer to gather";short="Closer";}
 else if(drakHarvestPower(node.kind,gear)<=0){reason="Equip an iron pickaxe";short="Pickaxe";}
 return {available:short==="Gather",reason,short};
}
