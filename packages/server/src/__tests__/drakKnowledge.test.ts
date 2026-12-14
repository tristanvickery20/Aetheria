import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createFighterProfile,createWizardProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER} from "@game/shared";
import {prisma} from "../db.js";
import {commitDrakEngram,loadDrakKnowledge} from "../services/DrakKnowledge.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("PostgreSQL permanent recipe knowledge",()=>{
 it("awards existing earned entitlement, rejects concurrent spending, and isolates characters",async()=>{
  const user=await prisma.user.create({data:{username:"knowledge_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const [a,b]=await Promise.all((["fighter","wizard"] as const).map(job=>prisma.character.create({data:{userId:user.id,name:"knowledge_"+randomUUID(),job,exp:300,drakHealthVersion:1,drakGearJson:JSON.stringify(makeDrakStarterGear(job,job==="fighter"?DEFAULT_FIGHTER_STARTER:"wizard_staff")),drakProfileJson:JSON.stringify(job==="fighter"?createFighterProfile("elf"):createWizardProfile("elf"))}})));
   expect(await loadDrakKnowledge(a.id)).toMatchObject({level:2,points:11,state:{revision:0,learned:[]}});
   const results=await Promise.all(["recipe_workbench","recipe_iron_pickaxe"].map(recipeId=>commitDrakEngram(a.id,{recipeId,revision:0,level:5})));
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   const saved=await loadDrakKnowledge(a.id);expect(saved?.state.revision).toBe(1);expect(saved?.state.learned).toHaveLength(1);
   expect(await loadDrakKnowledge(b.id)).toMatchObject({points:11,state:{revision:0,learned:[]}});
   expect(await commitDrakEngram(a.id,{recipeId:"recipe_stone_foundation",revision:1,level:5})).toMatchObject({ok:false,reason:"level"});
   expect(await commitDrakEngram(a.id,{recipeId:saved?.state.learned[0],revision:1})).toMatchObject({ok:false,reason:"already_learned"});
   expect(await commitDrakEngram(a.id,{recipeId:"recipe_iron_pickaxe",revision:0})).toMatchObject({ok:false,reason:"stale"});
   const persisted=await prisma.character.findUniqueOrThrow({where:{id:a.id}});
   expect(JSON.parse(persisted.drakKnowledgeJson!)).toEqual(saved?.state);
   expect(persisted.drakGearJson).toBe(a.drakGearJson);expect(persisted.exp).toBe(a.exp);expect(persisted.drakProfileJson).toBe(a.drakProfileJson);
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
