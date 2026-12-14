import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,readDrakGearJson} from "@game/shared";
import {prisma} from "../db.js";
import {commitDrakFood} from "../services/DrakFood.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("persistent survival food",()=>{
 it("persists nutrition and bag exactly once under duplicate requests, leaves HP unchanged",async()=>{
  const user=await prisma.user.create({data:{username:"food_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;gear.bag.cooked_wolf_meat=2;
   const actor=await prisma.character.create({data:{userId:user.id,name:"food_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakProfileJson:JSON.stringify(createFighterProfile("elf")),drakGearJson:JSON.stringify(gear),hunger:30,hp:4,maxHp:12}});
   const cmd={itemId:"cooked_wolf_meat",gearRevision:gear.revision};
   expect(await commitDrakFood(actor.id,cmd,()=>null)).toMatchObject({ok:false,reason:"unavailable"});
   const results=await Promise.all([1,2].map(()=>commitDrakFood(actor.id,cmd,()=>30)));
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   const saved=await prisma.character.findUniqueOrThrow({where:{id:actor.id}});
   expect(saved.hunger).toBe(65);expect(saved.hp).toBe(4);
   expect(readDrakGearJson(saved.drakGearJson)).toMatchObject({revision:gear.revision+1,bag:{cooked_wolf_meat:1}});
   expect(await commitDrakFood(actor.id,cmd,()=>65)).toMatchObject({ok:false,reason:"stale"});
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
