import {useEffect,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {type Appearance,type GearStateV1} from "@game/shared";
import {HeroModel} from "./HeroModel";
import type {ModularActor,StudioMotion} from "./DrakModularActor";

type Props=React.ComponentProps<typeof HeroModel>&{weaponId?:string;armorId?:string;drakGear?:GearStateV1;attackStamp?:()=>number};
/** Legacy remains the fallback while the modular model is loading or unavailable. */
export function SavedHeroModel(props:Props){
  const ap=props.appearance?.modular;
  const key=ap&&props.appearance?.race==="variant_human"?JSON.stringify([ap,props.weaponId??"",props.armorId??"",props.drakGear?.slots,props.drakGear?.grip]):"";
  const [loaded,setLoaded]=useState<{key:string;actor:ModularActor}|null>(null);
  const latest=useRef(props);latest.current=props;
  const holder=useRef<THREE.Group>(null);
  const motion=useRef<StudioMotion>("idle");
  const actionUntil=useRef(0);
  const seenAttack=useRef(0);
  const wasAttacking=useRef(false);
  useEffect(()=>{
    let cancelled=false,owned:ModularActor|undefined;
    setLoaded(null);motion.current="idle";actionUntil.current=0;seenAttack.current=0;wasAttacking.current=false;
    if(!key||!ap)return;
    import("./DrakModularActor").then(m=>m.buildModularActor(props.drakGear?m.choiceForDrakGear(ap,props.drakGear):m.choiceForSavedAppearance(ap,props.weaponId,props.armorId))).then(actor=>{
      if(cancelled){actor.dispose();return;}
      owned=actor;setLoaded({key,actor});
    }).catch(()=>{if(!cancelled)setLoaded(null);});
    return ()=>{cancelled=true;owned?.dispose();};
  },[key]);
  const current=loaded?.key===key?loaded.actor:null;
  useFrame((_,dt)=>{
    if(!current||!holder.current)return;
    const p=latest.current,dead=p.isDead?.()??false;
    holder.current.rotation.x=THREE.MathUtils.lerp(holder.current.rotation.x,dead?Math.PI/2:0,.15);
    const now=performance.now();
    const stamp=p.attackStamp?.()??0;
    const activeAttack=p.isAttacking?.()??false;
    const attack=stamp>seenAttack.current||(activeAttack&&!wasAttacking.current);
    seenAttack.current=Math.max(stamp,seenAttack.current);wasAttacking.current=activeAttack;
    let next:StudioMotion=motion.current,restart=false;
    if(dead){next="idle";actionUntil.current=0;}
    else if(attack){next="slash";restart=true;actionUntil.current=now+Math.max(250,current.animator.duration*1000);}
    else if(p.isCasting?.()&&now>=actionUntil.current&&motion.current!=="cast"){next="cast";restart=true;}
    else if((motion.current!=="slash"&&motion.current!=="cast")||!current.animator.playing)next=p.isMoving()?"run":"idle";
    if(next!==motion.current||restart){motion.current=next;current.animator.set(next,next==="run"||next==="idle");if(next==="slash"||next==="cast")actionUntil.current=now+current.animator.duration*1000;}
    if(!dead)current.animator.update(Math.min(dt,.05));
  });
  return current?<group ref={holder}><primitive object={current.root} dispose={null}/></group>:<HeroModel {...props}/>;
}
