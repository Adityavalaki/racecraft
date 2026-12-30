import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearAnswers } from "../api";
import { car, replay } from "../testing/replay";
import { fresh, lacks, onAnswer } from "./ask";
import { R, S, rank, take } from "./engine";
import { build } from "./race";

/** Requests that wait until the test answers them. */
let asked: { url: string; answer: (body: unknown, status?: number) => Promise<void> }[] = [];
const standings = (code: string) => ({
  drivers: [{ abbreviation: code, full_name: code, team_name: "A", team_color: "ff0000", points: 25, wins: 1, podiums: 1, points_by_round: [25] }],
  constructors: [],
  rounds: [{ event_name: "Test Grand Prix" }],
});
const open = (key: string) => fresh(take(build(replay([car("AAA", 1, 90, 5), car("BBB", 2, 91, 5)], { session_key: key }))));

beforeEach(() => {
  vi.useFakeTimers();
  clearAnswers();
  asked = [];
  vi.stubGlobal("fetch", (url: string) =>
    new Promise((done) =>
      asked.push({ url, answer: async (body, status = 200) => {
        done(new Response(JSON.stringify(body), { status }));
        await vi.advanceTimersByTimeAsync(1);
      } })));
});
afterEach(() => {
  open("2026_01_FP1"); // ends whatever a test left open
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("an answer is asked for once, waited for with a sentence, and then it is here", async () => {
  open("2026_20_R");
  const told = vi.fn();
  onAnswer(told);
  expect(lacks("standings")).toBe("Adding up the season.");
  expect(lacks("standings")).toBe("Adding up the season.");
  expect(asked.map((q) => q.url)).toEqual(["/api/sessions/2026_20_R/standings?moment=after"]);
  await asked[0].answer(standings("AAA"));
  expect(lacks("standings")).toBe("");
  expect(R.stand[0][0]).toBe("AAA");
  expect(told).toHaveBeenCalledOnce();
});

test("what the server refuses is said in its own words, and not asked again", async () => {
  open("2026_20_R");
  lacks("win");
  await asked[0].answer({ detail: "no tyre wear measured for this race yet" }, 422);
  expect(lacks("win")).toBe("No tyre wear measured for this race yet.");
  await vi.advanceTimersByTimeAsync(1000);
  expect(asked).toHaveLength(1);
});

test("an answer with nothing in it says why", async () => {
  open("2026_01_FP1");
  lacks("standings");
  await asked[0].answer({ drivers: [], constructors: [], rounds: [], notes: ["no Grand Prix has been run yet"] });
  expect(lacks("standings")).toBe("No Grand Prix has been run yet.");
});

test("a server that fails is asked again after a while", async () => {
  open("2026_20_R");
  lacks("insight");
  await asked[0].answer({ detail: "Internal Server Error" }, 500);
  expect(lacks("insight")).toBe("That did not work. Trying again.");
  await vi.advanceTimersByTimeAsync(5000);
  expect(lacks("insight")).toBe("Measuring how the tyres wear.");
});

test("what a plan is made from comes with the tyre sets, or without them when there are none", async () => {
  const wear = { degradation_curve: [{ compound: "SOFT", points: [] }] },
    last = () => asked.at(-1)!.url.split("/").at(-1);
  open("2026_20_R");
  lacks("insight");
  expect(asked.map((q) => q.url.split("/")[4].split("?")[0])).toEqual(["insight", "tyre-sets"]);
  await asked[0].answer(wear);
  expect(lacks("insight")).toBe("Measuring how the tyres wear.");
  await asked[1].answer({ cars: [{ driver: "AAA", at_start: { SOFT: { new: 1, used: [{ laps: 3 }] } } }] });
  expect(lacks("insight")).toBe("");
  expect(R.sets.AAA.SOFT).toEqual([1, [3]]);

  open("2026_19_R");
  lacks("insight");
  await asked[3].answer({ detail: "Internal Server Error" }, 500);
  await asked[2].answer(wear);
  expect(lacks("insight")).toBe("");
  await vi.advanceTimersByTimeAsync(5000); // no screen looks for the sets, and still they are asked for again
  expect(last()).toBe("tyre-sets");
  expect(asked.filter((q) => q.url.includes("2026_19_R/tyre-sets"))).toHaveLength(2);
});

test("an answer for the session before does not land on the next one", async () => {
  open("2026_20_R");
  lacks("standings");
  open("2026_19_R");
  await asked[0].answer(standings("AAA"));
  expect(R.stand).toEqual([]);
  expect(lacks("standings")).toBe("Adding up the season.");
});

test("what a stop costs is asked lap by lap, with an earlier lap's answer until the new one is in", async () => {
  open("2026_20_R");
  expect(lacks("win")).toBe("Working out what a stop costs.");
  await asked[0].answer({ cars: [], model: { pit_loss_s: 20 } });
  expect(lacks("win")).toBe("");
  S.t = 200; // two laps done
  rank();
  expect(lacks("win")).toBe("");
  expect(asked.map((q) => q.url.split("?")[1])).toEqual(["t=3600.50", "t=3780.50"]);
});

test("a stop changes what the next one costs: it is asked again in the middle of the lap", async () => {
  fresh(take(build(replay([car("AAA", 1, 90, 5), car("BBB", 2, 91, 5, { pit: [2] })], { session_key: "2026_20_R" }))));
  for (const [i, t] of [181, 190, 200].entries()) { // BBB comes in after 182 seconds
    S.t = t;
    rank();
    lacks("win");
    await asked[i]?.answer({ cars: [], model: { pit_loss_s: 20 } });
  }
  expect(asked.map((q) => q.url.split("?")[1])).toEqual(["t=3780.50", "t=3782.50"]);
});

test("the season is fetched ahead, one after another, the models only when somebody looks", async () => {
  open("2026_20_R");
  await vi.advanceTimersByTimeAsync(1500);
  expect(asked).toHaveLength(1);
  for (let i = 0; i < 8; i++) await asked[i].answer({ drivers: i == 6 ? { both: [] } : [], cars: [], teams: [], pairs: [], constructors: [] });
  expect(asked.map((q) => q.url.split("/")[4].split("?")[0])).toEqual(
    ["qualifying", "tyre-sets", "standings", "title", "pit-crews", "teammates", "starts", "race-review"]);
});

test("a live session asks the season's questions about the newest session on this computer", async () => {
  const live = (newest?: string) => fresh(take(build(replay([car("AAA", 1, 90, 5), car("BBB", 2, 91, 5)], { session_key: "live" }))), newest); // round 20
  live();
  expect(lacks("standings")).toBe("There is nothing of this season on this computer yet.");
  expect(lacks("review")).toBe("The review comes after the race, once it is on this computer.");
  open("2026_01_R");
  live("2026_19_R");
  expect(lacks("prediction")).toBe("The forecast needs this weekend's practice or qualifying, and it is not on this computer yet.");
  expect(asked).toHaveLength(0);
  lacks("standings");
  open("2026_01_R");
  live("2026_20_Q");
  lacks("standings"); // as they stood before this race
  lacks("prediction");
  lacks("sets"); // of the cars that are on the track now
  expect(asked.map((q) => q.url.replace("/api/sessions/", ""))).toEqual([
    "2026_19_R/standings?moment=after",
    "2026_20_Q/standings?moment=before",
    expect.stringMatching(/^2026_20_Q\/prediction/),
    "live/tyre-sets",
  ]);
});
