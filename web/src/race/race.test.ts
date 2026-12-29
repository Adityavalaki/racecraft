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
      car("CCC", 3, 102, 4, { end: [102, 204, 306, null] }),                                  // its first two sectors, then a usual last one
    ]));
    expect(by(r, "BBB").T).toEqual([0, 101, 202, 303, 404]);
    expect(by(r, "CCC").T).toEqual([0, 102, 204, 306, 407.5]);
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

  it("lets a car that crashed on the first lap race until then, and one that never came not at all", () => {
    const r = build(replay([
      car("AAA", 1, 100, 5),
      car("BBB", 2, 100, 1, { start: [0], end: [null], status: "Retired", stopped: 68 }),
      car("CCC", 3, 100, 1, { start: [0], end: [null], status: "Did not start", stopped: 68 }),
    ]));
    expect(by(r, "BBB")).toMatchObject({ run: true, out: true, off: 68, last: 1 });
    expect(by(r, "CCC")).toMatchObject({ run: false, out: false, last: 0 });
    expect(r.LEAD[1]).toBe(100);                                                              // not when BBB would have ended its lap
  });

  it("sorts a practice by the best lap that was not deleted", () => {
    const r = build(replay([
      car("AAA", null, 90, 2, { time: [80, 91], deleted: [1] }),
      car("BBB", null, 90, 2, { time: [90, 95] }),
    ], { session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } }));
    expect(r.race).toBe(false);
    expect([by(r, "AAA").fin, by(r, "BBB").fin]).toEqual([2, 1]);
  });

  it("ends a lap that ends in the garage when the car is back, not when the feed closes it", () => {
    const r = build(replay([
      car("AAA", null, 90, 3, { start: [0, 90, 700], end: [90, 700, 790], runs: [[0, 190], [698, 800]] }),
      car("BBB", null, 90, 3, { start: [0, 90, 700], end: [90, 700, 790], runs: [[0, 190], [400, 800]] }),  // it went out again
    ], { session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } }));
    expect(by(r, "AAA").T).toEqual([0, 90, 190, 790]);
    expect(by(r, "BBB").T).toEqual([0, 90, 700, 790]);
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

  it("lets nobody pass behind a safety car, however different the laps are that the cars can drive", () => {
    const at = (t: number[]) => ({ ...car("XXX", 1, 100, 1).trace!, t });
    E.take(build(replay([
      car("AAA", 1, 100, 2, { end: [100, 240], start: [0, 100], sectors: [[25, 50, 25], [60, 50, 30]], trace: at([0, 70, 100]) }),
      car("BBB", 2, 101, 2, { end: [101, 241], start: [0, 101], sectors: [[25, 50, 26], [60, 50, 30]], trace: at([0, 30, 100]) }),
    ])));
    for (let t = 101; t < 240; t++) expect(E.order(t).map((o) => o.d.c)).toEqual(["AAA", "BBB"]);
    expect(E.order(180)[1]!.gap).toBeCloseTo(1, 3);
    expect(E.timeAt(E.BY.BBB!, E.prog(E.BY.BBB!, 180))).toBeCloseTo(180, 3);                    // there and back
  });

  it("takes a car out when it stops, not when its lap would have ended", () => {
    E.take(build(replay([
      car("AAA", 1, 100, 5), car("BBB", 2, 101, 5),
      car("CCC", 3, 102, 2, { end: [102, 260], status: "Retired", stopped: 130 }),
    ])));
    const ccc = (t: number) => E.order(t).find((o) => o.d.c == "CCC")!.out;
    expect([ccc(129), ccc(131)]).toEqual([false, true]);
  });

  it("goes by the best lap where nobody races: no deleted lap, none that ended in the pit lane", () => {
    E.take(build(replay([
      car("AAA", null, 100, 3, { time: [90, 80, 85], deleted: [2], runs: [[0, 300]] }),
      car("BBB", null, 100, 3, { time: [95, 88, 70], pit: [3], runs: [[0, 200]] }),
    ], { session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } })));
    const at = (t: number) => E.order(t).map((o) => [o.d.c, o.best]);
    expect(at(50)).toEqual([["AAA", null], ["BBB", null]]);
    expect(at(150)).toEqual([["AAA", 90], ["BBB", 95]]);
    expect(at(250)).toEqual([["BBB", 88], ["AAA", 90]]);
    expect(at(320)).toEqual([["AAA", 85], ["BBB", 88]]);
    expect([E.away(E.BY.BBB!, 199), E.away(E.BY.BBB!, 201)]).toEqual([false, true]);
  });

  it("sends the slowest home after each part of a qualifying", () => {
    const code = (i: number) => String.fromCharCode(65 + i).repeat(3);
    E.take(build(replay(Array.from({ length: 20 }, (_, i) =>
      car(code(i), null, 100, 3, { position: 20 - i, time: [80 + i, 79 + i, 90 - i], runs: [[0, 300]] })),
    { parts: [0, 150, 250], session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Qualifying" } })));
    const at = (t: number) => E.order(t).map((o) => o.d.c), out = (t: number) => E.order(t).filter((o) => o.out).map((o) => o.d.c);
    expect([at(149)[0], out(149).length, E.part(149)]).toEqual(["AAA", 0, 0]);
    expect([out(150), E.part(150)]).toEqual([[15, 16, 17, 18, 19].map(code), 1]);                // fifteen go on
    expect(out(250).length).toBe(10);                                                          // and ten of them
    expect(at(320).slice(0, 2)).toEqual([code(9), code(8)]);                                   // the last part counts alone
    expect([at(400)[0], out(400).length]).toEqual([code(19), 0]);                              // in the end the official result
  });

  it("is never over while it is live", () => {
    const live = (flag: boolean) => replay([car("AAA", 1, 100, 3), car("BBB", 2, 101, 3)], {
      session_key: "live", laps: 10, messages: flag ? [[301, 3, "flag", null, [], "CHEQUERED", "CHEQUERED FLAG"]] : [],
    });
    E.take(build(live(false)));
    expect([E.N, E.TE, E.ended(E.TE)]).toEqual([10, 363, false]);
    E.take(build(live(true)));
    expect([E.N, E.TE, E.ended(E.TE)]).toEqual([3, 300, true]);
  });

  it("is over when the winner has come home, not when the flag comes out a second before", () => {
    const at = (laps: number, end: number) => build(replay([car("AAA", 1, 90, laps), car("BBB", 2, 91, laps)], {
      session_key: "live", laps: 3, end, messages: [[269, 3, "flag", null, [], "CHEQUERED", "CHEQUERED FLAG"]],
    })).done;
    expect([at(2, 269), at(3, 271)]).toEqual([false, true]);
    expect(at(2, 400)).toBe(true);                                                             // stopped for good after two laps
  });

  it("goes on after the lunch break of a day of winter testing", () => {
    const at = (...said: string[]) => build(replay([car("AAA", null, 90, 3)], {
      session_key: "live", session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1", round: 0 },
      messages: said.map((text, i) => [100 * i, 1, "flag", null, [], "", text]),
    })).done;
    const green = "GREEN LIGHT - PIT EXIT OPEN", flag = "CHEQUERED FLAG";
    expect([at(green), at(green, flag), at(green, flag, green), at(green, flag, green, flag)]).toEqual([false, true, false, true]);
  });

  it("goes on with a live race after the last lap that ended, and knows who does not come round any more", () => {
    E.take(build(replay([
      car("AAA", 1, 100, 6),
      car("BBB", 2, 101, 6, { end: [101, 202, 303, 404, 505, null] }),                        // on its sixth lap
      car("CCC", 3, 100, 3),                                                                  // not seen for three laps
    ], { session_key: "live", laps: 50, end: 640 })));
    expect(E.LEAD[6]).toBe(600);
    expect(E.LEAD[7]).toBe(Infinity);                                                         // nobody has been there
    const at = (t: number) => E.order(t).map((o) => [o.d.c, o.out]);
    expect(at(640)).toEqual([["AAA", false], ["BBB", false], ["CCC", true]]);
    expect(E.prog(E.BY.AAA!, 640)).toBeCloseTo(6.4);
    expect(at(290)).toEqual([["AAA", false], ["CCC", false], ["BBB", false]]);                // it was there then
  });

  it("lets nobody finish a live lap before the feed does: behind a safety car it takes far longer than usual", () => {
    const at = (end: number) => {
      E.take(build(replay([
        car("AAA", 1, 100, 6), car("BBB", 2, 101, 6), car("CCC", 3, 100, 3),
      ], { session_key: "live", laps: 50, end })));
      return E.order(end).map((o) => [o.d.c, Math.floor(o.p), o.out]);
    };
    const all = [["AAA", 6, false], ["BBB", 6, false], ["CCC", 4, true]];
    expect(at(690)).toEqual(all);
    expect(at(790)).toEqual(all);                                                             // three minutes on this lap
  });

  it("does not let a car lead with a lap that it never finished", () => {
    const field = [car("AAA", 1, 90, 5, { end: [110, 200, 290, 380, 470], start: [0, 110, 200, 290, 380] }),
      car("BBB", 2, 90, 5, { end: [112, 202, 292, 382, 472], start: [0, 112, 202, 292, 382] })];
    const last = (more: object) => {
      E.take(build(replay([...field, car("CCC", 3, 90, 1, { end: [null], time: [null], sectors: [[null, null, null]], status: "Retired", ...more })])));
      return [E.order(50).map((o) => o.d.c), E.prog(E.BY.CCC!, 50)];
    };
    const [order, p] = last({ stopped: 60, reached_m: 300 });                                  // it crawled: 300 metres in a minute, of a kilometre
    expect(order).toEqual(["AAA", "BBB", "CCC"]);
    expect(p).toBeCloseTo(0.25, 1);
    expect(last({ stopped: 60 })[1]).toBeCloseTo(50 / 111, 1);                                    // nobody knows how far: as fast as the field
  });

  it("is on a lap nobody knows more of in a live practice, but not in its garage", () => {
    E.take(build(replay([
      car("AAA", null, 90, 3, { runs: [[0, 300]] }), car("BBB", null, 91, 3, { runs: [[0, 273]], pit: [3] }),
    ], { session_key: "live", end: 300, session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } })));
    expect(E.D.map((d) => d.last)).toEqual([4, 3]);
  });

  it("says a lap time, a gap in thousandths or that there is no time where nobody races", () => {
    E.take(build(replay([
      car("AAA", null, 88, 3), car("BBB", null, 90, 3), car("CCC", null, 95, 2, { time: [null, null] }), car("DDD", null, 95, 0, { runs: [] }),
    ], { session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name: "Practice 1" } })));
    expect(E.order(200).map(E.gapT)).toEqual(["1:28.000", "+2.000", "No time", "No time"]);
    expect([E.fate(E.BY.DDD!), E.noTime(E.order(200)[2]!)]).toEqual(["did not take part", true]);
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
