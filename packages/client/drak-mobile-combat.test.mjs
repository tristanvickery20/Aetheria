import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mobileAbilityIndices} from "./src/ui/drakMobileCombat.ts";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("mobile projection preserves class-specific original slot mapping",()=>{
 assert.deepEqual(mobileAbilityIndices("fighter",1,[]),[0,4]);
 assert.deepEqual(mobileAbilityIndices("fighter",2,[]),[0,3,4]);
 assert.deepEqual(mobileAbilityIndices("wizard",1,[]),[0,1,2,5,6]);
 assert.deepEqual(mobileAbilityIndices("legacy",0,[]),[]);
 assert.deepEqual(mobileAbilityIndices("legacy",0,[0,1,2,3]),[0,1,2,3]);
 assert.deepEqual(mobileAbilityIndices("legacy",0,[-1,0,0,12,2]),[0,2]);
});
test("arc reuses actual slot handlers and never sends a gameplay message itself",()=>{
 const hot=read("./src/ui/Hotbar.tsx");
 const arc=hot.slice(hot.indexOf("const mount=mobileCombat?"));
 assert.ok(arc.includes("cloneElement(button"));
 assert.ok(arc.includes("createPortal"));
 assert.ok(!arc.includes("room.send("));
 assert.ok(arc.includes('aria-label="Ability slots"'));
});
test("mobile primary and arc reserve separate hit boxes and Tools remains accessible",()=>{
 const css=read("./src/ui/MobileHud.css");
 for(const token of ["width:68px!important;height:68px!important","width:44px;height:44px","inset:5px;border-radius:50%","bottom:calc(var(--mh-bottom) + 72px)","right:96px;bottom:48px","#game-canvas:has(.drak-utility) .drak-combat-arc{display:none}"])assert.ok(css.includes(token),token);
});
