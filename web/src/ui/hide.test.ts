/* Hide results: nothing that has not happened yet, on any screen. On the real page, without a graphics card. */
import { beforeEach, expect, test, vi } from "vitest";
import { at, named, plain, show } from "../testing/page";
import { car } from "../testing/replay";
import * as FO from "../draw/forms";
import { R, S, V } from "../race/engine";
import { SCR } from "../views";
import { $ } from "../views/parts";
import { jump, round } from "./dock";
import { app } from "./dom";
import { go, hide, layout } from "./page";
import { figure } from "./panel";
import { kept } from "./store";
import { early, form } from "./view";

vi.mock("../race/ask", async real => ({ ...(await real<object>()), lacks: () => "" })); // every answer is in, and empty
const RACE = [
    car("AAA", 1, 90, 5, { position: 2, place: [2, 2, 2, 2, 2], trace: { ...car("", 1, 90, 1).trace!, lap: 4 } }),
    car("BBB", 2, 89, 5, { position: 1, place: [1, 1, 1, 1, 1] }),
  ],
  /** two weekends of points; the last one is the race on screen */
  points = (rounds: string[]) => {
    Object.assign(R, {
      rounds,
      stand: ["AAA", "BBB"].map((c, i) => [c, `Test ${c}`, "", "#ff8000", 0, 0, 0, rounds.map((_, r) => (r ? 7 : 1 + i))]),
    });
    FO.learn();
    V.standings = [1, 0, 0, 0];
  },
  /** the picture of a screen, as a computer with a graphics card would show it */
  picture = (k: string) => {
    S.cur = k;
    app.dataset.mode = "both";
    return form();
  };

beforeEach(() => {
  if (!S.hide) hide();
  localStorage.clear();
  S.sel = S.riv = "";
});

test("a start is told when lap 1 is over, two laps when both are driven", async () => {
  await show(RACE);
  const waits = (t: number) => {
    at(t);
    return ["starts", "pedals"].map(k => [plain(early(k)).slice(0, 18), picture(k)]);
  };
  expect(waits(0)).toEqual([
    ["The places after l", "blank"],
    ["These laps stay hi", "blank"],
  ]);
  expect(waits(100)).toEqual([
    ["", "start"],
    ["These laps stay hi", "blank"], // one of them is lap 4
  ]);
  expect(waits(361)[1]).toEqual(["", "walls"]);
  at(0);
  V.starts[0] = 1; // the season's starts are no secret
  expect(early("starts")).toBe("");
  V.starts[0] = 0;
  hide();
  expect([early("starts"), early("pedals")]).toEqual(["", ""]);
});

test("the review shows its picture from lap 1 on, and its words after the flag", async () => {
  await show(RACE);
  at(10);
  expect([early("review"), picture("review")]).toEqual(["Results stay hidden until the flag", "blank"]);
  at(100);
  expect([early("review"), picture("review")]).toEqual(["Results stay hidden until the flag", "loom"]);
  at(R.TE);
  expect([early("review"), picture("review")]).toEqual(["", "loom"]);
});

test("the forecast is made from the grid, so a practice and a qualifying keep it back", async () => {
  await show(RACE, named("Practice 1"));
  expect(early("prediction")).not.toBe("");
  at(R.TE);
  expect(early("prediction")).not.toBe(""); // the grid comes later in the weekend
  await show(RACE, { parts: [0], ...named("Qualifying") });
  expect([early("prediction"), early("quali")]).toEqual([
    "The chances stay hidden: they give the grid away",
    "Results stay hidden until the flag",
  ]);
  at(R.TE);
  expect([early("prediction"), early("quali")]).toEqual(["", ""]);
  await show(RACE);
  expect([early("prediction"), early("quali")]).toEqual(["", ""]);
});

test("the championship ends before the race on screen, in the figure, on the bar and when it plays", async () => {
  await show(RACE);
  points(["Test", "Now"]);
  const lines = () => (SCR.standings.r(1000, 500, V.standings).match(/<path[^>]*fill="none"/g) ?? []).map(p => p.split("L").length);
  expect([picture("standings"), early("standings")]).toEqual(["season", ""]);
  expect(lines()).toEqual([1, 1]); // points after one weekend
  round(2);
  expect(V.standings[0]).toBe(1);
  jump(1);
  expect(V.standings[0]).toBe(1);
  hide();
  expect(lines()).toEqual([2, 2]);
  round(2);
  expect(V.standings[0]).toBe(2);
  go("standings");
  const slider = () => +document.querySelector<HTMLInputElement>('[data-ck="standings"][type="range"]')!.value;
  expect(slider()).toBe(2);
  hide();
  expect([V.standings[0], slider()]).toEqual([1, 1]);
  points(["Now"]); // the first race of a season: there is nothing before it
  expect([picture("standings"), early("standings")]).toEqual(["blank", "Results stay hidden until the flag"]);
});

test("four panels cover the figure and leave its sentence out", async () => {
  await show(RACE);
  const four = $("#four")!;
  layout("four");
  const pick = $<HTMLSelectElement>("[data-p4]", four)!;
  pick.value = "review";
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return this.matches(".fig") ? 500 : 0;
    },
  });
  pick.dispatchEvent(new Event("change", { bubbles: true }));
  const says = () => [$("header p", four)!.textContent, $(".fig", four)!.textContent];
  expect(says()).toEqual(["", "Results stay hidden until the flagShow them"]);
  at(R.TE);
  figure();
  expect(says()[0]).toBe("Aaa went from 1st to 2nd.");
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
  go("replay");
});

test("the names in the trace do not tell who will stop", async () => {
  await show([...RACE, car("CCC", 3, 92, 4, { status: "Retired", place: [3, 3, 3, 3] }), ...Array.from({ length: 4 }, (_, i) => car("DEFG"[i].repeat(3), 4 + i, 93 + i, 12, { place: Array(12).fill(4 + i) }))]);
  const names = () => [...SCR.trace.r(1000, 500, [1, 12, 1, 100]).matchAll(/class="(?:hi)?">([A-Z]{3})</g)].map(m => m[1]).sort();
  at(200);
  expect(names()).toContain("CCC");
  hide();
  expect(names()).not.toContain("CCC"); // the whole race is on show, and it stopped long before the end
});

test("the choice is kept the moment it is made", async () => {
  await show(RACE);
  localStorage.setItem("racecraft:v2", '{"sel":"AAA","set":{"mph":true,"rate":5}}');
  hide();
  expect(kept()).toEqual({ sel: "AAA", set: { mph: true, rate: 5, hide: false } });
});
