// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Levy Street
// Adapted for Tales of Drak from https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/quests/quest_credit.ts
// See docs/third-party/claudecraft/LICENSE.
import { ownedItemCount, type QuestOwnershipView } from "./questOwnership.js";

// Host-independent adaptation: the server supplies only committed gameplay events.
// No world data, NPCs, persistence, or reward grants are owned by this kernel.
export type QuestObjective =
  | { kind: "kill" | "craft" | "event" | "interact"; target: string; count: number }
  | { kind: "gather"; nodeType?: string; itemId?: string; count: number }
  | { kind: "farm"; action: "plant" | "harvest"; cropId?: string; count: number }
  | { kind: "collect"; itemId: string; count: number; keepsItems?: boolean };
export type QuestEvent =
  | { kind: "kill" | "craft" | "event" | "interact"; target: string }
  | { kind: "gather"; nodeType: string; itemId: string }
  | { kind: "farm"; action: "plant" | "harvest"; cropId: string };
export interface QuestProgress { counts: readonly number[]; state: "active" | "ready" | "completed"; }
export interface QuestInventoryView {
  countCarried(itemId: string): number;
  ownership?: QuestOwnershipView;
}
type SameMaterial = (expected: string, actual: string) => boolean;

function matches(o: QuestObjective, event: QuestEvent, same: SameMaterial): boolean {
  switch(o.kind) {
    case "kill": case "craft": case "event": case "interact":
      return event.kind === o.kind && "target" in event && event.target === o.target;
    case "gather": return event.kind === "gather" &&
      (o.nodeType === undefined || event.nodeType === o.nodeType) &&
      (o.itemId === undefined || same(o.itemId, event.itemId));
    case "farm": return event.kind === "farm" && o.action === event.action &&
      (o.cropId === undefined || o.cropId === event.cropId);
    case "collect": return false;
  }
}
function validObjectives(objectives: readonly QuestObjective[]): void {
  if (!objectives.length || objectives.some(o => !Number.isSafeInteger(o.count) || o.count <= 0))
    throw new Error("Invalid quest objective counts");
}
function nextProgress(objectives: readonly QuestObjective[], counts: readonly number[]): QuestProgress {
  return { counts, state: objectives.every((o,i) => counts[i]! >= o.count) ? "ready" : "active" };
}
function checkedCounts(objectives: readonly QuestObjective[], progress: QuestProgress): number[] {
  validObjectives(objectives);
  if (progress.counts.length !== objectives.length || progress.counts.some((n,i) => !Number.isSafeInteger(n) || n < 0 || n > objectives[i]!.count))
    throw new Error("Invalid quest progress");
  return [...progress.counts];
}
export function freshQuestProgress(objectives: readonly QuestObjective[]): QuestProgress {
  validObjectives(objectives);
  return { counts: objectives.map(() => 0), state: "active" };
}
/** One successful event, at most one credit per matching objective; never grants items. */
export function creditQuestEvent(objectives: readonly QuestObjective[], progress: QuestProgress, event: QuestEvent, same: SameMaterial = (a,b) => a === b): QuestProgress {
  if (progress.state !== "active") return progress;
  const counts = checkedCounts(objectives, progress);
  for (let i=0;i<objectives.length;i++) {
    const o=objectives[i]!;
    if (matches(o,event,same)) counts[i]=Math.min(o.count,counts[i]!+1);
  }
  return nextProgress(objectives,counts);
}
/** Collect objectives are a live inventory projection, not a lifetime pickup counter. */
export function refreshQuestInventory(objectives: readonly QuestObjective[], progress: QuestProgress, view: QuestInventoryView): QuestProgress {
  if (progress.state === "completed") return progress;
  const counts=checkedCounts(objectives,progress);
  for(let i=0;i<objectives.length;i++){
    const o=objectives[i]!;
    if(o.kind!=="collect")continue;
    const carried=view.countCarried(o.itemId);
    if(!Number.isSafeInteger(carried)||carried<0)throw new Error("Invalid inventory count");
    const owned=o.keepsItems&&view.ownership?ownedItemCount(carried,view.ownership,o.itemId):carried;
    counts[i]=Math.min(o.count,owned);
  }
  return nextProgress(objectives,counts);
}
