import {
  Player, Monster, StatusEffect, StatusKind, STATUS_DEFS, MONSTERS, MonsterKind, GAME_CONFIG, JOBS, JobId, derived, maxMpFor, ITEMS, HOUSE_SLOTS, STAT_POINTS_PER_LEVEL,
  caveAt, ACHIEVEMENTS, DRAK_BASIC_ATTACK_MS,DRAK_MELEE_REACH,drakCreature,canTwoWeaponAttack,resolveFighterOffHand,fighterWeaponAttacksPerAction,fighterWeaponAttackMode,fighterWeaponRange,fighterAmmoId,fighterHasActionSurge,fighterMaxHp,fighterArmorClass,resolveFighterWeapon,type FighterProfileV1,type GearStateV1,
} from "@game/shared";
import {planWizardCast,deriveWizardProfile,type WizardProfileV1,type SpellCast,type RandomSource} from "@game/shared";

// Which monster kind counts toward each cave's clear achievement.
// Keys are CaveDef.id from shared/biomes.ts.
const CAVE_BOSS: Record<string, MonsterKind> = {
  shadow_cave: "orc",
  frost_cave: "snowman_giant",
  desert_cave: "scorpion_lord",
  swamp_cave: "bog_witch",
  forest_cave: "orc",
  wilderness_cave: "darklord",
};
const CAVE_COUNTER: Record<string, string> = {
  shadow_cave: "cave_shadow",
  frost_cave: "cave_frost",
  desert_cave: "cave_desert",
  swamp_cave: "cave_swamp",
  forest_cave: "cave_forest",
  wilderness_cave: "cave_wilderness",
};

// Monster kinds that count as "boss-tier" — longer respawn + spawn toast.
export const BOSS_KINDS: Set<MonsterKind> = new Set<MonsterKind>([
  "darklord", "snowman_giant", "scorpion_lord", "bog_witch",
  "ice_giant", "shadow_lord",
]);

const BOSS_DISPLAY_NAME: Partial<Record<MonsterKind, string>> = {
  darklord: "Dark Lord",
  snowman_giant: "Snowman Giant",
  scorpion_lord: "Scorpion Lord",
  bog_witch: "Bog Witch",
  ice_giant: "Ice Giant",
  shadow_lord: "Shadow Lord",
};

export class Combat {
  /**
   * Pending respawn timers, keyed by monster id. Despawn paths can cancel
   * these to release the closure references over the monster + spawn objects.
   */
  respawnTimers = new Map<string, { clear?: () => void } | null>();
  private offHandWindows=new WeakMap<Player,{revision:number;attackAt:number}>();

  constructor(
    private state: { players: Map<string, Player>; monsters: Map<string, Monster> },
    private lastAttack: Map<string, number>,
    private lastSkill: Map<string, number>,
    private statusTickAcc: Map<string, number>,
    private botIds: Set<string>,
    private clock: { setTimeout: (cb: () => void, ms: number) => any },
    private callbacks: {
      broadcast: (type: string, data: any) => void;
      grantExp: (p: Player, amount: number) => void;
      onMonsterKilled: (sid: string, kind: string) => void;
      bumpAchievement: (sid: string, counter: string, amount?: number) => void;
      bumpDailyChallenge: (sid: string, kind: "kills" | "harvest", amount?: number) => void;
      dropLoot: (m: Monster, killer?: Player) => void;
      monsterSpawn: Map<string, { kind: MonsterKind; x: number; z: number }>;
      fighterContext?:(p:Player)=>{profile:FighterProfileV1;gear:GearStateV1}|null;
      wizardContext?:(p:Player)=>{profile:WizardProfileV1;gear:GearStateV1}|null;
      sendCombatFeedback?:(sid:string,data:Record<string,unknown>)=>void;
      engaged?:(p:Player,m:Monster)=>void;
      rangedLineOfSight?:(a:Player,b:Monster)=>boolean;
      tamingLocked?:(m:Monster)=>boolean;
      durableCreature?:(m:Monster)=>boolean;
      beforeCreatureDamage?:(m:Monster,nextHp:number,apply:()=>void,reject:()=>void)=>boolean;
      respawnCreature?:(m:Monster,spawn:{x:number;z:number;kind:MonsterKind})=>boolean;
    }
  ) {}

  isStunned(p: Player | Monster): boolean {
    const now = Date.now();
    for (const s of p.statuses.values()) {
      if (s.endAt > now && STATUS_DEFS[s.kind as StatusKind]?.preventAction) return true;
    }
    return false;
  }

  speedMultOf(p: Player | Monster): number {
    let mult = 1;
    const now = Date.now();
    for (const s of p.statuses.values()) {
      if (s.endAt <= now) continue;
      const def = STATUS_DEFS[s.kind as StatusKind];
      if (def?.speedMult !== undefined) mult *= def.speedMult;
    }
    if ("mounted" in p && (p as any).mounted) mult *= 1.3;
    if ("hunger" in p && (p as any).hunger < 25) mult *= 0.75;
    return mult;
  }

  applyStatusToMonster(m: Monster, kind: StatusKind, durationMs: number, fromId = "") {
    const existing = m.statuses.find((s) => s.kind === kind);
    const endAt = Date.now() + durationMs;
    if (existing) { existing.endAt = Math.max(existing.endAt, endAt); existing.fromId = fromId; return; }
    const eff = new StatusEffect();
    eff.kind = kind; eff.endAt = endAt; eff.fromId = fromId;
    m.statuses.push(eff);
  }

  applyStatusToPlayer(p: Player, kind: StatusKind, durationMs: number, fromId = "") {
    const existing = p.statuses.find((s) => s.kind === kind);
    const endAt = Date.now() + durationMs;
    if (existing) { existing.endAt = Math.max(existing.endAt, endAt); existing.fromId = fromId; return; }
    const eff = new StatusEffect();
    eff.kind = kind; eff.endAt = endAt; eff.fromId = fromId;
    p.statuses.push(eff);
  }

  recalcStats(p: Player, fullHeal = false) {
    const fighter=this.callbacks.fighterContext?.(p);
    if(fighter){p.maxHp=fighterMaxHp(fighter.profile);p.hp=Math.max(0,Math.min(p.maxHp,p.hp));p.drakArmorClass=fighterArmorClass(fighter.profile,fighter.gear);p.drakRulesLevel=fighter.profile.level;return;}
    const wizard=this.callbacks.wizardContext?.(p);
    if(wizard){const stats=deriveWizardProfile(wizard.profile,wizard.gear);p.maxHp=stats.maxHp;p.hp=Math.max(0,Math.min(p.maxHp,p.hp));p.drakArmorClass=stats.ac;p.drakRulesLevel=wizard.profile.level;p.mp=0;p.maxMp=0;return;}
    const job = JOBS[p.job as JobId] ?? JOBS.novice;
    const d = derived({ str: p.str, agi: p.agi, vit: p.vit, int: p.int, dex: p.dex, luk: p.luk }, p.level);
    const baseHp = GAME_CONFIG.PLAYER_BASE_HP + job.hpPerLevel * (p.level - 1);
    const baseAtk = GAME_CONFIG.PLAYER_BASE_ATK + job.atkPerLevel * (p.level - 1);
    const wpn = ITEMS[p.weapon]?.atk ?? 0;
    const arm = ITEMS[p.armor]?.def ?? 0;
    p.maxHp = baseHp + d.hpFromVit;
    p.maxMp = maxMpFor(job.id, p.level) + d.mpFromInt;
    p.atk = baseAtk + wpn + d.atkBonus;
    p.def = arm + d.defFromVit;
    if (p.hp > p.maxHp || fullHeal) p.hp = p.maxHp;
    if (p.mp > p.maxMp || fullHeal) p.mp = p.maxMp;
  }

  handleAttack(attackerId: string, targetId: string) {
    const attacker = this.state.players.get(attackerId);
    if (!attacker || attacker.dead) return;
    if(this.callbacks.wizardContext?.(attacker)){this.callbacks.sendCombatFeedback?.(attacker.id,{reason:"use_spell"});return;}
    const enemy=this.state.monsters.get(targetId);
    const fighter=this.callbacks.fighterContext?.(attacker);
    if(fighter&&enemy&&drakCreature(enemy.kind)){this.handleFighterCreatureAttack(attacker,enemy,fighter);return;}
    const d = derived({ str: attacker.str, agi: attacker.agi, vit: attacker.vit, int: attacker.int, dex: attacker.dex, luk: attacker.luk }, attacker.level);
    const cooldown = GAME_CONFIG.ATTACK_COOLDOWN_MS * d.aspdMult;
    const now = Date.now();
    const last = this.lastAttack.get(attackerId) ?? 0;
    if (now - last < cooldown) return;

    const target = this.state.monsters.get(targetId);
    if (!target || target.dead) return;
    // Bots may NEVER damage resource nodes or passive animals — gathering is for humans only.
    if (this.botIds.has(attackerId)) {
      const tcfg = (MONSTERS as any)[target.kind];
      if (!tcfg || tcfg.aggroRange <= 0) return;
    }
    const dx = target.pos.x - attacker.pos.x;
    const dz = target.pos.z - attacker.pos.z;
    const RANGED_JOBS = new Set(["mage", "archer", "sniper", "wizard"]);
    const isRangedJob = RANGED_JOBS.has(attacker.job);
    const attackReach = isRangedJob ? 8 : GAME_CONFIG.ATTACK_RANGE + 0.5;
    if (Math.hypot(dx, dz) > attackReach) return;

    this.lastAttack.set(attackerId, now);
    const flee = 5 + Math.floor(MONSTERS[target.kind as MonsterKind].speed * 2);
    let hitChance = Math.max(0.05, Math.min(0.99, 0.8 + (d.hit - flee) * 0.03));
    if (attacker.thirst <= 0) hitChance *= 0.55;
    else if (attacker.thirst < 25) hitChance *= 0.85;
    if (attacker.hunger <= 0) hitChance *= 0.75;
    if (Math.random() > hitChance) {
      this.callbacks.broadcast("damage", { targetId: target.id, amount: 0, from: attacker.id });
      return;
    }
    const isCrit = Math.random() * 100 < d.crit;
    let dmg = attacker.atk + d.atkBonus;
    if (attacker.hunger < 25) dmg = Math.floor(dmg * 0.85);
    if (attacker.hunger <= 0) dmg = Math.floor(dmg * 0.65);
    if (attacker.weapon === "wood_axe" && target.kind === "tree_node") dmg = Math.floor(dmg * 3);
    if (attacker.weapon === "iron_pickaxe" && (target.kind === "rock_node" || target.kind === "ore_node" || target.kind === "crystal_node")) dmg = Math.floor(dmg * 3);
    if (isCrit) dmg = Math.floor(dmg * 2);
    // Level scaling: +3% per level delta (cap +50%, floor -30%)
    // Monster "level" derived from maxHp/100 as proxy since Monster schema has no level field
    const monsterLv = Math.max(1, Math.floor((target.maxHp || 100) / 100));
    const lvDelta = attacker.level - monsterLv;
    dmg = Math.floor(dmg * (1 + Math.max(-0.3, Math.min(0.5, lvDelta * 0.03))));

    this.dealDamageToMonster(target, attacker, dmg, isCrit);
  }

  /** Real-world bridge: mutate the existing Monster once via the existing death
   * and reward path. No copied encounter HP or duplicate loot grant. */
  /** Action Surge supplies a second attack action during ordinary recovery.
   * Validate before spending; the normal recovery clock is not extended. */
  handleActionSurge(sid:string,targetId:string):boolean{
    const attacker=this.state.players.get(sid),target=this.state.monsters.get(targetId);
    if(!attacker||attacker.dead||attacker.hp<=0||!target||!drakCreature(target.kind)||attacker.drakRestKind)return false;
    const fighter=this.callbacks.fighterContext?.(attacker);
    if(!fighter||!fighterHasActionSurge(fighter.profile.level))return false;
    return this.handleFighterCreatureAttack(attacker,target,fighter,true);
  }

  /** Plan only from an authenticated saved gear snapshot; the room must commit
   * its ammunition debit before calling fire. Rolls are generated once. */
  prepareRangedAttack(sid:string,targetId:string,gear:GearStateV1,surge=false){
    const attacker=this.state.players.get(sid),target=this.state.monsters.get(targetId);
    const fighter=attacker&&this.callbacks.fighterContext?.(attacker);
    const feedback=(data:Record<string,unknown>)=>this.callbacks.sendCombatFeedback?.(sid,data);
    const creature=target&&drakCreature(target.kind);
    if(!attacker||!target||!creature||!fighter||attacker.dead||attacker.hp<=0||target.dead||target.hp<=0||attacker.drakRestKind||this.callbacks.tamingLocked?.(target))return null;
    if(fighter.gear.revision!==gear.revision||!fighterWeaponRange(gear).ranged)return null;
    if(this.isStunned(attacker)){feedback({reason:"stunned"});return null;}
    const distance=Math.hypot(target.pos.x-attacker.pos.x,target.pos.z-attacker.pos.z);
    if(fighterWeaponAttackMode(gear,distance)===null){feedback({reason:"out_of_range"});return null;}
    if(this.callbacks.rangedLineOfSight&&!this.callbacks.rangedLineOfSight(attacker,target)){feedback({reason:"line_of_sight"});return null;}
    const remaining=DRAK_BASIC_ATTACK_MS-(Date.now()-(this.lastAttack.get(sid)??0));
    if(surge){
      if(!fighterHasActionSurge(fighter.profile.level)||attacker.drakActionSurgeSpent){feedback({reason:"surge_spent"});return null;}
      if(remaining<=0){feedback({reason:"surge_requires_recovery"});return null;}
    }else if(remaining>0){feedback({reason:"action_recovering",remainingMs:remaining});return null;}
    const ammo=fighterAmmoId(gear),available=ammo?(gear.bag[ammo]??0):0;
    if(!ammo||available<1){feedback({reason:"no_ammo"});return null;}
    const count=Math.min(available,fighterWeaponAttacksPerAction(fighter.profile.level,gear));
    const planned:NonNullable<ReturnType<typeof resolveFighterWeapon>>[]=[];
    let hp=target.hp;
    for(let i=0;i<count&&hp>0;i++){
      const roll=resolveFighterWeapon(fighter.profile,gear,creature,distance,Math.random);
      if(!roll)break;
      planned.push(roll);if(roll.hit)hp-=roll.damage;
    }
    if(!planned.length)return null;
    const origin={x:attacker.pos.x,z:attacker.pos.z},destination={x:target.pos.x,z:target.pos.z};
    let fired=false;
    return {qty:planned.length,fire:()=>{
      if(fired)return false;fired=true;
      if(surge)attacker.drakActionSurgeSpent=true;else this.lastAttack.set(sid,Date.now());
      // A committed shot is spent even if a peer kills the target or the
      // shooter disconnects before the asynchronous database write returns.
      if(this.state.players.get(sid)!==attacker||attacker.dead||attacker.hp<=0||this.state.monsters.get(targetId)!==target||target.dead||target.hp<=0)return false;
      this.callbacks.engaged?.(attacker,target);
      this.applyDrakRolls(attacker,target,planned,rolls=>{
        if(rolls.length)feedback({kind:"attack",...rolls[rolls.length-1],rolls,surge,ac:creature.ac,targetHp:target.hp,remainingMs:surge?Math.max(0,DRAK_BASIC_ATTACK_MS-(Date.now()-(this.lastAttack.get(sid)??0))):DRAK_BASIC_ATTACK_MS,weapon:gear.slots.main_hand,ammoSpent:planned.length});
      },()=>feedback({reason:"unavailable"}),()=>this.callbacks.broadcast("drakProjectile",{from:origin,to:destination,bolt:gear.slots.main_hand==="light_crossbow"}));
      return true;
    }};
  }

  /** Apply one action's durable hits together, preserving the individual D20
   * rolls but publishing their total only after the HP/claim commit. Ordinary
   * creatures keep their existing synchronous per-hit path. */
  private applyDrakRolls(attacker:Player,target:Monster,planned:NonNullable<ReturnType<typeof resolveFighterWeapon>>[],notify:(rolls:NonNullable<ReturnType<typeof resolveFighterWeapon>>[])=>void,reject:()=>void,projectile:()=>void=()=>{}){
    const rolls:NonNullable<ReturnType<typeof resolveFighterWeapon>>[]=[];
    let hp=target.hp,total=0;
    const durable=this.callbacks.durableCreature?.(target)===true;
    for(const result of planned){
      if(hp<=0)break;
      projectile();
      const damage=Math.min(result.damage,hp);
      if(result.hit){hp-=damage;total+=damage;if(!durable)this.dealDamageToMonster(target,attacker,damage,result.critical);}
      else if(!durable)this.callbacks.broadcast("damage",{targetId:target.id,amount:0,from:attacker.id});
      rolls.push({...result,damage});
    }
    if(durable&&total>0)this.dealDamageToMonster(target,attacker,total,rolls.some(r=>r.critical),false,ok=>ok?notify(rolls):reject());
    else{if(durable&&rolls.length)this.callbacks.broadcast("damage",{targetId:target.id,amount:0,from:attacker.id});notify(rolls);}
  }

  /** Plan a Wizard spell against the actual room Monster. The caller must
   * hold the same per-character write queue as saves, gear and rest, commit
   * the profile CAS, update its live profile, then invoke fire once.
   * No network message is enabled until Wizard lifecycle integration. */
  prepareWizardAttack(sid:string,targetId:string,profile:WizardProfileV1,gear:GearStateV1,command:SpellCast,rng:RandomSource=Math.random){
    const p=this.state.players.get(sid),target=this.state.monsters.get(targetId);
    const creature=target&&drakCreature(target.kind);
    if(!p||p.job!=="wizard"||!target||!creature||target.dead||target.hp<=0||this.callbacks.tamingLocked?.(target))return {ok:false as const,reason:"invalid_target"};
    const now=Date.now(),distance=Math.hypot(p.pos.x-target.pos.x,p.pos.z-target.pos.z);
    // Neutral provisional DEX saves until creature ability-score profiles are
    // authored; do not repurpose the monster's weapon attack bonus as a save.
    const plan=planWizardCast(profile,gear,command,{relation:"enemy",hp:target.hp,maxHp:target.maxHp,ac:creature.ac,saveModifier:0,affinity:creature.affinity},{
      now,actionReadyAt:(this.lastAttack.get(sid)??0)+DRAK_BASIC_ATTACK_MS,
      casterAlive:!p.dead&&p.hp>0,incapacitated:this.isStunned(p),resting:!!p.drakRestKind,
      distance,lineOfSight:this.callbacks.rangedLineOfSight?.(p,target)===true,
      attackMode:distance<=DRAK_MELEE_REACH?"disadvantage":"normal",saveMode:"normal"
    },rng);
    if(!plan.ok)return plan;
    let fired=false;
    return {ok:true as const,profile:plan.profile,fire:()=>{
      if(fired)return false;fired=true;
      // A committed cast is spent even if the target disappears before the
      // durable write returns. Never repeat rolls or resurrect a dead target.
      if(this.state.players.get(sid)!==p)return false;
      this.lastAttack.set(sid,Date.now());
      if(p.dead||p.hp<=0||this.state.monsters.get(targetId)!==target||target.dead||target.hp<=0)return false;
      this.callbacks.engaged?.(p,target);
      const damage=Math.min(plan.damage,target.hp);
      // Visual cue only after durable cast commit. Reuse the existing
      // projectile pool and cast-pulse path, not another simulation.
      this.callbacks.broadcast("drakProjectile",{from:{x:p.pos.x,z:p.pos.z},to:{x:target.pos.x,z:target.pos.z},casterId:sid,spellId:plan.spellId});
      const notify=(ok:boolean)=>this.callbacks.sendCombatFeedback?.(sid,ok?{kind:"spell",spellId:plan.spellId,damage,targetHp:target.hp,roll:plan.roll,remainingMs:DRAK_BASIC_ATTACK_MS}:{reason:"unavailable"});
      if(damage>0)this.dealDamageToMonster(target,p,damage,!!plan.roll?.critical,true,notify);
      else{this.callbacks.broadcast("damage",{targetId,amount:0,from:sid,spell:true});notify(true);}
      return true;
    }};
  }

  /** One off-hand strike during an ordinary dual-light-weapon attack's
   * recovery. Surge never opens a new bonus action window. */
  handleOffHandAttack(sid:string,targetId:string):boolean{
    const p=this.state.players.get(sid),target=this.state.monsters.get(targetId);
    const fighter=p&&this.callbacks.fighterContext?.(p);
    const feedback=(data:Record<string,unknown>)=>this.callbacks.sendCombatFeedback?.(sid,data);
    const creature=target&&drakCreature(target.kind);
    if(!p||!target||!fighter||!creature||p.dead||p.hp<=0||p.drakRestKind||target.dead||target.hp<=0||this.callbacks.tamingLocked?.(target))return false;
    if(this.isStunned(p)){feedback({reason:"stunned"});return false;}
    if(!canTwoWeaponAttack(fighter.gear)){feedback({reason:"offhand_equipment"});return false;}
    const now=Date.now(),window=this.offHandWindows.get(p);
    if(!window||window.revision!==fighter.gear.revision||window.attackAt!==this.lastAttack.get(sid)||now>=p.drakOffHandUntil){feedback({reason:"offhand_requires_attack"});return false;}
    if(now<p.drakBonusReadyAt){feedback({reason:"bonus_recovering"});return false;}
    if(Math.hypot(target.pos.x-p.pos.x,target.pos.z-p.pos.z)>DRAK_MELEE_REACH){feedback({reason:"out_of_range"});return false;}
    const roll=resolveFighterOffHand(fighter.profile,fighter.gear,creature,Math.random);
    if(!roll)return false;
    this.callbacks.engaged?.(p,target);
    this.offHandWindows.delete(p);p.drakOffHandUntil=0;p.drakBonusReadyAt=now+DRAK_BASIC_ATTACK_MS;
    const damage=Math.min(roll.damage,target.hp);
    const notify=(ok:boolean)=>feedback(ok?{kind:"attack",...roll,damage,offHand:true,ac:creature.ac,targetHp:target.hp,weapon:fighter.gear.slots.off_hand}:{reason:"unavailable"});
    if(roll.hit)this.dealDamageToMonster(target,p,damage,roll.critical,false,notify);
    else{this.callbacks.broadcast("damage",{targetId,amount:0,from:sid});notify(true);}
    return true;
  }

  /** Explicit nonlethal action shares the normal attack clock and D20 resolver.
   * Never changes HP, grants XP/loot or opens an off-hand window. */
  async handleWolfStrike(sid:string,targetId:string,apply:(damage:number)=>Promise<{ok:false;reason:string}|{ok:true;state:{subdued:boolean;torpor:number;maxTorpor:number}|null}>){
    const p=this.state.players.get(sid),target=this.state.monsters.get(targetId);
    const fighter=p&&this.callbacks.fighterContext?.(p);
    const creature=drakCreature("wolf");
    if(!p||!target||!fighter||!creature||p.dead||p.hp<=0||p.drakRestKind||p.mounted||p.flying||target.kind!=="wolf"||target.dead||target.hp<=0||target.drakSubdued||this.callbacks.tamingLocked?.(target))return {ok:false as const,reason:"unavailable"};
    if(this.isStunned(p))return {ok:false as const,reason:"stunned"};
    if(fighterWeaponRange(fighter.gear).ranged)return {ok:false as const,reason:"melee_required"};
    const distance=Math.hypot(p.pos.x-target.pos.x,p.pos.z-target.pos.z);
    if(distance>DRAK_MELEE_REACH)return {ok:false as const,reason:"range"};
    if(this.callbacks.rangedLineOfSight?.(p,target)!==true)return {ok:false as const,reason:"line_of_sight"};
    const now=Date.now(),remaining=DRAK_BASIC_ATTACK_MS-(now-(this.lastAttack.get(sid)??0));
    if(remaining>0)return {ok:false as const,reason:"action_recovering",remainingMs:remaining};
    const roll=resolveFighterWeapon(fighter.profile,fighter.gear,creature,distance,Math.random);
    if(!roll)return {ok:false as const,reason:"unavailable"};
    const result=await apply(roll.hit?roll.damage:0);
    if(!result.ok)return result;
    this.lastAttack.set(sid,now);this.offHandWindows.delete(p);p.drakOffHandUntil=0;
    if(!result.state?.subdued){target.targetId=sid;this.callbacks.engaged?.(p,target);}
    else target.targetId="";
    return {ok:true as const,hit:roll.hit,natural:roll.natural,attackTotal:roll.attackTotal,torpor:result.state?.torpor??0,maxTorpor:result.state?.maxTorpor??0,subdued:result.state?.subdued??false,remainingMs:DRAK_BASIC_ATTACK_MS};
  }

  private handleFighterCreatureAttack(attacker:Player,target:Monster,fighter:{profile:FighterProfileV1;gear:GearStateV1},surge=false):boolean{
    const feedback=(data:Record<string,unknown>)=>this.callbacks.sendCombatFeedback?.(attacker.id,data);
    const creature=drakCreature(target.kind);
    if(!creature||attacker.hp<=0||target.dead||target.hp<=0||this.callbacks.tamingLocked?.(target))return false;
    if(this.isStunned(attacker)){feedback({reason:"stunned"});return false;}
    // Ranged migrated creature attacks must pass through the room's persisted ammo gate.
    if(fighterWeaponRange(fighter.gear).ranged){feedback({reason:"ammo_unavailable"});return false;}
    const distance=Math.hypot(target.pos.x-attacker.pos.x,target.pos.z-attacker.pos.z);
    if(fighterWeaponAttackMode(fighter.gear,distance)===null){feedback({reason:"out_of_range"});return false;}
    const now=Date.now(),remaining=DRAK_BASIC_ATTACK_MS-(now-(this.lastAttack.get(attacker.id)??0));
    if(surge){
      if(attacker.drakActionSurgeSpent){feedback({reason:"surge_spent"});return false;}
      if(remaining<=0){feedback({reason:"surge_requires_recovery"});return false;}
      attacker.drakActionSurgeSpent=true;
    }else{
      if(remaining>0){feedback({reason:"action_recovering",remainingMs:remaining});return false;}
      this.lastAttack.set(attacker.id,now);
      this.offHandWindows.delete(attacker);attacker.drakOffHandUntil=0;
      if(canTwoWeaponAttack(fighter.gear)){
        this.offHandWindows.set(attacker,{revision:fighter.gear.revision,attackAt:now});
        attacker.drakOffHandUntil=now+DRAK_BASIC_ATTACK_MS;
      }
    }
    this.callbacks.engaged?.(attacker,target);
    const count=fighterWeaponAttacksPerAction(fighter.profile.level,fighter.gear);
    const planned:NonNullable<ReturnType<typeof resolveFighterWeapon>>[]=[];
    let hp=target.hp;
    for(let i=0;i<count&&hp>0;i++){
      const roll=resolveFighterWeapon(fighter.profile,fighter.gear,creature,distance,Math.random);
      if(!roll)break;
      planned.push(roll);if(roll.hit)hp-=roll.damage;
    }
    this.applyDrakRolls(attacker,target,planned,rolls=>{
      if(!rolls.length)return;
      const last=rolls[rolls.length-1];
      feedback({kind:"attack",...last,rolls,surge,ac:creature.ac,targetHp:target.hp,remainingMs:surge?remaining:DRAK_BASIC_ATTACK_MS,weapon:fighter.gear.slots.main_hand??null});
    },()=>feedback({reason:"unavailable"}));
    return true;
  }

  handleSkill(attackerId: string, skillId: string, targetId?: string) {
    const attacker = this.state.players.get(attackerId);
    if (!attacker || attacker.dead) return;
    if (this.isStunned(attacker)) return;
    if(this.callbacks.fighterContext?.(attacker)||this.callbacks.wizardContext?.(attacker)){this.callbacks.sendCombatFeedback?.(attacker.id,{reason:"legacy_skill_unavailable"});return;}
    const job = JOBS[attacker.job as JobId];
    const skill = job.skills.find((s) => s.id === skillId);
    if (!skill) return;
    if (attacker.mp < skill.manaCost) return;
    const key = attackerId + ":" + skillId;
    const now = Date.now();
    const last = this.lastSkill.get(key) ?? 0;
    if (now - last < skill.cooldownMs) return;

    if (skill.healMult && skill.range === 0) {
      this.lastSkill.set(key, now);
      attacker.mp = Math.max(0, attacker.mp - skill.manaCost);
      this.callbacks.broadcast("skillCast", { skillId: skill.id, fromId: attacker.id, tx: attacker.pos.x, tz: attacker.pos.z, aoeRadius: 0 });
      const heal = Math.floor(attacker.atk * (skill.healMult ?? 1) + 10);
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      this.callbacks.broadcast("damage", { targetId: attacker.id, amount: heal, from: attacker.id, heal: true });
      if (skill.selfStatus) this.applyStatusToPlayer(attacker, skill.selfStatus.kind as StatusKind, skill.selfStatus.durationMs);
      return;
    }

    if (!targetId) return;
    const target = this.state.monsters.get(targetId);
    if (!target || target.dead) return;
    const dx = target.pos.x - attacker.pos.x;
    const dz = target.pos.z - attacker.pos.z;
    if (Math.hypot(dx, dz) > skill.range + 0.5) return;

    this.lastSkill.set(key, now);
    attacker.mp = Math.max(0, attacker.mp - skill.manaCost);
    this.callbacks.broadcast("skillCast", { skillId: skill.id, fromId: attacker.id, tx: target.pos.x, tz: target.pos.z, aoeRadius: skill.aoeRadius ?? 0 });

    const dmgRaw = Math.max(1, Math.floor(attacker.atk * skill.damageMult));
    // Level scaling on skill damage too
    const monsterLv = Math.max(1, Math.floor((target.maxHp || 100) / 100));
    const lvDelta = attacker.level - monsterLv;
    const dmg = Math.floor(dmgRaw * (1 + Math.max(-0.3, Math.min(0.5, lvDelta * 0.03))));
    this.dealDamageToMonster(target, attacker, dmg);
    if (skill.status && (skill.status.chance ?? 1) > Math.random()) {
      this.applyStatusToMonster(target, skill.status.kind as StatusKind, skill.status.durationMs);
    }
    if (skill.selfStatus) this.applyStatusToPlayer(attacker, skill.selfStatus.kind as StatusKind, skill.selfStatus.durationMs);

    if (skill.aoeRadius) {
      for (const [, m] of this.state.monsters) {
        if (m.id === target.id || m.dead) continue;
        if(drakCreature(m.kind)&&this.callbacks.fighterContext?.(attacker))continue;
        if (Math.hypot(m.pos.x - target.pos.x, m.pos.z - target.pos.z) <= skill.aoeRadius) {
          this.dealDamageToMonster(m, attacker, Math.floor(dmg * 0.7));
          if (skill.status && (skill.status.chance ?? 1) > Math.random()) {
            this.applyStatusToMonster(m, skill.status.kind as StatusKind, skill.status.durationMs);
          }
        }
      }
    }
  }

  dealDamageToMonster(target: Monster, attacker: Player, dmg: number, crit = false, spell = false,done:(ok:boolean)=>void=()=>{}) {
    if(target.id.startsWith("rn1:")||target.dead||target.hp<=0||this.callbacks.tamingLocked?.(target)){done(false);return;}
    const hp=Math.max(0,target.hp-dmg);
    const apply=()=>{this.applyMonsterDamage(target,attacker,dmg,crit,spell,hp);done(true);};
    if(hp<target.hp&&this.callbacks.beforeCreatureDamage?.(target,hp,apply,()=>done(false)))return;
    apply();
  }

  private applyMonsterDamage(target:Monster,attacker:Player,dmg:number,crit:boolean,spell:boolean,hp:number){
    if(target.dead||target.hp<=0||this.state.monsters.get(target.id)!==target)return;
    target.hp=hp;
    target.targetId = target.drakSubdued?"":attacker.id;
    this.callbacks.broadcast("damage", { targetId: target.id, amount: dmg, from: attacker.id, crit, ...(spell?{spell:true}:{}) });
    if (target.hp === 0 && !target.dead) {
      target.dead = true;
      // Clear any stale status-tick accumulators for this monster — without
      // this, entries keep accruing memory until the monster is despawned.
      for (const key of this.statusTickAcc.keys()) {
        if (key.endsWith(":" + target.id)) this.statusTickAcc.delete(key);
      }
      const def = MONSTERS[target.kind as MonsterKind];
      this.callbacks.grantExp(attacker, def.exp);
      this.callbacks.onMonsterKilled(attacker.id, target.kind);
      const sid = attacker.id;
      const tcfg = (MONSTERS as any)[target.kind];
      if (tcfg?.aggroRange > 0) {
        this.callbacks.bumpAchievement(sid, "kills");
        this.callbacks.bumpDailyChallenge(sid, "kills");
      }
      if (target.kind === "tree_node") { this.callbacks.bumpAchievement(sid, "trees"); this.callbacks.bumpDailyChallenge(sid, "harvest"); }
      if (target.kind === "rock_node" || target.kind === "ore_node" || target.kind === "crystal_node") { this.callbacks.bumpAchievement(sid, "rocks"); this.callbacks.bumpDailyChallenge(sid, "harvest"); }
      if (target.kind === "darklord") this.callbacks.bumpAchievement(sid, "darklord");
      // Cave-clear detection: if monster is the cave's tracked kind + inside that cave radius
      {
        const cid = caveAt(target.pos.x, target.pos.z);
        if (cid && CAVE_BOSS[cid] === (target.kind as MonsterKind)) {
          this.callbacks.bumpAchievement(sid, CAVE_COUNTER[cid]);
        }
      }
      this.callbacks.dropLoot(target,attacker);
      const spawn = this.callbacks.monsterSpawn.get(target.id);
      const isBoss = spawn ? BOSS_KINDS.has(spawn.kind) : false;
      const delay = isBoss ? GAME_CONFIG.BOSS_RESPAWN_MS : GAME_CONFIG.RESPAWN_MS;
      const monsterId = target.id;
      const timer = this.clock.setTimeout(() => {
        this.respawnTimers.delete(monsterId);
        const mon = this.state.monsters.get(monsterId);
        if (!mon || !spawn) return;
        if(this.callbacks.respawnCreature?.(mon,spawn))return;
        const md = MONSTERS[spawn.kind];
        const maxHp=drakCreature(spawn.kind)?mon.maxHp:md.hp;
        mon.hp = maxHp; mon.maxHp = maxHp; mon.dead = false;
        mon.pos.x = spawn.x; mon.pos.z = spawn.z; mon.targetId = "";
        // Server-wide spawn toast for any boss-tier monster respawn.
        // (Dark Lord world-event spawn has its own broadcast in WorldRoom.)
        if (isBoss && spawn.kind !== "darklord") {
          this.callbacks.broadcast("bossSpawn", {
            name: BOSS_DISPLAY_NAME[spawn.kind] ?? spawn.kind,
            x: spawn.x,
            z: spawn.z,
          });
        }
      }, delay);
      this.respawnTimers.set(monsterId, timer);
    }
  }

  /** Cancel any pending respawn timer for a monster (use on despawn). */
  cancelRespawn(monsterId: string): void {
    const t = this.respawnTimers.get(monsterId);
    if (t && typeof (t as any).clear === "function") {
      try { (t as any).clear(); } catch { /* best effort */ }
    }
    this.respawnTimers.delete(monsterId);
  }

  tickStatuses() {
    const now = Date.now();
    for (const [sid, p] of this.state.players) {
      for (let i = p.statuses.length - 1; i >= 0; i--) {
        const s = p.statuses[i];
        if (s.endAt <= now) { p.statuses.splice(i, 1); continue; }
        const def = STATUS_DEFS[s.kind as StatusKind];
        if (!def?.tickMs || def.tickDmg === undefined) continue;
        const key = sid + ":" + s.kind;
        const last = this.statusTickAcc.get(key) ?? now;
        if (now - last >= def.tickMs) {
          this.statusTickAcc.set(key, now);
          if (def.tickDmg > 0) {
            p.hp = Math.max(0, p.hp - def.tickDmg);
            this.callbacks.broadcast("damage", { targetId: p.id, amount: def.tickDmg, from: s.fromId || s.kind });
            if (p.hp === 0 && !p.dead) {
              p.dead = true;
              this.clock.setTimeout(() => {
                const pp = this.state.players.get(sid);
                if (!pp) return;
                pp.hp = pp.maxHp; pp.dead = false;
                if (pp.houseSlot >= 0 && pp.houseSlot < HOUSE_SLOTS.length) {
                  const h = HOUSE_SLOTS[pp.houseSlot];
                  pp.pos.x = h.x; pp.pos.z = h.z;
                } else { pp.pos.x = 0; pp.pos.z = 0; }
                pp.statuses.clear();
              }, GAME_CONFIG.RESPAWN_MS);
            }
          } else {
            p.hp = Math.min(p.maxHp, p.hp - def.tickDmg);
            this.callbacks.broadcast("damage", { targetId: p.id, amount: -def.tickDmg, from: s.fromId || s.kind, heal: true });
          }
        }
      }
    }
    for (const [, m] of this.state.monsters) {
      if(m.id.startsWith("rn1:")){m.statuses.clear();continue;}
      if(this.callbacks.tamingLocked?.(m))continue;
      for (let i = m.statuses.length - 1; i >= 0; i--) {
        const s = m.statuses[i];
        if (s.endAt <= now) { m.statuses.splice(i, 1); continue; }
        const def = STATUS_DEFS[s.kind as StatusKind];
        if (!def?.tickMs || def.tickDmg === undefined || def.tickDmg <= 0) continue;
        const key = m.id + ":" + s.kind;
        const last = this.statusTickAcc.get(key) ?? now;
        if (now - last >= def.tickMs) {
          this.statusTickAcc.set(key, now);
          const hp=Math.max(0,m.hp-def.tickDmg),damage=def.tickDmg,source=s.fromId||s.kind,killerId=s.fromId;
          const apply=()=>{
          if(m.dead||m.hp<=0||this.state.monsters.get(m.id)!==m)return;
          m.hp=hp;
          this.callbacks.broadcast("damage", { targetId: m.id, amount: damage, from: source });
          if (m.hp === 0 && !m.dead) {
            m.dead = true;
            m.statuses.clear();
            // Clear stale status-tick keys for this monster (same as primary kill path).
            for (const k of this.statusTickAcc.keys()) {
              if (k.endsWith(":" + m.id)) this.statusTickAcc.delete(k);
            }
            const killer = this.state.players.get(killerId);
            if (killer) {
              const mdef = MONSTERS[m.kind as MonsterKind];
              this.callbacks.grantExp(killer, mdef.exp);
              this.callbacks.onMonsterKilled(killer.id, m.kind);
            }
            this.callbacks.dropLoot(m,killer);
            const spawn = this.callbacks.monsterSpawn.get(m.id);
            const monsterId2 = m.id;
            const t2 = this.clock.setTimeout(() => {
              this.respawnTimers.delete(monsterId2);
              const mon = this.state.monsters.get(monsterId2);
              if (!mon || !spawn) return;
              if(this.callbacks.respawnCreature?.(mon,spawn))return;
              const md = MONSTERS[spawn.kind];
              const maxHp=drakCreature(spawn.kind)?mon.maxHp:md.hp;
        mon.hp = maxHp; mon.maxHp = maxHp; mon.dead = false;
              mon.pos.x = spawn.x; mon.pos.z = spawn.z; mon.targetId = "";
              mon.statuses.clear();
            }, GAME_CONFIG.RESPAWN_MS);
            this.respawnTimers.set(monsterId2, t2);
          }
          };
          if(hp<m.hp&&this.callbacks.beforeCreatureDamage?.(m,hp,apply,()=>{}))break;
          apply();
          if(m.dead)break;
        }
      }
    }
  }
}
