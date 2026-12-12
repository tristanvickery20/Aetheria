import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import * as THREE from "three";
import type { MapId } from "@game/shared";

const DAY_LENGTH_MS = 5 * 60 * 1000;

/** Drak atmosphere: overcast daylight, cool twilight, legible moonlight.
 * No postprocessing, atmospheric sky shader, or animated cloud sprites.
 */
export function DayNight({ mapId }: { mapId: MapId }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const ambient = useRef<THREE.AmbientLight>(null);
  const stars = useRef<THREE.Group>(null);
  const { scene } = useThree();
  const colors = useMemo(()=>({
    day: new THREE.Color("#a2a9a4"),
    dusk: new THREE.Color("#81736a"),
    night: new THREE.Color("#263342"),
    dayLight: new THREE.Color("#e8dfcb"),
    nightLight: new THREE.Color("#a8b9da"),
    scratch: new THREE.Color(),
    sky: new THREE.Color("#a2a9a4"),
  }),[]);
  useEffect(()=>{
    const previous=scene.background;
    scene.background=colors.sky;
    return ()=>{scene.background=previous;};
  },[scene,colors]);
  useFrame(()=>{
    const t=(Date.now()%DAY_LENGTH_MS)/DAY_LENGTH_MS;
    const angle=t*Math.PI*2-Math.PI/2;
    const sy=Math.sin(angle);
    const day=mapId==="field"?THREE.MathUtils.smoothstep(sy,-0.30,0.28):0.65;
    const dusk=mapId==="field"?Math.max(0,1-Math.abs(sy)*5)*0.48:0;
    colors.sky.copy(colors.night).lerp(colors.day,day).lerp(colors.dusk,dusk);
    if(scene.fog)scene.fog.color.copy(colors.sky);
    if(sun.current){
      sun.current.position.set(Math.cos(angle)*20,Math.max(4,Math.abs(sy)*20),8);
      sun.current.intensity=0.36+day*0.90;
      sun.current.color.copy(colors.nightLight).lerp(colors.dayLight,day);
    }
    if(ambient.current)ambient.current.intensity=0.48+day*0.18;
    if(stars.current)stars.current.visible=mapId==="field"&&day<0.12;
  });
  return <>
    <ambientLight ref={ambient} intensity={0.6} color="#d3dbe3"/>
    <directionalLight ref={sun} position={[10,15,5]} intensity={1.1} color="#e8dfcb" castShadow shadow-bias={-0.0005}/>
    <hemisphereLight args={["#a8b8c1","#514b40",0.46]}/>
    <group ref={stars} visible={false}>
      <Stars radius={80} depth={30} count={500} factor={3} fade speed={0.15}/>
    </group>
  </>;
}
