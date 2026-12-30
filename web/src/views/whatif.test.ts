/* What if: one move changes the plan, the sentence, the figure and the other choices together. */
import { beforeEach, expect, test, vi } from "vitest";
import { named, plain, show } from "../testing/page";
import { car } from "../testing/replay";
import { api, type Insight, type TyreSets } from "../api";
import * as FO from "../draw/forms";
import { R, S, V } from "../race/engine";
import { MIX } from "../race/plans";
import { go } from "../ui/page";
import { choose, controls } from "../ui/panel";
import { without } from "../ui/view";
import { SCR } from "./index";

const cars = [car("AAA", 1, 90, 12, { tyre: "MMMMSSSSSSSS", pit: [4] }), car("BBB", 2, 91, 12)],
  /** the server's answer for São Paulo 2026 */
  real = {
    is_race: true,
    total_laps: 71,
    pit_loss: { seconds: 21.6 },
    safety_car: { periods_per_race: 2, races: 4, probability: 0.836 },
    degradation_curve: [{ compound: "SOFT", points: [] }],
    degradation_used: { SOFT: 0.0569, MEDIUM: 0.0563, HARD: 0.0686 },
    compound_offset_s: { SOFT: 0, MEDIUM: 0.058, HARD: 0.18 },
    neutralisation_profile: [2.627, 0.932, 0.593, 1.102, 0.932, 0.932, 0.593, 0.763, 0.847, 0.678],
    plans: [{}],
  },
  say = () => plain(SCR.whatif.say(V.whatif)),
  figure = (w = 520, h = 560) => SCR.whatif.r(w, h, V.whatif),
  number = (mix: string) => MIX.indexOf(mix) + 1,
  /** what the sliders on the page say: "First stop 24" */
  sliders = () => [...document.querySelectorAll<HTMLInputElement>('input[data-ck="whatif"]')].map(e => `${e.parentElement!.firstElementChild!.textContent} ${e.value}`);

/** Opens the screen on a session of its own with an answer of the server, and with the sets that the drivers had. */
let round = 0;
async function open(answer: object, sets: Record<string, object> = {}, session_name = "Race") {
  vi.spyOn(api, "insight").mockResolvedValue(answer as Insight);
  const { session } = named(session_name);
  await show(cars, { session: { ...session, round: ++round, event_name: `Grand Prix ${round}` } });
  V.whatif[3] = 0; // how safety cars count stays as it was in the next session too
  go("whatif");
  say();
  await vi.waitFor(() => expect(say()).not.toMatch(/Measuring/));
  R.sets = sets as typeof R.sets;
  controls();
}

beforeEach(() => {
  S.sel = S.riv = "";
  S.cur = "replay";
  S.hide = false;
  vi.spyOn(api, "tyreSets").mockResolvedValue({ cars: [] } as unknown as TyreSets);
});

test("the best plan stands there first, and a press on another mix or a move of a stop tells what that would cost", async () => {
  await open(real);
  expect(say()).toBe("Aaa does best on softs to lap 24, softs to lap 48, then mediums.");
  expect(sliders()).toEqual(["First stop 24", "Second stop 48"]);
  expect(figure()).toMatch(/0\.0 s.*over the best plan.*21\.6 s.*>8<.*real or virtual safety cars in 4 races here/s);

  choose("whatif", 0, number("SM"));
  expect(say()).toBe("Softs to lap 36, then mediums, would cost Aaa 2.8 s more than the best plan.");
  expect(sliders()).toEqual(["First stop 36"]); // one stop, one slider
  expect(figure()).toMatch(/row me"[^>]*aria-label="Softs to lap 36, then mediums: 2\.8 s more than the best plan"/);

  choose("whatif", 1, 10);
  expect(say()).toMatch(/^Softs to lap 10, then mediums, would cost Aaa \d\d\.\d s more/);
  expect(Math.max(...[...figure().matchAll(/width:([\d.]+)%/g)].map(m => +m[1]))).toBeLessThan(100); // its bar stays in its row
  choose("whatif", 0, number("MHH")); // other tyres stop where that is best with them
  expect(sliders()).toEqual(["First stop 28", "Second stop 49"]);
});

test("while one stop moves the tyres stay, and the other stop goes where it is best with it", async () => {
  await open(real);
  choose("whatif", 1, 12, true);
  expect(V.whatif).toEqual([number("SSM"), 12, 0, 0]);
  const [, second] = sliders();
  expect(+second.split(" ")[2]).toBeGreaterThan(35);
  expect(say()).toContain(`Softs to lap 12, softs to lap ${second.split(" ")[2]}, then mediums`);
  choose("whatif", 2, 60);
  expect(V.whatif.slice(1, 3)).toEqual([12, 60]);
  choose("whatif", 2, 9); // before the first one: that one gives way
  expect(V.whatif.slice(1, 3)).toEqual([0, 9]);
  choose("whatif", 1, 30);
  expect(V.whatif.slice(1, 3)).toEqual([30, 0]);
});

test("safety cars counted in change what is best, and the note says how", async () => {
  await open(real);
  const without = say();
  choose("whatif", 3, 1);
  expect(say()).not.toBe(without);
  expect(figure()).toMatch(/simulated races.*This plan gets one in \d\d% of them/s);
});

test("a plan asks for sets that the driver has", async () => {
  await open(real, { AAA: { SOFT: [1, [3]], MEDIUM: [1, []], HARD: [0, []] } });
  expect(figure()).toContain("Aaa has no hards");
  choose("whatif", 0, number("SMM"));
  expect(say()).toBe("Aaa has only 1 set of mediums for this plan.");
  expect(figure()).toMatch(/>–<\/span><br><span class="d">only 1 set of mediums/); // and no seconds, which would be made up
  expect(figure()).not.toContain("over the best plan");
  S.sel = "BBB"; // nobody knows this driver's sets, so nothing is said about them
  S.riv = "AAA";
  expect(say()).toMatch(/would cost Bbb 1\.2 s more/);
  expect(figure()).toContain("Every set counts as new.");
});

test("in a race that limits the laps on a set the stops keep to it, and it says so", async () => {
  await open({ ...real, total_laps: 57, max_stint: 25 }); // Qatar 2025
  const laps = () => sliders().map(s => +s.split(" ").at(-1)!),
    longest = () => Math.max(...[0, ...laps()].map((l, i, a) => (a[i + 1] ?? 57) - l));
  expect(laps()).toHaveLength(2);
  expect(longest()).toBeLessThanOrEqual(25);
  expect(figure()).toContain("A set may do 25 laps at most in this race.");
  for (const [i, l, is] of [[1, 20, 20], [2, 44, 44], [2, 50, 50], [1, 40, 25], [2, 33, 33]]) {
    choose("whatif", i, l);
    expect(longest()).toBeLessThanOrEqual(25);
    expect(laps()[i - 1]).toBe(is); // the nearest lap to the one that was wanted
  }
});

test("before the Grand Prix it plans that race, and does not count what is still to change", async () => {
  await open({ ...real, is_race: false }, { AAA: { SOFT: [0, []], MEDIUM: [0, []], HARD: [0, []] } }, "Practice 1");
  expect(say()).toBe("In the Grand Prix Aaa does best on softs to lap 24, softs to lap 48, then mediums.");
  expect(without()).toBe(0);
});

test("where no earlier race was measured it says so, and has no picture", async () => {
  await open({ ...real, plans: [], pit_loss: null, plans_unavailable: "no earlier race at Madrid to measure its pit lane from" });
  expect(say()).toBe("No earlier race at Madrid to measure its pit lane from.");
  expect(figure()).toContain("No earlier race at Madrid");
  expect(without()).toBe(1);
  expect(document.querySelector('[data-ck="whatif"]')).toBeNull(); // and nothing to choose
});

test("the picture has a row for the plan, one for every mix, and one for the laps driven so far", async () => {
  await open(real);
  FO.fresh();
  S.t = 5 * 90 + 1;
  (await import("../race/engine")).rank();
  const { BP } = FO.fill("plans"),
    laps = Array.from({ length: 13 }, (_, r) => BP.subarray(r * FO.LAPS * 4, (r + 1) * FO.LAPS * 4).filter((v, k) => k % 4 == 3 && v > 0).length);
  expect(laps).toEqual([71, ...Array(MIX.length).fill(71), 5, 0]);
  expect(FO.mixAt(0)).toBe(number("SSM"));
  expect(FO.mixAt(11 * FO.LAPS)).toBe(0); // the real race is no plan to choose
  expect(FO.dotSay("plans", 25)).toBe("<b>Softs</b> on lap 26, 2 laps old: 0.1 s slower than new");
  expect(FO.dotSay("plans", 11 * FO.LAPS + 4)).toMatch(/^<b>Aaa<\/b>, lap 5/);

  // a stop can be seen between two sets of the same tyre as well: the dots stand further apart there, also in the real race
  const step = (row: number, l: number) => BP[(row * FO.LAPS + l) * 4] - BP[(row * FO.LAPS + l - 1) * 4];
  expect(step(0, 24) / step(0, 12)).toBeGreaterThan(1.5);
  expect(step(11, 4) / step(11, 2)).toBeGreaterThan(1.2);
  // the words over two stops that are close to each other would touch, so they become one
  const over = () => FO.form("plans").tags!().filter(q => q.a == "c").map(q => q.t);
  expect(over()).toEqual(["Stop on lap 24", "Stop on lap 48"]);
  choose("whatif", 1, 40);
  choose("whatif", 2, 45);
  FO.fill("plans");
  expect(over()).toEqual(["Stops on laps 40 and 45"]);
});

test("a dot counts the laps that were on the set before the race, as the plan does", async () => {
  await open(real, { AAA: { SOFT: [0, [7]], MEDIUM: [1, []], HARD: [0, []] } });
  choose("whatif", 0, number("SM"));
  FO.fresh();
  FO.fill("plans");
  const soft = FO.dotSay("plans", 0);
  expect(soft).toBe("<b>Softs</b> on lap 1, 8 laps old: 0.5 s slower than new");
});
