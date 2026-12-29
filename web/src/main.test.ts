/* The start of the page, from the first lamp to the first session. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { car, replay } from "./testing/replay";
import type { SessionSummary } from "./api";

vi.setConfig({ testTimeout: 20_000 }); // every test brings up the whole page, some of them many times

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms),
  $ = (q: string) => document.querySelector<HTMLElement>(q);

/** Starts the page anew. trouble: what the server says instead of a session, with the status; without one it is not even there. */
async function start(rows: string[], search = "", trouble: (id: string) => [string, number?] | false = () => false) {
  vi.resetModules();
  vi.clearAllTimers();
  history.replaceState(null, "", "/" + search);
  await import("./testing/markup");
  const { HttpError, api } = await import("./api"),
    asked: string[] = [];
  vi.spyOn(api, "calendar").mockResolvedValue({ seasons: [], outlines: {} });
  vi.spyOn(api, "sessions").mockResolvedValue(rows.map(k => ({ session_key: k, session: "R" }) as SessionSummary));
  vi.spyOn(api, "dataChoice").mockResolvedValue({ choice: "season", ask: false });
  vi.spyOn(api, "syncStatus").mockRejectedValue(new Error("not now"));
  vi.spyOn(api, "replay").mockImplementation(async id => {
    asked.push(id);
    const no = trouble(id);
    if (no) throw no[1] ? new HttpError(no[0], no[1]) : new Error(no[0]);
    return replay([car("AAA", 1, 100, 3), car("BBB", 2, 101, 3)], { session_key: id });
  });
  await import("./main");
  await pass(100);
  return { E: await import("./race/engine"), asked };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  localStorage.setItem("racecraft:v2", '{"first":1,"cur":"timing","sel":"BBB"}');
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

test("the newest race comes up with your driver and your last screen; one the server refuses is passed over", async () => {
  const { E, asked } = await start(["2026_23_R", "2026_22_R"], "", id => id == "2026_23_R" && ["Not this one", 409]);
  expect(asked).toEqual(["2026_23_R", "2026_22_R"]);
  expect(E.R.id).toBe("2026_22_R");
  expect(E.S).toMatchObject({ sel: "BBB", cur: "timing" });
  await pass(3000);
  expect($("#lights")).toBeNull();
  expect($("#app")!.inert).toBe(false);
  expect(E.S.on).toBe(true); // it plays
});

test("a session the server cannot read is asked for twice, and then the next one comes up", async () => {
  const { E, asked } = await start(["2026_23_R", "2026_22_R"], "", id => id == "2026_23_R" && ["It broke", 500]);
  expect([E.R, $("#lights p")!.textContent]).toEqual([undefined, "It broke"]);
  await pass(2000);
  expect(asked).toEqual(["2026_23_R", "2026_23_R", "2026_22_R"]);
  expect(E.R.id).toBe("2026_22_R");
});

test("it comes up on every screen that was open the last time", async () => {
  const { ALL } = await import("./views");
  for (const cur of ALL) {
    localStorage.setItem("racecraft:v2", JSON.stringify({ first: 1, cur }));
    const { E } = await start(["2026_23_R"]);
    expect([cur, E.R?.id, E.S.cur, $("#toast")!.textContent]).toEqual([cur, "2026_23_R", cur, ""]);
  }
});

test("a server that is not there yet is asked again, and its words stand under the lamps", async () => {
  let up = false;
  const { E, asked } = await start(["2026_23_R", "2026_22_R"], "", () => !up && ["No answer from Racecraft"]);
  expect(E.R).toBeUndefined();
  expect($("#lights p")!.textContent).toBe("No answer from Racecraft");
  up = true;
  await pass(2000);
  expect(E.R.id).toBe("2026_23_R");
  expect(asked).toEqual(["2026_23_R", "2026_23_R"]);
});

test("a window of its own shows one screen, with the session of its address if that is one", async () => {
  const { E } = await start(["2026_23_R"], "?feature=strategy&session=2026_05_R");
  expect(E.R.id).toBe("2026_05_R");
  expect(E.S.cur).toBe("strategy");
  expect(document.title).toBe("Strategy · Racecraft");
  expect($("#ow")!.hidden).toBe(true);
  expect((await start(["2026_23_R"], "?feature=strategy&session=../../x")).E.R.id).toBe("2026_23_R");
  expect((await start(["2026_23_R"], "?feature=nothing")).E.S.cur).toBe("timing"); // the main window after all
});
