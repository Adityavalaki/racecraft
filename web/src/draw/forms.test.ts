/* The pictures, for every kind of session: a finite place for every line and every lap, nothing left over from the session before,
   and words without holes. */
import { beforeEach, expect, test } from "vitest";
import { BY, D, R, S, rank, take } from "../race/engine";
import { build } from "../race/race";
import { FIRST_ROUND, SESSIONS, replay } from "../testing/replay";
import { fresh as screens } from "../views/index";
import * as FO from "./forms";
import { make } from "./paint";
import * as track from "./track";

const names = Object.keys(FO.F) as FO.Name[];
/** Puts a session on screen the way the app does, with that much known about the season. */
function open(given: Parameters<typeof replay>, answers = {}) {
  const again = take(build(replay(...given)));
  Object.assign(R, answers);
  screens(again);
  track.fresh(R);
  FO.fresh();
  FO.setPal(make(true, false, D.map(d => [d.team, d.hex])));
  D.forEach((_, i) => (FO.ROW[i] = i));
}
const at = (t: number) => {
  S.t = t;
  rank();
};
const sum = (a: Float32Array) => a.reduce((x, y) => x + y, 0); // not a number as soon as one of them is not

beforeEach(() => {
  S.sel = S.riv = "";
});

test("the empty stage has its measures before the first session is here", () => {
  expect(R).toBeUndefined();
  expect(FO.PILE()).toBe(0);
});

for (const [name, given] of Object.entries(SESSIONS))
  test.each([
    ["before any answer is in", {}],
    ["with one round behind it", FIRST_ROUND],
  ])(`every picture is whole for ${name}, %s`, (_, answers) => {
    open(given, answers);
    const bad: string[] = [];
    for (const t of [0, 45, 100, 500, R.TE]) {
      at(t);
      for (const n of names) {
        const { P, BP } = FO.fill(n);
        if (!Number.isFinite(sum(P) + sum(BP))) bad.push(`${n} at ${t}`);
        for (const q of FO.form(n).tags?.() ?? [])
          if (!Number.isFinite(q.x + q.y + (q.z ?? 0)) || /undefined|NaN|null/.test(String(q.t))) bad.push(`${n} at ${t}: ${JSON.stringify(q)}`);
        if (n != "shelf")
          for (const k of [0, 2, FO.LAPS + 1, FO.NB - 1]) if (/undefined|NaN|null/.test(FO.dotSay(n, k))) bad.push(`${n} at ${t}: ${FO.dotSay(n, k)}`);
      }
    }
    expect(bad).toEqual([]);
  });

test("a dot for each lap a driver drove, and the next session leaves none of them behind", () => {
  const drawn = (n: FO.Name) => {
    const { P, BP } = FO.fill(n);
    return {
      dots: Array.from({ length: FO.MAX }, (_, i) => BP.subarray(i * FO.LAPS * 4, (i + 1) * FO.LAPS * 4).filter((v, k) => k % 4 == 3 && v > 0).length),
      lines: Array.from({ length: FO.MAX }, (_, i) => P.subarray(i * FO.NP * 4, (i + 1) * FO.NP * 4).filter((v, k) => k % 4 == 3 && v > 0).length),
    };
  };
  open(SESSIONS["an ordinary race"]);
  at(R.TE);
  const full = drawn("tyres");
  expect(full.dots.slice(0, 5)).toEqual([12, 12, 5, 11, 0]);
  expect(full.lines[2]).toBeLessThan(5 * FO.K + 9);
  open(SESSIONS["a race with a car that never started, and nothing else known"]);
  at(R.TE);
  const next = drawn("tyres");
  expect(next.dots.slice(0, 5)).toEqual([3, 0, 0, 0, 0]);
  expect(next.lines.slice(1).every(v => v == 0)).toBe(true);
});

test("where nobody races, the clock runs across the stage and the best lap of the part that is on gives the place", () => {
  open(SESSIONS["a qualifying"]);
  at(R.TE);
  expect(FO.PL[BY.AAA.i].slice(0, 5)).toEqual([0, 0, 0, 1, 0]); // BBB is faster in the second part, and has no time in the third
  expect(FO.PL[BY.BBB.i][2]).toBe(0);
  const { BP } = FO.fill("gap"),
    dot = (i: number, l: number) => [BP[(i * FO.LAPS + l) * 4], BP[(i * FO.LAPS + l) * 4 + 3]];
  expect(dot(0, 0)[0]).toBeCloseTo(FO.CLOCKX(BY.AAA.T[1]), 3);
  expect(dot(0, 3)[0]).toBeGreaterThan(dot(0, 0)[0]);
  expect(dot(1, 0)[1]).toBe(0); // no time yet, no dot
});
