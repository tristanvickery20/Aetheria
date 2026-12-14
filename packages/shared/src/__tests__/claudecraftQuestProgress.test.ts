import {describe,it,expect} from "vitest";
import {freshQuestProgress,creditQuestEvent,refreshQuestInventory,type QuestObjective} from "../vendor/claudecraft/questProgress.js";
import {npcQuestMarkerKind,strongerQuestMarker} from "../vendor/claudecraft/questMarkers.js";
import {ownedItemCount} from "../vendor/claudecraft/questOwnership.js";

describe("ClaudeCraft quest credit adaptation",()=>{
  it("tracks several objectives separately and caps credit",()=>{
    const def:QuestObjective[]=[{kind:"kill",target:"wolf",count:2},{kind:"craft",target:"axe",count:1}];
    let p=freshQuestProgress(def);
    p=creditQuestEvent(def,p,{kind:"kill",target:"boar"});expect(p.counts).toEqual([0,0]);
    for(let i=0;i<3;i++)p=creditQuestEvent(def,p,{kind:"kill",target:"wolf"});
    expect(p).toEqual({counts:[2,0],state:"active"});
    p=creditQuestEvent(def,p,{kind:"craft",target:"axe"});expect(p.state).toBe("ready");
    expect(creditQuestEvent(def,p,{kind:"kill",target:"wolf"})).toBe(p);
  });
  it("counts gathering, farming, interaction and scripted events only on matching actions",()=>{
    const def:QuestObjective[]=[{kind:"gather",nodeType:"ore",itemId:"iron",count:1},{kind:"farm",action:"harvest",cropId:"wheat",count:1},{kind:"interact",target:"shrine",count:1},{kind:"event",target:"bridge_open",count:1}];
    let p=freshQuestProgress(def);
    p=creditQuestEvent(def,p,{kind:"gather",nodeType:"tree",itemId:"iron"});expect(p.counts[0]).toBe(0);
    p=creditQuestEvent(def,p,{kind:"gather",nodeType:"ore",itemId:"fine_iron"},(a,b)=>b==="fine_"+a);
    p=creditQuestEvent(def,p,{kind:"farm",action:"plant",cropId:"wheat"});expect(p.counts[1]).toBe(0);
    p=creditQuestEvent(def,p,{kind:"farm",action:"harvest",cropId:"wheat"});
    p=creditQuestEvent(def,p,{kind:"interact",target:"shrine"});
    p=creditQuestEvent(def,p,{kind:"event",target:"bridge_open"});expect(p.state).toBe("ready");
  });
  it("rechecks live items and reopens a ready delivery if items are lost",()=>{
    const def:QuestObjective[]=[{kind:"collect",itemId:"ore",count:3}];
    let p=refreshQuestInventory(def,freshQuestProgress(def),{countCarried:()=>8});expect(p).toEqual({counts:[3],state:"ready"});
    p=refreshQuestInventory(def,p,{countCarried:()=>1});expect(p).toEqual({counts:[1],state:"active"});
    const complete={...p,state:"completed" as const};expect(refreshQuestInventory(def,complete,{countCarried:()=>0})).toBe(complete);
  });
  it("ownership objectives count equipment, delivery objectives do not",()=>{
    const equipment={bags:["pouch"],equipment:{hand:"axe"}};
    expect(ownedItemCount(0,equipment,"axe")).toBe(1);
    const def:QuestObjective[]=[{kind:"collect",itemId:"axe",count:1,keepsItems:true},{kind:"collect",itemId:"axe",count:1}];
    expect(refreshQuestInventory(def,freshQuestProgress(def),{countCarried:()=>0,ownership:equipment}).counts).toEqual([1,0]);
  });
  it("rejects malformed counts",()=>{
    expect(()=>freshQuestProgress([{kind:"kill",target:"wolf",count:0}])).toThrow();
    expect(()=>refreshQuestInventory([{kind:"collect",itemId:"ore",count:1}],{counts:[-1],state:"active"},{countCarried:()=>1})).toThrow();
  });
  it("uses one marker priority across NPC surfaces",()=>{
    const q={id:"q",giverNpcId:"npc",turnInNpcId:"npc",repeatable:true};
    expect(npcQuestMarkerKind(q,"npc","ready",new Set())).toBe("ready");
    expect(npcQuestMarkerKind(q,"npc","available",new Set(["q"]))).toBe("repeat");
    expect(npcQuestMarkerKind(q,"npc","unavailable",new Set(),new Set(["q"]))).toBe("cooldown");
    expect(npcQuestMarkerKind(q,"elsewhere","ready",new Set())).toBe("none");
    expect(strongerQuestMarker("available","ready")).toBe("ready");
  });
});
