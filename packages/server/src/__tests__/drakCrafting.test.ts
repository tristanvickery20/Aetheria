import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,readDrakGearJson} from "@game/shared";
import {prisma} from "../db.js";
import {commitDrakCraft} from "../services/DrakCrafting.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("persistent craft transaction",()=>{
 it("concurrent craft requests spend materials once and persist output",async()=>{
  const user=await prisma.user.create({data:{username:"craft_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;gear.bag.wood_log=6;
   const char=await prisma.character.create({data:{userId:user.id,name:"craft_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakProfileJson:JSON.stringify(createFighterProfile("elf")),drakGearJson:JSON.stringify(gear)}});
   const command={recipeId:"recipe_wood_axe",gearRevision:gear.revision,knowledgeRevision:0};
   expect(await commitDrakCraft(char.id,command,()=>null)).toMatchObject({ok:false,reason:"unavailable"});
   const results=await Promise.all([1,2].map(()=>commitDrakCraft(char.id,command,()=>({woodworking:false}))));
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   const row=await prisma.character.findUniqueOrThrow({where:{id:char.id}});
   expect(readDrakGearJson(row.drakGearJson)).toMatchObject({revision:gear.revision+1,bag:{wood_log:3,wood_axe:1}});
   expect(row.drakKnowledgeJson).toBeNull();
   expect(await commitDrakCraft(char.id,command,()=>({woodworking:false}))).toMatchObject({ok:false,reason:"stale"});
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
