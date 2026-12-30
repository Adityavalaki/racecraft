/* The page plans a race with the same sums as the server. The numbers are answers of the server for two real races, from
   api/insight.py on 30 December 2026: when a test here fails after a change to the model in Python, the page has to follow (D-046). */
import { expect, test } from "vitest";
import { MIX, plans, tryOut, type Basis, type Plan } from "./plans";

type Real = Pick<Basis, "laps" | "pit" | "wear" | "slow" | "cars" | "when"> & {
  green: [string, number][];
  /** expected seconds, and the share of races in which a stop fell under a safety car */
  risky: [string, number, number][];
};
const REAL: Record<string, Real> = {
  "São Paulo 2026": {
    laps: 71,
    pit: 21.6,
    wear: { S: 0.0569, M: 0.0563, H: 0.0686 },
    slow: { S: 0, M: 0.058, H: 0.18 },
    cars: 2,
    when: [2.627, 0.932, 0.593, 1.102, 0.932, 0.932, 0.593, 0.763, 0.847, 0.678],
    green: [
      ["soft 24 > soft 24 > medium 23", 94.2],
      ["soft 23 > soft 24 > medium 24", 94.3],
      ["soft 24 > soft 25 > medium 22", 94.3],
    ],
    risky: [
      ["soft 28 > soft 22 > medium 21", 94.7, 0.698],
      ["soft 25 > medium 22 > soft 24", 94.8, 0.673],
      ["soft 31 > medium 16 > soft 24", 95.1, 0.691],
    ],
  },
  "Melbourne 2026": {
    laps: 58,
    pit: 20.27,
    wear: { S: 0.1011, M: 0.0768, H: 0.0561 },
    slow: { S: 0, M: 0.081, H: 0.301 },
    cars: 3,
    when: [3.291, 0.886, 0.633, 1.139, 1.013, 0.886, 0.506, 0.253, 0.633, 0.759],
    green: [
      ["medium 26 > hard 32", 88.6],
      ["medium 27 > hard 31", 88.6],
      ["medium 25 > hard 33", 88.7],
    ],
    risky: [
      ["medium 25 > hard 16 > hard 17", 85.6, 0.832],
      ["medium 22 > medium 16 > hard 20", 85.6, 0.801],
      ["medium 28 > hard 16 > hard 14", 85.9, 0.833],
    ],
  },
};
const basis = (q: Real, more: Partial<Basis> = {}): Basis => ({ ...q, least: 0, risk: null, here: true, ...more });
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
