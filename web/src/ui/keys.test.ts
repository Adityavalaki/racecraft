/* The keys and the search, on the real page. */
import { beforeEach, expect, test, vi } from "vitest";
import { show } from "../testing/page";
import { car } from "../testing/replay";
import { R, S, V } from "../race/engine";
import { $, $$ } from "../views/parts";
import { MOM, play } from "./dock";
import { app } from "./dom";
import { fit, go } from "./page";
import { controls } from "./panel";
import "./keys";
import "./find";

/** Presses a key and says whether the page took it for itself. */
const press = (code: string, more: KeyboardEventInit = {}, on: Element = document.body) => {
  const e = new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true, ...more });
  on.dispatchEvent(e);
  return e.defaultPrevented;
};
const word = $<HTMLInputElement>("#fq")!,
  search = $<HTMLDialogElement>("#find")!,
  look = (t: string) => {
    word.value = t;
    word.dispatchEvent(new Event("input"));
    return $$("#res [data-h] b").map(b => b.textContent);
  };

test("no key does anything before there is a session", () => {
  expect(R).toBeUndefined();
  expect(press("Space")).toBe(false);
  expect(press("KeyK", { ctrlKey: true })).toBe(true); // it is ours, but there is nothing to search yet
  expect(search.open).toBe(false);
});

test("play, step, speed and the choices on the map", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5)]);
  play(false);
  expect(press("Space")).toBe(true); // or the button that has the focus would be pressed as well
  expect(S.on).toBe(true);
  press("Space");
  expect(S.on).toBe(false);
  press("ArrowRight");
  expect(S.t).toBe(5);
  press("ArrowRight", { shiftKey: true });
  expect(S.t).toBe(35);
  press("ArrowLeft", { shiftKey: true });
  press("ArrowLeft");
  expect(S.t).toBe(0);
  press("ArrowUp");
  expect(S.rate).toBe(2);
  press("ArrowDown");
  press("ArrowDown");
  expect(S.rate).toBe(1); // no slower than the race
  press("KeyN");
  expect(S.t).toBeCloseTo(MOM.find(m => m.t > 1.5)!.t + 0.4);
  press("Home");
  expect(S.t).toBe(0);
  const names = V.replay[1];
  press("KeyL");
  expect(V.replay[1]).not.toBe(names);
});

test("keys are left alone where somebody types or chooses, and with Ctrl or Alt", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5)]);
  play(false);
  expect(press("Space", {}, word)).toBe(false);
  expect(press("ArrowDown", {}, $("#rate")!)).toBe(false);
  expect(press("KeyL", { ctrlKey: true })).toBe(false);
  expect(press("ArrowLeft", { altKey: true })).toBe(false);
  expect(press("F5")).toBe(false);
  $<HTMLDialogElement>("#set")!.showModal();
  expect(press("Space")).toBe(false);
  $<HTMLDialogElement>("#set")!.close();
  expect(S.on).toBe(false);
});

test("a choice made with the keys keeps them, one made with the mouse gives them back to the replay", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5), car("CCC", 3, 102, 5)]);
  go("driver");
  app.dataset.mode = "both"; // as with a graphics card
  controls();
  const list = () => $<HTMLSelectElement>(".ct select")!,
    choose = (v: number) => {
      list().focus();
      list().value = String(v);
      list().dispatchEvent(new Event("change", { bubbles: true }));
      return [S.sel, document.activeElement == list()];
    };
  press("ArrowDown", {}, list());
  expect(choose(1)).toEqual(["BBB", true]);
  expect(choose(2)).toEqual(["CCC", true]);
  dispatchEvent(new Event("pointerdown"));
  expect(choose(0)).toEqual(["AAA", false]);
});

test("a window that gets another layout shows the choices of that one", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5)]);
  go("trace");
  app.dataset.mode = "model"; // as in a narrow window with a graphics card
  controls();
  const pressed = () => $$('#lay [aria-pressed="true"]').map(b => b.dataset.l);
  expect(pressed()).toEqual(["model"]);
  fit();
  await vi.waitFor(() => expect(pressed()).toEqual(["figures"]));
});

test("the list of drivers keeps the keys when a live race grows", async () => {
  const live = (laps: number) =>
    show([car("AAA", 1, 100, laps), car("BBB", 2, 101, laps)], { session_key: "live", laps: 50 });
  await live(2);
  $("#tower [data-c=BBB]")!.focus();
  await live(3);
  expect(document.activeElement).toBe($("#tower [data-c=BBB]"));
  await show([car("AAA", 1, 100, 3), car("CCC", 2, 101, 3)]);
  expect($$("#tower [data-c]").map(b => b.dataset.c)).toEqual(["AAA", "CCC"]);
});

test("the search finds a driver, a view or a lap, by any words and in any order", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5, { name: "Sérgio Pérez" })]);
  press("KeyK", { ctrlKey: true });
  expect(search.open).toBe(true);
  expect(look("perez follow")).toEqual(["Follow Sérgio Pérez"]);
  expect(look("strat")[0]).toBe("Strategy");
  expect(look("lap 3")[0]).toBe("Go to lap 3");
  expect(look("nobody by that name")).toEqual([]);
  expect($("#res")!.textContent).toMatch(/^Nothing by that name/);
  look("3");
  expect(press("Enter")).toBe(true);
  expect(search.open).toBe(false);
  expect(S.t).toBeCloseTo(200.05);
});

test("the arrows move through what was found, round and round, and Enter takes it", async () => {
  await show([car("AAA", 1, 100, 5), car("BBB", 2, 101, 5)]);
  press("KeyK", { ctrlKey: true });
  const all = look("follow"),
    on = () => $("#res .on b")?.textContent;
  expect(all).toEqual(["Follow Test Aaa", "Follow Test Bbb"]);
  expect(on()).toBe(all[0]);
  press("ArrowDown");
  expect(on()).toBe(all[1]);
  press("ArrowDown");
  expect(on()).toBe(all[0]);
  press("ArrowUp");
  press("Enter");
  expect(S.sel).toBe("BBB");
});

beforeEach(() => {
  search.close();
  S.sel = S.riv = "";
  S.cur = "replay";
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
