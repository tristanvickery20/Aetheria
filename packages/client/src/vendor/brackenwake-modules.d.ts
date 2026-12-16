declare module "*brackenwake/models/armor/source-character.js" {
  export function createHistoricalCharacter(kind:string,options:Record<string,unknown>):Promise<import("../scene/models/DrakModularActor").SourceActor>;
}
declare module "*brackenwake/models/dispose-character.js" {
  export function disposeCharacter(actor:import("../scene/models/DrakModularActor").SourceActor):void;
}
declare module "*brackenwake/models/weapons.js" {
  export function mountLoadout(rig:unknown,weapon:string,shield:string):unknown;
}
declare module "*brackenwake/runtime/animation.js" {
  export class Animator {
    constructor(rig:unknown);
    speed:number;
    loop:boolean;
    duration:number;
    playing:boolean;
    set(motion:string):void;
    update(dt:number):void;
  }
}
