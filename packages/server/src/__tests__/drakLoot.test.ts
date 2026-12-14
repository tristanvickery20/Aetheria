import {describe,it,expect,vi} from "vitest";
import {randomUUID} from "node:crypto";
import {createWizardProfile,Player,ItemStack,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,addDrakReward,rollDrakWolfLoot,readDrakGearJson,changeDrakGear,ITEMS} from "@game/shared";
import {Inventory} from "../services/Inventory.js";
import {prisma} from "../db.js";
import {createWolfLoot,listDrakLoot,claimDrakLoot} from "../services/DrakLoot.js";
describe("loot and stacking",()=>{
 it("uses animal-specific rewards and stacks only validated server rewards",()=>{
  expect(rollDrakWolfLoot(()=>.9).map(x=>x.itemId)).toEqual(["wolf_pelt","wolf_meat"]);
  expect(rollDrakWolfLoot(()=>.1)).toHaveLength(3);
  const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
  const one=addDrakReward(gear,"wolf_pelt",1)!;
  const two=addDrakReward(one,"wolf_pelt",2)!;
  expect(two.bag.wolf_pelt).toBe(3);expect(two.revision).toBe(gear.revision+2);
  expect(gear.bag.wolf_pelt).toBeUndefined();
  expect(addDrakReward(gear,"fake",1)).toBeNull();
  expect(addDrakReward(gear,"wolf_pelt",-1)).toBeNull();
  expect(changeDrakGear(gear,gear.revision,{kind:"grant",itemId:"wolf_pelt",qty:1}).ok).toBe(false);
 });
 it("rejects overflowing legacy additions without partially changing inventory",()=>{
  const p=new Player();const stack=new ItemStack();stack.itemId="hp_potion";stack.qty=(ITEMS.hp_potion.stack??1)-1;p.inventory.push(stack);
  for(let i=1;i<200;i++){const s=new ItemStack();s.itemId="wood_sword";s.qty=1;p.inventory.push(s);}
  const inventory=new Inventory({players:new Map(),drops:new Map()},new Map(),new Set(),{},{broadcast:vi.fn(),recalcStats:vi.fn(),spawnGroundItem:vi.fn(),sendToClient:vi.fn()});
  expect(inventory.addToInventory(p,"hp_potion",2)).toBe(false);
  expect(stack.qty).toBe((ITEMS.hp_potion.stack??1)-1);
  expect(inventory.addToInventory(p,"hp_potion",1)).toBe(true);
 });
});
// Never run fixture writes against a production or personal database.
const ciDb=process.env.NODE_ENV==="test"&&process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?");
describe.skipIf(!ciDb)("PostgreSQL persistent loot transaction",()=>{
 it.each(["fighter","wizard"] as const)("persists %s loot, rejects theft/range, claims concurrent pickups once",async(job)=>{
  const tag="loot_"+randomUUID(),gear=job==="fighter"?makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!:makeDrakStarterGear("wizard","wizard_staff")!;
  const user=await prisma.user.create({data:{username:tag,passwordHash:"fixture"}});
  try{
   const [a,b]=await Promise.all(["a","b"].map(s=>prisma.character.create({data:{userId:user.id,name:tag+s,job,drakProfileJson:job==="wizard"?JSON.stringify(createWizardProfile("elf")):null,drakHealthVersion:1,drakGearJson:JSON.stringify(gear)}})));
   const drops=await createWolfLoot(a.id,"field",0,0,()=>.1);
   expect(await listDrakLoot(a.id,"field")).toHaveLength(3);
   expect(await listDrakLoot(b.id,"field")).toHaveLength(0);
   const d=drops[0];
   expect(await claimDrakLoot(b.id,"field",d.id,0,0)).toEqual({ok:false,reason:"missing"});
   expect(await claimDrakLoot(a.id,"dungeon",d.id,0,0)).toEqual({ok:false,reason:"missing"});
   expect(await claimDrakLoot(a.id,"field",d.id,100,100)).toEqual({ok:false,reason:"range"});
   const results=await Promise.all([claimDrakLoot(a.id,"field",d.id,0,0),claimDrakLoot(a.id,"field",d.id,0,0),claimDrakLoot(a.id,"field",drops[1].id,0,0)]);
   expect(results.filter(r=>r.ok)).toHaveLength(2);
   expect(await listDrakLoot(a.id,"field")).toHaveLength(1);
   const c=await prisma.character.findUniqueOrThrow({where:{id:a.id}});
   const saved=readDrakGearJson(c.drakGearJson)!;
   expect(saved.bag.wolf_pelt).toBe(1);expect(saved.bag.wolf_meat).toBe(1);
   expect(saved.revision).toBe(gear.revision+2);
   expect(await claimDrakLoot(a.id,"field",d.id,0,0)).toEqual({ok:false,reason:"missing"});
  }finally{await prisma.user.delete({where:{id:user.id}});}
 },15000);
});
