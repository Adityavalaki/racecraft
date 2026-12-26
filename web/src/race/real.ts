/* What was recorded: where every car was, and the telemetry of the very lap your two drivers are on. It is fetched a little ahead of
   the clock. Until it is here, and where the feed has a hole, what the engine works out from the lap times stands in. */
import { HttpError, api, type Frames } from "../api";
import { BY, R, S, calm, clamp, laptel, onLap } from "./engine";
import { HISTORY_S, mergeFrames, plan, sample, windowFor } from "./frames";
import type { Driver, Tel } from "./race";

let here = new AbortController(), // ends with the session
  asking = new Set<string>(),
  rest = 0, // nothing is asked for before this
  held: Frames | null = null,
  since = -1e9, // when the positions came that the clock has jumped to
  at = NaN, // the second that spots are for
  spots: ReturnType<typeof sample> = {},
  counts: (Tel | null)[] = []; // the laps of your two that are shown
let came = () => {};
/** What to do when something is in. */
export const onNews = (f: () => void) => (came = f);

async function ask<T>(what: string, get: (s: AbortSignal) => Promise<T>, put: (answer: T) => void, none: () => void) {
  const { signal } = here,
    open = asking;
  open.add(what);
  try {
    const answer = await get(signal);
    if (signal.aborted) return; // another session is on screen by now
    put(answer);
  } catch (e) {
    if (signal.aborted) return;
    if (e instanceof HttpError && e.status < 500) none();
    else rest = performance.now() + 5000; // the server is busy or gone
  } finally {
    open.delete(what);
  }
  came();
}

function places() {
  const next = plan(held, R.t0 + S.t);
  if (!next || asking.has("places")) return;
  const { seconds, hz } = windowFor(S.rate),
    to = Math.min(next.start + seconds, R.t0 + R.end);
  if (to - next.start < 1) return; // that is all there is, or all there is yet
  void ask(
    "places",
    s => api.frames(R.id, next.start, to, hz, s),
    f => {
      if (next.replace) since = performance.now();
      held = next.replace || !held ? f : mergeFrames(held, f, R.t0 + S.t - HISTORY_S);
      at = NaN;
    },
    () => (R.positions = false),
  );
}
/** The lap a driver is on, and the next one. */
function laps(d: Driver) {
  if (!d?.tel) return; // the feed has nothing from this car
  const l = onLap(d, S.t) + 1;
  for (const k of [l, l + 1])
    if (k <= d.last && d.own[k] === undefined && asking.size < 3 && !asking.has(d.c + k))
      void ask(
        d.c + k,
        s => api.lap(R.id, d.n, { lap: k, orEarlier: true }, s),
        a =>
          (d.own[k] =
            a.lap == k // else the feed broke this one, and an earlier lap would be a wrong answer
              ? {
                  lap: k,
                  time: a.lap_time_s ?? a.t[a.t.length - 1],
                  from: a.start_t - R.t0,
                  t: a.t,
                  v: a.speed,
                  th: a.throttle,
                  br: a.brake.map(Number),
                  g: a.gear,
                }
              : null),
        () => (d.own[k] = null),
      );
}

/** Another session is on screen. */
export function fresh(again: boolean) {
  if (again) return;
  here.abort();
  here = new AbortController();
  asking = new Set();
  held = null;
  counts = [];
  rest = 0;
  since = -1e9;
  at = NaN;
}
/** Called with every picture. Sends for what the clock will need soon; map: the cars can be seen on the circuit. Says whether other
    laps of your two count from now on. */
export function look(map: boolean) {
  if (performance.now() > rest) {
    if (map && R.positions) places();
    if (!R.live) for (const c of [S.sel, S.riv]) laps(BY[c]); // a lap can be had once it is over
  }
  const now = [S.sel, S.riv].map(c => BY[c] && laptel(BY[c])),
    other = now.some((T, i) => T !== counts[i]);
  counts = now;
  return other;
}

/** Where a car was recorded at this moment, in tenths of a metre as the circuit is; undefined where nothing is known. */
export function where(d: Driver): { x: number; y: number } | undefined {
  const t = R.t0 + S.t;
  if (t != at) {
    const T = held?.t ?? [];
    spots = t > T[0] - 1 && t <= T[T.length - 1] ? sample(held, t) : {}; // the server rounds the first second
    at = t;
  }
  return spots[d.n];
}
/** How much of it counts, 0 to 1: after a jump in time the cars glide from the reckoned place to the recorded one. */
export const trust = () => (calm ? 1 : clamp((performance.now() - since) / 300));
