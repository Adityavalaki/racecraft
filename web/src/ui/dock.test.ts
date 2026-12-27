/* The bar, and the sentences about the clock, on the real page. */
import { beforeEach, expect, test, vi } from "vitest";
import { at, named, plain, show } from "../testing/page";
import { car } from "../testing/replay";
import { api } from "../api";
import { lacks } from "../race/ask";
import { R, S } from "../race/engine";
import { behind, pair } from "../views/parts";
import * as dock from "./dock";
import { raceOnly } from "./view";

const said = () => dock.MOM.map(m => plain(m.s));

beforeEach(() => {
  S.sel = S.riv = "";
  S.hide = false;
  S.cur = "replay";
});

test("the turning points of a race end with its winner, and a live one has none yet", async () => {
  const cars = [
    car("AAA", 1, 100, 5, { position: 1, place: [2, 2, 1, 1, 1] }),
    car("BBB", 2, 101, 5, { position: 2, place: [1, 1, 2, 2, 2] }),
    car("CCC", 3, 100, 2, { status: "Retired", stopped: 150 }),
  ];
  await show(cars);
  expect(said()[0]).toBe("Lights out in Testville");
  expect(said()).toContain("Aaa takes the lead");
  expect(said()).toContain("Ccc is out of the race");
  expect(said().at(-1)).toBe("Aaa wins in Testville");
  await show(cars, { session_key: "live", laps: 50 });
  expect(said().join()).not.toMatch(/wins/);
  expect(dock.until()).toBe(R.end);
});

test("the turning points of a qualifying: the fastest of each part, who has to go, and pole", async () => {
  const code = (i: number) => String.fromCharCode(65 + i).repeat(3);
  await show(
    Array.from({ length: 13 }, (_, i) =>
      car(code(i), null, 100, 3, { position: i + 1, time: [80 + i, 79 + i, 78 + i], runs: [[0, 300]] }),
    ),
    { parts: [0, 150, 250], ...named("Qualifying") },
  );
  expect(said()).toEqual([
    "Qualifying in Testville begins",
    "Aaa is fastest with 1:20.000",
    "Part 2 begins without Mmm",
    "Aaa is fastest with 1:19.000",
    "Part 3 begins without Kkk and Lll",
    "Aaa is fastest with 1:18.000",
    "Aaa takes pole in Testville",
  ]);
});

test("the replay runs until the last car is home", async () => {
  await show([car("AAA", 1, 100, 3, { position: 1 }), car("BBB", 2, 110, 3, { position: 2 })]);
  expect([R.TE, dock.until()]).toEqual([300, 336]);
  S.t = 310;
  dock.play(true);
  expect(S.t).toBe(310); // the winner is home, BBB is not
  S.t = 336;
  dock.play(true);
  expect(S.t).toBe(0);
  dock.play(false);
});

test("two cars in one sentence, where nobody races", async () => {
  const cars = [
      car("AAA", null, 88, 3, { position: 1 }),
      car("BBB", null, 90, 3, { position: 2 }),
      car("CCC", null, 90, 3, { position: 3, time: [90, 90, 90], start: [1, 91, 181], end: [91, 181, 271] }),
      car("DDD", null, 95, 2, { position: 4, time: [null, null] }),
    ],
    say = (a: string, b: string) => plain(pair(a, b));
  await show(cars, named("Practice 1"));
  at(2);
  expect(say("AAA", "BBB")).toBe("Practice 1 in Testville");
  at(50);
  expect(say("AAA", "BBB")).toBe("Aaa and Bbb have no time yet");
  at(89);
  expect(say("AAA", "BBB")).toBe("Aaa is 1st, Bbb has no time yet");
  at(200);
  expect(say("AAA", "BBB")).toBe("Aaa is fastest, 2.000 s ahead of Bbb");
  expect(say("BBB", "AAA")).toBe("Bbb is 2.000 s slower than Aaa");
  expect(say("BBB", "CCC")).toBe("Bbb and Ccc are equally fast");
  S.sel = "BBB";
  expect(at(200).map(o => behind(o, 2))).toEqual(["−2.000", "0.000", "+0.000", "No time"]);
  await show(cars, { parts: [0], ...named("Qualifying") });
  at(R.TE);
  expect(say("AAA", "BBB")).toBe("Aaa takes pole ahead of Bbb");
  expect(say("BBB", "AAA")).toBe("Bbb comes 2nd, Aaa 1st");
  expect(say("AAA", "DDD")).toBe("Aaa is 1st, Ddd set no time");
});

test("what is about a race says so in a practice, and asks nobody for it", async () => {
  const asked = vi.spyOn(api, "pitWindows");
  await show([car("AAA", null, 88, 3)], named("Practice 1"));
  const about = (screen: string) => {
    S.cur = screen;
    return raceOnly();
  };
  expect(["replay", "strategy", "review", "starts"].map(about)).toEqual([0, 2, 2, 1]); // 1: only its picture
  expect(lacks("win")).toBe("Pit stops are planned for a race only.");
  expect(lacks("review")).toBe("The review is about a race, from the grid to the flag.");
  expect(asked).not.toHaveBeenCalled();
  await show([car("AAA", 1, 88, 3)]);
  expect(["strategy", "review", "starts"].map(about)).toEqual([0, 0, 0]);
});
