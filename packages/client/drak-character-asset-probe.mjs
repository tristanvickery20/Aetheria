// Isolated asset compatibility probe. No gameplay, network calls, or save changes.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
const root=process.env.DRAK_ASSET_SOURCE;
assert.ok(root,"DRAK_ASSET_SOURCE required");
const load=path=>import(pathToFileURL(resolve(root,"site/fantasy-studio",path)).href);
const {createHistoricalCharacter}=await load("models/armor/source-character.js");
const {disposeCharacter}=await load("models/dispose-character.js");
const {Animator}=await load("runtime/animation.js");
const {mountLoadout}=await load("models/weapons.js");
const {hairstyles}=await load("data/hairstyles.js");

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
      animator.set(motion);animator.update(0.25);
      for(const bone of actor.rig.bones)assert.ok([...bone.position.toArray(),...bone.quaternion.toArray()].every(Number.isFinite));
    }
    console.log(JSON.stringify({bodyType,meshes,triangles,skinned,height:normalized.getSize(new THREE.Vector3()).y}));
    console.log("[PASS] historical character, customization, loadout, rig and seven motion paths");
  }finally{disposeCharacter(actor);}
}
