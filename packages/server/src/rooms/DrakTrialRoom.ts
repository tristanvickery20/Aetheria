import { Room, Client } from "@colyseus/core";
import { Schema, type } from "@colyseus/schema";
import { readDrakProfile,readDrakGearJson,arenaDirection,arenaMove,DRAK_ARENA_PLAYER_SPEED,DRAK_ARENA_ENEMY_SPEED,DRAK_BASIC_ATTACK_MS,DRAFT_RECOVERY_MS,type ArenaHero,type ArenaPhase,type ArenaPoint,type GearStateV1 } from "@game/shared";
import { prisma } from "../db.js";
import { verifyToken } from "../auth.js";
import { DrakEncounter } from "../services/DrakEncounter.js";
import {subscribeDrakGear,publicDrakGear} from "../services/DrakGearUpdates.js";

class TrialState extends Schema {
  @type("string") snapshotJson = "{}";
}
type Member = { actorId:string; ownerId:string; lastMessageAt:number; direction:ArenaPoint; inputAt:number };

/**
 * Single encounter transport, shared by the CI fixture and hosted practice room.
 * Production uses random dice, bounded movement and enemy AI. No rewards
 * or writes to legacy world HP/progression; practice is a migration gate.
 */
export class DrakTrialRoom extends Room<TrialState> {
  protected readonly fixture:boolean=true;
  private encounter!:DrakEncounter;
  private heroes=new Map<string,ArenaHero>();
  private phase:ArenaPhase="ready";
  private activeAt=0;
  private members=new Map<string,Member>();
  private participants=new Set<string>();
  private unsubscribeGear?:()=>void;
  onDispose(){this.unsubscribeGear?.();}

  onCreate(){
    if(this.fixture&&process.env.DRAK_CI_SMOKE!=="1")throw new Error("trial room disabled");
    this.maxClients=6;
    this.setState(new TrialState());
    // Deterministic server-only test dice; NEVER derived from join options.
    this.encounter=new DrakEncounter(Date.now,this.fixture?()=>0.5:Math.random,this.fixture?DRAFT_RECOVERY_MS:{...DRAFT_RECOVERY_MS,action:DRAK_BASIC_ATTACK_MS});
    this.unsubscribeGear=subscribeDrakGear((id,gear)=>this.updateGear(id,gear));
    this.encounter.addEnemy("training_target",this.fixture?{x:1,z:0}:{x:0,z:5},this.fixture?10:11,12);
    if(this.fixture)this.phase="active";
    else{
      this.setPrivate(true); // only explicit room code joins; no public matchmaking
      this.onMessage("begin",client=>{if(this.members.has(client.sessionId)&&this.phase==="ready"){this.phase="active";this.activeAt=Date.now();this.publish();}});
      this.onMessage("move",(client,value:unknown)=>{const m=this.members.get(client.sessionId),d=arenaDirection(value);if(m&&d&&this.phase==="active"){m.direction=d;m.inputAt=Date.now();}});
      this.setSimulationInterval(dt=>this.tickArena(dt/1000),100);
    }
    this.publish();
    this.onMessage("combat",(client,request:unknown)=>{
      const member=this.members.get(client.sessionId);
      if(!member)return;
      const now=Date.now();
      if(this.phase!=="active"){client.send("combatResult",{ok:false,reason:"encounter_inactive"});return;}
      if(now-member.lastMessageAt<80){
        client.send("combatResult",{ok:false,reason:"rate_limited"});
        return;
      }
      member.lastMessageAt=now;
      const result=this.encounter.resolve(member.ownerId,member.actorId,request);
      if(!this.fixture)this.checkEnd();
      this.publish();
      client.send("combatResult",result);
      if(result.ok)this.broadcast("combatEvent",result);
    });
  }
  private updateGear(id:string,gear:GearStateV1){
    if(!this.encounter.updateGear(id,gear))return;
    const hero=this.heroes.get(id);
    if(hero)hero.gear=JSON.parse(publicDrakGear(gear));
    this.publish();
  }
  private checkEnd(){
    if(this.phase!=="active")return;
    const snap=this.encounter.snapshot();
    if(snap.enemies.every(e=>e.hp<=0))this.phase="victory";
    else{const connected=new Set(Array.from(this.members.values(),m=>m.actorId));const active=snap.actors.filter(a=>connected.has(a.id));if(active.length&&active.every(a=>a.hp<=0))this.phase="defeat";}
  }
  private tickArena(dt:number){
    if(this.phase!=="active")return;
    const now=Date.now(),snap=this.encounter.snapshot(),connected=new Set(Array.from(this.members.values(),m=>m.actorId));
    for(const m of this.members.values()){
      const a=snap.actors.find(a=>a.id===m.actorId);
      if(a&&a.hp>0&&now-m.inputAt<350)this.encounter.moveActor(a.id,arenaMove(a.pos,m.direction,DRAK_ARENA_PLAYER_SPEED,dt));
    }
    const current=this.encounter.snapshot();
    const enemy=current.enemies.find(e=>e.hp>0);
    const targets=current.actors.filter(a=>a.hp>0&&connected.has(a.id));
    if(enemy&&targets.length){
      const distance=(p:ArenaPoint)=>Math.hypot(p.x-enemy.pos.x,p.z-enemy.pos.z);
      const target=targets.sort((a,b)=>distance(a.pos)-distance(b.pos))[0];
      const d=distance(target.pos);
      if(d>1.8)this.encounter.moveEnemy(enemy.id,arenaMove(enemy.pos,{x:(target.pos.x-enemy.pos.x)/d,z:(target.pos.z-enemy.pos.z)/d},DRAK_ARENA_ENEMY_SPEED,dt));
      if(now-this.activeAt>=2000){
        const result=this.encounter.enemyAttack(enemy.id,target.id,{bonus:3,dice:{count:1,sides:4},modifier:1,range:2.1,recoveryMs:6000});
        if(result)this.broadcast("enemyEvent",result);
      }
    }
    this.checkEnd();this.publish();
  }
  private publish(){
    this.state.snapshotJson=JSON.stringify({
      ...this.encounter.snapshot(),
      connectedActorIds:Array.from(this.members.values(),m=>m.actorId),
      heroes:Array.from(this.heroes.values()),phase:this.phase,serverNow:Date.now(),
    });
  }
  async onJoin(client:Client,options:{token?:string;characterId?:string}){
    if(typeof options?.token!=="string"||typeof options.characterId!=="string")throw new Error("credentials required");
    const payload=verifyToken(options.token);
    if(!payload)throw new Error("invalid token");
    const c=await prisma.character.findUnique({where:{id:options.characterId}});
    if(!c||c.userId!==payload.uid)throw new Error("unauthorized character");
    const profile=readDrakProfile(c.drakProfileJson);
    const gear=readDrakGearJson(c.drakGearJson);
    if(c.job!=="fighter"||!profile||!gear)throw new Error("valid Fighter profile and saved gear required");
    if(Array.from(this.members.values()).some(m=>m.actorId===c.id))throw new Error("character already connected");
    // Keep actor identity and resources for the lifetime of this room,
    // including voluntary leave/rejoin; no duplicate actor on reconnect.
    if(!this.participants.has(c.id)){
      if(this.participants.size>=6)throw new Error("trial roster full");
      if(!this.fixture&&this.phase!=="ready")throw new Error("Encounter already started");
      this.encounter.addFighter(c.id,c.userId,profile,gear,this.fixture?{x:0,z:0}:{x:(this.participants.size-2.5)*1.5,z:-5});
      if(this.fixture)this.encounter.damageActor(c.id,4); // fixture: test self-healing
      this.heroes.set(c.id,{id:c.id,name:c.name,appearance:c.appearance,gear:JSON.parse(publicDrakGear(gear))});
      this.participants.add(c.id);
    }
    this.updateGear(c.id,gear);
    this.members.set(client.sessionId,{actorId:c.id,ownerId:c.userId,lastMessageAt:0,direction:{x:0,z:0},inputAt:0});
    // Catch a committed gear write racing the initial join read.
    void prisma.character.findUnique({where:{id:c.id},select:{drakGearJson:true}}).then(row=>{const latest=readDrakGearJson(row?.drakGearJson);if(latest)this.updateGear(c.id,latest);}).catch(e=>console.error("[trial gear reconciliation]",e));
    this.publish();
  }
  onLeave(client:Client){
    this.members.delete(client.sessionId);
    this.publish();
  }
}

/** Same engine and auth boundary, production practice configuration. */
export class DrakPracticeRoom extends DrakTrialRoom {protected readonly fixture:boolean=false;}
