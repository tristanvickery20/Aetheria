import test from "node:test";
import assert from "node:assert/strict";
import {tameInteraction,tameFailure,canOpenTamingPanel,nearbyTameTarget} from "./src/ui/drakMobileTaming.ts";
const actor={job:"fighter",drakRulesLevel:1,dead:false,hp:12,drakRestKind:"",drakInCombat:false,mounted:false,flying:false,pos:{x:0,z:0}};
const wolf={id:"wolf-1",kind:"wolf",dead:false,hp:11,pos:{x:1,z:0},drakSubdued:false,drakTorpor:45,drakTameProgress:0};
const gear={version:1,revision:3,bag:{berry:2,wolf_meat:3},slots:{main_hand:"longsword"},grip:"one"};
const view=(a=actor,t=wolf,g=gear,blocked=false,waiting=false,digesting=false,recovering=false)=>tameInteraction(a,t,g,"field",blocked,waiting,digesting,recovering);
test("only an eligible awake wolf exposes fighter Subdue",()=>{
 assert.equal(view().action,"subdue");assert.equal(view().available,true);
 assert.equal(view({...actor,job:"wizard"}).available,false);
 assert.equal(view(actor,{...wolf,kind:"orc"}).available,false);
 assert.equal(view(actor,{...wolf,pos:{x:3,z:0}}).available,false);
 assert.equal(view(actor,wolf,gear,false,false,false,true).available,false);
});
test("only subdued wolf or passive chicken exposes appropriate food",()=>{
 const asleep={...wolf,drakSubdued:true,drakTameProgress:37};
 assert.equal(view(actor,asleep).food,"wolf_meat");assert.equal(view(actor,asleep).quantity,3);
 assert.equal(view(actor,asleep).progress,37);assert.equal(view(actor,asleep).unconscious,true);
 assert.equal(view({...actor,job:"wizard"},asleep).available,true);
 assert.equal(view({...actor,drakInCombat:true},asleep).available,false);
 assert.equal(view(actor,asleep,{...gear,bag:{berry:5}}).available,false);
 assert.equal(view(actor,asleep,gear,false,false,true).available,false);
 const chicken={...wolf,kind:"chicken",drakTameProgress:33};
 assert.equal(view(actor,chicken).food,"berry");assert.equal(view(actor,chicken).progress,33);assert.equal(view(actor,chicken).torpor,null);
});
test("blocked, dead, mounted, waiting and missing target suppress commands",()=>{
 assert.equal(view(actor,wolf,gear,true).available,false);
 assert.equal(view(actor,wolf,gear,false,true).available,false);
 assert.equal(view({...actor,dead:true}).available,false);
 assert.equal(view({...actor,mounted:true}).available,false);
 assert.equal(view(actor,{...wolf,dead:true}).targetId,null);
 assert.equal(tameFailure("stale"),"Inventory changed; try again");
});

test("explicit inspection supports both species even outside feed range",()=>{
 const asleep={...wolf,drakSubdued:true};
 const open=(a=actor,t=asleep,g=gear,map="field",blocked=false)=>canOpenTamingPanel(a,t,g,map,blocked);
 assert.equal(open(),true);assert.equal(open({...actor,job:"wizard"}),true);assert.equal(open(actor,asleep,{...gear,bag:{}}),true);
 assert.equal(open(actor,wolf),true);assert.equal(open(actor,{...asleep,kind:"chicken"}),true);
 assert.equal(open(actor,{...asleep,pos:{x:3,z:0}}),true);assert.equal(open(actor,{...asleep,pos:{x:9,z:0}}),false);assert.equal(open(actor,{...asleep,dead:true}),false);
 assert.equal(open({...actor,drakInCombat:true}),true);assert.equal(open(actor,asleep,gear,"dungeon"),false);assert.equal(open(actor,asleep,gear,"field",true),false);
});

test("exact distance and explicit closest living creature",()=>{const near={...wolf,id:"chicken",kind:"chicken",pos:{x:2.5,z:0}};assert.equal(view(actor,near).distance,2.5);assert.equal(view(actor,near).inRange,true);assert.equal(view(actor,{...near,pos:{x:2.51,z:0}}).available,false);assert.equal(nearbyTameTarget(actor,[near,wolf]),wolf.id);assert.equal(nearbyTameTarget(actor,[{...wolf,dead:true},near]),near.id);assert.equal(nearbyTameTarget(actor,[{...wolf,pos:{x:9,z:0}}]),null);});
