/* The race shelf on the real page: it waits for the calendar, and the keys reach every session of every race. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { show } from "../testing/page";
import { car } from "../testing/replay";
import { api, type Calendar } from "../api";
import { GEO } from "../draw/forms";
import { $, $$ } from "../views/parts";
import { place } from "./page";
import { lists } from "./session";
import { openShelf, pick } from "./shelf";

const CALENDAR: Calendar = {
    seasons: [
      {
        year: 2026,
        weekends: Array.from({ length: 22 }, (_, i) => ({
          round: i + 1,
          name: `Race ${i + 1}`,
          circuit: "x",
          date: "2026-03-08",
          laps: 50,
          sessions: ["FP1", "Q", "R"],
        })),
      },
    ],
    outlines: {},
  },
  shelf = $<HTMLDialogElement>("#shelf")!,
  words = () => $("#rn")!.textContent;

beforeEach(() => {
  vi.spyOn(api, "sessions").mockResolvedValue([]);
});
afterEach(() => shelf.close());

test("the shelf waits for a calendar that takes its time, and asks again for one that did not come", async () => {
  const ask = vi.spyOn(api, "calendar").mockRejectedValue(new Error("busy"));
  await lists();
  await openShelf();
  expect(ask).toHaveBeenCalledTimes(2);
  expect(words()).toMatch(/^The calendar did not come/);
  shelf.close();

  let come = (_: Calendar) => {};
  ask.mockReturnValueOnce(new Promise(done => (come = done)));
  await lists();
  const open = openShelf();
  expect(words()).toBe("Reading the calendar.");
  come(CALENDAR);
  await open;
  expect(ask).toHaveBeenCalledTimes(3);
  expect($$("#rl button")).toHaveLength(22);
  expect(words()).toBe("");
});

test("an answer that comes while the shelf is open leaves the circuit beside the list", async () => {
  await show([car("AAA", 1, 100, 3)]);
  vi.spyOn($("#stage")!, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 900, height: 500 } as DOMRect);
  await openShelf();
  const room = { ...GEO };
  place(); // as every answer does
  expect(GEO).toEqual(room);
  shelf.close();
  await vi.waitFor(() => expect(GEO.w).toBe(900));
});

test("the arrows go from race to race, and one step back stand the sessions of the race they stopped at", async () => {
  await show([car("AAA", 1, 100, 3)]); // round 20
  await openShelf();
  const on = () => [
      document.activeElement!.getAttribute("data-r"),
      $("#rd b")!.textContent,
      ...$$("#rl button")
        .filter(b => b.tabIndex == 0)
        .map(b => b.dataset.r),
    ],
    press = (code: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true }));
      return on();
    },
    at = (n: number) => [String(n), `Race ${n} 2026`, String(n)];
  expect(on()).toEqual(at(20));
  expect(press("ArrowLeft")).toEqual(at(8));
  expect(press("ArrowUp")).toEqual(at(7));
  expect(press("ArrowRight")).toEqual(at(19));
  expect(press("ArrowRight")).toEqual(at(19)); // there is no third column
  expect(press("End")).toEqual(at(22));
  expect(press("Home")).toEqual(at(1));
  expect(press("ArrowUp")).toEqual(at(1));
  press("ArrowDown");
  $("[data-s=FP1]")!.click();
  await vi.waitFor(() => expect(shelf.open).toBe(false));
  expect(api.replay).toHaveBeenLastCalledWith("2026_02_FP1", expect.anything());
});

test("a session that is picked without the shelf says on the page why it does not come", async () => {
  vi.spyOn(api, "liveAttach").mockRejectedValue(new Error("Nobody is on the track yet"));
  await pick("live", "the live session");
  expect($("#toast")!.textContent).toBe("Nobody is on the track yet");
});
