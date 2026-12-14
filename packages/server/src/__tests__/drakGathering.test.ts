import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {DRAK_RESOURCE_MANIFEST,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,readDrakGearJson,createWizardProfile} from "@game/shared";
import {prisma} from "../db.js";
import {harvestDrakResource,readDrakResourceState} from "../services/DrakGathering.js";
// Never mutate player or preview data outside isolated CI.
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("PostgreSQL resource and gear atomic transaction",()=>{
 it("two characters racing the same last resource get exactly one grant, persisted across reads and respawn",async()=>{
  const node=DRAK_RESOURCE_MANIFEST.find(n=>n.kind==="tree_node")!,pos={x:node.x,z:node.z},now=Date.now();
  const user=await prisma.user.create({data:{username:"gather_"+randomUUID(),passwordHash:"fixture"}});
  try{
   await prisma.drakResourceNode.upsert({where:{id:node.id},create:{id:node.id,revision:0,remaining:1},update:{revision:0,remaining:1,respawnAt:null}});
   const chars=await Promise.all((["fighter","wizard"] as const).map(job=>prisma.character.create({data:{userId:user.id,name:"gather_"+randomUUID(),job,drakHealthVersion:1,drakProfileJson:job==="wizard"?JSON.stringify(createWizardProfile("elf")):null,drakGearJson:JSON.stringify(job==="wizard"?makeDrakStarterGear("wizard","wizard_staff"):makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER))}})));
   const command={nodeRevision:0,gearRevision:0};
   expect(await harvestDrakResource(chars[0].id,"dungeon",node.id,command,pos,now)).toMatchObject({ok:false});
   expect(await harvestDrakResource(chars[0].id,"field",node.id,command,{x:pos.x+10,z:pos.z},now)).toMatchObject({ok:false,reason:"range"});
   const result=await Promise.all(chars.map(ch=>harvestDrakResource(ch.id,"field",node.id,command,pos,now)));
   expect(result.filter(r=>r.ok)).toHaveLength(1);
   const saved=await Promise.all(chars.map(ch=>prisma.character.findUniqueOrThrow({where:{id:ch.id}})));
   const bags=saved.map(ch=>readDrakGearJson(ch.drakGearJson)!);
   expect(bags.reduce((n,g)=>n+(g.bag.wood_log??0),0)).toBe(1);
   expect((await readDrakResourceState("field",node.id,now))?.remaining).toBe(0);
   const depleted=await prisma.drakResourceNode.findUniqueOrThrow({where:{id:node.id}});
   expect(depleted.revision).toBe(1);
   expect(await harvestDrakResource(chars[0].id,"field",node.id,command,pos,now)).toMatchObject({ok:false});
   expect((await readDrakResourceState("field",node.id,depleted.respawnAt!.getTime()))?.remaining).toBe(6);
   expect((await readDrakResourceState("field",node.id,depleted.respawnAt!.getTime(),true))?.remaining).toBe(0);
   // Full inventory must leave the node unmodified.
   const full={...bags[0],bag:{...bags[0].bag,wood_log:1000000}};
   await prisma.character.update({where:{id:chars[0].id},data:{drakGearJson:JSON.stringify(full)}});
   expect(await harvestDrakResource(chars[0].id,"field",node.id,{nodeRevision:1,gearRevision:full.revision},pos,depleted.respawnAt!.getTime())).toMatchObject({ok:false,reason:"capacity"});
   expect((await prisma.drakResourceNode.findUniqueOrThrow({where:{id:node.id}})).revision).toBe(1);
  }finally{await prisma.drakResourceNode.deleteMany({where:{id:node.id}});await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
