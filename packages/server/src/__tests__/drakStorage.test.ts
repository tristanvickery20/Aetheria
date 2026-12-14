import {describe,it,expect} from "vitest";
import {randomUUID} from "node:crypto";
import {createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,readDrakGearJson} from "@game/shared";
import {prisma} from "../db.js";
import {commitDrakStorage,loadDrakStorage} from "../services/DrakStorage.js";
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("persistent private storage",()=>{
 it("isolates owner, enforces distance/cover and rejects duplicate deposits",async()=>{
  const user=await prisma.user.create({data:{username:"storage_"+randomUUID(),passwordHash:"fixture"}});
  try{
   const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;gear.bag.wood_log=10;
   const actor=await prisma.character.create({data:{userId:user.id,name:"storage_"+randomUUID(),job:"fighter",drakHealthVersion:1,drakProfileJson:JSON.stringify(createFighterProfile("elf")),drakGearJson:JSON.stringify(gear)}});
   const chest=await prisma.drakStructure.create({data:{ownerId:actor.id,mapId:"field",kind:"storage",ix:8,iz:8,y:0,slot:"fixture:storage-test-"+randomUUID()}});
   const near=()=>({x:32,z:34,visible:()=>true});
   const cmd={direction:"deposit",itemId:"wood_log",qty:5,gearRevision:gear.revision,storageRevision:0};
   expect(await loadDrakStorage("other",chest.id,near)).toBeNull();
   expect(await loadDrakStorage(actor.id,chest.id,()=>({x:0,z:0,visible:()=>true}))).toBeNull();
   expect(await loadDrakStorage(actor.id,chest.id,()=>({x:32,z:34,visible:()=>false}))).toBeNull();
   const results=await Promise.all([1,2].map(()=>commitDrakStorage(actor.id,chest.id,cmd,near)));
   expect(results.filter(r=>r.ok)).toHaveLength(1);
   expect(await loadDrakStorage(actor.id,chest.id,near)).toMatchObject({revision:1,items:{wood_log:5}});
   const saved=await prisma.character.findUniqueOrThrow({where:{id:actor.id}});
   expect(readDrakGearJson(saved.drakGearJson)?.bag.wood_log).toBe(5);
   expect(await commitDrakStorage(actor.id,chest.id,{...cmd,direction:"withdraw",gearRevision:gear.revision+1,storageRevision:1},near)).toMatchObject({ok:true,gear:{bag:{wood_log:10}},storage:{items:{}}});
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
