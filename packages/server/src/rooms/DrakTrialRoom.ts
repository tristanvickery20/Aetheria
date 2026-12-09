import { Room, Client } from "@colyseus/core";
import { Schema, type } from "@colyseus/schema";
import { readDrakProfile,readDrakGearJson } from "@game/shared";
import { prisma } from "../db.js";
import { verifyToken } from "../auth.js";
import { DrakEncounter } from "../services/DrakEncounter.js";
import {subscribeDrakGear} from "../services/DrakGearUpdates.js";

class TrialState extends Schema {
  @type("string") snapshotJson = "{}";
}
type Member = { actorId:string; ownerId:string; lastMessageAt:number };

/**
 * CI-only network fixture. Never registered on the hosted game server.
 * Tests the real WebSocket/auth/database boundary with controlled dice;
 * no rewards, legacy-world changes, real-time movement or persistence.
 */
export class DrakTrialRoom extends Room<TrialState> {
  private encounter!:DrakEncounter;
  private members=new Map<string,Member>();
  private participants=new Set<string>();
  private unsubscribeGear?:()=>void;
  onDispose(){this.unsubscribeGear?.();}

  onCreate(){
    if(process.env.DRAK_CI_SMOKE!=="1")throw new Error("trial room disabled");
    this.maxClients=6;
    this.setState(new TrialState());
    // Deterministic server-only test dice; NEVER derived from join options.
    this.encounter=new DrakEncounter(Date.now,()=>0.5);
    this.unsubscribeGear=subscribeDrakGear((id,gear)=>{if(this.encounter.updateGear(id,gear))this.publish();});
    this.encounter.addEnemy("training_target",{x:1,z:0},10,12);
    this.publish();
    this.onMessage("combat",(client,request:unknown)=>{
      const member=this.members.get(client.sessionId);
      if(!member)return;
      const now=Date.now();
      if(now-member.lastMessageAt<80){
        client.send("combatResult",{ok:false,reason:"rate_limited"});
        return;
      }
      member.lastMessageAt=now;
      const result=this.encounter.resolve(member.ownerId,member.actorId,request);
      this.publish();
      client.send("combatResult",result);
      if(result.ok)this.broadcast("combatEvent",result);
    });
  }
  private publish(){
    this.state.snapshotJson=JSON.stringify({
      ...this.encounter.snapshot(),
      connectedActorIds:Array.from(this.members.values(),m=>m.actorId),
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
      this.encounter.addFighter(c.id,c.userId,profile,gear,{x:0,z:0});
      this.encounter.damageActor(c.id,4); // fixture: test self-healing
      this.participants.add(c.id);
    }
    this.encounter.updateGear(c.id,gear);
    this.members.set(client.sessionId,{actorId:c.id,ownerId:c.userId,lastMessageAt:0});
    // Catch a committed gear write racing the initial join read.
    void prisma.character.findUnique({where:{id:c.id},select:{drakGearJson:true}}).then(row=>{const latest=readDrakGearJson(row?.drakGearJson);if(latest&&this.encounter.updateGear(c.id,latest))this.publish();}).catch(e=>console.error("[trial gear reconciliation]",e));
    this.publish();
  }
  onLeave(client:Client){
    this.members.delete(client.sessionId);
    this.publish();
  }
}
