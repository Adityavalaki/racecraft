/* Choosing in the pictures and figures, with the mouse and with the keys: on the real page, as it is with a graphics card. */
import { beforeEach, expect, test, vi } from "vitest";
import { show as open } from "../testing/page";
import { FIRST_ROUND, car } from "../testing/replay";
import * as world from "../draw/world";
import { R, V } from "../race/engine";
import { tried } from "../race/plans";
import { $, $$ } from "../views/parts";
import { go, layout, show } from "./page";
import { choose, controls, figure } from "./panel";

vi.mock("../race/ask", async real => ({ ...(await real<object>()), lacks: () => "" })); // every answer is in
vi.mock("../draw/world", async real => ({ ...(await real<object>()), ok: true, to: vi.fn(), next: () => "plans" }));

const press = (e: Element, type: string, more: PointerEventInit = {}) =>
    e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "mouse", ...more })),
  row = (mix: number, where = "#sheet") => $(`${where} .fig [data-cv="${mix}"]`)!,
  sliders = (i: number) => $$(`input[data-ck="whatif"][data-ci="${i}"]`) as HTMLInputElement[];

let there = true; // the figures have a size
beforeEach(async () => {
  for (const [side, size] of [["clientWidth", 500], ["clientHeight", 700]] as const)
    Object.defineProperty(HTMLElement.prototype, side, {
      configurable: true,
      get(this: Element) {
        return there && this.matches(".fig") ? size : 0;
      },
    });
  await open([car("AAA", 1, 90, 12), car("BBB", 2, 91, 12)]);
  Object.assign(R, { ...FIRST_ROUND, sets: {} });
  V.whatif = [0, 0, 0, 0];
  go("whatif");
  layout("both");
});

test("the picture follows what is chosen in it", () => {
  choose("whatif", 0, 2);
  expect(world.to).toHaveBeenLastCalledWith("plans", { again: true });
  show(); // nothing has changed since
  expect(world.to).toHaveBeenLastCalledWith("plans", { again: false });
});

test("a row answers to the press of a mouse, because it can be a new one by the release", () => {
  press(row(2), "pointerdown");
  expect(V.whatif[0]).toBe(2);
  press(row(3), "click", { detail: 1 }); // the release of that press, over whatever is there now
  expect(V.whatif[0]).toBe(2);
  row(3).click(); // as Enter does it
  expect(V.whatif[0]).toBe(3);
  press(row(2), "pointerdown", { button: 2 });
  expect(V.whatif[0]).toBe(3);
});

test("a row keeps the keys when its figure is drawn again, also in one of four panels", () => {
  const stays = (where: string) => {
    const was = row(2, where);
    was.focus();
    figure();
    expect(was.isConnected).toBe(false);
    expect(document.activeElement).toBe(row(2, where));
  };
  stays("#sheet");
  there = false; // until the map has made room in the first panel: it needs a canvas
  layout("four");
  const pick = $<HTMLSelectElement>("#four [data-p4]")!;
  pick.value = "whatif";
  pick.dispatchEvent(new Event("change", { bubbles: true }));
  there = true;
  figure();
  stays("#four");
});

test("a slider that is held stays in the hand while an answer comes in", () => {
  const [was] = sliders(1);
  press(was, "pointerdown");
  controls();
  expect(was.isConnected).toBe(true);
  press(document.body, "pointerup");
  expect(was.isConnected).toBe(false);
  expect(sliders(1)[0].value).toBe(was.value);
});

test("a slider that was pushed further than it can go comes back to where the plan has it", () => {
  choose("whatif", 0, 4); // softs twice, then mediums
  const [first] = sliders(1);
  first.value = first.max; // the End key
  for (const type of ["input", "change"]) first.dispatchEvent(new Event(type, { bubbles: true }));
  const { stops } = tried()!.mine;
  expect(stops).toHaveLength(2);
  expect([1, 2].map(i => sliders(i).map(e => +e.value))).toEqual(stops.map(l => sliders(1).map(() => l)));
});
