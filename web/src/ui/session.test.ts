/* Which session comes up, one that is still going on, and the download: what the page does with the server's answers. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { version } from "../../package.json";
import "../testing/markup";
import { car, replay } from "../testing/replay";
import { HttpError, api, type LiveStatus, type SessionSummary, type SyncItem, type SyncStatus } from "../api";
import { R, S } from "../race/engine";
import { $, $$ } from "../views/parts";
import { play, seek, setRate } from "./dock";
import * as first from "./first";
import { SESSIONS, best, lists, look, open } from "./session";
import { openSet } from "./settings";

const row = (session_key: string, session: string): SessionSummary => ({
    session_key,
    session,
    year: 2026,
    round: 20,
    event_name: "Test Grand Prix",
    location: "Testville",
    session_name: session,
    date_utc: "2026-11-08 17:00:00",
    total_laps: null,
  }),
  item = (name: string, state: SyncItem["state"], round = 20) =>
    ({ season: 2026, round, event: "Test Grand Prix", name, state }) as SyncItem,
  sync = (state: SyncStatus["state"], items: SyncItem[] = [], more: Partial<SyncStatus> = {}): SyncStatus => {
    const counts: Record<string, number> = {};
    for (const i of items) counts[i.state] = (counts[i.state] ?? 0) + 1;
    return {
      state,
      items,
      counts,
      weekends: [],
      to_fetch: items.length,
      current: null,
      started_at: "a",
      finished_at: null,
      error: null,
      topped_up: 0,
      ...more,
    };
  },
  cars = (laps: number) => [car("AAA", 1, 100, laps), car("BBB", 2, 101, laps)],
  /** a live session that is so many seconds old */
  live = (end: number) => replay(cars(1), { session_key: "live", end, laps: 50 }),
  pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(api, "calendar").mockResolvedValue({ seasons: [], outlines: {} });
  vi.spyOn(api, "liveAttach").mockResolvedValue({} as never);
  vi.spyOn(api, "sessions").mockResolvedValue([]);
  vi.spyOn(api, "dataChoice").mockResolvedValue({ choice: null, ask: true });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("what is live comes first, then the newest race, then whatever there is", async () => {
  const has = async (...rows: SessionSummary[]) => {
    vi.mocked(api.sessions).mockResolvedValue(rows);
    await lists();
    return best();
  };
  expect(await has(row("2026_23_FP1", "FP1"), row("2026_22_R", "R"), row("2026_21_R", "R"))).toEqual([
    "2026_22_R",
    "2026_21_R",
    "2026_23_FP1",
  ]);
  expect((await has(row("live", "FP2"), row("2026_22_R", "R")))[0]).toBe("live");
  expect(await has(row("2026_01_FP1", "FP1"))).toEqual(["2026_01_FP1"]);
  expect(await has()).toEqual([]);
});

/* ---------- the first start, on a computer without anything (it comes before every session of this file) */
test("without any data the first start asks how much, says why it does not come, and waits for the first session", async () => {
  const words = () => $("#first p[role]")!.textContent!,
    next = () => $<HTMLButtonElement>("#ft-n")!,
    on = () => {
      next().click();
      return pass(0);
    };
  expect(R).toBeUndefined();
  vi.spyOn(api, "syncStatus").mockResolvedValue(sync("idle"));
  const choose = vi.spyOn(api, "chooseData").mockRejectedValueOnce(new Error("The disk is full."));
  await first.open();
  expect($("#first h2")!.textContent).toBe("Light or dark?");
  await on();
  expect($$("[data-fp]").map(b => b.dataset.fp)).toEqual(["last5", "season", "everything"]);
  $("#fp-last5")!.click();
  await on();
  expect(choose).toHaveBeenCalledWith("last5");
  expect(words()).toMatch(/^That did not work: The disk is full\./);
  expect(next().disabled).toBe(true);

  choose.mockResolvedValue(sync("running", [item("Practice 1", "ingesting"), item("Race", "pending")]));
  $("#ft-a")!.click();
  await pass(0);
  first.renew();
  expect(words()).toMatch(/^Test 2026 comes first\./);
  expect($$("#first dd").map(d => d.textContent)).toEqual(["is arriving", "comes after that"]);

  vi.mocked(api.syncStatus).mockResolvedValue(
    sync("running", [item("Practice 1", "written"), item("Race", "pending")]),
  );
  vi.mocked(api.sessions).mockResolvedValue([row("2026_20_FP1", "FP1")]);
  vi.spyOn(api, "replay").mockResolvedValue(replay(cars(3), { session_key: "2026_20_FP1" }));
  look(0);
  await pass(10);
  expect(SESSIONS).toHaveLength(1);
  expect(next().disabled).toBe(false);
  next().click(); // twice, as one does when nothing seems to happen
  await on();
  expect(R.id).toBe("2026_20_FP1");
  expect($$("[data-fd]").map(b => b.textContent)).toEqual(["Aaa", "Bbb"]);
  await on();
  expect($<HTMLDialogElement>("#first")!.open).toBe(false);
});

/* ---------- a session on screen */
test("the answer for a session that nobody waits for any more is not shown", async () => {
  let late = (_: ReturnType<typeof replay>) => {};
  vi.spyOn(api, "replay").mockImplementation(id =>
    id == "2026_01_R" ? new Promise(done => (late = done)) : Promise.resolve(replay(cars(3), { session_key: id })),
  );
  const slow = open("2026_01_R");
  await pass(0);
  expect(await open("2026_02_R")).toBe(true);
  late(replay(cars(3), { session_key: "2026_01_R" }));
  expect(await slow).toBe(false);
  expect(R.id).toBe("2026_02_R");
  vi.mocked(api.replay).mockRejectedValue(new Error("No such session"));
  await expect(open("2026_03_R")).rejects.toThrow("No such session");
  expect(R.id).toBe("2026_02_R");
});

test("a live session is read again and again, and the clock rides behind it until somebody moves it", async () => {
  const read = vi.spyOn(api, "replay").mockResolvedValue(live(100)),
    button = () => $("#clock button")!,
    seen = () => [R.end, S.t, button().textContent];
  setRate(5);
  await open("live");
  expect([S.on, S.rate]).toEqual([true, 1]); // faster than life there is nothing to see
  S.on = false; // holds the clock, so that the seconds can be counted
  expect(api.liveAttach).toHaveBeenCalledTimes(1);
  expect(seen()).toEqual([100, 84, "Live"]);
  read.mockRejectedValueOnce(new Error("The server is busy"));
  await pass(10_000);
  expect(seen()).toEqual([100, 84, "Live"]); // what was there stays
  read.mockResolvedValue(live(130));
  await pass(10_000);
  expect(seen()).toEqual([130, 108, "Live"]); // the news took 20 seconds, so the clock stays 22 behind
  seek(20);
  read.mockResolvedValue(live(160));
  await pass(10_000);
  expect(seen()).toEqual([160, 20, "Go live"]);
  button().click();
  expect([S.on, ...seen()]).toEqual([true, 160, 148, "Live"]);
  play(false);
  expect(seen()).toEqual([160, 148, "Go live"]);
  await pass(100_000);
  expect(seen()).toEqual([160, 148, "Waiting"]); // nothing new for a while
  read.mockResolvedValue(replay(cars(3), { session_key: "2026_02_R" }));
  await open("2026_02_R");
  const n = read.mock.calls.length;
  await pass(30_000);
  expect(read).toHaveBeenCalledTimes(n); // nothing to read again in a session that is over
});

test("a session that is live is offered once, as soon as there is something to see", async () => {
  const toast = $("#toast")!,
    said = async () => {
      toast.textContent = "";
      look(0);
      await pass(10);
      return toast.textContent;
    },
    read = vi.spyOn(api, "replay").mockRejectedValue(new HttpError("Nobody is on the track yet", 409)),
    on = vi.spyOn(api, "live").mockResolvedValue({ now: true } as LiveStatus);
  vi.spyOn(api, "syncStatus").mockResolvedValue(sync("idle"));
  vi.mocked(api.sessions).mockResolvedValue([row("live", "Race")]);
  expect(await said()).toBe("");
  read.mockResolvedValue(live(100));
  expect(await said()).toBe("Race is live nowWatch");
  expect(await said()).toBe("");
  on.mockResolvedValue({ now: false } as LiveStatus);
  expect(await said()).toBe(""); // it is over
  on.mockResolvedValue({ now: true } as LiveStatus);
  expect(await said()).toBe("Race is live nowWatch");
  $("#toast button")!.click();
  await pass(10);
  expect(R.live).toBe(true);
  read.mockResolvedValue(replay(cars(3), { session_key: "2026_02_R" }));
  await open("2026_02_R");
});

/* ---------- what the settings say about the download */
test("the settings name what is coming, what did not come and what nobody has yet", async () => {
  const said = async (s: SyncStatus) => {
    vi.spyOn(api, "syncStatus").mockResolvedValue(s);
    look(0);
    await pass(10);
    return $("#sb [role=status]")!.textContent;
  };
  openSet("data");
  expect(await said(sync("planning"))).toBe("Looking for what there is.");
  expect(
    await said(sync("running", [item("Race", "ingesting"), item("Sprint", "pending"), item("Race", "pending", 19)])),
  ).toBe("Test 2026, race, is arriving. 2 more to come.");
  expect(await said(sync("running", [item("Race", "ingesting")]))).toBe(
    "Test 2026, race, is arriving. It is the last one.",
  );
  expect(await said(sync("done", [item("Race", "written")]))).toBe("Everything you chose is here.");
  expect(await said(sync("done", [item("Race", "failed"), item("Sprint", "locked"), item("Qualifying", "busy")]))).toBe(
    "No free source has 1 session yet. 1 session did not come. Another program is fetching 1 session. Racecraft asks again each time.",
  );
  expect(await said(sync("failed", [], { error: "no connection" }))).toBe("The last download stopped: no connection");
  $<HTMLDialogElement>("#set")!.close();
});

test("About says which version this is, and its links leave this window alone", () => {
  openSet("about");
  expect($("#sb h4")!.textContent).toBe(`Racecraft ${version}`);
  const links = $$<HTMLAnchorElement>("#sb a");
  expect(links.map(a => a.href.replace(/^.*racecraft/, ""))).toEqual(["/issues/new/choose", "/releases/latest"]);
  expect(links.every(a => a.target == "_blank" && a.relList.contains("noopener"))).toBe(true);
  $<HTMLDialogElement>("#set")!.close();
});

test("new sessions are said once, and the lists are read again only then", async () => {
  const toast = $("#toast")!,
    status = vi.spyOn(api, "syncStatus"),
    after = async (s: SyncStatus) => {
      toast.textContent = "";
      vi.mocked(api.sessions).mockClear();
      status.mockResolvedValue(s);
      look(0);
      await pass(10);
      return [toast.textContent, vi.mocked(api.sessions).mock.calls.length];
    },
    race = item("Race", "written");
  await after(sync("running", [], { started_at: "b" }));
  expect(await after(sync("running", [race], { started_at: "b" }))).toEqual(["A new session is here", 1]);
  expect(await after(sync("running", [race], { started_at: "b" }))).toEqual(["", 0]);
  expect(await after(sync("done", [race], { started_at: "b", finished_at: "c", topped_up: 2 }))).toEqual(["", 1]);
  expect(await after(sync("done", [race], { started_at: "b", finished_at: "c", topped_up: 2 }))).toEqual(["", 0]);
});

test("the race on screen gets the result that arrives later, and goes on from where it is", async () => {
  const status = vi.spyOn(api, "syncStatus"),
    read = vi.spyOn(api, "replay").mockImplementation(async id => replay(cars(3), { session_key: id })),
    after = async (finished_at: string, topped_up: number) => {
      const old = R;
      status.mockResolvedValue(sync("done", [], { started_at: "d", finished_at, topped_up }));
      look(0);
      await pass(10);
      return R != old;
    };
  await open("2026_02_R");
  seek(20);
  expect(await after("e", 0)).toBe(false);
  expect(await after("f", 1)).toBe(true);
  expect([R.id, S.t]).toEqual(["2026_02_R", 20]);
  let late = (_: ReturnType<typeof replay>) => {};
  read.mockImplementationOnce(() => new Promise(done => (late = done)));
  await after("g", 1);
  await open("2026_03_R");
  late(replay(cars(3), { session_key: "2026_02_R" }));
  await pass(10);
  expect(R.id).toBe("2026_03_R"); // somebody opened another one meanwhile
});
