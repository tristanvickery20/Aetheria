import * as THREE from "three";
import {createHistoricalCharacter} from "../../vendor/brackenwake/models/armor/source-character.js";
import {disposeCharacter} from "../../vendor/brackenwake/models/dispose-character.js";
import {mountLoadout} from "../../vendor/brackenwake/models/weapons.js";
import {Animator} from "../../vendor/brackenwake/runtime/animation.js";

export type SourceActor={group:THREE.Group;rig:unknown};
export type BodyFit="male"|"female";
export type StudioChoice={body:BodyFit;face:string;hair:string;skin:string;hairColor:string;armor:"chain"|"leather"|"plate";weapon:"longsword"|"longbow"|"none";shield:boolean};
export const FACE_OPTIONS={male:["default","chiseled","broad","soft","long"],female:["default","heart","square","round","oval"]} as const;
export const HAIR_OPTIONS={male:["default","close_crop","side_part","curly_crop","top_knot","tied_locs"],female:["default","pixie","bob","long_braid","rounded_curls","high_bun"]} as const;
export const SKIN_OPTIONS=["porcelain","rose-beige","warm-beige","golden-beige","olive-beige","warm-tan","amber-brown","olive-brown","warm-brown","deep-brown","rich-brown","deep-ebony"] as const;
export const HAIR_COLOR_OPTIONS=["dark-brown","black","chestnut","auburn","copper","blond","ash-blond","silver"] as const;
export const DEFAULT_STUDIO_CHOICE:StudioChoice={body:"male",face:"default",hair:"default",skin:"warm-tan",hairColor:"dark-brown",armor:"chain",weapon:"longsword",shield:true};
export const STUDIO_MOTIONS=["idle","walk","run","slash","shield-bash","cast","hit"] as const;
export type StudioMotion=typeof STUDIO_MOTIONS[number];

/** Shared model adapter, preview-only until serialized appearance is approved. */
export async function buildModularActor(choice:StudioChoice){
  const actor=await createHistoricalCharacter("warrior",{
    bodyType:choice.body,rigged:true,
    equipment:{head:"none",chest:choice.armor+"_chest"},
    customization:{facePreset:choice.face,hairStyle:choice.hair,skinTone:choice.skin,hairColor:choice.hairColor},
  });
  try{
    if(!actor.rig)throw Error("Character rig missing");
    mountLoadout(actor.rig,choice.weapon,choice.shield&&choice.weapon==="longsword"?"heater":"none");
    const root=new THREE.Group(),axis=new THREE.Group();
    axis.rotation.x=-Math.PI/2;axis.add(actor.group);root.add(axis);
    root.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(root);
    const height=bounds.max.y-bounds.min.y;
    if(!Number.isFinite(height)||height<=0)throw Error("Invalid model bounds");
    const scale=1.8/height;
    root.scale.setScalar(scale);
    root.position.y=-bounds.min.y*scale;
    const animator=new Animator(actor.rig);animator.speed=1;animator.loop=true;animator.set("idle");
    return {root,animator,dispose:()=>{root.removeFromParent();disposeCharacter(actor);}};
  }catch(e){disposeCharacter(actor);throw e;}
}
export type ModularActor=Awaited<ReturnType<typeof buildModularActor>>;
