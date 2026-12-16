import {MONSTERS,DRAK_SHORT_REST_MS,DRAK_LONG_REST_MS,DRAK_LONG_REST_INTERVAL_MS,DRAK_BASIC_ATTACK_MS,resolveSecondWind,resolveFighterRest,resolveWizardRest,type WizardProfileV1,type GearStateV1,type DrakRestKind,type FighterProfileV1,type Player,type Monster,type RandomSource} from "@game/shared";

/** Owns only in-progress rest channels. Completed resources and HP live on Player
 * and are persisted together by WorldRoom. Disconnect never completes a rest. */
export class DrakRest {
 private channels=new WeakMap<Player,{kind:DrakRestKind;x:number;z:number;hp:number;until:number}>();
 constructor(private callbacks:{
  profile:(p:Player)=>FighterProfileV1|undefined;
  wizard?:(p:Player)=>{profile:WizardProfileV1;gear:GearStateV1}|null;
  applyWizard?:(p:Player,profile:WizardProfileV1)=>void;
  monsters:()=>Iterable<Monster>;
  mapId:()=>string;
  campfire?:(p:Player)=>boolean;
  moving:(p:Player)=>boolean;
  recentAttack:(p:Player,now:number)=>boolean;
  feedback:(p:Player,text:string)=>void;
  persist:(p:Player)=>void;
 },private rng:RandomSource=Math.random){}
 private unsafe(p:Player,now:number){
  if(p.dead||p.hp<=0||p.flying||p.mounted||this.callbacks.moving(p)||this.callbacks.recentAttack(p,now))return true;
  if(p.statuses.some(s=>s.endAt>now))return true;
  for(const m of this.callbacks.monsters()){
   const def=MONSTERS[m.kind];
   if(!m.dead&&def&&def.aggroRange>0&&(m.targetId===p.id||Math.hypot(m.pos.x-p.pos.x,m.pos.z-p.pos.z)<=def.aggroRange+2))return true;
  }
  return false;
 }
 private inCamp(p:Player){return this.callbacks.mapId()==="field"&&(Math.hypot(p.pos.x,p.pos.z)<=10||this.callbacks.campfire?.(p)===true);}
 secondWind(p:Player){
  const profile=this.callbacks.profile(p);
  if(!profile||p.dead||p.hp<=0)return;
  if(p.drakRestKind){this.callbacks.feedback(p,"Cancel your rest first.");return;}
  if(p.statuses.some(s=>s.endAt>Date.now()&&(s.kind==="stun"||s.kind==="freeze"))){this.callbacks.feedback(p,"Cannot use Second Wind while incapacitated.");return;}
  if(p.drakSecondWindSpent){this.callbacks.feedback(p,"Second Wind spent. Rest to recover it.");return;}
  if(p.hp>=p.maxHp){this.callbacks.feedback(p,"Already at full health.");return;}
  const now=Date.now();
  if(now<p.drakBonusReadyAt){this.callbacks.feedback(p,"Bonus action recovering.");return;}
  const result=resolveSecondWind(profile.level,p.hp,p.maxHp,this.rng);
  p.hp=result.targetHp;p.drakSecondWindSpent=true;
  p.drakBonusReadyAt=now+DRAK_BASIC_ATTACK_MS;p.drakOffHandUntil=0;
  this.callbacks.persist(p);this.callbacks.feedback(p,"Second Wind: +"+result.healing+" HP");
 }
 start(p:Player,kind:DrakRestKind,now:number){
  const profile=this.callbacks.profile(p);
  const wizard=this.callbacks.wizard?.(p);
  if((!profile&&(!wizard||!this.callbacks.applyWizard))||p.drakRestKind)return;
  if(this.unsafe(p,now)){this.callbacks.feedback(p,"Cannot rest while moving, threatened or in combat.");return;}
  if(kind==="long"){
   if(!this.inCamp(p)){this.callbacks.feedback(p,"Long rest requires the central village or your campfire.");return;}
   if(now<p.drakLongRestReadyAt){this.callbacks.feedback(p,"Long rest available in "+Math.ceil((p.drakLongRestReadyAt-now)/1000)+"s.");return;}
  }else if(profile?(!p.drakSecondWindSpent&&!(profile.level>=2&&p.drakActionSurgeSpent)&&(p.hp>=p.maxHp||p.drakHitDiceSpent>=profile.level)):(p.hp>=p.maxHp||p.drakHitDiceSpent>=(wizard?.profile.level??0))){
   this.callbacks.feedback(p,"No short-rest recovery available.");return;
  }
  const until=now+(kind==="short"?DRAK_SHORT_REST_MS:DRAK_LONG_REST_MS);
  this.channels.set(p,{kind,x:p.pos.x,z:p.pos.z,hp:p.hp,until});
  p.drakRestKind=kind;p.drakRestUntil=until;
  this.callbacks.feedback(p,kind==="short"?"Short rest started. Remain still.":"Long rest started. Remain in camp.");
 }
 cancel(p:Player,notify=true){
  if(!this.channels.has(p))return;
  this.channels.delete(p);p.drakRestKind="";p.drakRestUntil=0;
  if(notify)this.callbacks.feedback(p,"Rest interrupted. Nothing consumed.");
 }
 tick(p:Player,now:number){
  const channel=this.channels.get(p);if(!channel)return;
  const profile=this.callbacks.profile(p);
  const wizard=this.callbacks.wizard?.(p);
  if((!profile&&(!wizard||!this.callbacks.applyWizard))||this.unsafe(p,now)||Math.hypot(p.pos.x-channel.x,p.pos.z-channel.z)>.05||p.hp!==channel.hp||(channel.kind==="long"&&!this.inCamp(p))){this.cancel(p);return;}
  if(now<channel.until)return;
  const oldHp=p.hp;
  if(!profile&&wizard){
   const next=resolveWizardRest(wizard.profile,wizard.gear,p.hp,p.maxHp,p.drakHitDiceSpent,channel.kind,this.rng);
   this.cancel(p,false);if(!next)return;
   this.callbacks.applyWizard?.(p,next.profile);p.hp=next.hp;p.drakHitDiceSpent=next.hitDiceSpent;
   if(channel.kind==="long")p.drakLongRestReadyAt=now+DRAK_LONG_REST_INTERVAL_MS;
   this.callbacks.persist(p);this.callbacks.feedback(p,(channel.kind==="short"?"Short":"Long")+" rest complete: +"+(p.hp-oldHp)+" HP."+(channel.kind==="long"?" Spell slots restored.":""));
   return;
  }
  if(!profile){this.cancel(p);return;}
  const next=resolveFighterRest(profile,p.hp,p.maxHp,{secondWindSpent:p.drakSecondWindSpent,hitDiceSpent:p.drakHitDiceSpent},channel.kind,this.rng);
  this.cancel(p,false);
  p.hp=next.hp;p.drakSecondWindSpent=next.secondWindSpent;p.drakActionSurgeSpent=false;p.drakHitDiceSpent=next.hitDiceSpent;
  if(channel.kind==="long")p.drakLongRestReadyAt=now+DRAK_LONG_REST_INTERVAL_MS;
  this.callbacks.persist(p);this.callbacks.feedback(p,(channel.kind==="short"?"Short":"Long")+" rest complete: +"+(p.hp-oldHp)+" HP. Second Wind ready."+(profile.level>=2?" Action Surge ready.":""));
 }
}
