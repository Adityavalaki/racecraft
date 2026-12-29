/* The main window and the ones beside it: the real page at one end of the channel, this test at the other. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FakeChannel } from "../testing/fakeChannel";
import { car, replay } from "../testing/replay";

vi.stubGlobal("BroadcastChannel", FakeChannel);
let other: FakeChannel,
  heard: Record<string, unknown>[] = [];
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms),
  say = (word: unknown) => {
    other.postMessage(word);
    return pass();
  },
  cars = () => [car("AAA", 1, 100, 5), car("BBB", 2, 101, 5), car("CCC", 3, 102, 5)];

/** The page from its first line on: the main window, or one that shows a single screen. */
async function page(search = "") {
  vi.resetModules();
  vi.clearAllTimers();
  FakeChannel.reset();
  history.replaceState(null, "", "/" + search);
  other = new FakeChannel("racecraft");
  heard = [];
  other.onmessage = e => heard.push(e.data);
  const { show } = await import("../testing/page"),
    { api } = await import("../api");
  await import("./windows");
  await pass();
  const first = heard;
  heard = [];
  await show(cars());
  return {
    first,
    api,
    E: await import("../race/engine"),
    dock: await import("./dock"),
    panel: await import("./panel"),
    windows: await import("./windows"),
    LOOK: (await import("./look")).LOOK,
    toast: () => document.querySelector<HTMLElement>("#toast")!,
  };
}
const STATE = {
  kind: "state",
  id: "2026_20_R",
  t: 120,
  on: true,
  rate: 5,
  sel: "CCC",
  riv: "AAA",
  hide: true,
  mph: true,
  dark: true,
  cb: false,
  replay: [1, 2, 1],
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

test("the main window tells one that opens where the replay is, then only what changes", async () => {
  const { E, dock } = await page();
  dock.seek(50);
  await pass(1000);
  expect(heard).toEqual([]); // nobody is listening
  await say({ kind: "hello" });
  expect(heard).toHaveLength(1);
  expect(heard[0]).toMatchObject({ kind: "state", id: "2026_20_R", t: 50, on: false, rate: 1, sel: "AAA", riv: "BBB" });
  await pass(400);
  const n = heard.length;
  await pass(5000);
  expect(heard).toHaveLength(n);
  E.S.sel = "CCC";
  dock.setRate(10);
  await pass(400);
  expect(heard.at(-1)).toMatchObject({ rate: 10, sel: "CCC" });
});

test("the main window does what another one asks for, and nothing that makes no sense", async () => {
  const { E } = await page();
  await say({ kind: "ask", t: 200, sel: "BBB", riv: "CCC" });
  expect(E.S).toMatchObject({ t: 200, sel: "BBB", riv: "CCC" });
  await say({ kind: "press", code: "Space", shift: false });
  expect(E.S.on).toBe(true);
  for (const m of [
    null,
    "seek",
    { kind: "ask", t: 200, sel: "XXX", riv: "AAA" },
    { kind: "ask", t: 200, sel: "AAA", riv: "AAA" },
    { kind: "ask", t: "soon", sel: "constructor", riv: "toString" },
    { kind: "press", code: "constructor" },
    { kind: "state", t: 1 },
  ])
    await say(m);
  expect(E.S).toMatchObject({ t: 200, sel: "BBB", riv: "CCC", on: true });
});

test("the main window says when it comes and when it goes", async () => {
  const { first } = await page();
  expect(first).toEqual([{ kind: "call" }]);
  dispatchEvent(new Event("pagehide"));
  await pass();
  expect(heard.at(-1)).toEqual({ kind: "gone" });
});

test("a second window follows the clock, the drivers, the look and the choices of the replay", async () => {
  const { E, LOOK, panel, first } = await page("?feature=trace");
  expect(first).toEqual([]);
  await say(STATE);
  expect(E.S).toMatchObject({ t: 120, on: true, rate: 5, sel: "CCC", riv: "AAA", hide: true, mph: true });
  expect(LOOK.dark).toBe(true);
  expect(E.V.replay).toEqual([1, 2, 1]);
  await say({ ...STATE, t: 121 });
  expect(E.S.t).toBe(120); // it is playing itself: a second at this speed is no reason to jump
  await say({ ...STATE, on: false, t: 121 });
  expect(E.S).toMatchObject({ t: 121, on: false });
  panel.choose("replay", 0, 0); // chosen here: it stays until the main window chooses something else
  await say({ ...STATE, t: 300 });
  expect(E.V.replay).toEqual([0, 2, 1]);
  await say({ ...STATE, t: 300, replay: [2, 2, 1] });
  expect(E.V.replay).toEqual([2, 2, 1]);
  expect(heard).toEqual([]); // it took all of it over and asked for nothing
});

test("a second window goes along to another session", async () => {
  const { E, api } = await page("?feature=trace");
  vi.mocked(api.replay).mockImplementation(async id => replay(cars(), { session_key: id }));
  await say({ ...STATE, id: "2026_19_R", t: 77, on: false });
  await pass(50);
  expect(E.R.id).toBe("2026_19_R");
  expect(E.S.t).toBe(77);
});

test("a second window goes to the session the main one went on to while it was opening another", async () => {
  const { E, api } = await page("?feature=trace");
  let ready = () => {};
  vi.mocked(api.replay).mockImplementation(async id => {
    if (id == "2026_18_R") await new Promise<void>(done => (ready = done));
    return replay(cars(), { session_key: id });
  });
  await say({ ...STATE, id: "2026_18_R", on: false });
  await say({ ...STATE, id: "2026_19_R", t: 77, on: false });
  ready();
  await pass(50);
  expect([E.R.id, E.S.t]).toEqual(["2026_19_R", 77]);
});

test("out of sight the main window keeps the clock for the others, as long as one is there", async () => {
  const { E, dock } = await page(),
    sight = (hidden: boolean) => {
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      document.dispatchEvent(new Event("visibilitychange"));
      return pass();
    },
    /** how far the replay gets in ten seconds out of sight */
    away = async () => {
      await sight(true);
      const t = E.S.t;
      await pass(10_000);
      await sight(false);
      return Math.round(E.S.t - t);
    };
  dock.setRate(2);
  dock.play(true);
  expect(await away()).toBe(0); // nobody is watching
  other.onmessage = e => e.data.kind == "call" && other.postMessage({ kind: "hello" });
  await say({ kind: "hello" });
  expect(await away()).toBe(20);
  other.onmessage = null; // it is closed
  expect(await away()).toBe(0);
});

test("a second window asks the main one and never moves the replay by itself for long", async () => {
  const { dock, E } = await page("?feature=trace");
  dock.seek(10);
  await pass();
  expect(heard).toEqual([]); // it does not know yet where the main window is
  await say({ ...STATE, on: false });
  dock.seek(200);
  await pass();
  expect(heard).toEqual([{ kind: "ask", t: 200, sel: "CCC", riv: "AAA" }]);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
  await pass();
  expect(heard.at(-1)).toEqual({ kind: "press", code: "Space", shift: false });
  expect(E.S.on).toBe(false); // until the main window says so
});

test("a second window stops and says so when the main one is closed, and goes on when it is back", async () => {
  const { E, toast } = await page("?feature=trace");
  await say(STATE);
  await say({ kind: "gone" });
  expect(E.S.on).toBe(false);
  await pass(60_000);
  expect(toast().dataset.shown).toBe("true");
  expect(toast().textContent).toBe("The main window is closed. This one waits for it");
  await say({ kind: "call" });
  expect(heard).toEqual([{ kind: "hello" }]);
  await say(STATE);
  expect(toast().dataset.shown).toBe("false");
  expect(E.S.on).toBe(true);
});

test("the app makes the window of its own; where there is no app the browser opens it", async () => {
  const { E, windows, toast } = await page(),
    ask = vi.fn(async () => ({ ok: true }) as Response),
    browser = vi.spyOn(window, "open").mockReturnValue(null);
  vi.stubGlobal("fetch", ask);
  E.S.cur = "timing";
  await windows.openWindow();
  expect(ask).toHaveBeenCalledWith("/api/app/window?feature=timing&session=2026_20_R", { method: "POST" });
  expect(browser).not.toHaveBeenCalled();
  ask.mockRejectedValue(new Error("no server"));
  await windows.openWindow();
  expect(browser).toHaveBeenCalledWith("/?feature=timing&session=2026_20_R", "racecraft-timing", expect.any(String));
  expect(toast().textContent).toBe("The browser did not allow another window");
  vi.unstubAllGlobals();
  vi.stubGlobal("BroadcastChannel", FakeChannel);
});
