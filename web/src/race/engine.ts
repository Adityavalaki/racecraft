/* Who is where, at any second, worked out from the real lap times; and what the app is showing now: the second, the two drivers,
   the choices of every screen. The names in capitals are the session on screen and change with it, everywhere at once. */
import { NOTHING, type Answers, type Cost, type Win } from "./answers";
import type { Driver, Race, Tel } from "./race";

/** R the session, D its cars, BY the same by their three letters, N its laps */
export let R!: Race;
export let D: Driver[] = [];
export let BY: Record<string, Driver> = {};
export let N = 1;
/** when the leader ended each lap, and the flag */
export let LEAD: number[] = [0];
export let TE = 1;

/** A car at one moment: its place from 0, how far it is in laps, whether it stopped, laps and seconds behind the leader. Where
    nobody races, the lap time that gives the place, how much slower it is than the fastest, and out: knocked out of qualifying. */
export interface Place {
  d: Driver;
  i: number;
  p: number;
  out: boolean;
  /** the last part of a qualifying it was in, from 0 */
  part: number;
  lap: number;
  gap: number | null;
  best: number | null;
}
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** t the second, on: playing, rate: how fast; sel the driver you follow and riv the one you compare with; cur the screen;
    hide: results stay hidden; mph: miles an hour */
export const S = { t: 0, on: false, rate: 1, sel: "", riv: "", cur: "replay", hide: false, mph: false };
/** The order at S.t. rank() keeps it so. */
export let O: Place[] = [];
export const rank = () => (O = order(S.t));
/** The choices made on each screen, by position in its list of dials. */
export const V: Record<string, number[]> = {};

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Puts a session on screen. The same one again (a live race that grew) keeps the second, and the answers that are in.
    Says whether it is the same. */
export function take(r: Race) {
  const again = R?.id == r.id && R.event == r.event && R.session == r.session; // one live session can follow another
  if (again) for (const k of Object.keys(NOTHING) as (keyof Answers)[]) Object.assign(r, { [k]: R[k] });
  R = r;
  D = r.drv;
  N = r.laps;
  LEAD = r.LEAD;
  TE = r.TE;
  BY = Object.fromEntries(D.map(d => [d.c, d]));
  // your two drivers stay yours in every session they drive in; else the two that start in front, which gives nothing away
  const front = D.filter(d => d.run).sort((a, b) => (r.race ? a.grid - b.grid : a.i - b.i));
  if (!BY[S.sel]) S.sel = (front.find(d => d.c != S.riv) ?? D[0])?.c ?? "";
  if (!BY[S.riv] || S.riv == S.sel) S.riv = (front.find(d => d.c != S.sel) ?? D[0])?.c ?? "";
  S.t = again ? clamp(S.t, 0, Math.max(TE, r.end)) : 0; // cars are still coming home after the flag
  rank();
  return again;
}

/** Where v falls in a rising list, with the share of the step it is in: 2.5 is halfway from entry 2 to entry 3. */
export const find = (a: number[], v: number) => {
  let lo = 0,
    hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    a[m] <= v ? (lo = m) : (hi = m);
  }
  return lo + (v - a[lo]) / (a[hi] - a[lo] || 1);
};
/** The session is over at this second. A live one never is before its last flag, also at the newest second. */
export const ended = (t = S.t) => t >= TE && R.done;
/** How this session ends must not show yet. */
export const hidden = () => S.hide && !ended();
/** Nor the points it gives: the last round of the season so far is the race on screen. The season does not know a live one yet. */
export const secret = () => R.race && !R.live && hidden();
const slot = (d: Driver) => (R.race ? (-d.grid * 8) / R.len : 0); // eight metres a grid slot
/** How far a car is, in laps. */
export const prog = (d: Driver, t: number) => {
  if (t <= d.T[0]) return slot(d);
  if (t >= d.T[d.last]) return d.last;
  const i = Math.min(d.last - 1, Math.floor(find(d.T, t))),
    f = d.F[i],
    j = t < f[1] ? 0 : t < f[2] ? 1 : 2, // which sector it is in
    w = R.cut[j] + clamp((t - f[j]) / (f[j + 1] - f[j])) * (R.cut[j + 1] - R.cut[j]),
    o = i ? 0 : slot(d);
  return i + o + (1 - o) * (find(R.pace, w) / (R.pace.length - 1));
};
/** When it was that far. */
export const timeAt = (d: Driver, p: number) => {
  if (p >= d.last) return d.T[d.last];
  if (p < 0) return 0;
  const i = Math.floor(p),
    n = R.pace.length - 1,
    k = (p - i) * n,
    a = Math.floor(k),
    w = R.pace[a] + (R.pace[Math.min(a + 1, n)] - R.pace[a]) * (k - a),
    j = w < R.cut[1] ? 0 : w < R.cut[2] ? 1 : 2,
    f = d.F[i];
  return f[j] + ((w - R.cut[j]) / (R.cut[j + 1] - R.cut[j])) * (f[j + 1] - f[j]);
};
/** Where nobody races: it is in its garage, or not there at all. */
export const away = (d: Driver, t = S.t) => !R.race && !d.runs.some(q => t >= q[0] && t <= q[1]);
/** The part of a qualifying that is on, from 0. */
export const part = (t = S.t) =>
  Math.max(
    0,
    R.parts.findLastIndex(p => t >= p),
  );
/** Where nobody races, the best lap so far gives the place: in a qualifying the best of the part that is on, or of the last one a car
    was in. After each part the slowest are out, so that ten are left for the last. */
function byTime(t: number): Place[] {
  let field = D.filter(d => d.run),
    gone: Place[] = [];
  const at = (d: Driver, k: number, best = Infinity, out = false): Place => ({
    d,
    i: 0,
    p: prog(d, t),
    out,
    part: k,
    lap: 0,
    gap: null,
    best: best < Infinity ? best : null,
  });
  for (let k = 0; ; k++) {
    const to = Math.min(t, R.parts[k + 1] ?? Infinity),
      b = new Map(
        field.map(d => {
          let q = [Infinity, 0]; // the lap time, and when it was set: the first of two equal ones is ahead
          for (const [when, s] of d.good) if (when > R.parts[k] && when <= to && s < q[0]) q = [s, when];
          return [d, q];
        }),
      ),
      time = (d: Driver) => b.get(d)!;
    field.sort((x, y) => time(x)[0] - time(y)[0] || time(x)[1] - time(y)[1]); // without a time they stay as they were
    if (!(t >= R.parts[k + 1])) {
      const a = [...field.map(d => at(d, k, time(d)[0])), ...gone];
      if (ended(t)) {
        a.sort((x, y) => x.d.fin - y.d.fin);
        for (const o of a) o.out = false;
      }
      return [...a, ...D.filter(d => !d.run).map(d => at(d, 0, Infinity, true))];
    }
    const on = k ? 10 : Math.ceil((D.length + 10) / 2);
    gone = [...field.slice(on).map(d => at(d, k, time(d)[0], true)), ...gone];
    field = field.slice(0, on);
  }
}
export function order(t: number): Place[] {
  const a = !R.race
      ? byTime(t)
      : D.map((d): Place => ({
          d,
          i: 0,
          p: prog(d, t),
          out: !d.run || t >= d.off,
          part: 0,
          lap: 0,
          gap: null,
          best: null,
        })),
    end = ended(t);
  if (R.race) end ? a.sort((x, y) => x.d.fin - y.d.fin) : a.sort((x, y) => +x.out - +y.out || y.p - x.p);
  const L = a[0];
  a.forEach((o, i) => {
    o.i = i;
    if (!R.race) {
      o.gap = o.best != null && L.best != null ? o.best - L.best : null;
      return;
    }
    o.lap = o.out ? 0 : Math.max(0, Math.floor(L.p - o.p + 1e-6));
    // after the flag it is what it was at the flag; whoever was lapped has none
    o.gap = o.out ? null : !end ? Math.max(0, t - timeAt(L.d, o.p)) : o.d.last == N ? o.d.T[N] - TE : null;
  });
  return a;
}
export const pos = (c: string) => O.findIndex(o => o.d.c == c);
export const me = () => O[pos(S.sel)];
export const vs = () => O[pos(S.riv)];
/** The lap the leader is on. */
export const lap = () => clamp(Math.floor(O[0].p) + 1, 1, N);
export const doneLap = (o: Place) => Math.min(o.d.last, Math.max(0, Math.floor(o.p + 1e-6)));
/** The tyre a car is on, and the laps on it. */
export const tyre = (o: Place) => o.d.tyre[Math.min(doneLap(o), o.d.tyre.length - 1)] || "?";
export const age = (o: Place) => o.d.age[Math.min(doneLap(o), o.d.age.length - 1)] ?? null;
/** It has taken the flag. */
export const flagged = (d: Driver) => d.run && !d.out && R.done && (R.race ? S.t >= d.T[d.last] : S.t >= TE);

/** Runs on one set of tyres: [letter, first lap, last lap]. */
export const stints = (d: Driver) => {
  const o: [string, number, number][] = [];
  [...d.tyre].forEach((c, i) => {
    const s = o[o.length - 1];
    if (!s || s[0] != c || d.pit.includes(i)) o.push([c, i + 1, i + 1]);
    else s[2] = i + 1;
  });
  return o;
};
/** The lap a car is on at a second, from 0. */
export const onLap = (d: Driver, t: number) => clamp(Math.floor(find(d.T, t)), 0, Math.max(0, d.last - 1));
/** The telemetry of the lap a car is on now. Until it is here the car's fastest lap stands in; null: there is none. */
export const laptel = (d: Driver): Tel | null => {
  const own = d.own[onLap(d, S.t) + 1];
  return own === undefined ? d.tel : own;
};
/** Speed, throttle, brake and gear at a second, and s, the share of the lap where that is; null: no telemetry. */
export const tel = (d: Driver, t: number): Record<"v" | "th" | "br" | "g" | "s", number> | null => {
  const T = laptel(d);
  if (!T) return null;
  const n = T.v.length - 1,
    s = T.from == null ? (((prog(d, t) % 1) + 1) % 1) * n : clamp(find(T.t, t - T.from), 0, n),
    i = Math.min(n, s | 0);
  if (t <= 0 || t >= d.T[d.last]) return { v: 0, th: 0, br: 0, g: 0, s: s / n };
  const stands = T.from != null && T.t[i + 1] - T.t[i] > 1; // five metres took over a second
  return { v: stands ? 0 : T.v[i], th: T.th[i], br: T.br[i], g: T.g[i], s: s / n };
};
/** The best sectors so far, of everybody and of each driver. Only laps that are done count. */
export const bests = () => {
  const b = [9e9, 9e9, 9e9],
    p: Record<string, number[]> = {};
  for (const d of D) {
    const own = (p[d.c] = [9e9, 9e9, 9e9]);
    for (let i = 0; i < d.s.length && d.T[i + 1] <= S.t; i++)
      d.s[i].forEach((x, k) => {
        if (x && !d.del.includes(i + 1)) {
          b[k] = Math.min(b[k], x);
          own[k] = Math.min(own[k], x);
        }
      });
  }
  return { b, p };
};
/** Where a car would come back out if it stopped now. */
export const rejoin = (c: string, loss: number) => {
  const g = (O[pos(c)].gap || 0) + loss,
    rest = O.filter((q): q is Place & { gap: number } => q.d.c != c && !q.out && q.gap != null),
    before = rest.filter(q => q.gap < g);
  return { p: before.length + 1, ah: before.at(-1), be: rest.find(q => q.gap >= g), g };
};
/** Since when a stop costs what it costs: the leader began this lap, or somebody has stopped after that. */
export const since = () =>
  Math.max(LEAD[lap() - 1], ...D.flatMap(d => d.pit.map(p => d.T[p]).filter(t => t <= S.t)));
/** What a stop costs, in the latest answer there is. */
export const win = () => {
  let w: Win = { at: 0, cars: {} };
  for (const q of R.win) if (q.at <= S.t) w = q;
  return w;
};
/** The same for one driver and the laps that are still to come: a lap that has gone by is no choice any more. */
export const plan = (d: Driver): Cost | undefined => {
  const c = win().cars[d.c];
  if (!c) return;
  const [good, best, next, none, first, all] = c,
    from = Math.max(first, lap()),
    left = all.slice(from - first);
  if (!left.length) return;
  if (none) return [good, best, next, none, from, left];
  const least = Math.min(...left),
    near = left.flatMap((v, i) => (v <= least + 2 ? [from + i] : [])); // the two seconds the server's own window has
  return [
    [near[0], near[near.length - 1]],
    from + left.indexOf(least),
    next,
    none,
    from,
    left.map(v => v - least),
  ];
};
/** The forecast has a chance for every single place. The oldest ones know only the win, the podium and the points (D-026). */
export const eachPlace = () => !R.pred.length || R.pred.some(q => q[8].length);
/** What was asked, "in the top n", or the nearest question that an old forecast has an answer to. */
export const top = (n: number) => (eachPlace() ? n : n < 2 ? 1 : n < 7 ? 3 : /^sprint/i.test(R.session) ? 8 : 10);
export const chance = (c: string, n: number) => {
  const q = R.pred.find(q => q[0] == c),
    to = top(n);
  if (!q) return 0;
  return q[8].length ? q[8].slice(0, to).reduce((a, b) => a + b, 0) : to == 1 ? q[1] : to == 3 ? q[2] : q[3];
};

/* ---------- the day itself: weather, flags, grip and overtake mode at any second, as the sensors and race control had it */
export const atT = <T extends (number | null)[]>(a: T[], t: number): T | undefined => {
  let r = a[0];
  for (const q of a)
    if ((q[0] ?? 0) <= t) r = q;
    else break;
  return r;
};
export const cond = (t: number) => {
  const w = atT(R.wx, t),
    y = R.flags.find(f => t >= f[0] && t < f[1]),
    n = R.neutral.find(f => t >= f[0] && t < f[1]);
  return {
    air: w?.[1] ?? null,
    track: w?.[2] ?? null,
    wind: w?.[4] ?? null,
    rain: !!w?.[5],
    low: atT(R.grip, t)?.[1] ?? 0,
    over: atT(R.over, t)?.[1] ?? null,
    yellow: y ? y[3] : null,
    stop: n ? n[2] : null,
    end: ended(t),
  };
};

/* ---------- words for numbers */
/** Of this round of the season only the sprint has given points: the race of the weekend on screen is still to come. */
export const sprinted = (round: number) =>
  round == R.rounds.length &&
  R.rounds[round - 1] == R.event.replace(" Grand Prix", "") &&
  (R.live || R.session != "Race");
export const roundN = (round: number) => (sprinted(round) ? "Sprint" : `Race ${round}`);
export const mss = (s: number | null) =>
  s == null ? "none" : `${(s / 60) | 0}:${(s % 60).toFixed(3).padStart(6, "0")}`;
export const clock = (s: number) =>
  `${(s / 3600) | 0}:${String(((s / 60) | 0) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** Seconds between two cars: a race is decided by tenths, a lap time by thousandths. */
export const sec = (v: number) => Math.abs(v).toFixed(R.race ? 1 : 3);
/** Nobody races, and it has not set a time that counts. */
export const noTime = (o: Place) => !R.race && o.best == null;
export const gapT = (o: Place) =>
  o.out && o.d.run
    ? "Out"
    : noTime(o)
      ? "No time"
      : o.out
        ? "Out"
        : !o.i
          ? R.race
            ? "Leader"
            : mss(o.best)
          : o.lap
            ? `+${o.lap} lap${o.lap > 1 ? "s" : ""}`
            : o.gap == null
              ? ""
              : (o.gap < 0 ? "−" : "+") + sec(o.gap);
/** What became of a car that is not in it any more. */
export const fate = (d: Driver) =>
  !R.race
    ? d.run
      ? "is out of qualifying"
      : "did not take part"
    : /did not start|withdrew/i.test(d.st)
      ? "did not start"
      : `is out of the ${R.session.toLowerCase()}`;
export const nth = (n: number) => n + (["th", "st", "nd", "rd"][((n % 100) >> 3) ^ 1 && n % 10] || "th");
export const share_ = (p: number) =>
  !p ? "none" : p < 0.01 ? "under 1%" : p > 0.99 && p < 1 ? "over 99%" : Math.round(p * 100) + "%";
export const plural = (n: number, w: string) => `${n} ${w}${n == 1 ? "" : "s"}`;
export const list = (a: (string | number)[]) =>
  a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
/** RACE CONTROL WRITES LIKE THIS; the app does not. */
export const cap = (s: string | null) =>
  s
    ? s[0].toUpperCase() +
      s
        .slice(1)
        .toLowerCase()
        .replace(/\b(fia|f1|drs|vsc|sc|dnf|tv)\b|\((\w{3})\)/g, x => x.toUpperCase())
    : "";
export const cum = (a: number[], r: number) => a.slice(0, r).reduce((x, y) => x + y, 0);
export const spd = (v: number) => Math.round(S.mph ? v * 0.6214 : v);
export const unit = () => (S.mph ? "mph" : "km/h");
