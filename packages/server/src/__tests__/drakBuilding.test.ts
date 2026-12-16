import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,readDrakGearJson,type BuildContext} from "@game/shared";
import {prisma} from "../db.js";
import {commitDrakPlacement,listDrakStructures} from "../services/DrakBuilding.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("persistent modular placement transaction",()=>{
 it("two owners competing for one slot create one piece and spend one kit; denied placement retains gear",async()=>{
  const user=await prisma.user.create({data:{username:"build_"+randomUUID(),passwordHash:"fixture"}});
  const access=():Omit<BuildContext,"ownerId">=>({mapId:"field",position:{x:32,z:32},halfExtent:100,ground:()=>0,blocked:()=>false});
  try{
   const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;gear.bag.timber_foundation_kit=1;gear.bag.timber_wall_kit=1;
   const actors=await Promise.all([1,2].map(()=>prisma.character.create({data:{userId:user.id,name:"build_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakProfileJson:JSON.stringify(createFighterProfile("elf")),drakGearJson:JSON.stringify(gear)}})));
   const command={placement:{kind:"foundation",ix:8,iz:8},gearRevision:0};
   expect(await commitDrakPlacement(actors[0].id,command,()=>null)).toMatchObject({ok:false,reason:"unavailable"});
   const results=await Promise.all(actors.map(a=>commitDrakPlacement(a.id,command,access)));
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   const winner=results.find(r=>r.ok)!;if(!winner.ok)throw Error("no winner");
   const loser=actors.find(a=>a.id!==winner.structure.ownerId)!;
   const rows=await listDrakStructures("field");
   expect(rows.filter(p=>p.slot==="foundation:8:8")).toEqual([winner.structure]);
   expect(readDrakGearJson((await prisma.character.findUniqueOrThrow({where:{id:loser.id}})).drakGearJson)?.bag.timber_foundation_kit).toBe(1);
   const saved=await prisma.character.findUniqueOrThrow({where:{id:winner.structure.ownerId}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.timber_foundation_kit).toBeUndefined();
   const wall={placement:{kind:"wall",supportId:winner.structure.id,edge:"north"},gearRevision:0};
   expect(await commitDrakPlacement(loser.id,wall,access)).toMatchObject({ok:false,reason:"permission"});
   expect(await commitDrakPlacement(winner.structure.ownerId,command,access)).toMatchObject({ok:false,reason:"stale"});
   expect(await commitDrakPlacement(winner.structure.ownerId,{...wall,gearRevision:1},access)).toMatchObject({ok:true,structure:{kind:"wall",supportId:winner.structure.id}});
   expect((await listDrakStructures("field")).filter(p=>p.ownerId===winner.structure.ownerId)).toHaveLength(2);
   expect(await listDrakStructures("dungeon")).toEqual([]);
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
