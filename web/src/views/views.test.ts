import { beforeEach, expect, test, vi } from "vitest";
import { make } from "../draw/paint";
import type { Answers } from "../race/answers";
import { D, R, S, V, rank, take } from "../race/engine";
import { build } from "../race/race";
import { car, replay } from "../testing/replay";
import { dress } from "./parts";
import { SCR, fresh } from "./index";

const here = vi.hoisted(() => ({ in: false }));
vi.mock("../race/ask", () => ({ lacks: () => (here.in ? "" : "Not here yet.") }));

/** What the season can say after a single round, with everything that can be unknown left out. */
const FIRST_ROUND: Partial<Answers> = {
  win: [{ lap: 0, cars: { AAA: [[2, 4], 3, "MEDIUM", false, 0, [3, 1, 0, 0, 2]] } }],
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
  sets: { AAA: { SOFT: [1, []] } },
};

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

const SESSIONS: Record<string, Parameters<typeof replay>> = {
  "an ordinary race": [[
    car("AAA", 1, 90, 12, { pit: [4], tyre: "SSSSMMMMMMMM" }), car("BBB", 2, 91, 12), car("CCC", 3, 92, 5, { status: "Retired" }),
    car("DDD", null, 95, 11, { status: "Lapped", trace: null }),
  ], { weather: [[0, 20, 30, 50, 2, 0]], yellow: [[100, 130, 2, [1]]], neutral: [[300, 400, "sc"]], overtake: [[180, 1]] }],
  "a race with a car that never started, and nothing else known": [[
    car("AAA", 1, 90, 3), car("BBB", 2, 91, 0, { status: "Did not start", trace: null }),
  ], { corners: [] }],
  "a qualifying": [[
    car("AAA", null, 90, 4), car("BBB", null, 91, 3, { time: [null, 88, null] }), car("CCC", null, 92, 0, { status: "" }),
  ], { session_key: "2026_20_Q", session: { year: 2026, round: 20, event_name: "Test Grand Prix", session_name: "Qualifying", location: "Testville", date_utc: null } }],
};
for (const [name, given] of Object.entries(SESSIONS))
  test.each([["before any answer is in", {}], ["with one round behind it", FIRST_ROUND]])(`every screen has words for ${name}, %s`, (_, answers) => {
    here.in = answers == FIRST_ROUND;
    const again = take(build(replay(...given)));
    Object.assign(R, answers);
    fresh(again);
    dress(make("#0e1110", "#b8e62e", {}, D.map((d) => [d.team, d.hex])));
    const bad: string[] = [];
    for (const t of [0, 45, 100, 500, R.TE])
      for (const [where, words] of all(t)) {
        const i = words.search(lost);
        if (i >= 0) bad.push(`${where}: ${words.slice(Math.max(0, i - 80), i + 60)}`);
      }
    expect(bad).toEqual([]);
    if (!here.in) expect(SCR.crews.say(V.crews)).toBe("Not here yet.");
  });
