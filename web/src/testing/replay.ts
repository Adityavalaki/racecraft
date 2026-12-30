import type { Replay, ReplayDriver } from "../api";
import type { Answers } from "../race/answers";

/** A car that drove `laps` laps of `pace` seconds each, on softs, from lap 1 at 0 s. */
export function car(code: string, grid: number | null, pace: number, laps: number, more: Partial<ReplayDriver> = {}): ReplayDriver {
  const each = Array.from({ length: laps }, (_, i) => i);
  return {
    number: code.charCodeAt(0), code, name: `Test ${code[0]}${code.slice(1).toLowerCase()}`, team: `Team ${code}`, color: "FF8000",
    grid, position: null, classified: null, status: "Finished",
    start: each.map((i) => i * pace), end: each.map((i) => (i + 1) * pace), tyre: "S".repeat(laps), age: each.map((i) => i + 1),
    time: each.map(() => pace), sectors: each.map(() => [pace / 4, pace / 2, pace / 4]), place: each.map(() => null),
    pit: [], deleted: [], runs: null, stopped: null,
    trace: { lap: 1, time: pace, t: [0, pace / 2, pace], speed: [100, 200, 100], throttle: [0, 100, 0], brake: [1, 0, 1], gear: [2, 6, 2] },
    ...more,
  };
}

/** A whole-session answer for those cars on a square road, a kilometre round. */
export function replay(drivers: ReplayDriver[], more: Partial<Replay> = {}): Replay {
  const laps = Math.max(...drivers.map((d) => d.end.length));
  return {
    session_key: "2026_20_R",
    session: { year: 2026, round: 20, event_name: "Test Grand Prix", session_name: "Race", location: "Testville", date_utc: "2026-11-08 17:00:00" },
    sources: ["openf1"], positions: true, t0: 3600, end: Math.max(...drivers.flatMap((d) => d.end.map((v) => v ?? 0))) + 60, laps,
    track: { length_m: 1000, rotation_deg: 0, x: [0, 2500, 2500, 0], y: [0, 0, 2500, 2500], z: [5, 5, 15, 5] },
    corners: [{ name: "1", x: 2500, y: 0, at: 0.25 }],
    drivers, parts: [], messages: [], weather: [], yellow: [], neutral: [], grip: [], overtake: [],
    ...more,
  };
}

/** What the season can say after a single round, with everything that can be unknown left out. */
export const FIRST_ROUND: Partial<Answers> = {
  win: [{ at: 0, cars: { AAA: [[2, 4], 3, "MEDIUM", false, 0, [3, 1, 0, 0, 2]] } }],
  pred: [["AAA", 0.6, 0.9, 1, 1.4, 1, 1, 3, [0.6, 0.4]], ["BBB", 0.4, 0.9, 1, 1.6, 1, 2, 3, [0.4, 0.6]]],
  stand: [["AAA", "Test Aaa", "Team AAA", "#ff8000", 25, 1, 1, [25]], ["XXX", "Somebody Else", "", "#8a8f98", 0, 0, 0, [0]]],
  cons: [["Team AAA", "#ff8000", 25, 1]],
  rounds: ["Test"],
  tpts: { "Team AAA": [25] },
  title: [["AAA", 1, 400]],
  crews: [["Team AAA", "#ff8000", 2.5, 2.5, 2.5, [2.5]]],
  mates: [["Team AAA", "#ff8000", ["AAA", "XXX"], [0, 0], null, [0, 0], null, [0, 0], [25, 0], [null]]],
  starts: [["AAA", "#ff8000", 0, 0, 1, 0]],
  quali: [["AAA", "#ff8000", 1, 88, 87.9, 0.1, [22, 44, 22], [0, 0.1, 0]], ["BBB", "#ff8000", null, null, null, null, null, null]],
  review: [["AAA", "#ff8000", "1", 0, 0, [], 0]],
  deg: { SOFT: [0, 0.1] },
  pitloss: 20,
  basis: {
    laps: 12, pit: 20, wear: { S: 0.1, M: 0.08, H: 0.06 }, slow: { S: 0, M: 0.1, H: 0.3 }, least: 0, most: Infinity,
    cars: 1, when: [], past: null, here: true,
  },
  sets: { AAA: { SOFT: [1, []], MEDIUM: [0, [3, 5]] } },
};

/** Kinds of sessions that every screen and every picture has to stand. */
export const SESSIONS: Record<string, Parameters<typeof replay>> = {
  "an ordinary race": [[
    car("AAA", 1, 90, 12, { pit: [4], tyre: "SSSSMMMMMMMM" }), car("BBB", 2, 91, 12), car("CCC", 3, 92, 5, { status: "Retired" }),
    car("DDD", null, 95, 11, { status: "Lapped", trace: null }),
  ], { weather: [[0, 20, 30, 50, 2, 0]], yellow: [[100, 130, 2, [1]]], neutral: [[300, 400, "sc"]], overtake: [[180, 1]] }],
  "a race with a car that never started, and nothing else known": [[
    car("AAA", 1, 90, 3), car("BBB", 2, 91, 0, { status: "Did not start", trace: null }),
  ], { corners: [] }],
  "a qualifying": [[
    car("AAA", null, 90, 4, { runs: [[0, 180], [200, 360]] }), car("BBB", null, 91, 3, { time: [null, 88, null], runs: [[0, 273]] }),
    car("CCC", null, 92, 0, { status: "", runs: [] }),
  ], { session_key: "2026_20_Q", parts: [0, 150, 300], session: { year: 2026, round: 20, event_name: "Test Grand Prix", session_name: "Qualifying", location: "Testville", date_utc: null } }],
};
