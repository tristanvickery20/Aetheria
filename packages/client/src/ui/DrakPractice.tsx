import {useEffect,useRef,useState} from "react";
import {Client,type Room} from "colyseus.js";
import {Canvas,useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {drakItem,parseAppearance,type ArenaActor,type ArenaHero,type ArenaSnapshot,type ArenaPoint} from "@game/shared";
import type {CharacterSummary} from "../store";
import {SavedHeroModel} from "../scene/models/SavedHeroModel";
import {WolfModel} from "../scene/models/WolfModel";
import "./DrakPractice.css";
const WS=(location.protocol==="https:"?"wss:":"ws:")+"//"+(import.meta.env.DEV?location.hostname+":2567":location.host);
type Pulse=Record<string,number>;
const directions:Record<string,ArenaPoint>={w:{x:0,z:1},a:{x:1,z:0},s:{x:0,z:-1},d:{x:-1,z:0},arrowup:{x:0,z:1},arrowleft:{x:1,z:0},arrowdown:{x:0,z:-1},arrowright:{x:-1,z:0}};
function Hero({actor,hero,enemy,pulses}:{actor:ArenaActor;hero:ArenaHero;enemy?:ArenaPoint;pulses:Pulse}){
 const group=useRef<THREE.Group>(null),moving=useRef(false),initial=useRef<[number,number,number]>([actor.pos.x,0,actor.pos.z]);
 const appearance=parseAppearance(hero.appearance);
 useFrame((_,dt)=>{
   const g=group.current;if(!g)return;
   const dx=actor.pos.x-g.position.x,dz=actor.pos.z-g.position.z;
   moving.current=Math.hypot(dx,dz)>.035;
   if(moving.current)g.rotation.y=Math.atan2(dx,dz);
   else if(enemy&&actor.hp>0)g.rotation.y=Math.atan2(enemy.x-g.position.x,enemy.z-g.position.z);
   g.position.lerp(new THREE.Vector3(actor.pos.x,0,actor.pos.z),1-Math.exp(-dt*16));
 });
 return <group ref={group} position={initial.current}><SavedHeroModel appearance={appearance} bodyColor={appearance.shirt} drakGear={hero.gear} isMoving={()=>moving.current} isDead={()=>actor.hp<=0} attackStamp={()=>pulses[actor.id]??0} isAttacking={()=>performance.now()-(pulses[actor.id]??-10000)<100}/></group>;
}
function Wolf({pos,target,dead,pulses}:{pos:ArenaPoint;target?:ArenaPoint;dead:boolean;pulses:Pulse}){
 const group=useRef<THREE.Group>(null),moving=useRef(false),initial=useRef<[number,number,number]>([pos.x,0,pos.z]);
 useFrame((_,dt)=>{const g=group.current;if(!g)return;moving.current=Math.hypot(pos.x-g.position.x,pos.z-g.position.z)>.035;if(target)g.rotation.y=Math.atan2(target.x-g.position.x,target.z-g.position.z);g.position.lerp(new THREE.Vector3(pos.x,0,pos.z),1-Math.exp(-dt*16));});
 return <group ref={group} position={initial.current}><WolfModel isMoving={()=>moving.current} isDead={()=>dead} isAttacking={()=>performance.now()-(pulses.wolf??-10000)<150}/></group>;
}
function Camera({pos}:{pos:ArenaPoint}){
 useFrame(({camera},dt)=>{camera.position.lerp(new THREE.Vector3(pos.x,4.2,pos.z-6.5),1-Math.exp(-dt*7));camera.lookAt(pos.x,1,pos.z+2);});
 return null;
}
const messages:Record<string,string>={out_of_range:"Move closer to the wolf.",action_recovering:"Action is recovering.",cooldown:"Ability is recovering.",no_charges:"Second Wind already used.",full_health:"Already at full health.",unsupported_weapon:"Equip a melee weapon before starting.",dead:"Your hero is down.",invalid_target:"No living target."};
export default function DrakPractice({character,token,onBack}:{character:CharacterSummary;token:string;onBack:()=>void}){
 const roomRef=useRef<Room<any>|null>(null),mounted=useRef(true),keys=useRef(new Set<string>()),pulses=useRef<Pulse>({}),seq=useRef(0);
 const [snapshot,setSnapshot]=useState<ArenaSnapshot|null>(null),[code,setCode]=useState(""),[roomCode,setRoomCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[log,setLog]=useState<string[]>([]);
 function record(s:string){setLog(old=>[s,...old].slice(0,5));}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;keys.current.clear();void roomRef.current?.leave();roomRef.current=null;};},[]);
 async function connect(join:boolean){
  if(busy||roomRef.current)return;setBusy(true);setError("");setLog([]);
  try{
   const client=new Client(WS),options={token,characterId:character.id};
   const r=join?await client.joinById(code.trim(),options):await client.create("drak_practice",options);
   if(!mounted.current){void r.leave();return;}
   if(r.name!=="drak_practice"){void r.leave();throw Error("Not a Fighter practice room");}
   roomRef.current=r;setRoomCode(r.roomId);
   function apply(){try{const s=JSON.parse(r.state?.snapshotJson??"{}") as ArenaSnapshot;if(Array.isArray(s.actors)&&Array.isArray(s.heroes)){const a=s.actors.find(a=>a.id===character.id);if(a)seq.current=Math.max(seq.current,a.lastSeq);setSnapshot(s);}}catch{}}
   r.onStateChange(apply);
   r.onMessage("combatResult",v=>{if(!v.ok)record(messages[v.reason]??String(v.reason));});
   r.onMessage("combatEvent",v=>{if(v.ability==="weapon_attack"){pulses.current[v.actorId]=performance.now();record((v.actorId===character.id?"You":"Ally")+" rolled "+v.natural+" → "+v.attackTotal+(v.hit?" · "+v.damage+" damage"+(v.critical?" · Critical!":""):" · Miss"));}else record((v.actorId===character.id?"You":"Ally")+" recovered "+v.healing+" HP");});
   r.onMessage("enemyEvent",v=>{pulses.current.wolf=performance.now();record("Wolf rolled "+v.attackTotal+" vs AC "+v.ac+(v.hit?" · "+v.damage+" damage":" · Miss"));});
   r.onLeave(()=>{if(mounted.current&&roomRef.current===r){roomRef.current=null;setSnapshot(null);setRoomCode("");setError("Disconnected. Start or join another practice room.");}});
   apply();
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Could not join encounter");}finally{if(mounted.current)setBusy(false);}
 }
 function attack(ability:"weapon_attack"|"second_wind"){
  const room=roomRef.current;if(!room)return;
  room.send("combat",{seq:++seq.current,ability,...(ability==="weapon_attack"?{targetId:"training_target"}:{})});
 }
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{if(["INPUT","TEXTAREA"].includes((e.target as HTMLElement)?.tagName))return;const k=e.key.toLowerCase();if(directions[k]){keys.current.add(k);e.preventDefault();}else if(!e.repeat&&k==="1")attack("weapon_attack");else if(!e.repeat&&k==="2")attack("second_wind");};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
  const clear=()=>keys.current.clear();
  window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",clear);
  const timer=setInterval(()=>{let x=0,z=0;for(const k of keys.current){const d=directions[k];if(d){x+=d.x;z+=d.z;}}roomRef.current?.send("move",{x:Math.sign(x),z:Math.sign(z)});},100);
  return()=>{clearInterval(timer);window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",clear);};
 },[]);
 const actor=snapshot?.actors.find(a=>a.id===character.id),enemy=snapshot?.enemies[0];
 const active=snapshot?.phase==="active",distance=actor&&enemy?Math.hypot(actor.pos.x-enemy.pos.x,actor.pos.z-enemy.pos.z):0;
 const remain=(kind:"action"|"bonus")=>Math.max(0,Math.ceil(((actor?.economy[kind]??0)-(snapshot?.serverNow??0))/1000));
 const movement=(k:string,label:string)=><button aria-label={label} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(k);}} onPointerUp={()=>keys.current.delete(k)} onPointerCancel={()=>keys.current.delete(k)} onLostPointerCapture={()=>keys.current.delete(k)}>{label}</button>;
 return <main className="dp-screen">
 <header><strong>Fighter practice</strong><button onClick={onBack}>Return to characters</button></header>
 {!roomCode?<section className="dp-lobby"><h1>Wolf encounter</h1><p>Real D&amp;D combat using your saved gear. Private practice, no permanent injury or rewards. Equip melee gear in the character inventory first.</p><button disabled={busy} onClick={()=>connect(false)}>Create practice room</button><label>Join a friend's room<input value={code} onChange={e=>setCode(e.target.value)} placeholder="Room code"/></label><button disabled={busy||!code.trim()} onClick={()=>connect(true)}>Join room</button></section>:!actor||!enemy||!snapshot?<p>Synchronizing encounter…</p>:<>
 <div className="dp-status"><div><b>{character.name}</b><progress value={actor.hp} max={actor.maxHp}/><span>{actor.hp}/{actor.maxHp} HP · AC {actor.ac} · {drakItem(actor.weaponId)?.name??"Unarmed"}</span></div><div><b>Wild wolf</b><progress value={enemy.hp} max={enemy.maxHp}/><span>{enemy.hp}/{enemy.maxHp} HP · AC {enemy.ac}</span></div></div>
 <div className="dp-world"><Canvas camera={{position:[actor.pos.x,4.2,actor.pos.z-6.5],fov:52}} dpr={[1,1.25]}><color attach="background" args={["#323a36"]}/><ambientLight intensity={.85}/><directionalLight position={[5,8,4]} intensity={1.6}/><mesh rotation={[-Math.PI/2,0,0]}><planeGeometry args={[22,22]}/><meshStandardMaterial color="#464d3e"/></mesh><gridHelper args={[20,20,"#746c59","#555a4b"]} position={[0,.01,0]}/><Camera pos={actor.pos}/>{snapshot.actors.filter(a=>snapshot.connectedActorIds.includes(a.id)).map(a=>{const hero=snapshot.heroes.find(h=>h.id===a.id);return hero?<Hero key={a.id} actor={a} hero={hero} enemy={enemy.pos} pulses={pulses.current}/>:null;})}<Wolf pos={enemy.pos} target={snapshot.actors.filter(a=>a.hp>0&&snapshot.connectedActorIds.includes(a.id)).sort((a,b)=>Math.hypot(a.pos.x-enemy.pos.x,a.pos.z-enemy.pos.z)-Math.hypot(b.pos.x-enemy.pos.x,b.pos.z-enemy.pos.z))[0]?.pos} dead={enemy.hp<=0} pulses={pulses.current}/></Canvas>
 {snapshot.phase==="ready"&&<div className="dp-overlay"><strong>Ready to fight?</strong><span>Room code: {roomCode} · {snapshot.connectedActorIds.length}/6 heroes</span><button onClick={()=>roomRef.current?.send("begin")}>Begin encounter</button></div>}
 {(snapshot.phase==="victory"||snapshot.phase==="defeat")&&<div className="dp-overlay"><strong>{snapshot.phase==="victory"?"Victory":"Defeat"}</strong><span>Practice complete. No permanent changes to HP or rewards.</span><button onClick={onBack}>Return to characters</button></div>}</div>
 <div className="dp-controls"><div className="dp-move">{movement("w","↑")}<div>{movement("a","←")}{movement("s","↓")}{movement("d","→")}</div></div><div className="dp-actions"><span>{distance.toFixed(1)} units · {distance<=2.5?"In melee range":"Out of range"}</span><div><button disabled={!active||actor.hp<=0||remain("action")>0} onClick={()=>attack("weapon_attack")}>1 · Attack {remain("action")?remain("action")+"s":"Ready"}</button><button disabled={!active||actor.hp<=0||!actor.secondWind||remain("bonus")>0||actor.hp===actor.maxHp} onClick={()=>attack("second_wind")}>2 · Second Wind ({actor.secondWind})</button></div><small>Action {remain("action")||"Ready"} · Bonus {remain("bonus")||"Ready"} · Reaction not enabled</small></div></div>
 <div className="dp-log" aria-live="polite">{log.length?log.map((s,i)=><div key={i}>{s}</div>):"Combat rolls appear here."}</div>
 </>}
 {error&&<p role="alert">{error}</p>}
 </main>;
}
