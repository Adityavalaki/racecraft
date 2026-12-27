/* The fixed parts of the page, and the few things that every module does with them. */
import { $ } from "../views/parts";

export const app = $("#app")!,
  stage = $("#stage")!,
  sheet = $("#sheet")!,
  head = $("#head")!,
  nav = $("#nav")!,
  tower = $("#tower")!,
  line = $("#line")!;

const WAS = new WeakMap<Element, Map<string, string>>();
/** Writes only what has changed. k is "t" for the words in e, "h" for its markup, or an attribute. */
export function set(e: Element, k: string, v: string | number | boolean) {
  let had = WAS.get(e);
  if (!had) WAS.set(e, (had = new Map()));
  const place = k == "h" ? "t" : k; // words and markup are in the same place
  if (had.get(place) == k + v) return;
  had.set(place, k + v);
  if (k == "t") e.textContent = String(v);
  else if (k == "h") e.innerHTML = String(v);
  else e.setAttribute(k, String(v));
}
export const now = () => performance.now();
/** the words of a piece of markup */
export const plain = (h: string) => h.replace(/<[^>]+>/g, "");
export const CROSS = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>';

let gone = 0;
/** A short word about what just happened; stay: until the next one; act: a button with it. No words take it away. */
export const toast = (t: string, stay = false, act?: [name: string, f: () => void]) => {
  const e = $("#toast")!;
  e.togglePopover(false);
  clearTimeout(gone);
  if (!t) return;
  e.textContent = t;
  if (act) {
    const b = document.createElement("button");
    b.textContent = act[0];
    b.onclick = () => {
      toast("");
      act[1]();
    };
    e.append(b);
  }
  e.togglePopover(true); // above every dialog that is open
  if (!stay) gone = window.setTimeout(() => e.togglePopover(false), act ? 20_000 : Math.max(2300, t.length * 60)); // time to read it
};
