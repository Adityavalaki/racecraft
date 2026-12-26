import type { Replay, ReplayDriver } from "../api";

/** A car that drove `laps` laps of `pace` seconds each, on softs, from lap 1 at 0 s. */
export function car(code: string, grid: number | null, pace: number, laps: number, more: Partial<ReplayDriver> = {}): ReplayDriver {
  const each = Array.from({ length: laps }, (_, i) => i);
  return {
    number: code.charCodeAt(0), code, name: `Test ${code[0]}${code.slice(1).toLowerCase()}`, team: `Team ${code}`, color: "FF8000",
    grid, position: null, classified: null, status: "Finished",
    start: each.map((i) => i * pace), end: each.map((i) => (i + 1) * pace), tyre: "S".repeat(laps), age: each.map((i) => i + 1),
    time: each.map(() => pace), sectors: each.map(() => [pace / 4, pace / 2, pace / 4]), place: each.map(() => null),
    pit: [], deleted: [],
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
    drivers, messages: [], weather: [], yellow: [], neutral: [], grip: [], overtake: [],
    ...more,
  };
}
