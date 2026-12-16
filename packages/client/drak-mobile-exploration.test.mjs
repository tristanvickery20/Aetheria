import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {explorationSlotState,nearestOwnedDrop,potionQuantity,gatherAvailability} from "./src/ui/drakMobileExploration.ts";
const gear={version:1,revision:3,bag:{wood_axe:1,berry:2},slots:{main_hand:"longsword"},grip:"one"};
const ctx={blocked:false,busy:false,combat:false,hunger:50};
test("inventory and equipped quantities stay distinct; unavailable slots do not dispatch",()=>{
 assert.deepEqual(explorationSlotState("longsword",gear,ctx).status,"equipped");
 assert.equal(explorationSlotState("longsword",gear,ctx).total,1);
 assert.equal(explorationSlotState("wood_axe",gear,ctx).available,true);
 assert.equal(explorationSlotState("wood_axe",gear,{...ctx,combat:true}).available,false);
 assert.equal(explorationSlotState("berry",gear,ctx).total,2);
 assert.equal(explorationSlotState("berry",gear,{...ctx,hunger:100}).available,false);
 assert.equal(explorationSlotState("berry",{...gear,bag:{}},ctx).status,"missing");
 assert.equal(explorationSlotState(null,gear,ctx).status,"empty");
 assert.equal(explorationSlotState("berry",gear,{...ctx,busy:true}).available,false);
});
test("pickup selects nearest eligible owned drop; potion count uses actual inventory",()=>{
 const drops=[{id:"foreign",drakOwnerSid:"other",pos:{x:0,z:0}},{id:"far",drakOwnerSid:"",pos:{x:3,z:0}},{id:"mine",drakOwnerSid:"me",pos:{x:1,z:0}},{id:"public",drakOwnerSid:"",pos:{x:2,z:0}}];
 assert.equal(nearestOwnedDrop(drops,{x:0,z:0},"me").id,"mine");
 assert.equal(nearestOwnedDrop(drops,{x:9,z:0},"me"),undefined);
 assert.equal(potionQuantity([{itemId:"hp_potion",qty:2},{itemId:"berry",qty:7},{itemId:"hp_potion",qty:3}]),5);
});
test("gathering checks actual selected resource and tool without altering server rules",()=>{
 const node={id:"ore",mapId:"field",kind:"ore_node",x:0,z:0};
 const me={pos:{x:1,z:0},dead:false,hp:10,drakRestKind:"",mounted:false,flying:false};
 const target={dead:false,hp:2,resourceRevision:1};
 assert.equal(gatherAvailability(node,target,me,gear,false).short,"Pickaxe");
 const equipped={...gear,slots:{main_hand:"iron_pickaxe"}};
 assert.equal(gatherAvailability(node,target,me,equipped,false).available,true);
 assert.equal(gatherAvailability(node,{...target,dead:true},me,equipped,false).short,"Depleted");
 assert.equal(gatherAvailability(node,target,{...me,pos:{x:4,z:0}},equipped,false).short,"Closer");
 assert.equal(gatherAvailability(node,target,me,equipped,true).available,false);
});
test("mobile controls occupy existing lane and use original command routes",()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
 const context=read("./src/ui/DrakContextBar.tsx"),touch=read("./src/ui/TouchControls.tsx"),css=read("./src/ui/MobileHud.css");
 assert.ok(context.includes('mobileMode.confirmed==="exploration"'));
 assert.ok(context.includes("createPortal(<MobileExplorationActions"));
 assert.ok(touch.includes('sendWorldUtility(room,action)'));
 assert.ok(touch.includes('room.send("attack",{targetId:tid})'));
 assert.ok(css.includes("width:44px;height:44px;pointer-events:auto"));
 assert.ok(css.includes("touch-action:pan-x"));
});
