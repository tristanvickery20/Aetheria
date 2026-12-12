// Isolated asset compatibility probe. No gameplay, network calls, or save changes.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import {nativeRigPose} from "./src/scene/models/nativeRigPose.mjs";
const root=process.env.DRAK_ASSET_SOURCE;
assert.ok(root,"DRAK_ASSET_SOURCE required");
const load=path=>import(pathToFileURL(resolve(root,"site/fantasy-studio",path)).href);
const {createHistoricalCharacter}=await load("models/armor/source-character.js");
const {disposeCharacter}=await load("models/dispose-character.js");
const {Animator}=await load("runtime/animation.js");
const {mountLoadout}=await load("models/weapons.js");
const {hairstyles}=await load("data/hairstyles.js");
const {gripPoint}=await load("models/equipment-grips.js");

for(const bodyType of ["male","female"]){
  const actor=await createHistoricalCharacter("warrior",{
    bodyType,rigged:true,equipment:{head:"none",chest:"chain_chest"},
    customization:{hairStyle:hairstyles[bodyType][1].id}
  });
  try{
    assert.ok(actor.group instanceof THREE.Group,"must share Drak's Three.js instance");
    assert.ok(actor.rig?.skeleton?.bones.length>0,"skinned rig missing");
    mountLoadout(actor.rig,"longsword","heater");
    const wrapper=new THREE.Group();
    // Source models are Z-up, facing -Y. Drak is Y-up, facing +Z.
    const axis=new THREE.Group();axis.rotation.x=-Math.PI/2;axis.add(actor.group);wrapper.add(axis);
    wrapper.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(wrapper);
    const size=box.getSize(new THREE.Vector3());
    assert.ok(size.y>0&&Number.isFinite(size.y),"nonempty finite character height");
    wrapper.scale.setScalar(1.8/size.y);
    wrapper.updateMatrixWorld(true);
    const normalized=new THREE.Box3().setFromObject(wrapper);
    assert.ok(Math.abs(normalized.getSize(new THREE.Vector3()).y-1.8)<0.02);
    let meshes=0,triangles=0,skinned=0;
    actor.group.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      meshes++;if(o.isSkinnedMesh)skinned++;
      const g=o.geometry;
      triangles+=(g.index?.count??g.attributes.position?.count??0)/3;
    });
    assert.ok(skinned>0&&triangles>0);
    const animator=new Animator(actor.rig);animator.speed=1;
    for(const motion of ["idle","walk","run","slash","shield-bash","cast","hit"]){
      nativeRigPose(actor.group,()=>{animator.set(motion);animator.update(0.25);});
      for(const bone of actor.rig.bones)assert.ok([...bone.position.toArray(),...bone.quaternion.toArray()].every(Number.isFinite));
    }
    // Exercise actual game transform: character moves/rotates in a Y-up world.
    const world=new THREE.Group();world.position.set(12,2,-8);world.rotation.y=1.3;world.add(wrapper);
    nativeRigPose(actor.group,()=>mountLoadout(actor.rig,"greatsword","none"));
    const sword=actor.group.userData.loadout[0];
    assert.ok(sword.userData.twoHandedGrip,"greatsword requires two-hand contact profile");
    const nativeScale=wrapper.scale.x;
    let maxError=0;
    for(const motion of ["idle","walk","run","slash","heavy"]){
      nativeRigPose(actor.group,()=>animator.set(motion));
      for(let i=0;i<8;i++){
        nativeRigPose(actor.group,()=>animator.update(.1));
        world.updateMatrixWorld(true);
        for(const side of ["R","L"]){
          const local=sword.userData.twoHandedGrip[side==="R"?"right":"left"];
          const contact=sword.localToWorld(new THREE.Vector3(...local));
          const palm=actor.rig.joints["hand"+side].localToWorld(gripPoint(actor.rig,side));
          const error=contact.distanceTo(palm)/nativeScale;
          assert.ok(Number.isFinite(error),"finite hand contact");
          maxError=Math.max(maxError,error);
        }
      }
    }
    // Native units: this is a coarse anti-detachment threshold, not final
    // visual clipping/animation quality approval.
    assert.ok(maxError<.8,"greatsword palm detached: "+bodyType+" "+maxError);
    console.log("[PASS] transformed greatsword palm contact, max native error="+maxError);
    console.log(JSON.stringify({bodyType,meshes,triangles,skinned,height:normalized.getSize(new THREE.Vector3()).y}));
    console.log("[PASS] historical character, customization, loadout, rig and seven motion paths");
  }finally{disposeCharacter(actor);}
}
