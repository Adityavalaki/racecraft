/// <reference types="vite/client" />
/* The two looks: the style sheet and the pictures agree about them, everything on them can be read, and so can every team there was. */
import { beforeEach, describe, expect, it } from "vitest";
import css from "../ui/page.css?raw";
import { con, forget, make, type Car } from "./paint";

/** what the style sheet says under [data-look="..."] */
const page = (look: string) =>
  Object.fromEntries(
    [...css.split(`[data-look="${look}"] {`)[1].split("}")[0].matchAll(/--(\w+): (#\w+);/g)].map(m => [m[1], m[2]]),
  );
const BUTTON = Object.fromEntries([...css.matchAll(/--(at?): (#\w+);/g)].map(m => [m[1], m[2]]));
/** every colour a team had from 2023 to 2026, as the feeds send them */
const TEAMS: Car[] = Object.entries({
  "Alfa Romeo": "c92d4b",
  AlphaTauri: "5e8faa",
  Alpine: "0093cc 00a1e8 2293d1 ff87bc",
  "Aston Martin": "229971 358c75",
  Audi: "f50537",
  Cadillac: "909090",
  Ferrari: "e80020 ed1131 f91536 e8002d",
  "Haas F1 Team": "9c9fa2 b6babd",
  "Kick Sauber": "01c00e 52e252",
  McLaren: "f47600 f58020 ff8000",
  Mercedes: "00d7b6 27f4d2 6cd3bf",
  RB: "6692ff",
  "Racing Bulls": "6692ff 6c98ff",
  "Red Bull Racing": "3671c6 4781d7",
  Williams: "1868db 37bedd 64c4ff",
}).flatMap(([team, all]) => all.split(" ").map((c): Car => [team, "#" + c]));

beforeEach(forget);

describe.each([["light", false], ["dark", true]] as const)("the %s look", (name, dark) => {
  const c = page(name);

  it("is the same on the page and in the pictures", () => {
    const p = make(dark);
    expect([p.g, p.k, p.s, p.on]).toEqual([c.g, c.k, c.sig, c.s]);
  });

  it("can be read", () => {
    const least = (min: number, ...pairs: [string, string][]) =>
      expect(pairs.filter(([a, b]) => con(a, b) < min)).toEqual([]);
    least(7, [c.k, c.g], [c.i, c.s], [c.i, c.s3], [c.pt, c.pb], [BUTTON.at, BUTTON.a]);
    least(4.5, [c.i2, c.s], [c.i2, c.s3], [c.hot, c.g]);
    least(3, [c.sig, c.g], [c.i3, c.s], [BUTTON.a, c.s]);
  });

  it("shows every team there was, on the ground and on a panel", () => {
    const p = make(dark, false, TEAMS);
    expect(TEAMS.filter((_, i) => con(p.tm[i], p.g) < 2.3 || con(p.tp[i], p.on) < 2.4)).toEqual([]);
  });

  it("has a version without red beside green", () => {
    const a = make(dark), b = make(dark, true);
    expect(b.n).not.toBe(a.n); // the pictures are drawn again when this changes
    expect([b.cf, b.P.cb]).toEqual([0, 1]);
    expect([b.up, b.dn, b.P.up, b.P.dn].some(q => [a.up, a.dn, a.P.up, a.P.dn].includes(q))).toBe(false);
  });
});
