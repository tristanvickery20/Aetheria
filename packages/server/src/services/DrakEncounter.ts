import {
  attackRoll, rollDamage, applyDamageAffinity, applyHpDelta, spendAction,
  freshEconomy, deriveFighterProfile, readDrakProfile, die,
  type FighterProfileV1, type EconomyState, type RandomSource, type DamageAffinity,
  type ActionKind, type RecoveryConfig, DRAFT_RECOVERY_MS,
} from "@game/shared";

/** Isolated authoritative combat prototype. No live WorldRoom or legacy HP mutation.
 * An encounter owns its actors, clock, RNG and request sequencing. The eventual
 * transport must bind actorId to the authenticated session, not message data.
 */
export type DrakPosition = { x:number; z:number };
export type FighterAbility = "weapon_attack" | "second_wind";
type Actor = {
  id:string; ownerId:string; profile:FighterProfileV1; pos:DrakPosition;
  hp:number; maxHp:number; economy:EconomyState; secondWind:number;
  cooldowns:Record<FighterAbility,number>; lastSeq:number;
};
type Enemy = {
  id:string; pos:DrakPosition; hp:number; maxHp:number; ac:number; affinity:DamageAffinity;
};
export type CombatRequest={seq:number;ability:FighterAbility;targetId?:string};
export type RejectReason="invalid_request"|"unauthorized"|"replay"|"dead"|"invalid_target"|"out_of_range"|"action_recovering"|"cooldown"|"no_charges"|"full_health";
export type CombatResult=
  | {ok:false;reason:RejectReason;remainingMs?:number}
  | {ok:true;actorId:string;ability:FighterAbility;targetId:string;hit:boolean;critical:boolean;damage:number;healing:number;targetHp:number;killed:boolean;natural?:number;attackTotal?:number};
const COOLDOWN:Readonly<Record<FighterAbility,number>>={weapon_attack:1000,second_wind:6000};
const deny=(reason:RejectReason,remainingMs?:number):CombatResult=>({ok:false,reason,...(remainingMs===undefined?{}:{remainingMs})});
function validPos(p:DrakPosition){return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.z);}
function validInt(n:number,min:number,max:number){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
export class DrakEncounter {
  private actors=new Map<string,Actor>();
  private enemies=new Map<string,Enemy>();
  private lastTime=0;
  private recovery:RecoveryConfig;
  constructor(private clock:()=>number,private rng:RandomSource,recovery:RecoveryConfig=DRAFT_RECOVERY_MS){
    for(const key of ["action","bonus","reaction"] as const){
      if(!validInt(recovery[key],1,60000))throw new RangeError("recovery duration");
    }
    this.recovery={...recovery};
  }
  private now(){
    const time=this.clock();
    if(!validInt(time,0,Number.MAX_SAFE_INTEGER-60000))throw new RangeError("invalid server clock");
    this.lastTime=Math.max(this.lastTime,time);
    return this.lastTime;
  }
  addFighter(id:string,ownerId:string,profile:FighterProfileV1,pos:DrakPosition){
    if(!id||!ownerId||this.actors.has(id)||this.enemies.has(id)||!validPos(pos))throw new Error("invalid actor");
    const clean=readDrakProfile(JSON.stringify(profile));
    if(!clean)throw new Error("invalid profile");
    const d=deriveFighterProfile(clean);
    this.actors.set(id,{id,ownerId,profile:clean,pos:{...pos},hp:d.maxHp,maxHp:d.maxHp,
      economy:freshEconomy(),secondWind:1,cooldowns:{weapon_attack:0,second_wind:0},lastSeq:0});
  }
  addEnemy(id:string,pos:DrakPosition,hp:number,ac:number,affinity:DamageAffinity="normal"){
    if(!id||this.actors.has(id)||this.enemies.has(id)||!validPos(pos)||!validInt(hp,1,1000000)||!validInt(ac,0,100)||
      !["normal","resistant","vulnerable","immune"].includes(affinity))throw new Error("invalid enemy");
    this.enemies.set(id,{id,pos:{...pos},hp,maxHp:hp,ac,affinity});
  }
  /** Called only by authoritative movement/damage services, never directly by a client. */
  moveActor(id:string,pos:DrakPosition){
    const a=this.actors.get(id);
    if(!a||!validPos(pos))throw new Error("invalid movement");
    a.pos={...pos};
  }
  damageActor(id:string,damage:number){
    const a=this.actors.get(id);
    if(!a||!validInt(damage,0,1000000))throw new Error("invalid damage");
    a.hp=applyHpDelta(a.hp,a.maxHp,-damage);
  }
  snapshot(){
    return {
      actors:Array.from(this.actors.values(),a=>({id:a.id,hp:a.hp,maxHp:a.maxHp,pos:{...a.pos},economy:{...a.economy},
        cooldowns:{...a.cooldowns},secondWind:a.secondWind,lastSeq:a.lastSeq})),
      enemies:Array.from(this.enemies.values(),e=>({id:e.id,hp:e.hp,maxHp:e.maxHp,pos:{...e.pos},ac:e.ac})),
    };
  }
  resolve(ownerId:string,actorId:string,request:unknown):CombatResult{
    const a=this.actors.get(actorId);
    if(!a||a.ownerId!==ownerId)return deny("unauthorized");
    if(!request||typeof request!=="object")return deny("invalid_request");
    const r=request as Partial<CombatRequest>;
    if(typeof r.seq!=="number"||!validInt(r.seq,1,Number.MAX_SAFE_INTEGER)||
       (r.ability!=="weapon_attack"&&r.ability!=="second_wind"))return deny("invalid_request");
    if(r.seq<=a.lastSeq)return deny("replay");
    // Consume sequence on well-formed attempts, including rejections; a retry
    // cannot become valid later by replaying the same packet.
    a.lastSeq=r.seq;
    if(a.hp<=0)return deny("dead");
    const ability=r.ability, now=this.now();
    const d=deriveFighterProfile(a.profile);
    const kind:ActionKind=ability==="weapon_attack"?"action":"bonus";
    let enemy:Enemy|undefined;
    if(ability==="weapon_attack"){
      if(typeof r.targetId!=="string")return deny("invalid_target");
      enemy=this.enemies.get(r.targetId);
      if(!enemy||enemy.hp<=0)return deny("invalid_target");
      if(Math.hypot(enemy.pos.x-a.pos.x,enemy.pos.z-a.pos.z)>d.weapon.range)return deny("out_of_range");
    }else{
      if(r.targetId!==undefined&&r.targetId!==a.id)return deny("invalid_target");
      if(a.secondWind<=0)return deny("no_charges");
      if(a.hp===a.maxHp)return deny("full_health");
    }
    const cd=a.cooldowns[ability]-now;
    if(cd>0)return deny("cooldown",cd);
    const spend=spendAction(a.economy,kind,now,this.recovery);
    if(!spend.ok)return deny("action_recovering",spend.remaining);
    // No async boundaries: calculate all effects before changing HP, charges
    // or recovery. A valid miss spends the action; invalid attempts do not.
    if(enemy){
      const roll=attackRoll(d.attackBonus,enemy.ac,"normal",this.rng);
      const raw=roll.hit?rollDamage(d.weapon.dice,d.damageModifier,roll.critical,this.rng).total:0;
      const amount=applyDamageAffinity(raw,enemy.affinity);
      const hp=applyHpDelta(enemy.hp,enemy.maxHp,-amount);
      const damage=enemy.hp-hp;
      enemy.hp=hp;
      a.economy=spend.state;a.cooldowns[ability]=now+COOLDOWN[ability];
      return {ok:true,actorId:a.id,ability,targetId:enemy.id,hit:roll.hit,critical:roll.critical,damage,
        healing:0,targetHp:hp,killed:hp===0,natural:roll.natural,attackTotal:roll.total};
    }
    const hp=applyHpDelta(a.hp,a.maxHp,die(10,this.rng)+a.profile.level);
    const healing=hp-a.hp;
    a.hp=hp;a.secondWind--;a.economy=spend.state;a.cooldowns[ability]=now+COOLDOWN[ability];
    return {ok:true,actorId:a.id,ability,targetId:a.id,hit:true,critical:false,damage:0,healing,targetHp:hp,killed:false};
  }
}
