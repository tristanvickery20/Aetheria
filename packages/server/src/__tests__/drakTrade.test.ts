import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createWizardProfile,Player,emptyDrakGear,addDrakReward,planDrakTrade,readDrakTradeOffer,readDrakGearJson,DRAK_MAX_GOLD,type DrakTradeOffer} from "@game/shared";
import {DrakTrade,exchangeDrakTrade} from "../services/DrakTrade.js";
import {prisma} from "../db.js";
const initial=()=>addDrakReward(emptyDrakGear(),"wolf_pelt",3)!;
const offer=(gearRevision:number,gold=0,items:DrakTradeOffer["items"]=[])=>({gearRevision,gold,items});
describe("Drak trade rules",()=>{
 it("conserves currency and bag items without moving equipped gear",()=>{
  const a=initial(),b=addDrakReward(emptyDrakGear(),"dagger",1)!;
  a.slots.main_hand="longsword";
  const result=planDrakTrade({gear:a,gold:10},{gear:b,gold:50},offer(a.revision,0,[{itemId:"wolf_pelt",qty:2}]),offer(b.revision,20,[{itemId:"dagger",qty:1}]));
  expect(result).toMatchObject({ok:true,a:{gold:30,gear:{bag:{wolf_pelt:1,dagger:1},slots:{main_hand:"longsword"}}},b:{gold:30,gear:{bag:{wolf_pelt:2}}}});
  expect(a.bag.wolf_pelt).toBe(3);expect(b.bag.dagger).toBe(1);
 });
 it("rejects duplicate, stale, equipped, insufficient and overflow offers",()=>{
  const a=initial(),b=emptyDrakGear();a.slots.main_hand="longsword";
  const wallet={gear:a,gold:10},other={gear:b,gold:DRAK_MAX_GOLD};
  expect(readDrakTradeOffer(offer(1,0,[{itemId:"wolf_pelt",qty:1},{itemId:"wolf_pelt",qty:2}]))).toBeNull();
  expect(readDrakTradeOffer(offer(1,-1))).toBeNull();
  expect(planDrakTrade(wallet,other,offer(0,1),offer(0))).toMatchObject({ok:false,reason:"stale"});
  expect(planDrakTrade(wallet,other,offer(1,11),offer(0))).toMatchObject({ok:false,reason:"funds"});
  expect(planDrakTrade(wallet,other,offer(1,1),offer(0))).toMatchObject({ok:false,reason:"capacity"});
  expect(planDrakTrade(wallet,other,offer(1,0,[{itemId:"longsword",qty:1}]),offer(0))).toMatchObject({ok:false,reason:"not_owned"});
 });
 it("requires consent to the current offer; cancels on range and timeout",async()=>{
  let time=0,commits=0;
  const players=new Map<string,Player>();
  for(const id of ["a","b"]){const p=new Player();p.name=id;p.job="fighter";p.drakRulesLevel=1;p.mapId="field";p.zeny=100;p.drakVisualGearJson=JSON.stringify(initial());players.set(id,p);}
  const messages:{sid:string;type:string;data:any}[]=[];
  const service=new DrakTrade({player:s=>players.get(s),character:s=>s,send:(sid,type,data)=>messages.push({sid,type,data}),commit:async()=>{commits++;return {ok:false,reason:"test"};}},()=>time);
  service.request("a","b");const id=messages.find(m=>m.type==="drakTrade:invite")!.data.id;
  service.accept("a",id);expect(messages.some(m=>m.type==="drakTrade:state")).toBe(false);
  service.accept("b",id);
  service.offer("a",{id,version:0,offer:offer(1,5)});
  await service.confirm("a",{id,version:1});
  service.offer("b",{id,version:1,offer:offer(1,2)});
  await service.confirm("b",{id,version:1});expect(commits).toBe(0);
  await service.confirm("b",{id,version:2});expect(commits).toBe(0);
  await service.confirm("a",{id,version:2});expect(commits).toBe(1);
  await service.confirm("a",{id,version:2});expect(commits).toBe(1);
  service.request("a","b");players.get("b")!.pos.x=10;service.tick();
  expect(messages.at(-1)?.data.reason).toBe("range");
  players.get("b")!.pos.x=0;service.request("a","b");time=31000;service.tick();
  expect(messages.at(-1)?.data.reason).toBe("expired");
 });
});
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("PostgreSQL trade atomicity",()=>{
 it.each(["fighter","wizard"] as const)("commits once with %s partner and preserves both wallets on rejection",async(job)=>{
  const tag="trade_"+randomUUID(),user=await prisma.user.create({data:{username:tag,passwordHash:"fixture"}});
  try{
   const a=await prisma.character.create({data:{userId:user.id,name:tag+"a",job:"fighter",drakHealthVersion:1,drakGearJson:JSON.stringify(initial()),zeny:100}});
   const b=await prisma.character.create({data:{userId:user.id,name:tag+"b",job,drakProfileJson:job==="wizard"?JSON.stringify(createWizardProfile("elf")):null,drakHealthVersion:1,drakGearJson:JSON.stringify(emptyDrakGear()),zeny:50}});
   const aa={id:a.id,offer:offer(1,0,[{itemId:"wolf_pelt",qty:2}]),delta:3},bb={id:b.id,offer:offer(0,10),delta:0};
   const results=await Promise.all([exchangeDrakTrade(aa,bb),exchangeDrakTrade(bb,aa)]);
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   const read=async()=>Promise.all([prisma.character.findUniqueOrThrow({where:{id:a.id}}),prisma.character.findUniqueOrThrow({where:{id:b.id}})]);
   const [ar,br]=await read();expect(ar.zeny).toBe(113);expect(br.zeny).toBe(40);
   expect(readDrakGearJson(ar.drakGearJson)?.bag.wolf_pelt).toBe(1);expect(readDrakGearJson(br.drakGearJson)?.bag.wolf_pelt).toBe(2);
   expect(await exchangeDrakTrade({id:a.id,delta:0,offer:offer(2,0,[{itemId:"wolf_pelt",qty:3}])},{id:b.id,delta:0,offer:offer(1,1)})).toMatchObject({ok:false,reason:"not_owned"});
   const [af,bf]=await read();expect(af.drakGearJson).toBe(ar.drakGearJson);expect(bf.drakGearJson).toBe(br.drakGearJson);expect(af.zeny).toBe(ar.zeny);expect(bf.zeny).toBe(br.zeny);
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
