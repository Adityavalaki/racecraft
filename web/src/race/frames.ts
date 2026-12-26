/* A stretch of recorded positions, held a little ahead of the clock. Asking the server for every picture would mean dozens of
   requests a second, so a window of positions is fetched at an even rate, and between two samples the cars run along a curve. */
import type { Frames } from "../api";

export const WINDOW_S = 24;
const SAMPLE_HZ = 10;
/** At 10 and 30 times the speed a 24-second window is over within a second or two, and the next could not arrive before the cars
    ran out of road. So the window grows with the speed; and the samples get fewer, since a car then moves further from picture to
    picture than they are apart anyway. */
export function windowFor(rate: number) {
  return {
    seconds: Math.min(Math.max(WINDOW_S, 12 * rate), 300),
    hz: rate >= 10 ? 4 : rate >= 5 ? 6 : SAMPLE_HZ,
  };
}
const REFETCH_AT = 0.6; // share of the window that has played before the next one is fetched
/** Seconds already played that are kept behind the clock when a window is joined on. */
export const HISTORY_S = 5;

/** Whether to fetch now, and from where. replace: the answer takes the place of what is held (the clock has jumped), instead of
    being joined onto its end. */
export function plan(held: Frames | null, now: number): { start: number; replace: boolean } | null {
  if (!held?.t.length) return { start: now, replace: true };
  const first = held.t[0],
    last = held.t[held.t.length - 1];
  if (now < first - 1 || now > last) return { start: now, replace: true };
  return last > first && (now - first) / (last - first) < REFETCH_AT ? null : { start: last, replace: false };
}

/** Joins a new window onto the end of the old one, which keeps its samples from `keepFrom` on: a few seconds behind the clock.
    Must be measured from the clock, not from the end of the old window: the next one is fetched with a good part of the old one
    still to play, and a clock that falls before the joined samples makes every car leap ahead, and back again. */
export function mergeFrames(a: Frames, b: Frames, keepFrom = -Infinity): Frames {
  const from = a.t.findIndex(v => v >= keepFrom),
    keep = from < 0 ? Math.max(0, a.t.length - 1) : from, // all older: one sample stays, for the curve to come from
    over = b.t.length && a.t.length && b.t[0] <= a.t[a.t.length - 1] ? 1 : 0,
    none = { x: [], y: [] },
    all: Frames = { t: [...a.t.slice(keep), ...b.t.slice(over)], drivers: {} };
  for (const n of new Set([...Object.keys(a.drivers), ...Object.keys(b.drivers)])) {
    const l = a.drivers[n] ?? none,
      r = b.drivers[n] ?? none;
    all.drivers[n] = { x: [...l.x.slice(keep), ...r.x.slice(over)], y: [...l.y.slice(keep), ...r.y.slice(over)] };
  }
  return all;
}

/** Where every car is at one moment, by race number. Straight lines between samples would make a car corner in facets and change
    speed at every sample. A Catmull-Rom curve goes exactly through the recorded points, so it smooths the way without inventing
    another one. */
export function sample(f: Frames | null, time: number): Record<number, { x: number; y: number }> {
  const out: Record<number, { x: number; y: number }> = {};
  if (!f?.t.length) return out;
  let hi = f.t.findIndex(v => v >= time);
  if (hi < 0) hi = f.t.length - 1;
  const lo = Math.max(0, hi - 1),
    span = f.t[hi] - f.t[lo],
    mix = span > 0 ? Math.min(1, Math.max(0, (time - f.t[lo]) / span)) : 0;
  for (const [n, { x, y }] of Object.entries(f.drivers)) {
    const x1 = x[lo],
      y1 = y[lo],
      x2 = x[hi],
      y2 = y[hi];
    if (x1 == null || y1 == null) continue;
    // where a neighbour is missing, the car holds its place rather than being guessed on; at the ends of the window the missing
    // one is mirrored, because repeating a point would slow a car down on a straight
    out[+n] =
      x2 == null || y2 == null
        ? { x: x1, y: y1 }
        : {
            x: curve(x[lo - 1] ?? 2 * x1 - x2, x1, x2, x[hi + 1] ?? 2 * x2 - x1, mix),
            y: curve(y[lo - 1] ?? 2 * y1 - y2, y1, y2, y[hi + 1] ?? 2 * y2 - y1, mix),
          };
  }
  return out;
}
/** Through b and c, shaped by their neighbours. */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
