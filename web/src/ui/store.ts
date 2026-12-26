/* What stays on this computer from one visit to the next: one entry in the window's own storage. It can be old, or changed by hand,
   so whoever reads a value checks it. A page that may not keep anything simply starts fresh the next time. */
import type { Colours } from "./studio";

const NAME = "racecraft:v2"; // also in public/assets/ground.js
export interface Kept {
  /** the colours, and the ground they give, which is on the page before anything else */
  col?: Partial<Colours>;
  ground?: string;
  /** your two drivers, and the screen that was open */
  sel?: string;
  riv?: string;
  cur?: string;
  set?: { mph?: boolean; hide?: boolean; rate?: number; replay?: number[] };
  /** the first start is done */
  first?: 1;
}
const read = (name: string) => {
  try {
    return JSON.parse(localStorage.getItem(name) ?? "") ?? {};
  } catch {
    return {};
  }
};
export const kept = (): Kept => read(NAME);
export const keep = (o: Kept) => {
  try {
    localStorage.setItem(NAME, JSON.stringify({ ...kept(), ...o }));
  } catch {
    // not remembered, which is all that is lost
  }
};
/** The interface before this one kept its own settings. Only the unit of speed has a place here. */
export const wasMiles = (): boolean => read("racecraft:settings:v1").units == "imperial";
