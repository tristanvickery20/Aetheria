import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {freshDrakStorage,readDrakStorageJson,planDrakStorage} from "../drakStorage.js";
describe("private storage transfer",()=>{
 it("moves only unequipped bag items, atomically and reversibly",()=>{
  const gear={...emptyDrakGear(),bag:{wood_log:7}},storage=freshDrakStorage();
  const cmd={direction:"deposit",itemId:"wood_log",qty:5,gearRevision:0,storageRevision:0};
  const r=planDrakStorage(gear,storage,cmd);
  if(!r.ok)throw Error(r.reason);
  expect(r).toMatchObject({gear:{revision:1,bag:{wood_log:2}},storage:{revision:1,items:{wood_log:5}}});
  expect(gear.bag.wood_log).toBe(7);expect(storage.items).toEqual({});
  expect(planDrakStorage(r.gear,r.storage,cmd)).toMatchObject({ok:false,reason:"stale"});
  expect(planDrakStorage(r.gear,r.storage,{...cmd,direction:"withdraw",gearRevision:1,storageRevision:1})).toMatchObject({ok:true,gear:{bag:{wood_log:7},revision:2},storage:{items:{},revision:2}});
 });
 it("rejects bad quantities, missing items, corrupt storage and overflow",()=>{
  const g={...emptyDrakGear(),bag:{wood_log:3}},s=freshDrakStorage(),cmd={direction:"deposit",itemId:"wood_log",qty:4,gearRevision:0,storageRevision:0};
  expect(planDrakStorage(g,s,cmd)).toMatchObject({ok:false,reason:"not_owned"});
  expect(planDrakStorage(g,s,{...cmd,qty:-1})).toMatchObject({ok:false,reason:"invalid"});
  expect(planDrakStorage(g,{...s,items:{wood_log:1000}},{...cmd,qty:1})).toMatchObject({ok:false,reason:"capacity"});
  expect(readDrakStorageJson('{"version":1,"revision":0,"items":{"unknown":1}}')).toBeNull();
 });
});
