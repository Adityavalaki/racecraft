/* All screens, in the order of the menu, and the choices they start with. */
import { lacks } from "../race/ask";
import { V } from "../race/engine";
import { fresh as parts, note, type Screen } from "./parts";
import { prediction, stewards, strategy, tyres } from "./plan";
import { driver, pedals, replay, review, timing, trace, wall } from "./race";
import { crews, mates, quali, standings, starts } from "./season";
import { whatif } from "./whatif";

export const SCR: Record<string, Screen> = {
  wall,
  replay,
  timing,
  trace,
  pedals,
  review,
  driver,
  strategy,
  whatif,
  tyres,
  prediction,
  stewards,
  standings,
  crews,
  mates,
  starts,
  quali,
};
export const GROUPS: [string, string[]][] = [
  ["Race", ["replay", "timing", "trace", "pedals", "review", "driver"]],
  ["Plan", ["strategy", "whatif", "tyres", "prediction", "stewards"]],
  ["Season", ["standings", "crews", "mates", "starts", "quali"]],
];
export const ALL = GROUPS.flatMap(g => g[1]);

// a screen whose answer is still on its way says so, in the sentence and in the figure
for (const q of Object.values(SCR)) {
  const { say, r, needs } = q;
  if (!needs) continue;
  const lack = (v: number[]) => needs(v).map(lacks).find(Boolean);
  q.say = v => lack(v) ?? say(v);
  q.r = (w, h, v) => {
    const why = lack(v);
    return why ? note(why) : r(w, h, v);
  };
}

const set: Record<string, number[]> = {}; // what the choices were set to here; whatever differs is the user's own
for (const k in SCR) set[k] = (V[k] = SCR[k].k.map(q => (q && !q.follows ? q.v0 : 0))).slice();

/** Choices that follow the session go to where they start, unless the user has moved them in this same session. */
export function fresh(again: boolean) {
  parts();
  for (const k in SCR)
    SCR[k].k.forEach((q, i) => {
      if (!q?.follows) return;
      const own = again && V[k][i] != set[k][i] && V[k][i] <= q.max;
      if (!own) V[k][i] = set[k][i] = q.v0;
    });
}
