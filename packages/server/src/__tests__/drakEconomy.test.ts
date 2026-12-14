import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createWizardProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,addDrakReward,planDrakMerchant,drakMerchantNearby,readDrakGearJson,spendFighterAmmo,DRAK_MAX_GOLD} from "@game/shared";
import {prisma} from "../db.js";
import {exchangeDrakMerchant,saveDrakWalletSnapshot} from "../services/DrakEconomy.js";
const cmd=(kind:"buy"|"sell",itemId:string,qty:number,revision:number)=>({kind,itemId,qty,revision,npcId:"merchant_field"});
function initial(){return addDrakReward(makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!,"wolf_pelt",3)!;}
describe("Drak merchant rules",()=>{
 it("sells only owned material and buys catalog gear at server prices",()=>{
  const gear=initial(),sold=planDrakMerchant(gear,100,cmd("sell","wolf_pelt",2,gear.revision));
  expect(sold).toMatchObject({ok:true,gold:120,change:20,gear:{bag:{wolf_pelt:1},revision:gear.revision+1}});
  expect(gear.bag.wolf_pelt).toBe(3);
  if(!sold.ok)throw Error("sale");
  const bought=planDrakMerchant(sold.gear,sold.gold,cmd("buy","dagger",1,sold.gear.revision));
  expect(bought).toMatchObject({ok:true,gold:100,change:-20});
  if(!bought.ok)throw Error("purchase");
  expect(bought.gear.bag.dagger).toBe((sold.gear.bag.dagger??0)+1);
  expect(bought.gear.slots).toEqual(gear.slots);
 });
 it("sells ranged equipment and ammo at server-owned prices",()=>{
  const g=makeDrakStarterGear("fighter","fighter_archer")!;
  const bought=planDrakMerchant(g,100,cmd("buy","arrows",20,g.revision));
  expect(bought).toMatchObject({ok:true,gold:80,gear:{bag:{arrows:40}}});
  expect(spendFighterAmmo(g,2)?.bag.arrows).toBe(18);
  expect(g.bag.arrows).toBe(20);
 });
 it("rejects stale, forged, negative, unaffordable and excessive requests",()=>{
  const g=initial(),rev=g.revision;
  expect(planDrakMerchant(g,0,cmd("buy","dagger",1,rev))).toEqual({ok:false,reason:"funds"});
  expect(planDrakMerchant(g,100,cmd("sell","wolf_pelt",4,rev))).toEqual({ok:false,reason:"not_owned"});
  expect(planDrakMerchant(g,100,cmd("sell","wolf_pelt",1,rev-1))).toEqual({ok:false,reason:"stale"});
  expect(planDrakMerchant(g,100,cmd("sell","wolf_pelt",-1,rev))).toEqual({ok:false,reason:"invalid"});
  expect(planDrakMerchant(g,100,cmd("buy","plate",1,rev))).toEqual({ok:false,reason:"invalid"});
  expect(planDrakMerchant(g,100,cmd("sell","wolf_pelt",100,rev))).toEqual({ok:false,reason:"invalid"});
  expect(planDrakMerchant(g,DRAK_MAX_GOLD,cmd("sell","wolf_pelt",1,rev))).toEqual({ok:false,reason:"capacity"});
  expect(drakMerchantNearby("merchant_field","field",-5,-2)).toBe(true);
  expect(drakMerchantNearby("merchant_field","field",10,10)).toBe(false);
  expect(drakMerchantNearby("merchant_field","dungeon",-5,-2)).toBe(false);
 });
});
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("PostgreSQL merchant atomicity",()=>{
 it.each(["fighter","wizard"] as const)("commits a %s sale only once, preserves gold through delta saves and purchases",async(job)=>{
  const tag="shop_"+randomUUID(),g=job==="fighter"?initial():addDrakReward(makeDrakStarterGear("wizard","wizard_staff")!,"wolf_pelt",3)!;
  const user=await prisma.user.create({data:{username:tag,passwordHash:"fixture"}});
  try{
   const c=await prisma.character.create({data:{userId:user.id,name:tag,job,drakProfileJson:job==="wizard"?JSON.stringify(createWizardProfile("elf")):null,drakHealthVersion:1,drakGearJson:JSON.stringify(g),zeny:100}});
   const request=cmd("sell","wolf_pelt",2,g.revision);
   const sales=await Promise.all([exchangeDrakMerchant(c.id,request),exchangeDrakMerchant(c.id,request)]);
   expect(sales.filter(s=>s.ok)).toHaveLength(1);
   const row=await prisma.character.findUniqueOrThrow({where:{id:c.id}});
   expect(row.zeny).toBe(120);
   expect(readDrakGearJson(row.drakGearJson)?.bag.wolf_pelt).toBe(1);
   expect(await saveDrakWalletSnapshot(c.id,5,{hp:6,inventoryJson:"[]",zeny:100})).toBe(125);
   const buy=await exchangeDrakMerchant(c.id,cmd("buy","dagger",1,g.revision+1),2);
   expect(buy).toMatchObject({ok:true,gold:107});
   const final=await prisma.character.findUniqueOrThrow({where:{id:c.id}});
   expect(final.hp).toBe(6);expect(final.zeny).toBe(107);
   expect(readDrakGearJson(final.drakGearJson)?.bag.dagger).toBe((g.bag.dagger??0)+1);
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
