import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { car, replay } from "../testing/replay";
import { BY, S, laptel, take, tel } from "./engine";
import { build } from "./race";
import { fresh, look, onNews, where } from "./real";

let asked: { url: string; signal: AbortSignal; answer: (body: unknown, status?: number) => Promise<void> }[] = [];
const open = (key: string) => fresh(take(build(replay([car("AAA", 1, 90, 5), car("BBB", 2, 91, 5)], { session_key: key })))),
  lap = (n: number, more = {}) => ({
    lap: n, lap_time_s: 90, start_t: 3600 + (n - 1) * 90, t: [0, 30, 60, 90], speed: [100, 150, 250, 300],
    throttle: [0, 50, 100, 100], brake: [true, false, false, false], gear: [2, 3, 5, 6], ...more,
  }),
  // a car that goes 100 along x every second, from second a to b
  frames = (a: number, b: number) => {
    const t = Array.from({ length: b - a + 1 }, (_, i) => 3600 + a + i);
    return { t, drivers: { 65: { x: t.map((v) => (v - 3600) * 100), y: t.map(() => 0) } } };
  };

beforeEach(() => {
  asked = [];
  vi.stubGlobal("fetch", (url: string, { signal }: { signal: AbortSignal }) =>
    new Promise((done, fail) => {
      signal.addEventListener("abort", () => fail(new DOMException("Aborted", "AbortError")));
      asked.push({ url, signal, answer: async (body, status = 200) => {
        done(new Response(JSON.stringify(body), { status }));
        await new Promise((r) => setTimeout(r, 5));
      } });
    }));
  open("2026_20_R");
  Object.assign(S, { t: 100, rate: 1, sel: "AAA", riv: "BBB" });
});
afterEach(() => {
  open("2026_01_FP1"); // ends whatever a test left open
  vi.unstubAllGlobals();
});

test("the lap that is driven has its own speed, read by the clock, and the fastest lap stands in until it is here", async () => {
  expect(look(false)).toBe(true);
  expect(asked.map((q) => q.url.split("/lap")[1])).toEqual([          // three at a time, and no positions without a map
    "?driver=65&lap=2&or_earlier=true", "?driver=65&lap=3&or_earlier=true", "?driver=66&lap=2&or_earlier=true"]);
  expect(laptel(BY.AAA)).toBe(BY.AAA.tel);
  const told = vi.fn();
  onNews(told);
  await asked[0].answer(lap(2));                                       // began at 90 s, so 100 s is ten seconds into it
  expect(told).toHaveBeenCalled();
  expect(look(false)).toBe(true);
  expect(look(false)).toBe(false);
  S.t = 155;
  expect(tel(BY.AAA, 155)).toMatchObject({ v: 0, s: (2 + 5 / 30) / 3 }); // these "metres" took half a minute: it stood still
  Object.assign(BY.AAA.own[2]!, { t: [0, 0.3, 0.6, 0.9], from: 154.5 });
  expect(tel(BY.AAA, 155)).toMatchObject({ v: 150, th: 50, br: 0, g: 3 });
});

test("a lap that the feed broke has no telemetry, instead of another lap's", async () => {
  look(false);
  await asked[0].answer(lap(1));                                       // the server gives the latest good one before it
  expect(tel(BY.AAA, 100)).toBeNull();
  await asked[2].answer({ detail: "no lap" }, 404);
  expect(tel(BY.BBB, 100)).toBeNull();
});

test("positions are fetched ahead of the clock, and count only for the seconds they are for", async () => {
  look(true);
  const places = () => asked.filter((q) => q.url.includes("/frames"));
  look(true);
  expect(places().map((q) => q.url.split("?")[1])).toEqual(["start=3700.00&end=3724.00&hz=10"]);
  expect(where(BY.AAA)).toBeUndefined();
  await places()[0].answer(frames(100, 124));
  S.t = 110.5;
  expect(where(BY.AAA)).toEqual({ x: 11050, y: 0 });
  expect(where(BY.BBB)).toBeUndefined();                               // the feed has nothing from this car
  look(true);
  expect(places()).toHaveLength(1);
  S.t = 116;                                                           // two thirds of the window are over
  look(true);
  expect(places()[1].url).toContain("start=3724.00");
  await places()[1].answer(frames(124, 148));
  expect(where(BY.AAA)).toEqual({ x: 11600, y: 0 });
  S.t = 300;                                                           // the clock jumps: nothing is known there yet
  expect(where(BY.AAA)).toBeUndefined();
});

test("what was asked for one session never lands in the next", async () => {
  look(true);
  const old = asked.slice();
  open("2026_21_R");
  expect(old.every((q) => q.signal.aborted)).toBe(true);
  S.t = 100;
  look(true);
  expect(asked.slice(old.length).every((q) => q.url.includes("2026_21_R"))).toBe(true);
});
