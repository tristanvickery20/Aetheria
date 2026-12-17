// UI receipt gate only: the server still validates and consumes exactly one kit.
export function buildReceiptReady(receipt:{revision:number;structureId:string}|null,gearRevision:number,structureIds:readonly string[]){
 return !receipt||(gearRevision>=receipt.revision&&structureIds.includes(receipt.structureId));
}
const reasons:Record<string,string>={invalid:"Aim at a valid grid or support",map:"Field only",range:"Move closer",bounds:"Outside building area",terrain:"Too steep for foundation supports",terrain_level:"Ground too high or low for this snap level",blocked:"Blocked by water, obstacle or player",occupied:"Space occupied",support:"Needs an owned foundation, doorway or opposite walls",permission:"Not your support",capacity:"Build limit reached",kit_required:"No kits left",stale:"Inventory changed",conflict:"Placement conflict",unavailable:"Building unavailable",busy:"Try again shortly"};
export function buildPlacementReason(reason:string){return reasons[reason]??"Placement unavailable";}
