// Presentation only: map existing Hotbar slot indices to the mobile arc.
// The original assignments remain available, including rest and attack.
export function mobileAbilityIndices(kind:"fighter"|"wizard"|"legacy",level:number,legacy:number[]):number[]{
 if(kind==="wizard")return [0,1,2,5,6];
 if(kind==="fighter")return level>=2?[0,3,4]:[0,4];
 return [...new Set(legacy.filter(n=>Number.isInteger(n)&&n>=0&&n<12))].slice(0,5);
}

export function combatGestureAccepted(startX:number,startY:number,endX:number,endY:number,inside:boolean):boolean{
 return inside&&Math.hypot(endX-startX,endY-startY)<=12;
}
