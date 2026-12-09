import {useEffect,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {type Appearance,type GearStateV1} from "@game/shared";
import {HeroModel} from "./HeroModel";
import type {ModularActor,StudioMotion} from "./DrakModularActor";

type Props=React.ComponentProps<typeof HeroModel>&{weaponId?:string;armorId?:string;drakGear?:GearStateV1};
/** Legacy remains the fallback while the modular model is loading or unavailable. */
export function SavedHeroModel(props:Props){
  const ap=props.appearance?.modular;
  const key=ap&&props.appearance?.race==="variant_human"?JSON.stringify([ap,props.weaponId??"",props.armorId??"",props.drakGear?.slots,props.drakGear?.grip]):"";
  const [loaded,setLoaded]=useState<{key:string;actor:ModularActor}|null>(null);
  const latest=useRef(props);latest.current=props;
  const holder=useRef<THREE.Group>(null);
  const motion=useRef<StudioMotion>("idle");
  const actionUntil=useRef(0);
  useEffect(()=>{
    let cancelled=false,owned:ModularActor|undefined;
    setLoaded(null);motion.current="idle";actionUntil.current=0;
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
    let next:StudioMotion=motion.current;
    if(dead){next="idle";actionUntil.current=0;}
    else if(p.isAttacking?.()&&now>=actionUntil.current){next="slash";actionUntil.current=now+1400;}
    else if(p.isCasting?.()&&now>=actionUntil.current){next="cast";actionUntil.current=now+2000;}
    else if(now>=actionUntil.current)next=p.isMoving()?"run":"idle";
    if(next!==motion.current){motion.current=next;current.animator.set(next);}
    if(!dead)current.animator.update(Math.min(dt,.05));
  });
  return current?<group ref={holder}><primitive object={current.root} dispose={null}/></group>:<HeroModel {...props}/>;
}
