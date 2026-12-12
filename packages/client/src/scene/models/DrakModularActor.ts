import * as THREE from "three";
import {nativeRigPose} from "./nativeRigPose.mjs";
import {createHistoricalCharacter} from "../../vendor/brackenwake/models/armor/source-character.js";
import {disposeCharacter} from "../../vendor/brackenwake/models/dispose-character.js";
import {mountLoadout} from "../../vendor/brackenwake/models/weapons.js";
import {Animator} from "../../vendor/brackenwake/runtime/animation.js";

export type SourceActor={group:THREE.Group;rig:unknown};
import { MODULAR_FACE_OPTIONS, MODULAR_HAIR_OPTIONS, MODULAR_SKIN_OPTIONS, MODULAR_HAIR_COLORS, type ModularAppearance, type GearStateV1 } from "@game/shared";
export type BodyFit="male"|"female";
export type StudioChoice={body:BodyFit;face:string;hair:string;skin:string;hairColor:string;armor:"cloth"|"chain"|"leather"|"plate";weapon:"longsword"|"greatsword"|"longbow"|"dagger"|"shortsword"|"rapier"|"none";shield:boolean;offhand?:"dagger"|"torch"};
export const FACE_OPTIONS=MODULAR_FACE_OPTIONS;
export const HAIR_OPTIONS=MODULAR_HAIR_OPTIONS;
export const SKIN_OPTIONS=MODULAR_SKIN_OPTIONS;
export const HAIR_COLOR_OPTIONS=MODULAR_HAIR_COLORS;
export function choiceForSavedAppearance(ap:ModularAppearance,weaponId="",armorId=""):StudioChoice {
  const armor=armorId==="chainmail"?"chain":armorId==="leather_armor"?"leather":["iron_armor","knight_armor","dragon_plate"].includes(armorId)?"plate":"cloth";
  const weapon=weaponId.includes("bow")?"longbow":["wood_sword","iron_sword","mithril_sword","blade_of_dawn","frost_blade"].includes(weaponId)?"longsword":"none";
  return {...ap,armor,weapon,shield:false};
}
/** Supported visual subset only. No claim of exact render support for every catalog item. */
export function choiceForDrakGear(ap:ModularAppearance,gear:GearStateV1):StudioChoice{
 const main=gear.slots.main_hand,off=gear.slots.off_hand,chest=gear.slots.chest;
 const supported=["longsword","greatsword","longbow","dagger","shortsword","rapier"] as const;
 const weapon=gear.grip==="two"&&main==="longsword"?"none":supported.includes(main as typeof supported[number])?main as typeof supported[number]:"none";
 const armor=chest==="chain_mail"?"chain":chest==="leather"?"leather":chest==="plate"?"plate":"cloth";
 return {...ap,weapon,armor,shield:off==="shield",offhand:off==="dagger"||off==="torch"?off:undefined};
}
export const DEFAULT_STUDIO_CHOICE:StudioChoice={body:"male",face:"default",hair:"default",skin:"warm-tan",hairColor:"dark-brown",armor:"chain",weapon:"longsword",shield:true};
export const STUDIO_MOTIONS=["idle","walk","run","slash","shield-bash","cast","hit"] as const;
export type StudioMotion=typeof STUDIO_MOTIONS[number];

/** Shared model adapter, preview-only until serialized appearance is approved. */
export async function buildModularActor(choice:StudioChoice){
  const actor=await createHistoricalCharacter("warrior",{
    bodyType:choice.body,rigged:true,
    equipment:{head:"none",chest:choice.armor+"_chest",hands:"leather_hands",wrists:"leather_wrists",waist:"leather_waist",legs:"leather_legs",feet:"leather_feet",back:"none"},
    customization:{facePreset:choice.face,hairStyle:choice.hair,skinTone:choice.skin,hairColor:choice.hairColor},
  });
  try{
    if(!actor.rig)throw Error("Character rig missing");
    mountLoadout(actor.rig,"none","none");
    const root=new THREE.Group(),axis=new THREE.Group();
    axis.rotation.x=-Math.PI/2;axis.add(actor.group);root.add(axis);
    root.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(root);
    const height=bounds.max.y-bounds.min.y;
    if(!Number.isFinite(height)||height<=0)throw Error("Invalid model bounds");
    const scale=1.8/height;
    root.scale.setScalar(scale);
    root.position.y=-bounds.min.y*scale;
    const sourceAnimator=new Animator(actor.rig);sourceAnimator.speed=1;sourceAnimator.loop=true;
    nativeRigPose(actor.group,()=>mountLoadout(actor.rig,choice.weapon,choice.shield?"heater":choice.offhand??"none"));
    const animator={set:(motion:string,loop=true)=>nativeRigPose(actor.group,()=>{sourceAnimator.loop=loop;sourceAnimator.set(motion);}),update:(dt:number)=>nativeRigPose(actor.group,()=>sourceAnimator.update(dt)),get playing(){return sourceAnimator.playing;},get duration(){return sourceAnimator.duration;}};
    animator.set("idle");
    return {root,animator,dispose:()=>{root.removeFromParent();disposeCharacter(actor);}};
  }catch(e){disposeCharacter(actor);throw e;}
}
export type ModularActor=Awaited<ReturnType<typeof buildModularActor>>;
