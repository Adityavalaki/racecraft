import { describe, expect, it } from "vitest";
import { car, replay } from "../testing/replay";
import * as E from "./engine";
import { build, spelt, surname } from "./race";

const by = (r: ReturnType<typeof build>, code: string) => r.drv.find((d) => d.c === code)!;

describe("a session made of the server's answer", () => {
  it("fills in when a lap ended where the feed lost it", () => {
    const r = build(replay([
      car("AAA", 1, 100, 4),
      car("BBB", 2, 101, 4, { start: [0, 101, null, null], end: [null, null, null, 404] }),  // lap 1 ends where lap 2 starts
      car("CCC", 3, 102, 4, { end: [102, 204, 306, null] }),                                  // the last one gets the usual time
    ]));
    expect(by(r, "BBB").T).toEqual([0, 101, 202, 303, 404]);
    expect(by(r, "CCC").T).toEqual([0, 102, 204, 306, 407]);
  });

  it("lines up a start from the pit lane last, and gives a car that never left no lap", () => {
    const r = build(replay([
      car("AAA", 0, 100, 3),
      car("BBB", 1, 101, 3),
      car("CCC", 2, 99, 1, { start: [0], end: [null], status: "Did not start" }),
    ]));
    expect([by(r, "AAA").grid, by(r, "BBB").grid, by(r, "CCC").grid]).toEqual([3, 1, 2]);
    expect(by(r, "CCC")).toMatchObject({ run: false, out: false, T: [0], last: 0 });
    expect(r.LEAD).toEqual([0, 100, 200, 300]);                                               // it never led
  });

  it("knows who stopped from who was a lap down", () => {
    const r = build(replay([
      car("AAA", 1, 100, 5, { position: 1 }),
      car("BBB", 2, 130, 4, { position: 2, status: "Lapped" }),
      car("CCC", 3, 100, 2, { position: 3, status: "Retired" }),
    ]));
    expect(r.drv.map((d) => d.out)).toEqual([false, false, true]);
  });

  it("sorts a practice by the best lap that was not deleted", () => {
    const r = build(replay([
      car("AAA", null, 90, 2, { time: [80, 91], deleted: [1] }),
      car("BBB", null, 90, 2, { time: [90, 95] }),
    ], { session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } }));
    expect(r.race).toBe(false);
    expect([by(r, "AAA").fin, by(r, "BBB").fin]).toEqual([2, 1]);
  });

  it("shortens names the way people do", () => {
    expect(["Lando Norris", "Nyck De Vries", "Guanyu Zhou", "Andrea Kimi Antonelli"].map(surname)).toEqual(
      ["Norris", "De Vries", "Zhou", "Antonelli"]);
  });

  it("writes a name with its accents, whichever way the feed sent it", () => {
    expect(["Sergio Perez", "Sergio Pérez", "Nico Hulkenberg", "Lando Norris"].map(spelt)).toEqual(
      ["Sergio Pérez", "Sergio Pérez", "Nico Hülkenberg", "Lando Norris"]);
  });
});

describe("who is where", () => {
  const race = () => build(replay([
    car("AAA", 2, 100, 5, { position: 1 }),
    car("BBB", 1, 130, 4, { position: 2, status: "Lapped" }),
    car("CCC", 3, 101, 2, { position: 3, status: "Retired" }),
  ]));

  it("lines them up on the grid, races them, and ends with the result", () => {
    E.take(race());
    expect(E.order(0).map((o) => o.d.c)).toEqual(["BBB", "AAA", "CCC"]);
    const half = E.order(150);
    expect(half.map((o) => o.d.c)).toEqual(["AAA", "CCC", "BBB"]);
    expect(half[0]!.p).toBeCloseTo(1.5);
    expect(half[1]!.gap).toBeCloseTo(1.5, 1);                                                  // 101 s laps against 100 s
    const late = E.order(380);
    expect(late.map((o) => [o.d.c, o.out, o.lap])).toEqual([["AAA", false, 0], ["BBB", false, 0], ["CCC", true, 0]]);
    expect(E.order(499).map(E.gapT)).toEqual(["Leader", "+1 lap", "Out"]);
    expect(E.order(501).map((o) => o.d.c)).toEqual(["AAA", "BBB", "CCC"]);
  });

  it("keeps the second when the same session comes in again, and your drivers when another one does", () => {
    E.take(race());
    expect([E.S.sel, E.S.riv]).toEqual(["BBB", "AAA"]);                                        // the front row
    Object.assign(E.S, { t: 150, sel: "CCC", riv: "AAA" });
    E.take(race());
    expect(E.S).toMatchObject({ t: 150, sel: "CCC", riv: "AAA" });
    E.take({ ...build(replay([car("DDD", 1, 90, 3), car("AAA", 2, 91, 3)])), id: "2026_21_R" });
    expect(E.S).toMatchObject({ t: 0, sel: "DDD", riv: "AAA" });
  });

  it("has no speed for a car without telemetry, instead of somebody else's", () => {
    E.take(build(replay([car("AAA", 1, 100, 3), car("BBB", 2, 101, 3, { trace: null })])));
    expect(E.tel(E.BY.BBB!, 150)).toBeNull();
    expect(E.tel(E.BY.AAA!, 150)).toMatchObject({ v: 200, th: 100, br: 0, g: 6 });
  });
});
