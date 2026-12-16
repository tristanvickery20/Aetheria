import {useEffect,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import type {Room} from "colyseus.js";
import type {WorldState} from "@game/shared";
import {freshFrameSession,recordFrame,recordWindow,formatDuration,type FrameSession} from "./drakPerformanceStats";

type Sample={fps:number;p95:number;max:number;stalls:number;calls:number;triangles:number};
type Timing={p95:number;max:number};
type Reply={seq:number;tick:Timing;gap:Timing;players:number;monsters:number};
export type PerformanceReadout={current:Sample|null;session?:FrameSession};
/** No React state updates at frame rate. Rolling four-second windows. */
export function FrameProbe({readout}:{readout:PerformanceReadout}){
 const frames=useRef<number[]>([]),last=useRef(0),elapsed=useRef(0);
 useEffect(()=>{readout.current=null;readout.session=freshFrameSession();return()=>{readout.current=null;readout.session=undefined;};},[readout]);
 useFrame(({gl})=>{
  const now=performance.now(),previous=last.current;last.current=now;
  if(!previous||document.hidden)return;
  const dt=now-previous;
  if(dt<=0)return;
  if(readout.session)recordFrame(readout.session,dt);
  frames.current.push(dt);elapsed.current+=dt;
  if(elapsed.current<4000)return;
  const arr=frames.current.sort((a,b)=>a-b);
  if(readout.session)recordWindow(readout.session,arr.length,elapsed.current);
  readout.current={fps:Math.round(arr.length*1000/elapsed.current),p95:Math.round(arr[Math.floor((arr.length-1)*.95)]),max:Math.round(arr[arr.length-1]),stalls:arr.filter(v=>v>=50).length,calls:gl.info.render.calls,triangles:gl.info.render.triangles};
  frames.current=[];elapsed.current=0;
 });
 useEffect(()=>{const reset=()=>{last.current=0;frames.current=[];elapsed.current=0;readout.current=null;};document.addEventListener("visibilitychange",reset);reset();return()=>document.removeEventListener("visibilitychange",reset);},[readout]);
 return null;
}
export function DrakPerformance({room,readout}:{room:Room<WorldState>;readout:PerformanceReadout}){
 const [frame,setFrame]=useState<Sample|null>(null);
 const [network,setNetwork]=useState<(Reply&{rtt:number})|null>(null);
 const [session,setSession]=useState<FrameSession|null>(null);
 const [serverSession,setServerSession]=useState({samples:0,missed:0,worstP95:0});
 useEffect(()=>{
  let seq=0,pending:{seq:number;at:number}|null=null,lastReply=0;
  setServerSession({samples:0,missed:0,worstP95:0});
  const off=room.onMessage("drakPerfReply",(reply:Reply)=>{
   if(!pending||reply.seq!==pending.seq)return;
   lastReply=performance.now();setNetwork({...reply,rtt:Math.round(lastReply-pending.at)});pending=null;
   setServerSession(s=>({...s,samples:s.samples+1,worstP95:Math.max(s.worstP95,reply.tick.p95)}));
  });
  const tick=()=>{
   if(document.hidden){pending=null;return;}
   setFrame(readout.current);setSession(readout.session?{...readout.session}:null);
   if(pending)setServerSession(s=>({...s,missed:s.missed+1}));
   if(lastReply&&performance.now()-lastReply>6000)setNetwork(null);
   pending={seq:++seq,at:performance.now()};room.send("drakPerfProbe",seq);
  };
  tick();const id=setInterval(tick,2000);return()=>{clearInterval(id);off?.();};
 },[room,readout]);
 return <div data-no-screen-joy className="drak-perf-overlay" role="status">
  <strong>Performance · 4s sample</strong>
  <div>{frame?frame.fps+" FPS · p95 "+frame.p95+"ms":"Sampling frames…"}</div>
  <div>{frame?"Worst "+frame.max+"ms · "+frame.stalls+" stalls ≥50ms":"Frame timing pending"}</div>
  <div>{frame?"Draws "+frame.calls+" · "+Math.round(frame.triangles/1000)+"k tris":"—"}</div>
  <div>{network?"RTT "+network.rtt+"ms · tick "+network.tick.p95+"/"+network.tick.max+"ms":"Sampling server…"}</div>
  <div>{network?"Tick gap "+network.gap.p95+"/"+network.gap.max+"ms · "+network.monsters+" mobs":"—"}</div>
  <div>Session {session?formatDuration(session.durationMs):"0:00"} · low {session?.minFps===null||session?.minFps===undefined?"—":session.minFps.toFixed(1)} FPS</div>
  <div>Session worst {Math.round(session?.maxGapMs??0)}ms · &gt;250ms: {session?.stalls250??0}</div>
  <div>Server worst p95 {serverSession.worstP95}ms · {serverSession.samples} probes / {serverSession.missed} missed</div>
 </div>;
}
