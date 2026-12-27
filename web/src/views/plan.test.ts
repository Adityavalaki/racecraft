/* The screens for planning ahead say no more than the models know. */
import { beforeEach, expect, test, vi } from "vitest";
import { plain, show } from "../testing/page";
import { car } from "../testing/replay";
import { api, type Insight, type PitWindows, type Prediction } from "../api";
import { R, S, V, share_, win } from "../race/engine";
import { without } from "../ui/view";
import { SCR } from "./index";
import { kind } from "./parts";

const cars = [car("AAA", 1, 90, 12), car("BBB", 2, 91, 12)],
  /** a screen's sentence and its figure; the first to look sends for the answer */
  say = (k: string, v = V[k]) => plain(SCR[k].say(v)),
  figure = (k: string, v = V[k]) => SCR[k].r(1000, 500, v);

beforeEach(() => {
  S.sel = S.riv = "";
  S.cur = "replay";
  S.hide = false;
});

test("a car that can go to the flag is not sent to the pits", async () => {
  const flag = {
      window: [12, 12],
      most_likely_lap: 12,
      next_compound: "SOFT",
      no_stop: true,
      costs: [18.2, 19].map((s, l) => [l, s]),
    },
    stop = {
      window: [3, 5],
      most_likely_lap: 4,
      next_compound: "HARD",
      no_stop: false,
      costs: [6.4, 5, 3, 1, 0, 1].map((s, l) => [l, s]),
    };
  vi.spyOn(api, "pitWindows").mockResolvedValue({
    model: { pit_loss_s: 23.4 },
    cars: [
      { abbreviation: "AAA", window: flag },
      { abbreviation: "BBB", window: stop },
    ],
  } as unknown as PitWindows);
  await show(cars);
  expect(say("strategy")).toBe("Working out what a stop costs.");
  await vi.waitFor(() => expect(win().cars).toHaveProperty("AAA"));
  expect(say("strategy")).toBe("Aaa can go to the flag without another stop. One now would cost 19.0 s.");
  expect(figure("strategy")).toContain("No stop needed");
  expect(figure("strategy")).not.toMatch(/Good window|fit best next|NaN/);
  expect(V.strategy[1]).toBe(23.5); // this circuit's pit lane, to the half second
  S.sel = "BBB";
  expect(say("strategy")).toBe("Stay out, Bbb. Lap 4 is cheapest, and stopping now costs 5.0 s more.");
  expect(figure("strategy")).toMatch(/Good window, laps 3 to 5.*Hards fit best next/s);
});

test("a forecast that knows only the win, the podium and the points is asked for nothing else", async () => {
  const driver = (abbreviation: string, win: number, podium: number, points: number) =>
    Object.assign({ abbreviation, win, podium, points }, { expected: 2, p10: 1, p50: 2, p90: 4 });
  vi.spyOn(api, "prediction").mockResolvedValue({
    before_race: false,
    basis: { runs: 1000 },
    drivers: [driver("AAA", 0.6, 0.9, 1), driver("BBB", 0.4, 0.8, 0.999)],
  } as unknown as Prediction);
  await show(cars);
  S.cur = "prediction";
  expect([say("prediction"), without()]).toEqual(["Making the forecast.", 0]);
  await vi.waitFor(() => expect(R.pred).toHaveLength(2));
  expect(without()).toBe(1); // its picture needs a chance for every place
  expect([1, 2, 9].map(n => say("prediction", [n, 0, 0, 0]))).toEqual([
    "Aaa won 60% of 1,000 simulated races, Bbb 40%.",
    "Aaa finished in the top 3 in 90% of 1,000 simulated races.",
    "Aaa finished in the top 10 in 100% of 1,000 simulated races.",
  ]);
  expect(figure("prediction")).toMatch(/Worked out after the race, .*The bar holds 8 of 10 races\./s);
  expect(figure("prediction")).not.toMatch(/NaN|Infinity/);
});

test("where no earlier race is on this computer, nobody has measured the wear", async () => {
  vi.spyOn(api, "insight").mockResolvedValue({ degradation_curve: [], pit_loss: null } as unknown as Insight);
  await show(cars);
  say("tyres");
  await vi.waitFor(() => expect(say("tyres")).toMatch(/^Wear is measured on earlier races, and there is none/));
  expect(figure("tyres")).not.toMatch(/NaN|Infinity/);
});

test("a chance that is not certain does not look it", () => {
  const said = [0, 0.0004, 0.004, 0.5, 0.9996, 1].map(share_);
  expect(said).toEqual(["none", "under 1%", "under 1%", "50%", "over 99%", "100%"]);
});

test("a penalty says how long it is", () => {
  const said = (what: string, text: string) => kind([1, 1, what, null, ["AAA"], null, text]);
  const five = "FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 44 (HAM) - TRACK LIMITS";
  expect(said("time_penalty", five)).toBe("5 s time penalty");
  expect(said("time_penalty", "TIME PENALTY")).toBe("Time penalty");
  expect(said("something new", "")).toBe("Race control");
});
