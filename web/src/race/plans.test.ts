/* The page plans a race with the same sums as the server. The numbers are answers of the server for two real races, from
   api/insight.py on 30 December 2026. tests/test_page_plans.py holds the server against the same file, and fails when the model in
   Python changes: then new answers go in there, and the page has to follow (D-046). */
import { expect, test } from "vitest";
import { MIX, plans, stints, tryOut, type Basis, type Plan } from "./plans";
import real from "./plans.real.json";

type Real = Pick<Basis, "laps" | "pit" | "wear" | "slow" | "cars" | "when"> & {
  green: [string, number][];
  /** expected seconds, and the share of races in which a stop fell under a safety car */
  risky: [string, number, number][];
};
const REAL = real as unknown as Record<string, Real>;
const basis = (q: Real, more: Partial<Basis> = {}): Basis => ({ ...q, least: 0, most: Infinity, past: null, here: true, ...more });
/** The server's name of a plan, as the page has it. */
const plan = (name: string): [Plan, number[]] => {
  const run = name.split(" > ").map(s => s.split(" ")),
    tyres = run.map(s => s[0][0].toUpperCase()).join("");
  let lap = 0;
  return [{ tyres, mix: MIX.findIndex(m => [...m].sort().join() == [...tyres].sort().join()) } as Plan, run.slice(0, -1).map(s => (lap += +s[1]))];
};

test.each(Object.entries(REAL))("the sums are the server's for %s", (_, q) => {
  const b = basis(q),
    off = (name: string, real: number, risky = false) => Math.abs(tryOut(b, ...plan(name), undefined, risky).cost - real);
  for (const [name, seconds] of q.green) expect(off(name, seconds), name).toBeLessThan(0.15);
  for (const [name, seconds, cheap] of q.risky) {
    expect(off(name, seconds, true), name).toBeLessThan(1);
    expect(Math.abs(tryOut(b, ...plan(name), undefined, true).cheap - cheap), name).toBeLessThan(0.05);
  }
  // and the best of all is the server's best
  const [best] = plans(b);
  expect([best.mix, Math.round(best.cost * 10) / 10]).toEqual([plan(q.green[0][0])[0].mix, q.green[0][1]]);
  expect(Math.abs(plans(b, undefined, true)[0].cost - q.risky[0][1])).toBeLessThan(1);
});

test("a plan is as dear as the sets of the driver make it", () => {
  // Norris at São Paulo: the medium had 13 laps on it, the hard 7
  const have = { S: [0, 0, 0, 0], M: [13], H: [7] },
    b = basis(REAL["São Paulo 2026"]),
    cost = (name: string) => tryOut(b, ...plan(name), have).cost;
  expect(cost("soft 31 > medium 16 > soft 24")).toBeCloseTo(108.8, 0);
  expect(cost("soft 28 > soft 22 > medium 21")).toBeCloseTo(110.3, 0);
  const all = plans(b, have);
  expect(all).toHaveLength(MIX.length);
  expect(all.filter(p => p.lack).map(p => MIX[p.mix] + p.lack)).toEqual(expect.arrayContaining(["SMMM", "SHHH", "MMHM", "MHHH"]));
  expect(all.findIndex(p => p.lack)).toBe(MIX.length - 4); // those that cannot be run come last
  // the freshest set goes on for the longest stint: 30 laps on the new one, 11 on the one with ten laps
  const two = { S: [0, 10], M: [0], H: [0] };
  expect(tryOut(b, ...plan("soft 11 > soft 30 > medium 30"), two).cost - tryOut(b, ...plan("soft 11 > soft 30 > medium 30")).cost).toBeCloseTo(0.0569 * 10 * 11, 5);
});

test("the laps that are on a set before count over all the laps it runs, also when a safety car brings the stop forward", () => {
  const b = basis(REAL["São Paulo 2026"]),
    late = (old: number) => tryOut(b, ...plan("medium 61 > hard 10"), { S: [], M: [0], H: [old] }, true).cost;
  // the hard is planned for ten laps; in 20,000 races of model/simulate.py it runs 40.6 on average
  expect(Math.abs((late(18) - late(0)) / (0.0686 * 18) - 40.6)).toBeLessThan(1);
});

test("where the rules limit the laps on a set, no plan and no choice goes beyond", () => {
  const b = basis(REAL["Melbourne 2026"], { laps: 57, most: 25 }), // Qatar 2025
    longest = (p: Plan, on = 0) => Math.max(...stints(b, p.stops).map(l => l + on));
  for (const risky of [false, true]) {
    const all = plans(b, undefined, risky);
    expect(all.length).toBeGreaterThan(5);
    expect(all.every(p => p.stops.length == 2 && longest(p) <= 25)).toBe(true);
    for (const given of [[1, 0], [50, 0], [0, 10], [0, 56], [25, 30], [5, 50]]) expect(longest(tryOut(b, all[0], given, undefined, risky))).toBeLessThanOrEqual(25);
  }
  // what was driven on a set before the race counts too: these softs may do 22 laps, and a stop that is wanted later comes on lap 22
  const mms = plans(b, { S: [3], M: [0, 0], H: [] }).find(p => MIX[p.mix] == "SMM")!;
  expect(tryOut(b, { ...mms, tyres: "SMM" }, [45, 0], { S: [3], M: [0, 0], H: [] }).stops[0]).toBe(22);
  // with eight laps on all of them three sets do not reach the flag
  expect(plans(b, { S: [8, 8, 8], M: [8, 8], H: [8, 8] }).filter(p => !p.lack)).toEqual([]);
  expect(plans({ ...b, most: 18 })).toEqual([]);
});

test("a stop that is given stays, and the other one goes where it is best with it", () => {
  const b = basis(REAL["São Paulo 2026"]),
    ssm = plans(b).find(p => MIX[p.mix] == "SSM")!,
    first = tryOut(b, ssm, [12, 0]);
  expect(first.stops[0]).toBe(12);
  expect(first.stops[1]).toBeGreaterThan(35);
  for (const l of [30, 40, 50]) expect(tryOut(b, ssm, [12, l]).cost).toBeGreaterThanOrEqual(first.cost);
  // laps that leave no room are taken as near as can be, and nothing falls over
  for (const given of [[70, 0], [0, 1], [70, 70], [40, 20], [1, 2]]) {
    const { stops, cost } = tryOut(b, ssm, given);
    expect(stops[0]).toBeGreaterThan(0);
    expect(stops[1]).toBeGreaterThan(stops[0]);
    expect(stops[1]).toBeLessThan(71);
    expect(cost).toBeGreaterThan(0);
  }
});

test("the rules and what was measured limit the plans", () => {
  const q = REAL["Melbourne 2026"];
  expect(plans(basis(q, { least: 2 })).every(p => p.stops.length == 2)).toBe(true); // Monaco 2025
  expect(plans(basis(q, { wear: { M: 0.08, H: 0.06 } })).map(p => MIX[p.mix]).sort()).toEqual(["MH", "MHH", "MMH"]);
  expect(plans(basis(q, { laps: 12 })).length).toBe(MIX.length); // too short for stints of ten laps
  expect(plans(basis(q, { when: [] }), undefined, true)[0].cost).toBeGreaterThan(0);
});
