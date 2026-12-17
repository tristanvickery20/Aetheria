import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildReceiptReady,buildPlacementReason} from "./src/ui/drakMobileConstruction.ts";
test("continuous placement waits for both authoritative gear revision and structure",()=>{
 const r={revision:5,structureId:"new"};
 assert.equal(buildReceiptReady(null,3,[]),true);
 assert.equal(buildReceiptReady(r,4,["new"]),false);
 assert.equal(buildReceiptReady(r,5,[]),false);
 assert.equal(buildReceiptReady(r,5,["new"]),true);
 assert.equal(buildReceiptReady(r,6,["new"]),true);
});
test("validity feedback is compact and specific",()=>{
 assert.equal(buildPlacementReason("occupied"),"Space occupied");
 assert.equal(buildPlacementReason("kit_required"),"No kits left");
 assert.equal(buildPlacementReason("support"),"Needs an owned foundation, doorway or opposite walls");
});
test("mobile only confirmed Construction mounts compact placement; desktop retains old panel",()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
 const c=read("./src/ui/DrakContextBar.tsx"),b=read("./src/ui/DrakBuildControls.tsx"),css=read("./src/ui/MobileHud.css");
 assert.ok(c.includes('mobileMode.confirmed==="construction"'));
 assert.ok(c.includes("mount&&constructing&&createPortal(placing?<DrakBuildControls"));
 assert.ok(c.includes('label="Place" icon="place" disabled reason="Select a building kit"'));
 assert.ok(c.includes("!mobile&&placing"));
 assert.ok(c.includes("(!mobile||constructing)"));
 assert.equal(b.split('room.send("drakPlace"').length,2);
 assert.ok(b.includes("buildReceiptReady(receipt"));
 assert.ok(b.includes("<GothicActionButton"));
 assert.ok(read("./src/ui/GothicActionButton.tsx").includes("useCombatPress(true,disabled,onAction)"));
 assert.ok(css.includes("width:44px;height:44px;min-width:44px;min-height:44px"));
 assert.ok(css.includes(":has(.drak-build-arc) .drak-attack"));
});
