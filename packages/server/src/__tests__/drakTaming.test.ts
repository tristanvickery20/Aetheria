import {describe,it,expect,vi} from "vitest";
import {randomUUID} from "node:crypto";
import {emptyDrakGear,readDrakGearJson,Monster,Player,StatusEffect} from "@game/shared";
import {Combat} from "../services/Combat.js";
import {DrakFieldLease,DRAK_TAMING_RETENTION_MS} from "../services/DrakFieldLease.js";
import {prisma} from "../db.js";
import {DrakTamingService} from "../services/DrakTaming.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("Drak taming persisted transaction",()=>{
 it("serializes two players, debits food once, persists exactly one pet and rejects replay",async()=>{
  const user=await prisma.user.create({data:{username:"tame_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const create=()=>prisma.character.create({data:{userId:user.id,name:"tame_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify({...emptyDrakGear(),bag:{berry:5}})}});
   const [a,b]=await Promise.all([create(),create()]);
   let now=0;const svc=new DrakTamingService(()=>now),token={};
   const target={id:"chicken_"+randomUUID(),kind:"chicken",alive:true,x:1,z:0};
   const access=(id:string)=>()=>({actor:{id,alive:true,x:0,z:0},target});
   const request=(id:string,expectedRevision:number)=>({characterId:id,userId:user.id,targetId:target.id,expectedRevision});
   const first=svc.feed(token,request(a.id,0),access(a.id));
   expect(svc.isLocked(token)).toBe(true);
   expect(await svc.feed(token,request(b.id,0),access(b.id))).toEqual({ok:false,reason:"busy"});
   const fed=await first;expect(fed).toMatchObject({ok:true,progress:1/3,pet:null});
   expect(svc.isLocked(token)).toBe(false);
   expect(await svc.feed(token,request(a.id,0),access(a.id))).toEqual({ok:false,reason:"stale"});
   now=5000;
   expect(await svc.feed(token,request(b.id,0),access(b.id))).toEqual({ok:false,reason:"busy"});
   expect(await svc.feed(token,request(a.id,1),access(a.id))).toMatchObject({ok:true,pet:null});
   now=10000;
   const last=await svc.feed(token,request(a.id,2),access(a.id));
   expect(last).toMatchObject({ok:true,progress:1,pet:{kind:"chicken"}});
   expect(svc.isConsumed(token)).toBe(true);
   expect(await svc.feed(token,request(b.id,0),access(b.id))).toEqual({ok:false,reason:"consumed"});
   const saved=await prisma.character.findUniqueOrThrow({where:{id:a.id}});
   const other=await prisma.character.findUniqueOrThrow({where:{id:b.id}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.berry).toBe(2);
   expect(JSON.parse(saved.petsJson)).toHaveLength(1);
   expect(readDrakGearJson(other.drakGearJson)?.bag.berry).toBe(5);
   expect(other.petsJson).toBe("[]");
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
 it("rechecks live access after reading the row and rejects wrong account without debit",async()=>{
  const user=await prisma.user.create({data:{username:"tame_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const actor=await prisma.character.create({data:{userId:user.id,name:"tame_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify({...emptyDrakGear(),bag:{berry:5}})}});
   const svc=new DrakTamingService(()=>0),token={};
   const request={characterId:actor.id,userId:user.id,targetId:"chicken_"+randomUUID(),expectedRevision:0};
   const live={actor:{id:actor.id,alive:true,x:0,z:0},target:{id:request.targetId,kind:"chicken",alive:true,x:1,z:0}};
   expect(await svc.feed(token,{...request,userId:"wrong"},()=>live)).toEqual({ok:false,reason:"unavailable"});
   let calls=0;
   expect(await svc.feed(token,request,()=>++calls===1?live:null)).toEqual({ok:false,reason:"unavailable"});
   const saved=await prisma.character.findUniqueOrThrow({where:{id:actor.id}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.berry).toBe(5);
   expect(saved.petsJson).toBe("[]");
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});

describe.skipIf(!ciDb)("Drak wolf transaction uses the same ownership commit",()=>{
 it("requires knockout, persists one wolf and rejects competing owner and replay",async()=>{
  const user=await prisma.user.create({data:{username:"wolf_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const create=()=>prisma.character.create({data:{userId:user.id,name:"wolf_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify({...emptyDrakGear(),bag:{wolf_meat:5}})}});
   const [a,b]=await Promise.all([create(),create()]);
   let now=0;const svc=new DrakTamingService(()=>now),token={};
   const target={id:"wolf_"+randomUUID(),kind:"wolf",alive:true,x:1,z:0};
   const actor=(id:string)=>({id,alive:true,x:0,z:0});
   const access=(id:string)=>()=>({actor:actor(id),target});
   const request=(id:string,expectedRevision:number)=>({characterId:id,userId:user.id,targetId:target.id,expectedRevision});
   expect(await svc.feed(token,request(a.id,0),access(a.id))).toEqual({ok:false,reason:"awake"});
   expect(await svc.strike(token,actor(a.id),target,7)).toMatchObject({ok:true,state:{subdued:false}});
   now=1250;expect(await svc.strike(token,actor(a.id),target,7)).toMatchObject({ok:true,state:{subdued:true}});
   expect(await svc.feed(token,request(b.id,0),access(b.id))).toEqual({ok:false,reason:"busy"});
   expect(await svc.feed(token,request(a.id,0),access(a.id))).toMatchObject({ok:true,pet:null});
   now=6250;expect(await svc.feed(token,request(a.id,1),access(a.id))).toMatchObject({ok:true,pet:null});
   now=11250;expect(await svc.feed(token,request(a.id,2),access(a.id))).toMatchObject({ok:true,pet:{kind:"wolf"}});
   expect(await svc.feed(token,request(a.id,3),access(a.id))).toEqual({ok:false,reason:"consumed"});
   const saved=await prisma.character.findUniqueOrThrow({where:{id:a.id}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.wolf_meat).toBe(2);
   expect(JSON.parse(saved.petsJson)).toHaveLength(1);
   expect(readDrakGearJson((await prisma.character.findUniqueOrThrow({where:{id:b.id}})).drakGearJson)?.bag.wolf_meat).toBe(5);
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});

describe.skipIf(!ciDb)("durable taming spawn CAS",()=>{
 it("restores partial progress into independent service instances and rejects a stale replica without any debit",async()=>{
  const user=await prisma.user.create({data:{username:"restart_"+randomUUID(),passwordHash:"fixture"}});
  const target={id:"restart_"+randomUUID(),kind:"chicken",alive:true,x:1,z:0};
  let now=1000;
  try{
   const a=await prisma.character.create({data:{userId:user.id,name:"restart_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify({...emptyDrakGear(),bag:{berry:5}})}});
   const b=await prisma.character.create({data:{userId:user.id,name:"restart_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify({...emptyDrakGear(),bag:{berry:5}})}});
   const request=(id:string,expectedRevision:number)=>({characterId:id,userId:user.id,targetId:target.id,expectedRevision});
   const access=(id:string)=>()=>({actor:{id,alive:true,x:0,z:0},target});
   const first=new DrakTamingService(()=>now);
   expect(await first.feed({},request(a.id,0),access(a.id))).toMatchObject({ok:true,progress:1/3});
   const next=new DrakTamingService(()=>now),replica=new DrakTamingService(()=>now);
   const record=(await next.loadActive()).find(r=>r.row.id===target.id);
   expect(record?.attempt?.feeds).toBe(1);if(!record)throw Error("missing durable claim");
   const token={},stale={};next.restore(token,record);replica.restore(stale,record);
   now=6000;
   expect(await next.feed(token,request(b.id,0),access(b.id))).toEqual({ok:false,reason:"busy"});
   expect(await next.feed(token,request(a.id,1),access(a.id))).toMatchObject({ok:true,progress:2/3});
   expect(await replica.feed(stale,request(a.id,2),access(a.id))).toEqual({ok:false,reason:"conflict"});
   expect(readDrakGearJson((await prisma.character.findUniqueOrThrow({where:{id:a.id}})).drakGearJson)?.bag.berry).toBe(3);
   now=11000;
   const final=await next.feed(token,request(a.id,2),access(a.id));
   expect(final).toMatchObject({ok:true,progress:1,pet:{kind:"chicken"}});
   const row=await prisma.drakTamingSpawn.findUniqueOrThrow({where:{id:target.id}});
   expect(row.consumed).toBe(true);expect(row.stateJson).toBeNull();
   const again=new DrakTamingService(()=>now);
   expect((await again.loadActive()).some(r=>r.row.id===target.id)).toBe(false);
   expect(await again.feed({},request(b.id,0),access(b.id))).toEqual({ok:false,reason:"conflict"});
   const saved=await prisma.character.findUniqueOrThrow({where:{id:a.id}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.berry).toBe(2);
   expect(JSON.parse(saved.petsJson)).toHaveLength(1);
   expect(readDrakGearJson((await prisma.character.findUniqueOrThrow({where:{id:b.id}})).drakGearJson)?.bag.berry).toBe(5);
  }finally{
   await prisma.drakTamingSpawn.deleteMany({where:{id:target.id}});
   await prisma.user.delete({where:{id:user.id}});
  }
 },15000);
});

async function settled(svc:DrakTamingService){
 const deadline=Date.now()+5000;
 while(svc.hasPending()&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));
 expect(svc.hasPending()).toBe(false);
}

describe.skipIf(!ciDb)("INT-02 durable damage and fenced field lifecycle",()=>{
 it("commits nonlethal and status-tick death before publication; never restores the killed life",async()=>{
  const id="damage_"+randomUUID(),owner="owner_"+randomUUID();
  const wolf=new Monster();wolf.id=id;wolf.kind="wolf";wolf.hp=8;wolf.maxHp=8;wolf.pos.x=1;
  const actor={id:owner,alive:true,x:0,z:0},target={id,kind:"wolf",alive:true,x:1,z:0};
  const svc=new DrakTamingService(Date.now,()=>({kind:"wolf",homeX:1,homeZ:0,x:1,z:0,hp:wolf.hp}));
  const player=new Player();player.id=owner;
  const ticks=new Map<string,number>(),broadcast=vi.fn(),grantExp=vi.fn(),dropLoot=vi.fn(),clock={setTimeout:vi.fn(()=>({clear:()=>{}}))};
  const combat=new Combat({players:new Map([[owner,player]]),monsters:new Map([[id,wolf]])},new Map(),new Map(),ticks,new Set(),clock,{
   broadcast,grantExp,dropLoot,onMonsterKilled:vi.fn(),bumpAchievement:vi.fn(),bumpDailyChallenge:vi.fn(),monsterSpawn:new Map([[id,{kind:"wolf",x:1,z:0}]]),
   tamingLocked:m=>svc.isLocked(m),durableCreature:m=>svc.hasDurableState(m),
   beforeCreatureDamage:(m,hp,apply,reject)=>svc.persistDamage(m,hp,m.maxHp,apply,reject)
  });
  try{
   expect(await svc.strike(wolf,actor,target,12)).toMatchObject({ok:true,state:{subdued:true}});
   const done=vi.fn();combat.dealDamageToMonster(wolf,player,3,false,false,done);
   expect(wolf.hp).toBe(8);expect(broadcast).not.toHaveBeenCalled();expect(done).not.toHaveBeenCalled();
   await settled(svc);
   expect(wolf.hp).toBe(5);expect(done).toHaveBeenCalledWith(true);
   const partial=await prisma.drakTamingSpawn.findUniqueOrThrow({where:{id}});
   expect(partial.hp).toBe(5);expect(JSON.parse(partial.stateJson!).wolf.penalty).toBeCloseTo(.75);
   const restored=(await new DrakTamingService().loadActive()).find(x=>x.row.id===id);
   expect(restored?.row.hp).toBe(5);expect(restored?.wolf?.penalty).toBeCloseTo(.75);
   const burn=new StatusEffect();burn.kind="burn";burn.fromId=owner;burn.endAt=Date.now()+10000;wolf.statuses.push(burn);
   ticks.set(id+":burn",Date.now()-1000);combat.tickStatuses();
   expect(wolf.hp).toBe(5);expect(wolf.dead).toBe(false);expect(grantExp).not.toHaveBeenCalled();expect(dropLoot).not.toHaveBeenCalled();
   // A second tick and direct hit cannot race the locked death.
   combat.tickStatuses();combat.dealDamageToMonster(wolf,player,5);
   await settled(svc);
   expect(wolf.hp).toBe(0);expect(wolf.dead).toBe(true);expect(grantExp).toHaveBeenCalledTimes(1);expect(dropLoot).toHaveBeenCalledTimes(1);
   const dead=await prisma.drakTamingSpawn.findUniqueOrThrow({where:{id}});
   expect(dead).toMatchObject({hp:0,consumed:true,stateJson:null});
   expect((await new DrakTamingService().loadActive()).some(x=>x.row.id===id)).toBe(false);
   expect(await svc.strike(wolf,actor,target,12)).toEqual({ok:false,reason:"invalid"});
  }finally{await prisma.drakTamingSpawn.deleteMany({where:{id}});}
 },15000);
 it("a rejected damage CAS never changes HP or grants rewards",async()=>{
  const id="reject_"+randomUUID(),token={},actor={id:"owner",alive:true,x:0,z:0},target={id,kind:"wolf",alive:true,x:1,z:0};
  const svc=new DrakTamingService(Date.now,()=>({kind:"wolf",homeX:1,homeZ:0,x:1,z:0,hp:8}));
  try{
   expect(await svc.strike(token,actor,target,12)).toMatchObject({ok:true});
   await prisma.drakTamingSpawn.update({where:{id},data:{version:randomUUID()}});
   const apply=vi.fn(),reject=vi.fn();expect(svc.persistDamage(token,0,8,apply,reject)).toBe(true);
   await settled(svc);
   expect(apply).not.toHaveBeenCalled();expect(reject).toHaveBeenCalledTimes(1);expect(svc.isLocked(token)).toBe(true);
   expect(await prisma.drakTamingSpawn.findUniqueOrThrow({where:{id}})).toMatchObject({hp:8,consumed:false});
  }finally{await prisma.drakTamingSpawn.deleteMany({where:{id}});}
 },15000);
 it("exclusive field lease fences stale holders and prunes only old unprojected lives",async()=>{
  const first=new DrakFieldLease(),second=new DrakFieldLease(),prefix="cleanup_"+randomUUID();
  const old=new Date(Date.now()-DRAK_TAMING_RETENTION_MS-10000);
  const ids={retired:prefix+"_retired",live:prefix+"_live",fresh:prefix+"_fresh"};
  try{
   expect(await first.tryAcquire()).toBe(true);
   expect(await second.tryAcquire()).toBe(false);
   const base={kind:"chicken",homeX:1,homeZ:0,x:1,z:0,hp:8,version:randomUUID(),stateJson:null};
   await prisma.drakTamingSpawn.createMany({data:[
    {...base,id:ids.retired,consumed:true,updatedAt:old},
    {...base,id:ids.live,consumed:false,updatedAt:old},
    {...base,id:ids.fresh,consumed:true}
   ]});
   const svc=new DrakTamingService(Date.now,undefined,first);
   await svc.cleanup(new Set([ids.live]));
   expect(await prisma.drakTamingSpawn.findUnique({where:{id:ids.retired}})).toBeNull();
   expect(await prisma.drakTamingSpawn.findUnique({where:{id:ids.live}})).not.toBeNull();
   expect(await prisma.drakTamingSpawn.findUnique({where:{id:ids.fresh}})).not.toBeNull();
   // Simulate a crashed holder whose database-clock lease expired.
   await prisma.drakFieldLease.update({where:{id:"field"},data:{expiresAt:new Date(0)}});
   expect(await second.tryAcquire()).toBe(true);
   await expect(prisma.$transaction(tx=>first.fence(tx))).rejects.toThrow("fenced");
   await expect(prisma.$transaction(tx=>second.fence(tx))).resolves.toBeUndefined();
   await first.close();
   await expect(prisma.$transaction(tx=>second.fence(tx))).resolves.toBeUndefined();
  }finally{
   await first.close();await second.close();
   await prisma.drakTamingSpawn.deleteMany({where:{id:{startsWith:prefix}}});
  }
 },15000);
});
