/* What the sentences claim has to be true of the session on screen. */
import { expect, test, vi } from "vitest";
import { at, named, plain, show } from "../testing/page";
import { FIRST_ROUND, car } from "../testing/replay";
import { R, S, V, sprinted } from "../race/engine";
import { SCR } from "./index";
import { pair } from "./parts";

vi.mock("../race/ask", () => ({ onAnswer: () => {}, fresh: () => {}, lacks: () => "" }));

const say = (k: string, v = V[k]) => plain(SCR[k].say(v)),
  figure = (k: string, v = V[k]) => SCR[k].r(1000, 500, v);

test("a driver without a time in the last part of a qualifying has one from before", async () => {
  const cars = [
    car("AAA", null, 90, 4, { position: 1, runs: [[0, 360]] }),
    car("BBB", null, 91, 3, { position: 2, time: [null, 88, null], runs: [[0, 273]] }), // its only time is from part 2
  ];
  await show(cars, { ...named("Qualifying"), session_key: "2026_20_Q", parts: [0, 150, 300] });
  [S.sel, S.riv] = ["BBB", "AAA"];
  const both = () => [plain(pair("BBB", "AAA")), say("timing")];
  at(310);
  expect(both()).toEqual(["Bbb and Aaa have no time in part 3 yet", "Bbb has no time in part 3 yet."]);
  at(R.TE);
  expect(both()).toEqual(["Bbb set no time in part 3, Aaa is 1st", "Bbb set no time in part 3."]);
  expect(say("driver")).toBe("Test Bbb, no time in part 3, in the garage.");
  at(120); // in the first part only the first car has set one
  expect(both()[0]).toBe("Bbb has no time yet, Aaa is 1st");
});

test("the pedals are those of the best lap only where that lap has telemetry", async () => {
  const lap = (time: number) => ({ ...car("AAA", 1, 90, 3).trace!, lap: 2, time });
  const cars = (first: number) => [
    car("AAA", null, 90, 3, { time: [90, 88, 91], trace: lap(first), runs: [[0, 270]] }),
    car("BBB", null, 91, 3, { time: [91, 89, 92], trace: lap(89), runs: [[0, 273]] }),
  ];
  await show(cars(88), named("Practice 1"));
  [S.sel, S.riv] = ["AAA", "BBB"];
  expect(say("pedals")).toBe("Best lap against best lap, Aaa was 1.00 s quicker than Bbb.");
  await show(cars(90), { ...named("Practice 1"), session_key: "2026_20_FP1" });
  [S.sel, S.riv] = ["AAA", "BBB"];
  expect(say("pedals")).toBe("Lap 2 against lap 2, the fastest with telemetry, Bbb was 1.00 s quicker than Aaa.");
});

test("between the sprint and the race of a weekend the points are those after the sprint", async () => {
  const after = async (name: string, rounds: string[]) => {
    await show([car("AAA", 1, 90, 3), car("BBB", 2, 91, 3)], { ...named(name), session_key: `2026_20_${name[0]}` });
    Object.assign(R, FIRST_ROUND, { rounds });
    at(R.TE);
    return [say("standings", [1, 0, 0, 0]), sprinted(1)];
  };
  expect(await after("Sprint", ["Test"])).toEqual(["Aaa leads by 25 points after the Test sprint.", true]);
  expect(await after("Race", ["Test"])).toEqual(["Aaa leads by 25 points after the Test GP.", false]);
  expect(await after("Qualifying", ["Other"])).toEqual(["Aaa leads by 25 points after the Other GP.", false]);
});

test("a flag stands beside a message only where race control showed one", async () => {
  const flagged = async (flag: string | null, text: string) => {
    await show([car("AAA", 1, 90, 3), car("BBB", 2, 91, 3)], { messages: [[10, 1, "other", null, [], flag, text]] });
    at(20);
    return /<svg/.test(figure("stewards", [0, 0, 0, 0]));
  };
  expect(await flagged(null, "SESSION FINISHED")).toBe(false);
  expect(await flagged(null, "SAFETY CAR DEPLOYED")).toBe(true);
  expect(await flagged("DOUBLE YELLOW", "DOUBLE YELLOW IN TRACK SECTOR 4")).toBe(true);
});
