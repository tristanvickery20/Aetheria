import { describe, expect, test } from "vitest";
import { createKnockoutTaming } from "../vendor/jgengine/knockoutTaming.js";
import { food, tamingTable, bonusLevels } from "../vendor/jgengine/taming.js";
import type { DoseSupply } from "../vendor/jgengine/doseTable.js";

const wolf = tamingTable({ base: 100, perLevel: 5 }, [3, 6], { prime_meat: food(2, 2, 0.01), meat: food(1, 2) });
const deer = { ...tamingTable({ base: 60, perLevel: 3 }, [2, 4], { berries: food(1, 2) }), awake: true };
const create = () => createKnockoutTaming({ wolf, deer });
function pantry(stock: Record<string, number>): DoseSupply {
  return { count: id => stock[id] ?? 0, take(id) { if ((stock[id] ?? 0) <= 0) return false; stock[id]--; return true; } };
}
describe("Wildwire taming kernel with Drak-style test fixtures", () => {
  test("torpor knocks out; hold alone does not; better food is preferred; completion occurs once", () => {
    const run = create(); run.track("w", "wolf", 1);
    expect(run.hit("w", [{ vital: "held", amount: 15 }])).toBe(false);
    expect(run.hit("w", [{ vital: "torpor", amount: 100 }])).toBe(true);
    expect(run.state("w")?.subdued).toBe(true);
    const stock = { meat: 3, prime_meat: 2 }; const supply = pantry(stock);
    const events = [];
    for (let i=0; i<10; i++) events.push(...run.tick(1, () => supply));
    expect(stock).toEqual({meat:3, prime_meat:0});
    expect(events.filter(e => e.event.type === "won")).toHaveLength(1);
    expect(run.state("w")).toBeNull();
  });
  test("damage reduces effectiveness and waking resets unfinished progress", () => {
    const run = create(); run.track("w", "wolf", 1); run.hit("w", [{ vital:"torpor", amount:100 }]);
    run.hurt("w", 0.25); expect(run.state("w")?.effectiveness).toBeCloseTo(1/1.5);
    run.tick(1, () => pantry({meat:1})); expect(run.state("w")?.progress).toBeGreaterThan(0);
    run.tick(400, () => null);
    expect(run.state("w")).toMatchObject({subdued:false, progress:0, effectiveness:1});
  });
  test("passive feeding respects digestion and hostile hits reset progress", () => {
    const run = create(); run.track("d", "deer", 1); const supply = pantry({berries:4});
    expect(run.offer("d", supply)).toMatchObject({type:"ate"});
    expect(run.offer("d", supply)).toMatchObject({type:"full"});
    run.hit("d", []); expect(run.state("d")?.progress).toBe(0);
    run.offer("d", supply); run.tick(2, () => null); run.offer("d", supply);
    expect(run.tick(1, () => null).some(e=>e.event.type==="won")).toBe(true);
  });
  test("save roundtrip preserves torpor, progress and doses", () => {
    const run=create(); run.track("w","wolf",1); run.hit("w", [{vital:"torpor",amount:100}]);
    run.tick(1, () => pantry({meat:1})); run.dose("w",{vital:"torpor",amount:20,seconds:10});
    const copy=create(); copy.restore(JSON.parse(JSON.stringify(run.snapshot())));
    expect(copy.state("w")).toEqual(run.state("w"));
    copy.tick(1,()=>null); run.tick(1,()=>null); expect(copy.state("w")).toEqual(run.state("w"));
  });
  test("bonus levels scale with effectiveness", () => expect(bonusLevels(20,0.8)).toBe(8));
});
