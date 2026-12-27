import { beforeEach, expect, test, vi } from "vitest";
import * as FO from "../draw/forms";
import { make } from "../draw/paint";
import * as track from "../draw/track";
import { D, R, S, V, rank, take } from "../race/engine";
import { build } from "../race/race";
import { FIRST_ROUND, SESSIONS, replay } from "../testing/replay";
import { dress } from "./parts";
import { SCR, fresh } from "./index";

const here = vi.hoisted(() => ({ in: false }));
vi.mock("../race/ask", () => ({ lacks: () => (here.in ? "" : "Not here yet.") }));

/** Every screen with every choice at one moment: the words of its sentence and of its figure. */
function all(t: number) {
  S.t = t;
  rank();
  const out: [string, string][] = [];
  for (const [k, q] of Object.entries(SCR))
    q.k.forEach((dial, i) => {
      if (!dial) return;
      for (const v of new Set([dial.min, dial.v0, dial.max])) {
        const now = [...V[k]];
        now[i] = v;
        for (const [w, h] of [[900, 500], [420, 260]]) out.push([`${k} ${now} at ${t}, ${w} wide`, q.say(now) + q.r(w, h, now)]);
      }
    });
  return out;
}
const lost = /undefined|NaN|Infinity|\[object|null/;

beforeEach(() => {
  S.sel = S.riv = "";
});

for (const [name, given] of Object.entries(SESSIONS))
  test.each([["before any answer is in", {}], ["with one round behind it", FIRST_ROUND]])(`every screen has words for ${name}, %s`, (_, answers) => {
    here.in = answers == FIRST_ROUND;
    const again = take(build(replay(...given)));
    Object.assign(R, answers);
    fresh(again);
    track.fresh(R);
    FO.fresh();
    dress(make(true, false, D.map((d) => [d.team, d.hex])));
    const bad: string[] = [];
    for (const t of [0, 45, 100, 500, R.TE])
      for (const [where, words] of all(t)) {
        const i = words.search(lost);
        if (i >= 0) bad.push(`${where}: ${words.slice(Math.max(0, i - 80), i + 60)}`);
      }
    expect(bad).toEqual([]);
    if (!here.in) expect(SCR.crews.say(V.crews)).toBe("Not here yet.");
  });
