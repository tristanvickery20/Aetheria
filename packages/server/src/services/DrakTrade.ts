import {randomUUID} from "node:crypto";
import {planDrakTrade,readDrakGearJson,readDrakTradeOffer,DRAK_TRADE_RANGE,type DrakTradeOffer,type DrakTradeWallet,type Player,type DrakTradeView} from "@game/shared";
import {prisma} from "../db.js";
import {publishDrakGear} from "./DrakGearUpdates.js";

type Result={ok:true;a:DrakTradeWallet;b:DrakTradeWallet}|{ok:false;reason:string};
type Party={id:string;offer:DrakTradeOffer;delta:number};
class RetryTrade extends Error {}
/** Both rows are changed in the same DB transaction, in a stable lock order.
 * Gear revisions make replay, concurrent gear changes and pickups fail closed. */
export async function exchangeDrakTrade(a:Party,b:Party):Promise<Result>{
 if(a.id===b.id||![a.delta,b.delta].every(Number.isSafeInteger))return {ok:false,reason:"invalid"};
 for(let i=0;i<4;i++){
  try{
   const result=await prisma.$transaction(async(tx):Promise<Result>=>{
    const rows=await tx.character.findMany({where:{id:{in:[a.id,b.id]}},select:{id:true,job:true,drakHealthVersion:true,drakGearJson:true,zeny:true}});
    const ar=rows.find(r=>r.id===a.id),br=rows.find(r=>r.id===b.id);
    const ag=readDrakGearJson(ar?.drakGearJson),bg=readDrakGearJson(br?.drakGearJson);
    if(!ar||!br||!ag||!bg||[ar,br].some(r=>(r.job!=="fighter"&&r.job!=="wizard")||r.drakHealthVersion!==1))return {ok:false,reason:"unavailable"};
    const plan=planDrakTrade({gear:ag,gold:ar.zeny+a.delta},{gear:bg,gold:br.zeny+b.delta},a.offer,b.offer);
    if(!plan.ok)return plan;
    const changes=[{row:ar,next:plan.a},{row:br,next:plan.b}].sort((x,y)=>x.row.id.localeCompare(y.row.id));
    for(const {row,next} of changes){
     const updated=await tx.character.updateMany({where:{id:row.id,job:row.job,drakHealthVersion:1,drakGearJson:row.drakGearJson,zeny:row.zeny},data:{drakGearJson:JSON.stringify(next.gear),zeny:next.gold}});
     if(updated.count!==1)throw new RetryTrade();
    }
    return plan;
   });
   if(result.ok){publishDrakGear(a.id,result.a.gear);publishDrakGear(b.id,result.b.gear);}
   return result;
  }catch(e){if(!(e instanceof RetryTrade))throw e;}
 }
 return {ok:false,reason:"conflict"};
}
type Session={id:string;a:string;b:string;offers:Map<string,DrakTradeOffer>;confirmed:Set<string>;version:number;expires:number;accepted:boolean;committing:boolean;cancelled:boolean};
type TradeCallbacks={player:(sid:string)=>Player|undefined;character:(sid:string)=>string|undefined;send:(sid:string,type:string,data:unknown)=>void;commit:(a:string,b:string,ao:DrakTradeOffer,bo:DrakTradeOffer,valid:()=>boolean)=>Promise<Result>};
export class DrakTrade {
 private sessions=new Map<string,Session>();
 constructor(private cb:TradeCallbacks,private now=Date.now){}
 private eligible(a:string,b:string){
  const p=this.cb.player(a),q=this.cb.player(b),ac=this.cb.character(a),bc=this.cb.character(b);
  return !!p&&!!q&&!!ac&&!!bc&&ac!==bc&&(p.job==="fighter"||p.job==="wizard")&&(q.job==="fighter"||q.job==="wizard")&&!!p.drakRulesLevel&&!!q.drakRulesLevel&&!p.dead&&!q.dead&&p.mapId===q.mapId&&Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z)<=DRAK_TRADE_RANGE;
 }
 private error(sid:string,reason:string){this.cb.send(sid,"drakTrade:error",{reason});}
 private finish(s:Session,type:string,data:unknown){
  for(const id of [s.a,s.b])if(this.sessions.get(id)===s){this.sessions.delete(id);this.cb.send(id,type,data);}
 }
 private view(s:Session){
  for(const sid of [s.a,s.b]){
   const other=sid===s.a?s.b:s.a;
   const view:DrakTradeView={id:s.id,version:s.version,partner:this.cb.player(other)?.name??"Partner",me:s.offers.get(sid)!,them:s.offers.get(other)!,meConfirmed:s.confirmed.has(sid),themConfirmed:s.confirmed.has(other),committing:s.committing};
   this.cb.send(sid,"drakTrade:state",view);
  }
 }
 request(sid:string,target:unknown){
  if(typeof target!=="string"||target===sid||!this.eligible(sid,target)){this.error(sid,"range");return;}
  if(this.sessions.has(sid)||this.sessions.has(target)){this.error(sid,"busy");return;}
  const s:Session={id:randomUUID(),a:sid,b:target,offers:new Map(),confirmed:new Set(),version:0,expires:this.now()+30000,accepted:false,committing:false,cancelled:false};
  this.sessions.set(sid,s);this.sessions.set(target,s);
  this.cb.send(target,"drakTrade:invite",{id:s.id,fromName:this.cb.player(sid)!.name});
  this.cb.send(sid,"drakTrade:waiting",{id:s.id,partner:this.cb.player(target)!.name});
 }
 accept(sid:string,id:unknown){
  const s=this.sessions.get(sid);
  if(!s||s.b!==sid||s.id!==id||s.accepted)return;
  if(s.expires<=this.now()||!this.eligible(s.a,s.b)){this.cancel(sid,"range");return;}
  for(const p of [s.a,s.b]){
   const gear=readDrakGearJson(this.cb.player(p)?.drakVisualGearJson);
   if(!gear){this.cancel(sid,"unavailable");return;}
   s.offers.set(p,{items:[],gold:0,gearRevision:gear.revision});
  }
  s.accepted=true;s.expires=this.now()+120000;this.view(s);
 }
 offer(sid:string,msg:any){
  const s=this.sessions.get(sid);
  if(!s||!s.accepted||s.committing||s.id!==msg?.id)return;
  if(!this.eligible(s.a,s.b)||s.expires<=this.now()){this.cancel(sid,"range");return;}
  if(s.version!==msg?.version){this.error(sid,"stale");this.view(s);return;}
  const offer=readDrakTradeOffer(msg?.offer),p=this.cb.player(sid),gear=readDrakGearJson(p?.drakVisualGearJson);
  if(!offer||!gear||!p){this.error(sid,"invalid");return;}
  if(gear.revision!==offer.gearRevision){this.error(sid,"stale");return;}
  if(p.zeny<offer.gold){this.error(sid,"funds");return;}
  s.offers.set(sid,offer);s.version++;s.confirmed.clear();s.expires=this.now()+120000;this.view(s);
 }
 async confirm(sid:string,msg:any){
  const s=this.sessions.get(sid);
  if(!s||!s.accepted||s.committing||s.id!==msg?.id)return;
  if(!this.eligible(s.a,s.b)||s.expires<=this.now()){this.cancel(sid,"range");return;}
  if(s.version!==msg?.version){this.error(sid,"stale");this.view(s);return;}
  s.confirmed.add(sid);
  if(s.confirmed.size!==2){this.view(s);return;}
  s.committing=true;this.view(s);
  let result:Result;
  try{result=await this.cb.commit(s.a,s.b,s.offers.get(s.a)!,s.offers.get(s.b)!,()=>!s.cancelled&&this.eligible(s.a,s.b));}
  catch(e){console.error("[Drak trade]",e);result={ok:false,reason:"unavailable"};}
  this.finish(s,result.ok?"drakTrade:done":"drakTrade:cancelled",result.ok?{}:{reason:result.reason});
 }
 cancel(sid:string,reason="cancelled",id?:unknown){
  const s=this.sessions.get(sid);if(!s||(id!==undefined&&s.id!==id))return;
  if(s.committing){s.cancelled=true;return;}
  this.finish(s,"drakTrade:cancelled",{reason});
 }
 tick(){
  for(const [sid,s] of this.sessions)if(!s.committing&&(s.expires<=this.now()||!this.eligible(s.a,s.b)))this.cancel(sid,s.expires<=this.now()?"expired":"range");
 }
}
