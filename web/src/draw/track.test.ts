/* The circuit on the stage: how large it is, which side you see, and that the road is where the line is. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { S, take } from "../race/engine";
import { build } from "../race/race";
import { car, replay } from "../testing/replay";
import { CAR } from "./car";
import * as track from "./track";

/** Where the feed had the car. */
let seen: { x: number; y: number } | undefined;
vi.mock("../race/real", () => ({ where: () => seen, trust: () => 1 }));

/** A lap as the server sends it, in tenths of a metre: about 5 km, long and thin, with a hill, starting on one of the long sides. */
const lap = (turn = 0) => {
  const at = Array.from({ length: 600 }, (_, i) => (i / 600) * 2 * Math.PI),
    x = at.map(a => 11000 * Math.sin(a) + 900 * Math.sin(3 * a)),
    y = at.map(a => 3500 * Math.cos(a));
  return {
    x: x.map((v, i) => v * Math.cos(turn) - y[i] * Math.sin(turn)),
    y: x.map((v, i) => v * Math.sin(turn) + y[i] * Math.cos(turn)),
    z: at.map(a => 150 - 150 * Math.cos(a)),
  };
};
const across = () => track.BOX[0] * Math.cos(track.YAW) + track.BOX[1] * Math.sin(track.YAW),
  into = () => track.BOX[0] * Math.sin(track.YAW) + track.BOX[1] * Math.cos(track.YAW);

describe("the circuit", () => {
  beforeAll(() => track.fresh(lap()));

  it("fills the stage however the feed has it turned, with the start line on your side", () => {
    for (const turn of [0, 0.7, 2, 4.4]) {
      track.fresh(lap(turn));
      expect(across()).toBeLessThan(2.86);
      expect(into()).toBeLessThan(2.18);
      expect(Math.max(across() / 2.8534, into() / 2.1754)).toBeGreaterThan(0.98);
      const [x, , z] = track.map(0);
      expect(z * Math.cos(track.YAW) - x * Math.sin(track.YAW)).toBeGreaterThanOrEqual(0);
    }
  });

  it("is a closed line as long as the lap, and a metre is a metre everywhere on it", () => {
    expect(track.LEN).toBeGreaterThan(4500);
    expect(track.map(track.LEN)).toEqual(track.map(0));
    for (let s = 0; s < track.LEN; s += 97) {
      const [a, b] = [track.at(s), track.at(s + 20)];
      expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeGreaterThan(18);
      expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeLessThan(21);
    }
  });

  it("puts a car where it was recorded, beside the road too, and on the road where nothing was", () => {
    const L = lap(0.7),
      r = build(replay([car("AAA", 1, 100, 3)], { track: { ...L, length_m: null, rotation_deg: 0 } })),
      d = r.drv[0];
    take(r);
    track.fresh(r);
    S.t = 150; // halfway round, by its lap times
    seen = undefined;
    const reckoned = track.car(d);
    expect(reckoned.p).toEqual(track.map(reckoned.s));
    for (const i of [310, 20]) { // a little further, and somewhere else entirely
      seen = { x: L.x[i], y: L.y[i] };
      const { s, p } = track.car(d);
      expect(Math.hypot(p[0] - track.map(s)[0], p[2] - track.map(s)[2]) / track.KM).toBeLessThan(2);
      expect(Math.abs(p[1] - track.map(s)[1])).toBeLessThan(1e-9);
      const out = Math.hypot(L.x[i], L.y[i]) / 300; // thirty metres outside: the pit lane
      seen = { x: L.x[i] + L.x[i] / out, y: L.y[i] + L.y[i] / out };
      const q = track.car(d);
      expect(Math.abs(q.s - s)).toBeLessThan(40);
      expect(Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) / track.KM).toBeCloseTo(30, 0);
    }
    seen = undefined;
  });

  it("carries a lap's speed and pedals, and stays plain without one", () => {
    const n = 212,
      flat = (v: number) => Array(n).fill(v),
      one = track.line({ t: flat(0), v: flat(200), th: flat(100), br: flat(1), g: flat(5) } as never),
      none = track.line(null);
    expect([one[3], one[track.CN * 4], one[track.CN * 4 + 1]]).toEqual([0.5, 1, 1]);
    expect([none[3], none[track.CN * 4], none[track.CN * 4 + 1]]).toEqual([-1, -1, 0]);
  });

  it("has dots that lie on the road, apart from each other, and the same ones every time", () => {
    const { dots, r } = track.road(1500);
    expect(track.road(1500).dots).toEqual(dots);
    let apart = 0; // once the road is full, a dot may be anywhere
    for (let i = 0; i < 1500; i += 10) {
      const [x, y, z] = dots.subarray(i * 8, i * 8 + 3),
        p = track.map(dots[i * 8 + 7] * track.LEN);
      expect(Math.hypot(x - p[0], y - p[1] - 0.024, z - p[2])).toBeLessThan(0.12);
      let near = 9;
      for (let j = 0; j < 1500; j++)
        if (j != i) near = Math.min(near, Math.hypot(dots[j * 8] - x, dots[j * 8 + 1] - y, dots[j * 8 + 2] - z));
      if (near > r * 0.999) apart++;
    }
    expect(apart).toBeGreaterThan(90);
  });

  it("has cars of 260 dots, about one unit long", () => {
    expect(CAR.length).toBe(780);
    const x = Array.from(CAR).filter((_, i) => i % 3 == 0);
    expect(Math.max(...x) - Math.min(...x)).toBeGreaterThan(0.9);
  });
});
