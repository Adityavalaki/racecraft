/* The pictures. Every one is made of the same two things in another place: a line for each driver and a dot for each lap they drove.
   A form says where they go. Flat forms count in pixels from the middle of the stage, so that a line can start exactly at a name in
   the list and a lap can stand exactly above its dot in the bar below; the others count in the units of the circuit.
   There is room for MAX cars and LAPS laps whatever is on screen, so the picture of one session can fly into that of the next. */
import {
  BY,
  D,
  LEAD,
  N,
  O,
  R,
  S,
  TE,
  V,
  away,
  clamp,
  doneLap,
  ended,
  flagged,
  hidden,
  lap,
  mss,
  nth,
  order,
  plan,
  plural,
  sec,
  secret,
  timeAt,
  type Place,
} from "../race/engine";
import { before, stints, tried, type Plan } from "../race/plans";
import type { Driver, Message } from "../race/race";
import { TY, kind, teamN } from "../views/parts";
import type { Paint } from "./paint";
import * as SHAPES from "./track";

/** points of a line in one lap */
export const K = 64;
export const MAX = 24;
export const LAPS = 80; // shortcut: the longest race since 2023 has 78 laps; what is beyond is not drawn. Raise it when one is longer
/** points of one line; dots of a picture; the size of the texture that holds all lines */
export const NP = LAPS * K + 1;
export const NB = MAX * LAPS;
export const TW = 2048;
export const TH = Math.ceil((MAX * NP) / TW);
const TAU = Math.PI * 2,
  NEVER = 9e8; // the time of a lap nobody drove
const lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  sm = (k: number) => ((k = clamp(k)), k * k * (3 - 2 * k)),
  rnd = (n: number) => {
    const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
    return v - Math.floor(v);
  },
  rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

/** x, y, z, then half the width of a line or the radius of a dot, red, green, blue, and for a dot 1 filled or 0 a ring */
type Out = number[];
export interface Tag {
  x: number;
  y: number;
  z?: number;
  t: string | number;
  /** it stands left, right or in the middle of the place */
  a: "l" | "r" | "c";
  /** the driver it names */
  c?: string;
  /** 1 and 2: louder; g: a number of the scale; h: t is markup */
  b?: number;
  g?: 1;
  h?: 1;
}
export interface Form {
  /** every how many points of a line one is worked out */
  st: number;
  /** pixels; else view is the turn and the tilt, and box what must fit the stage */
  flat?: 1;
  view?: [yaw: number, tilt: number];
  box?: () => [number, number, number, number, number, number];
  /** the whole picture is there from the start, whatever second it is; gone: what has not happened yet is not there at all */
  full?: 1;
  /** also has something to say about the laps to come, which a live race does not have yet */
  ahead?: 1;
  gone?: 1;
  /** how the list is ordered here */
  sort: "now" | "grid" | "odds" | "points" | "teams" | "quali";
  /** it has cars, the thousand strands, weekends instead of laps in the bar; how strongly the dots shine at night */
  cars?: 1;
  strands?: 1;
  weekends?: 1;
  glow?: number;
  /** how fast the ends of the lines move, in pixels or units a second */
  rate(): number;
  before?(): void;
  /** where point i of a driver's line is, in lap l */
  line(d: Driver, i: number, l: number, o: Out): void;
  /** where lap l is; or dot n, in a picture where a dot is something else than a lap */
  dot?(d: Driver, l: number, o: Out): void;
  dotN?(n: number, o: Out): void;
  tags?(): Tag[];
}

/* ---------- the session: when each car was where, at K points a lap, closer together in the corners */
const SK = new Float64Array(K + 1), // metres
  UK = new Float64Array(K + 1), // the same as a share of the lap
  PU = new Float32Array(NP); // laps done at each point
/** The second of every point and of every lap, as the shaders read them. */
export const TT = new Float32Array(TW * TH);
export const BT = new Float32Array(NB);
let TM: Float32Array[] = [],
  LN: Float32Array[] = [], // place at every point, smoothed
  GAP: number[][] = [], // seconds behind, at the end of every lap
  THEN: Place[][][] = []; // where nobody races: the whole order at the end of every lap of each car
/** place after each lap, first is 0; entry 0 is the grid */
export let PL: number[][] = [];
/** what the flight and the height of the track count as the whole session */
export let SPAN = 1;
/** where nobody races: when at least one car was out, and for how many seconds before that */
let BUSY: [from: number, to: number, before: number][] = [];
/** Which share of the session has passed, for what grows with it. An hour in which nobody drove does not count. */
const passed = (t: number) => {
  if (!BUSY.length) return t / SPAN; // a race, or nothing on screen yet
  const at = (t: number) => {
    const q = BUSY.findLast(q => q[0] <= t);
    return q ? q[2] + Math.min(t, q[1]) - q[0] : 0;
  };
  return at(t) / (at(SPAN) || 1);
};
/** The car was in its garage before this lap. */
const rested = (d: Driver, l: number) => l > 0 && l < d.last && d.F[l][0] - d.T[l] > 5;
let RING: number[][] = [], // the circuit as K points: x, height, sideways x, z, sideways z
  OUT = 1, // which side is outside
  LTB = 60,
  LTH = 80;

/* what the season's answers add */
/** points after each round, first is 0: of every driver of the season, by three letters */
export let SUM: Record<string, number[]> = {};
let REP: Record<string, Driver> = {}, // one driver of each team stands for it where a line is a team
  TSUM: Record<string, number[]> = {},
  POINTS = [10, 10],
  rounds = 1;
type Mate = { g: number[]; n: number; s: 1 | -1; o: Driver; r: number };
/** Where nobody races, team-mates are compared by their best laps: a twentieth of a second counts there like one in a race. */
const FINE = () => (R.race ? 1 : 20);
export let PAIR: Driver[][] = [];
let MATE: Mate[] = [];
export let CREW: typeof R.crews = [];
export let STOPS: { r: number; v: number; k: number; c: (typeof R.crews)[number] }[] = [];
const Q0 = -2.2;
/** what the stewards looked at: when, whose lap, and which kind of message */
export let LOOKED: { t: number; d: Driver; lap: number; k: string; m: Message }[] = [];

/** Points closer together where the road bends. */
function points() {
  const M = 2048,
    L = SHAPES.LEN,
    b = Array.from({ length: M }, (_, i) => {
      const s = (i / M) * L,
        a = SHAPES.dir(s + 9) - SHAPES.dir(s - 9);
      return Math.sqrt(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
    }),
    m = b.reduce((x, y) => x + y) / M || 1,
    c = [0];
  b.forEach((v, i) => c.push(c[i] + 0.25 + (0.75 * v) / m));
  for (let k = 0, i = 0; k <= K; k++) {
    const v = (k / K) * c[M];
    while (i < M - 1 && c[i + 1] < v) i++;
    SK[k] = k == K ? L : ((i + (v - c[i]) / (c[i + 1] - c[i])) / M) * L;
    UK[k] = SK[k] / L;
  }
  for (let i = 0; i < NP; i++) PU[i] = ((i / K) | 0) + UK[i % K];
}
/** Another session is on screen, or the same one has grown. Must run after engine.take and track.fresh. */
export function fresh() {
  points();
  const cars = D.slice(0, MAX),
    run = cars.filter(d => d.run),
    rest = cars.filter(d => !d.run).sort((a, b) => a.fin - b.fin),
    last = (d: Driver) => (d.run ? Math.min(d.last, LAPS) * K : 0);
  SPAN = R.live && R.race ? (TE * N) / Math.max(1, ...run.map(d => d.last)) : TE; // a live race will be as long as planned
  BUSY = [];
  for (const [from, to] of run.flatMap(d => d.runs).sort((a, b) => a[0] - b[0])) {
    const q = BUSY.at(-1);
    if (q && from <= q[1]) q[1] = Math.max(q[1], to);
    else BUSY.push([from, to, q ? q[2] + q[1] - q[0] : 0]);
  }
  for (const a of [P, C, BP, BC]) a.fill(0);
  TT.fill(NEVER);
  BT.fill(NEVER);
  TM = cars.map(d => {
    const a = new Float32Array(NP).fill(NEVER);
    if (d.run) for (let i = 0; i <= last(d); i++) a[i] = timeAt(d, PU[i]);
    TT.set(a, d.i * NP);
    return a;
  });
  for (const d of run) for (let l = 0; l < Math.min(d.last, LAPS); l++) BT[d.i * LAPS + l] = d.T[l + 1];

  const laps = (d: Driver, f: (l: number) => number) => Array.from({ length: d.last + 1 }, (_, l) => f(l));
  THEN = R.race ? [] : cars.map(d => d.T.map(t => order(t)));
  const then = (d: Driver, l: number) => THEN[d.i][l].find(o => o.d == d)!;
  GAP = cars.map(d => laps(d, l => (R.race ? (l ? d.T[l] - LEAD[l] : 0) : (then(d, l).gap ?? NEVER))));
  PL = cars.map(d => {
    if (!d.run) return Array(LAPS + 1).fill(run.length + rest.indexOf(d));
    const a = laps(d, l =>
      !R.race
        ? then(d, l).i
        : l
          ? run.filter(x => x.last >= l && x.T[l] < d.T[l]).length
          : run.filter(x => x.grid < d.grid).length,
    );
    while (a.length <= LAPS) a.push(a[a.length - 1]);
    return a;
  });
  LN = cars.map(() => new Float32Array(NP));
  for (let i = 0; i <= Math.min(N, LAPS) * K; i++)
    run
      .filter(d => i <= last(d))
      .sort((x, y) => TM[x.i][i] - TM[y.i][i] || x.grid - y.grid)
      .forEach((d, r) => (LN[d.i][i] = r));
  for (const d of cars) {
    const a = LN[d.i],
      e = last(d),
      f = 1 - Math.exp(-1 / (K * 0.05));
    for (let i = 1; i <= e; i++) a[i] = lerp(a[i - 1], a[i], f);
    for (let i = e - 1; i >= 0; i--) a[i] = lerp(a[i + 1], a[i], f);
    a.fill(a[e], e + 1);
  }

  RING = Array.from({ length: K }, (_, k) => {
    const p = SHAPES.map(SK[k]),
      h = SHAPES.dir(SK[k]);
    return [p[0], p[1], -Math.sin(h), p[2], Math.cos(h)];
  });
  OUT = RING.reduce((s, a, k) => s + a[0] * RING[(k + 1) % K][3] - RING[(k + 1) % K][0] * a[3], 0) > 0 ? -1 : 1;
  LTB = Math.min(...cars.flatMap(d => d.lt.map(v => v || Infinity)));
  if (LTB == Infinity) LTB = 60;
  LTH = LTB + (R.race ? 20 : 10);
  LOOKED = R.msg.flatMap(m => {
    if (m[0] <= 0 || m[2] == "other") return [];
    const said = m[6].match(/LAP (\d+)/)?.[1];
    return m[4]
      .map(c => BY[c])
      .filter(d => d?.run)
      .map(d => {
        const l = said ?? (R.race && m[1]) ?? d.T.findLastIndex(t => t <= m[0]) + +!away(d, m[0]); // in the garage: the lap it came from
        return { t: m[0], d, lap: clamp(+l, 1, d.last), k: m[2], m };
      });
  });
  learn();
}
/** An answer about the season is in, or gone with its session. */
export function learn() {
  const adding = (a: number[]) => {
      let s = 0;
      return [0, ...a.map(v => (s += v || 0))];
    },
    most = (a: Record<string, number[]>) =>
      Math.ceil(Math.max(1, ...Object.values(a).map(b => b[b.length - 1])) * 0.103) * 10;
  REP = {};
  for (const d of D) if (d.run) REP[d.team] ??= d;
  rounds = Math.max(1, R.rounds.length);
  SUM = Object.fromEntries(R.stand.map(q => [q[0], adding(q[7])]));
  TSUM = Object.fromEntries(Object.entries(R.tpts).map(([n, a]) => [n, adding(a)]));
  POINTS = [most(SUM), most(TSUM)];
  PAIR = [...new Set(D.map(d => d.team))]
    .map(team => {
      const first = R.mates.find(m => m[0] == team)?.[2] ?? []; // the first of the two is the same as in the panel
      return D.filter(d => d.team == team && d.run).sort((a, b) => first.indexOf(a.c) - first.indexOf(b.c));
    })
    .filter(p => p.length == 2);
  MATE = [];
  PAIR.forEach(([a, b], r) => {
    /** how far a is behind b when d ends its lap l */
    const gap = (d: Driver, l: number) => {
        if (R.race) return l ? a.T[l] - b.T[l] : (a.grid - b.grid) * 0.2;
        const [x, y] = [a, b].map(q => THEN[d.i][l].find(o => o.d == q)!.best ?? NEVER);
        return x - y;
      },
      mate = (d: Driver, o: Driver, s: 1 | -1): Mate => {
        const n = R.race ? Math.min(a.last, b.last) : d.last;
        return { g: Array.from({ length: n + 1 }, (_, l) => gap(d, l)), n, s, o, r };
      };
    MATE[a.i] = mate(a, b, 1);
    MATE[b.i] = mate(b, a, -1);
  });
  CREW = [...R.crews].sort((a, b) => a[2] - b[2]);
  STOPS = CREW.flatMap((c, r) => c[5].map((v, k) => ({ r, v, k, c })));
}
export const gapEnd = (d: Driver, l: number) => GAP[d.i][Math.min(l, d.last)];

/* ---------- the stage, in pixels. x0 is the start of the race, x1 the flag; the list of names stands to the left of it, row by row */
export const GEO = { w: 900, h: 590, rh: 26.8, x0: 44, x1: 830 };
export const ROW = new Float32Array(MAX);
const wide = () => GEO.x1 - GEO.x0,
  left = () => GEO.x0 - GEO.w / 2;
/** Across the stage: laps, which everybody in a race has in common, or else the clock. */
export const LX = (l: number) => left() + (wide() * l) / N;
export const CLOCKX = (t: number) => left() + wide() * clamp(t / TE);
const PX = (d: Driver, i: number) => (R.race ? LX(PU[i]) : CLOCKX(TM[d.i][i])), // point i of a line
  DX = (d: Driver, l: number) => (R.race ? LX(l + 1) : CLOCKX(d.T[l + 1])); // the end of lap l
export const RY = (r: number) => GEO.h / 2 - (r + 0.5) * GEO.rh;
const LEFT = () => -GEO.w / 2 - 10,
  TOP = () => GEO.h / 2,
  BOT = () => -GEO.h / 2,
  pitch = () => wide() / (R.race ? N : TE / LTB); // from one lap to the next

/** the colours of the paint that is on, for the figures as 0 to 255 */
type Colours = Omit<Paint, "g" | "k" | "s"> & { g: number[]; k: number[]; s: number[] };
let PAL: Colours,
  OWN: number[][] = [];
export const setPal = (p: Paint) => {
  const big = (a: number[]) => a.map(v => v * 255);
  PAL = { ...p, g: big(p.vg), k: big(p.vk), s: big(p.vs) };
  OWN = p.tm.map(rgb);
};
/** 2 the driver you follow, 1 the one you compare with */
export const role = (d: Driver) => (d.c == S.sel ? 2 : d.c == S.riv ? 1 : 0);
export const TYC = (k: string) => rgb(PAL.tyC[k] || "#888888");
const mix3 = (a: number[], b: number[], k: number) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k),
  own = (d: Driver) => OWN[d.i],
  tone = (d: Driver, quiet = 0.58) => (role(d) ? own(d) : mix3(own(d), PAL.g, quiet)),
  HW = [0.85, 1.7, 2.7],
  BR = (r: number) => clamp(pitch() * [0.16, 0.26, 0.36][r], [1.2, 1.8, 2.5][r], [2.5, 4.2, 5.8][r]),
  put = (o: Out, c: number[]) => {
    o[4] = c[0];
    o[5] = c[1];
    o[6] = c[2];
  };

/* ---------- numbers some of the pictures need */
const byTeam = () => V.standings[1] == 1,
  ptsOf = (d: Driver): number[] | null => (byTeam() ? (REP[d.team] == d ? TSUM[d.team] : null) : SUM[d.c]) ?? null, // after each race, of a driver or, once for its two drivers, of a team
  full = () => POINTS[+byTeam()];
export const QX = () => V.crews[1];
/** The chance of a driver to come in one of the first n places. */

export const isOut = (d: Driver) => !!O.find(o => o.d == d)?.out;
/** The timing road: how many seconds fit on it. */
export const TIME = { k: 60 };
export const fitTime = () => {
  const m = Math.max(R.race ? 8 : 0.8, ...O.filter(o => !o.out && !o.lap).map(o => o.gap ?? 0));
  TIME.k = [1, 2, 3, 5, 10, 20, 30, 45, 60, 80, 100].find(v => v >= m) || 120;
};
const ENDX = () => GEO.x1 - GEO.w / 2 - Math.max(0, 138 - (GEO.w - GEO.x1)); // "Hülkenberg same" fits beside it
export const CARW = () => clamp(GEO.w * 0.078, 44, 88);
export const ROADX = (g: number) => GEO.w / 2 - 14 - Math.min(1.02, g / TIME.k) * (GEO.w - 150);
const gmax = () => (R.race ? 100 : 5),
  GY = (g: number) => TOP() - 16 - clamp(g / gmax(), 0, 1.02) * (GEO.h - 30),
  PY = (t: number) => TOP() - 16 - clamp((t - LTB) / (LTH - LTB)) * (GEO.h - 34),
  WX = (r: number) => left() + (wide() * r) / rounds, // a weekend of the season
  SY = (p: number) => BOT() + 16 + (p / full()) * (GEO.h - 30);
const CREWX = () => ENDX() + 64; // the end of a crew's line; its figure has to stand beside it, inside the window
export const CX = (v: number) => left() + ((v - Q0) / (QX() - Q0)) * (CREWX() - left());
const QXX = (v: number) => left() + (Math.min(0.92, v) / 0.92) * (ENDX() - left()),
  on = (r: number) => PAIR[r].some(d => R.mates[V.mates[0]]?.[2].includes(d.c)),
  finRow = (d: Driver) => (hidden() ? PL[d.i][1] : D.filter(x => x.run && x.fin < d.fin).length),
  PAIRC = (d: Driver, hi: boolean) => {
    const m = MATE[d.i];
    return mix3(m.s > 0 ? own(d) : mix3(own(d), PAL.k, 0.55), PAL.g, hi ? 0 : 0.35);
  },
  /** speed at s metres of its fastest lap; 0 without telemetry */
  vAt = (d: Driver, s: number) => {
    const v = d.tel?.v;
    if (!v) return 0;
    const f = clamp(s / SHAPES.LEN) * (v.length - 1),
      i = Math.min(v.length - 2, f | 0);
    return lerp(v[i], v[i + 1], f - i);
  };
/* names at the end of the lines, moved apart where they would touch */
const endTags = (l: Driver[], y: (d: Driver) => number | null, x: number, gap: number): Tag[] => {
  let last = 1e9;
  return l
    .map((d): [Driver, number | null] => [d, y(d)])
    .filter((q): q is [Driver, number] => q[1] != null)
    .sort((p, q) => q[1] - p[1])
    .map(([d, v]) => {
      last = Math.min(v, last - gap);
      return { x, y: last, t: d.c, a: "l" as const, c: d.c, b: role(d) };
    })
    .filter(q => q.y > BOT() + 3 || q.b);
};
const last = (y: (d: Driver, l: number) => number | null): Tag[] => {
  const all = ended() || (!S.hide && R.done),
    l = all ? N : Math.max(1, lap() - 1),
    room = GEO.w > 420 ? 12 : 7,
    gap = GEO.rh < 22 ? 13 : 15;
  if (R.race)
    return endTags(
      D.filter(d => d.run && d.last >= Math.min(l, N - 3)),
      d => y(d, Math.min(l, d.last)),
      LX(l) + room,
      gap,
    );
  // everybody's last lap ended at another second: a name stands where its line ends, or under one that is there already
  const done: Tag[] = [];
  for (const [d, k, v] of D.filter(d => d.run)
    .map((d): [Driver, number] => [d, all ? d.last : d.T.findLastIndex(t => t <= S.t)])
    .map(([d, k]): [Driver, number, number | null] => [d, k, k > 0 ? y(d, k) : null])
    .sort((p, q) => (q[2] ?? 0) - (p[2] ?? 0))) {
    if (v == null) continue;
    const tag: Tag = { x: CLOCKX(d.T[k]) + room, y: v, t: d.c, a: "l", c: d.c, b: role(d) };
    for (const q of done.sort((p, q) => q.y - p.y))
      if (Math.abs(q.x - tag.x) < 44 && Math.abs(q.y - tag.y) < gap) tag.y = q.y - gap;
    done.push(tag);
  }
  return done.filter(q => q.y > BOT() + 3 || q.b);
};
/** The forecast of the driver you follow: how many of the 1,000 races ended in each place, and how the dots are stacked. */
export const ODDS = () => {
  const f = R.pred.find(q => q[0] == S.sel)?.[8],
    n = D.map((_, p) => Math.round((f?.[p] || 0) * 1000));
  if (f) n[n.indexOf(Math.max(...n))] += 1000 - n.reduce((a, b) => a + b, 0);
  const room = GEO.w * 0.64 - (GEO.w > 560 ? 178 : 64),
    sub = GEO.rh > 24 ? 5 : GEO.rh > 18 ? 4 : 3;
  return {
    n,
    x: -GEO.w / 2 + GEO.w * 0.36,
    sub,
    p: Math.min((GEO.rh - 3) / sub, room / Math.ceil(Math.max(1, ...n) / sub)),
  };
};
/** Which place dot n of the forecast stands for, and how many dots of that place come before it. */
const place = (q: ReturnType<typeof ODDS>, n: number) => {
  let a = 0,
    p = 0;
  while (p < q.n.length && n >= a + q.n[p]) a += q.n[p++];
  return [p, n - a];
};
/* how high the laps are wound up under the track: all of them, and so far */
export const PMAX = 1.15;
export const PILE = () => clamp(passed(S.t)) * PMAX;
/** from the middle of the field outwards, in places */
const side = (place: number) => (D.length / 2 - 1 - place) * OUT;

/* what a picture has worked out before its lines and dots are asked for */
let odds: ReturnType<typeof ODDS>,
  quali: Record<string, (typeof R.quali)[number]> = {},
  there: Place[] = [], // the cars by their number
  crewY: number[] = [],
  tries: Try[] = [],
  ringAt: (u: number) => number[] = () => [0, 0, 0, 0],
  ringLut: number[][] = [];
/** A row of the picture of whole races: how high, how large its dots, the tyre of every lap, the stops, the laps that were on each
    set before, whether the driver lacks one, what stands at its end and how loud, and the number of its mix, which a press on it
    chooses. */
interface Try {
  y: number;
  r: number;
  k: string;
  stops: number[];
  old: number[];
  no: boolean;
  t: string;
  b: number;
  mix: number;
}
/** The plan that is being tried, large; then every mix of tyres at its best; then what the driver has done so far. */
const planRows = (): Try[] => {
  const q = tried();
  if (!q) return [];
  const { b, all, mine, have } = q,
    d = BY[S.sel],
    here = b.here && O.find(o => o.d == d),
    real = here ? d.tyre.slice(0, doneLap(here)) : "",
    u = GEO.h / (all.length + (b.here ? 5.4 : 3.6)),
    pt = wide() / b.laps,
    end = (p: Plan) => {
      const more = p.cost - all[0].cost;
      return p.lack ? "no set" : more < 0.05 ? "Best" : `+${more.toFixed(1)} s`;
    },
    row = (p: Plan, at: number, r: number, loud: number): Try => {
      const lens = stints(b, p.stops);
      return {
        y: TOP() - at * u,
        r,
        k: lens.map((n, i) => p.tyres[i].repeat(n)).join(""),
        stops: p.stops,
        old: have && !p.lack ? before(p.tyres, lens, have) : [],
        no: !!p.lack,
        t: end(p),
        b: loud,
        mix: p.mix + 1,
      };
    },
    small = clamp(Math.min(pt * 0.34, u * 0.26), 1.3, 5);
  return [
    row(mine, 1.5, clamp(Math.min(pt * 0.47, u * 0.44), 2, 9), 2),
    ...all.map((p, i) => row(p, 3.6 + i, small, +(p.mix == mine.mix))),
    ...(real
      ? [{ y: TOP() - (4.7 + all.length) * u, r: small, k: real, stops: d.pit.filter(l => l < real.length), old: [], no: false, t: "", b: 0, mix: 0 }]
      : []),
  ];
};
const PLANX = (l: number) => left() + (wide() * l) / (R.basis?.laps ?? N); // a practice has other laps than the race
/** The mix of tyres that dot n stands for; 0 for none. */
export const mixAt = (n: number) => tries[(n / LAPS) | 0]?.mix ?? 0;
/** The circuit that the race shelf shows, as points in any size. */
export const shelf = { pts: [] as number[][] };

const flat = { st: 8, flat: 1 as const, rate: () => wide() / TE },
  still = { ...flat, full: 1 as const, rate: () => 0 },
  rowLine = (d: Driver, i: number, _l: number, o: Out) => {
    o[0] = i ? PX(d, i) : LEFT();
    o[1] = RY(ROW[d.i]);
    o[3] = HW[role(d)] * 0.62;
    put(o, tone(d));
  };
export const F = {
  /* the race wound up: one ring for each lap under the track, in the order the cars were running, the leader on the outside */
  track: {
    view: [SHAPES.YAW, 0.62],
    st: 1,
    gone: 1,
    sort: "now",
    box: () => [
      -SHAPES.BOX[0] - 0.154,
      SHAPES.BOX[0] + 0.154,
      -0.16,
      PILE() + SHAPES.TOP - 0.02,
      -SHAPES.BOX[1] - 0.163,
      SHAPES.BOX[1] + 0.163,
    ],
    rate: () => 0.05,
    line(d, i, _l, o) {
      const p = RING[i % K],
        f = side(LN[d.i][i]) * 0.0066;
      o[0] = p[0] + p[2] * f;
      o[1] = p[1] + passed(TM[d.i][i]) * PMAX;
      o[2] = p[3] + p[4] * f;
      o[3] = i % K < 2 && rested(d, (i / K) | 0) ? 0 : 0.0033; // a ring ends in the garage, and another one begins
      put(o, own(d));
    },
    dot(d, l, o) {
      const p = RING[0],
        f = side(LN[d.i][l * K + K]) * 0.0066;
      o[0] = p[0] + p[2] * f;
      o[1] = p[1] + passed(d.T[l + 1]) * PMAX;
      o[2] = p[3] + p[4] * f;
      put(o, own(d));
    },
  },
  /* two laps as walls round the circuit: the higher, the faster. Every lap of a line is in its wall */
  walls: {
    view: [SHAPES.YAW, 0.44],
    st: 1,
    sort: "now",
    box: () => [-SHAPES.BOX[0] - 0.204, SHAPES.BOX[0] + 0.204, 0, 1.3, -SHAPES.BOX[1] - 0.163, SHAPES.BOX[1] + 0.163],
    rate: () => 0,
    full: 1,
    line(d, i, l, o) {
      const k = i % K,
        p = RING[k],
        r = role(d),
        f = r ? (r == 2 ? 0.035 : -0.035) * OUT : side(d.i) * 0.008;
      o[0] = p[0] + p[2] * f;
      o[2] = p[3] + p[4] * f;
      if (r) {
        const e = l == d.last - 1;
        o[1] = ((vAt(d, SK[k]) / 340) * 1.25 * (l + 1)) / d.last;
        o[3] = e ? 0.011 : 0.0032;
        put(o, e ? tone(d) : mix3(tone(d), PAL.g, 0.34));
      } else {
        o[3] = l ? 0 : 0.004;
        put(o, mix3(PAL.k, PAL.g, 0.72));
      }
    },
    dot(_d, l, o) {
      const p = RING[l % K];
      o[0] = p[0];
      o[2] = p[3];
    },
    tags() {
      const v = V.pedals[0];
      return (v ? [v] : [1, 4, 8, 12])
        .filter(n => R.cor[n - 1])
        .map(n => {
          const s = (R.cor[n - 1][3] / R.len) * SHAPES.LEN,
            p = SHAPES.map(s);
          return {
            x: p[0],
            y: (Math.max(vAt(BY[S.sel], s), vAt(BY[S.riv], s)) / 340) * 1.25 + 0.05,
            z: p[2],
            t: "Turn " + R.cor[n - 1][0],
            a: "c",
            b: 1,
          };
        });
    },
  },
  /* distance to the leader, or to the fastest lap so far */
  gap: {
    ...flat,
    sort: "now",
    line(d, i, l, o) {
      const a = gapEnd(d, l),
        b = gapEnd(d, l + 1),
        g = lerp(a, b, UK[i - l * K]);
      o[0] = PX(d, i);
      o[1] = GY(g);
      o[3] = (R.race ? g : Math.max(a, b)) > gmax() ? 0 : HW[role(d)]; // where nobody races a line begins with the first quick lap
      put(o, tone(d));
    },
    dot(d, l, o) {
      const g = gapEnd(d, l + 1);
      o[0] = DX(d, l);
      o[1] = GY(g);
      o[3] = g > gmax() ? 0 : BR(role(d));
      put(o, tone(d, 0.42));
    },
    tags: () => [
      ...(R.race ? [0, 30, 60, 90] : [0, 1, 2, 3, 4]).map((g): Tag => ({
        x: left() - 8,
        y: GY(g),
        t: g ? g + " s" : R.race ? "Leader" : "Fastest",
        a: "r",
        g: 1,
      })),
      ...last((d, l) => (gapEnd(d, l) > gmax() ? null : GY(gapEnd(d, l)))),
    ],
  },
  /* place, lap by lap. The lines start at the names, in grid order; where there is no grid, at the end of the first lap */
  place: {
    ...flat,
    sort: "grid",
    line(d, i, l, o) {
      o[0] = i ? PX(d, i) : LEFT();
      o[1] = RY(lerp(PL[d.i][l], PL[d.i][l + 1], sm(UK[i - l * K] * 1.5 - 0.25)));
      o[3] = R.race || l ? HW[role(d)] : 0;
      put(o, tone(d));
    },
    dot(d, l, o) {
      o[0] = DX(d, l);
      o[1] = RY(PL[d.i][l + 1]);
      o[3] = BR(role(d));
      put(o, tone(d, 0.42));
    },
    tags: () => last((d, l) => RY(PL[d.i][l])),
  },
  /* lap times. Higher is faster; the driver you follow is in the colours of the tyres */
  pace: {
    ...flat,
    sort: "now",
    line(d, i, l, o) {
      const roll = (l: number) => !R.race && !((d.lt[l] ?? NEVER) < LTH); // in and out of the garage, or cooling the tyres
      const a = d.lt[Math.max(0, l - 1)] || d.lt[l] || LTH,
        b = d.lt[l] || a;
      o[0] = PX(d, i);
      o[1] = PY(lerp(a, b, UK[i - l * K]));
      o[3] = roll(l) || roll(l - 1) ? 0 : role(d) == 2 ? 1.3 : role(d) ? 0.9 : 0;
      put(o, mix3(tone(d), PAL.g, 0.3));
    },
    dot(d, l, o) {
      const r = role(d),
        t = d.lt[l];
      o[0] = DX(d, l);
      o[1] = PY(t || LTH);
      o[3] = !t || (!R.race && t >= LTH) ? 0 : r == 2 ? BR(2) * 1.25 : r ? BR(1) * 1.1 : BR(0) * 0.95;
      o[7] = r == 1 ? 0 : 1;
      put(o, r == 2 ? TYC(d.tyre[l]) : r ? tone(d) : mix3(PAL.k, PAL.g, 0.7));
    },
    tags: () =>
      Array.from({ length: 4 }, (_, i) => (Math.floor(LTB / 5) + 1 + i) * 5)
        .filter(t => t < LTH)
        .map(t => ({
          x: left() - 8,
          y: PY(t),
          t: `${(t / 60) | 0}:${String(t % 60).padStart(2, "0")}`,
          a: "r",
          g: 1,
        })),
  },
  /* a row of laps for every driver. The dot has the colour of the tyre and shrinks as the tyre gets old */
  tyres: {
    ...flat,
    sort: "now",
    glow: 0.3,
    line: rowLine,
    dot(d, l, o) {
      const a = d.age[l] || 1;
      o[0] = DX(d, l);
      o[1] = RY(ROW[d.i]);
      o[3] = clamp(
        Math.min(GEO.rh * 0.42, pitch() * 0.515 + (pitch() < 6 ? 2 : 0)) * (1 - 0.66 * clamp((a - 1) / 34)),
        1.2,
        11,
      );
      put(o, TYC(d.tyre[l]));
    },
  },
  /* where a stop would cost least: big dots are good laps to stop on */
  stops: {
    ...flat,
    sort: "now",
    line(d, i, l, o) {
      rowLine(d, i, l, o);
      o[3] = 0.55;
    },
    full: 1,
    ahead: 1,
    rate: () => 0,
    dot(d, l, o) {
      const w = plan(d),
        at = l + 1,
        c = w?.[5][at - w[4]];
      o[0] = DX(d, l);
      o[1] = RY(ROW[d.i]);
      o[3] = 1.1;
      put(o, mix3(PAL.k, PAL.g, 0.55));
      if (!w || c == null || at < lap() || flagged(d) || isOut(d)) return;
      o[3] = clamp(Math.min(GEO.rh * 0.4, pitch() * 1.05) * (0.16 + 0.84 * Math.exp(-c / 3)), 1.1, 11);
      o[2] = at == w[1] ? 4 : 2 - clamp(c / 12);
      put(o, at == w[1] ? PAL.s : mix3(PAL.k, PAL.g, 0.1 + 0.62 * clamp(c / 12)));
    },
    tags: () =>
      D.flatMap(d => {
        const w = plan(d);
        return !d.run || !w || isOut(d)
          ? []
          : [
              {
                x: GEO.x1 - GEO.w / 2 + 12,
                y: RY(ROW[d.i]),
                t: w[3]
                  ? GEO.w > 460
                    ? "No stop"
                    : "None"
                  : w[1] <= lap()
                    ? "Now"
                    : (GEO.w > 460 ? "Lap " : "") + w[1],
                a: "l",
                c: d.c,
                b: role(d),
              },
            ];
      }),
  },
  /* whole races, a dot for every lap in the colour of its tyre. A line leads from the driver to the plan that is being tried */
  plans: {
    ...still,
    sort: "now",
    before: () => (tries = planRows()),
    line(d, i, _l, o) {
      const y = RY(ROW[d.i]),
        to = tries[0]?.y ?? y;
      // from the name to the left of the words, up or down there, and along the plan
      o[0] = i > K ? lerp(left(), left() + wide(), PU[i] / d.last) : i ? left() - 16 * (1 - sm(clamp((i - 56) / 8))) : LEFT();
      o[1] = i > K ? to : lerp(y, to, sm(clamp((i - 4) / 50)));
      o[3] = role(d) == 2 && tries.length ? 1.1 : 0;
      put(o, tone(d));
    },
    dotN(n, o) {
      const q = tries[(n / LAPS) | 0],
        l = n % LAPS,
        k = q?.k[l];
      if (!k) return;
      // the laps of a set stand a little closer together, so that a stop is a gap also where the next set is of the same tyre
      const from = q.stops.findLast(s => s <= l) ?? 0,
        to = q.stops.find(s => s > l) ?? q.k.length;
      o[0] = PLANX(l + 1 + lerp(from && 0.35, to < q.k.length ? -0.35 : 0, (l - from) / (to - from - 1 || 1)));
      o[1] = q.y;
      o[3] = q.r;
      o[7] = q.no ? 0 : 1;
      // a white ring would not show on the light ground
      put(o, q.no && k == "H" ? mix3(PAL.k, PAL.g, 0.55) : mix3(TYC(k), PAL.g, q.b == 2 ? 0 : 0.16));
    },
    tags() {
      const q = tried(),
        a = tries[0];
      if (!q || !a) return [];
      const roomy = GEO.w > 460,
        over = (r: Try, t: string): Tag => ({ x: left() - 4, y: r.y + r.r + 13, t, a: "l" }),
        real = tries.find(r => !r.mix),
        at = q.mine.stops.map(l => PLANX(l + 0.5)),
        stop = (x: number, t: string | number): Tag => ({ x, y: a.y - a.r - 13, t: String(t), a: "c", b: 1 });
      return [
        ...tries.filter(r => r.t).map((r): Tag => ({ x: PLANX(q.b.laps) + 13, y: r.y, t: r.t, a: "l", b: r.b })),
        // where they would touch, one speaks for both
        ...(at[1] - at[0] < (roomy ? 112 : 28)
          ? [stop((at[0] + at[1]) / 2, roomy ? `Stops on laps ${q.mine.stops.join(" and ")}` : q.mine.stops.join(", "))]
          : q.mine.stops.map((l, i) => stop(at[i], roomy ? `Stop on lap ${l}` : l))),
        over(a, "Your plan"),
        ...(roomy ? [over(tries[1], "The best race on every mix of tyres")] : []),
        ...(real ? [over(real, `What ${BY[S.sel].sn} has done so far`)] : []),
      ];
    },
  },
  /* the laps the stewards looked at */
  cases: {
    ...flat,
    sort: "now",
    line: rowLine,
    dot(d, l, o) {
      o[0] = DX(d, l);
      o[1] = RY(ROW[d.i]);
      o[3] = clamp(pitch() * 0.15, 1.2, 2.2);
      put(o, mix3(PAL.k, PAL.g, 0.5));
      for (const q of LOOKED)
        if (q.d == d && q.lap == l + 1 && q.t <= S.t) {
          const p = /penalty|served/.test(q.k),
            x = q.k == "lap_deleted";
          o[3] = Math.max(o[3], clamp(Math.min(GEO.rh * 0.36, pitch() * 0.95) * (p ? 1.15 : 0.95), 4, p ? 10 : 8.5));
          o[2] = 3;
          o[7] = x ? 0 : 1;
          put(o, p ? rgb(PAL.pen) : x ? PAL.s : rgb(PAL.look));
        }
    },
  },
  /* a thousand simulated races: every strand is one of them, and ends in a dot at the place this driver finished */
  odds: {
    ...still,
    sort: "odds",
    strands: 1,
    line(d, _i, _l, o) {
      o[0] = LEFT();
      o[1] = RY(ROW[d.i]);
      put(o, tone(d));
    },
    before: () => (odds = ODDS()),
    dotN(n, o) {
      const [p, k] = place(odds, n);
      put(o, own(BY[S.sel]));
      o[0] = odds.x;
      o[1] = RY(Math.min(p, D.length - 1));
      if (p >= D.length) return;
      o[0] += ((k / odds.sub) | 0) * odds.p;
      o[1] += ((odds.sub - 1) / 2 - (k % odds.sub)) * odds.p;
      o[3] = odds.p * 0.43;
    },
    tags() {
      const q = ODDS(),
        f = BY[S.sel].fin - 1,
        h = !hidden() && R.race && V.prediction[2]; // the choice in the panel shows the result, or keeps it
      return q.n.flatMap((v, p): Tag[] => {
        const real = h && p == f;
        return [
          { x: q.x - 12, y: RY(p), t: nth(p + 1), a: "r", b: real ? 2 : 0 },
          ...(v || real
            ? [
                {
                  x: q.x + Math.ceil(v / q.sub) * q.p + 7,
                  y: RY(p),
                  t: (v || "none") + (real && GEO.w > 560 ? ": the real result" : ""),
                  a: "l" as const,
                  b: real ? 2 : 1,
                },
              ]
            : []),
        ];
      });
    },
  },
  /* from grid slot to place after one lap */
  start: {
    ...still,
    st: 1,
    sort: "grid",
    line(d, i, l, o) {
      const s = l ? 1 : PU[i],
        p = PL[d.i];
      o[0] = i ? lerp(left(), ENDX(), s) : LEFT();
      o[1] = RY(l ? p[1] : lerp(p[0], lerp(LN[d.i][i], p[1], sm(s * 4 - 3)), sm(s * 4)));
      o[3] = i > K ? 0 : HW[role(d)] * 1.25;
      put(o, tone(d, 0.5));
    },
    dot(d, l, o) {
      o[0] = ENDX();
      o[1] = RY(PL[d.i][1]);
      o[3] = l ? 0 : [5, 6.5, 8][role(d)];
      put(o, tone(d, 0.3));
    },
    tags: () =>
      D.filter(d => d.run).map(d => {
        const g = d.grid - 1 - PL[d.i][1];
        return {
          x: ENDX() + 14,
          y: RY(PL[d.i][1]),
          t: `${GEO.w > 760 ? d.sn : d.c} <em>${g > 0 ? "+" + g : g ? "−" + -g : "same"}</em>`,
          a: "l",
          c: d.c,
          b: role(d) || (Math.abs(g) > 5 ? 1 : 0),
          h: 1,
        };
      }),
  },
  /* from the grid to the flag, past the first lap */
  loom: {
    ...still,
    sort: "grid",
    line(d, i, _l, o) {
      const u = PU[i] / d.last,
        a = PL[d.i][0],
        b = PL[d.i][1],
        c = finRow(d),
        g = d.grid - d.fin;
      o[0] = i ? lerp(left(), ENDX(), u) : LEFT();
      o[1] = RY(u < 0.4 ? lerp(a, b, sm(u / 0.4)) : lerp(b, c, sm((u - 0.4) / 0.6)));
      o[3] = HW[role(d)] * 1.3;
      put(
        o,
        V.review[1] && !hidden()
          ? mix3(g > 0 ? rgb(PAL.up) : g < 0 ? rgb(PAL.dn) : PAL.k, PAL.g, role(d) ? 0 : 0.35)
          : tone(d, 0.45),
      );
    },
    dot(d, l, o) {
      o[0] = l ? ENDX() : lerp(left(), ENDX(), 0.4);
      o[1] = RY(l ? finRow(d) : PL[d.i][1]);
      o[3] = l > 1 ? 0 : [4, 5.5, 7][role(d)];
      put(o, tone(d, 0.3));
    },
    tags: () =>
      hidden()
        ? []
        : D.filter(d => d.run).map(d => ({
            x: ENDX() + 14,
            y: RY(finRow(d)),
            t: GEO.w > 620 ? d.sn : d.c,
            a: "l",
            c: d.c,
            b: role(d),
          })),
  },
  /* points through the season: a dot is a race weekend */
  season: {
    ...still,
    sort: "points",
    weekends: 1,
    line(d, i, _l, o) {
      const a = ptsOf(d),
        u = Math.min(rounds - +secret(), (i / (Math.max(1, Math.min(d.last, LAPS)) * K)) * rounds),
        r = Math.min(rounds - 1, u | 0),
        late = u > V.standings[0] + 0.02;
      o[0] = WX(u);
      o[1] = SY(a ? lerp(a[r], a[r + 1], sm((u - r) * 1.5 - 0.25)) : 0);
      o[3] = !a ? 0 : late ? 0.6 : HW[role(d)];
      put(o, late ? mix3(PAL.k, PAL.g, 0.82) : tone(d));
    },
    dot(d, l, o) {
      const a = ptsOf(d),
        r = Math.min(rounds, l + 1);
      o[0] = WX(r);
      o[1] = SY(a ? a[r] : 0);
      o[3] = !a || l >= rounds || r > V.standings[0] ? 0 : [2.6, 4.4, 6][role(d)];
      put(o, tone(d, 0.36));
    },
    tags() {
      const v = V.standings[0],
        top = Math.max(1, ...Object.values(byTeam() ? TSUM : SUM).map(a => a[a.length - 1 - +secret()])),
        step = [5, 10, 25, 50, 100, 200].find(q => top / q < 4) ?? 500;
      return [
        ...Array.from({ length: Math.floor(top / step) }, (_, i): Tag => ({
          x: left() - 8,
          y: SY((i + 1) * step),
          t: (i + 1) * step,
          a: "r",
          g: 1,
        })),
        ...endTags(
          D.filter(d => ptsOf(d) && d.run),
          d => SY(ptsOf(d)?.[v] ?? 0),
          WX(v) + (GEO.w > 420 ? 12 : 7),
          15,
        ).map(q => (byTeam() && q.c ? { ...q, t: teamN(BY[q.c].team), b: 0 } : q)),
      ];
    },
  },
  /* a dot for every pit stop of the season, a row for every crew */
  crews: {
    ...still,
    sort: "teams",
    before() {
      crewY = CREW.map((c, r) => {
        const own = D.filter(d => d.team == c[0]);
        return RY(own.length ? own.reduce((s, d) => s + ROW[d.i], 0) / own.length : r * 2 + 0.5);
      }); // between the names of its two drivers
    },
    line(d, i, _l, o) {
      const r = CREW.findIndex(c => c[0] == d.team);
      o[0] = i ? lerp(left(), CREWX(), PU[i] / N) : LEFT();
      o[1] = r < 0 ? RY(ROW[d.i]) : i > K ? crewY[r] : lerp(RY(ROW[d.i]), crewY[r], sm(i / K));
      o[3] = r < 0 ? 0 : 0.8;
      put(o, mix3(PAL.k, PAL.g, 0.62));
    },
    dotN(n, o) {
      const q = STOPS[n] || STOPS[0];
      if (!q) return;
      const hi = !V.crews[0] || R.crews[V.crews[0] - 1] == q.c,
        d = D.find(d => d.team == q.c[0]);
      o[0] = CX(clamp(q.v, Q0 + 0.1, QX()));
      o[1] = crewY[q.r] + Math.sin(q.k * 2.399) * GEO.rh * 0.62;
      o[3] = n >= STOPS.length || q.v > QX() ? 0 : clamp(GEO.rh * 0.17, 2.6, 5);
      put(o, !hi ? mix3(PAL.k, PAL.g, 0.7) : d ? own(d) : PAL.k);
    },
    tags: () =>
      CREW.map((c, r) => ({
        x: CREWX() + 12,
        y: crewY[r],
        t: `${Math.abs(c[2]) < 0.005 ? "" : c[2] < 0 ? "−" : "+"}${Math.abs(c[2]).toFixed(2)}`,
        a: "l",
        b: r ? 0 : 2,
      })),
  },
  /* team-mates: two lines, twisted while they are close, crossing when one passes the other */
  braid: {
    ...flat,
    sort: "teams",
    st: 4,
    line(d, i, l, o) {
      const m = MATE[d.i],
        p = PU[i];
      o[0] = i ? PX(d, i) : LEFT();
      o[1] = RY(ROW[d.i]);
      if (!m) return put(o, PAL.k);
      const y = (RY(ROW[d.i]) + RY(ROW[m.o.i])) / 2,
        a = Math.min(m.n - 1, l),
        g = lerp(m.g[a], m.g[a + 1], l >= m.n ? 1 : UK[i - l * K]) * m.s * FINE(),
        q = clamp(g / 26, -1, 1),
        w = (1 - sm(Math.abs(g) / 7)) * GEO.rh * 0.24,
        t = (p * TAU) / 2.2 + (m.s > 0 ? 0 : Math.PI),
        z = sm(p / 2);
      o[1] = lerp(o[1], y - Math.sign(q) * Math.abs(q) ** 0.7 * GEO.rh * 0.78 + Math.sin(t) * w, z);
      o[2] = Math.cos(t) * w * z;
      o[3] = p > m.n + 0.01 ? 0 : on(m.r) ? 2.4 : 1.5;
      put(o, PAIRC(d, on(m.r)));
    },
    dot(d, l, o) {
      const m = MATE[d.i];
      if (!m) return;
      F.braid.line(d, (l + 1) * K, Math.min(d.last - 1, l + 1), o);
      o[2] += 1;
      o[3] = l >= m.n ? 0 : on(m.r) ? 3.6 : 2.2;
    },
    tags: () =>
      PAIR.flatMap((p, r): Tag[] => {
        const m = MATE[p[0].i],
          here = O.find(o => o.d == p[0]),
          l = Math.min(m.n, here ? Math.max(0, doneLap(here)) : 0),
          g = m.g[l],
          w = g <= 0 ? p[0] : p[1];
        return l
          ? [
              {
                x: LX(N) + 12,
                y: (RY(ROW[p[0].i]) + RY(ROW[p[1].i])) / 2,
                t: GEO.w > 420 && Math.abs(g) < 1e6 ? `${w.c} +${sec(g)}` : w.c,
                a: "l",
                c: w.c,
                b: on(r) ? 2 : 0,
              },
            ]
          : [];
      }),
  },
  /* time left out there in qualifying, in three parts */
  left: {
    ...still,
    sort: "quali",
    before() {
      quali = Object.fromEntries(R.quali.map(q => [q[0], q]));
    },
    line(d, i, l, o) {
      const q = quali[d.c],
        r = role(d);
      o[0] = i ? lerp(left(), QXX(q?.[5] || 0), Math.min(1, PU[i] / 6)) : LEFT();
      o[1] = RY(ROW[d.i]);
      o[3] = l > 6 || !q ? 0 : HW[r] * 1.6; // who was not there has no line
      put(o, tone(d, 0.45));
    },
    dot(d, l, o) {
      const a = quali[d.c]?.[7] || [];
      let v = 0;
      for (let k = 0; k <= Math.min(2, l); k++) v += a[k] || 0;
      o[0] = QXX(v);
      o[1] = RY(ROW[d.i]);
      o[3] = l > 2 || (a[l] || 0) < 0.004 ? 0 : [4.5, 6, 7.5][role(d)];
      put(o, tone(d, 0.3));
    },
    tags: () =>
      D.flatMap((d): Tag[] => {
        const v = R.quali.find(x => x[0] == d.c)?.[5];
        return v == null || !d.run
          ? []
          : [
              {
                x: QXX(v) + 14,
                y: RY(ROW[d.i]),
                t: v < 0.005 ? "nothing left" : `${v.toFixed(v > 0.9 ? 1 : 2)} s${v > 0.92 ? " →" : ""}`,
                a: "l",
                c: d.c,
                b: role(d),
              },
            ];
      }),
  },
  /* the cars on one road, at their real distance in seconds. The dots behind a car are where it was on its last laps */
  road: {
    ...still,
    sort: "now",
    cars: 1,
    before() {
      there = [];
      O.forEach(o => (there[o.d.i] = o));
      fitTime();
    },
    line(d, i, l, o) {
      const q = there[d.i];
      o[0] = i ? lerp(LEFT(), GEO.w / 2, Math.min(1, PU[i] / 8)) : LEFT();
      o[1] = RY(ROW[d.i]);
      o[3] = l > 8 || !q || q.out ? 0 : HW[role(d)] * 0.5;
      put(o, tone(d, 0.62));
    },
    dot(d, l, o) {
      const q = there[d.i],
        k = q ? doneLap(q) - 1 - l : -1,
        g = gapEnd(d, l + 1),
        ok = q && !q.out && !q.lap && k >= 0 && k < 10 && g < TIME.k;
      o[0] = ok ? ROADX(g) - CARW() * 0.5 : LEFT();
      o[1] = RY(ROW[d.i]);
      o[3] = ok ? lerp([3.2, 4.4, 5.4][role(d)], 1.4, k / 10) : 0;
      put(o, tone(d, 0.36));
    },
  },
  /* another circuit, for the race shelf: all lines run round it side by side, and the dots fill the road between them */
  shelf: {
    ...still,
    sort: "now",
    before() {
      const q = shelf.pts.length ? shelf.pts : R.x.map((x, i) => [x, -R.y[i]]),
        n = q.length,
        Q = [0];
      for (let i = 1; i <= n; i++) Q.push(Q[i - 1] + Math.hypot(q[i % n][0] - q[i - 1][0], q[i % n][1] - q[i - 1][1]));
      const X = q.map(v => v[0]),
        Y = q.map(v => v[1]),
        x0 = Math.min(...X),
        x1 = Math.max(...X),
        y0 = Math.min(...Y),
        y1 = Math.max(...Y),
        k = Math.min((GEO.w * 0.84) / (x1 - x0), (GEO.h * 0.84) / (y1 - y0));
      ringAt = u => {
        const s = (u % 1) * Q[n];
        let i = 0,
          h = n - 1;
        while (h - i > 0) {
          const m = (i + h + 1) >> 1;
          Q[m] <= s ? (i = m) : (h = m - 1);
        }
        const f = (s - Q[i]) / (Q[i + 1] - Q[i]),
          [a, b, c, d] = [-1, 0, 1, 2].map(e => q[(i + e + n) % n]),
          at = [0, 1].map(
            e =>
              0.5 *
              (2 * b[e] +
                (c[e] - a[e]) * f +
                (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f +
                (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f ** 3),
          ),
          [x, y] = [0, 1].map(
            e =>
              c[e] -
              a[e] +
              2 * (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f +
              3 * (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f * f,
          ),
          l = Math.hypot(x, y) || 1;
        return [(at[0] - (x0 + x1) / 2) * k, -(at[1] - (y0 + y1) / 2) * k, y / l, x / l];
      };
      ringLut = Array.from({ length: 1025 }, (_, i) => ringAt(i / 1024));
    },
    line(d, i, _l, o) {
      const n = Math.min(d.last, LAPS) * K,
        p = ringLut[Math.round((i / n) * 1024)],
        f = (d.i - (D.length - 1) / 2) * 0.9;
      o[0] = p[0] + p[2] * f;
      o[1] = p[1] + p[3] * f;
      o[3] = n < 512 ? 0 : 0.5; // the line of a car that stopped early has too few points and would cut the corners
      put(o, mix3(PAL.k, PAL.g, 0.72));
    },
    dotN(n, o) {
      const r = (n / 5) | 0,
        p = ringAt(Math.min(0.9999, r / 287)),
        f = ((n % 5) - 2) * 4.6;
      if (r > 286) return;
      o[0] = p[0] + p[2] * f;
      o[1] = p[1] + p[3] * f;
      o[3] = r < 3 ? 3.4 : 1.9;
      put(o, r < 3 ? PAL.s : PAL.k);
    },
  },
  /* nothing yet: every line lies below the window and waits */
  blank: {
    ...still,
    sort: "now",
    line(d, i, _l, o) {
      o[0] = LX(PU[i]);
      o[1] = BOT() - 140;
      put(o, tone(d));
    },
    dot(d, l, o) {
      o[0] = LX(l + 1);
      o[1] = BOT() - 140;
      put(o, tone(d));
    },
  },
} satisfies Record<string, Form>;
export type Name = keyof typeof F;
/** A form by its name, with everything a form can have. */
export const form = (n: Name): Form => F[n];

/* ---------- filling a picture in, for the graphics card: place and width, then colour, of every point and every dot */
const P = new Float32Array(TW * TH * 4),
  C = new Uint8Array(TW * TH * 4),
  BC = new Uint8Array(NB * 4);
/** Where every dot of the picture is: x, y, z and radius, 0 for none. */
export const BP = new Float32Array(NB * 4);
export function fill(n: Name) {
  const f = form(n),
    { st } = f,
    o: Out = [0, 0, 0, 0, 0, 0, 0, 1],
    cars = D.slice(0, MAX);
  f.before?.();
  for (const d of cars) {
    const e = d.run ? Math.min(d.last, LAPS) * K : 0,
      r = f.flat ? role(d) : 0; // yours lie on top
    let z = d.i * NP * 4;
    for (let i = 0; i < NP; i += st) {
      if (i <= e || i - st < e) {
        const j = Math.min(i, e);
        o[0] = o[1] = o[2] = o[3] = 0;
        if (d.run) f.line(d, j, Math.min(Math.min(d.last, LAPS) - 1, (j / K) | 0), o);
        if (i > e) o[3] = 0;
      }
      if (i > e) o[3] = 0; // after its last lap a line stays at its end, without a width
      for (let s = 0; s < st && i + s < NP; s++, z += 4) {
        P[z] = o[0];
        P[z + 1] = o[1];
        P[z + 2] = o[2] + r;
        P[z + 3] = o[3];
        C[z] = o[4];
        C[z + 1] = o[5];
        C[z + 2] = o[6];
        C[z + 3] = 255;
      }
    }
  }
  for (let k = 0; k < NB; k++) {
    const d = cars[(k / LAPS) | 0] as Driver | undefined,
      l = k % LAPS,
      q = k * 4;
    o.fill(0);
    o[7] = 1;
    if (f.dotN) f.dotN(k, o);
    else if (d?.run && l < (f.ahead && R.live && !isOut(d) ? N : d.last)) f.dot?.(d, l, o);
    BP[q] = o[0];
    BP[q + 1] = o[1];
    BP[q + 2] = o[2] + (f.flat ? (f.dotN ? 1 : d ? role(d) : 0) * 2 + 1 : 0); // above every line; yours above the others
    BP[q + 3] = o[3];
    BC[q] = o[4];
    BC[q + 1] = o[5];
    BC[q + 2] = o[6];
    BC[q + 3] = o[7] * 255;
  }
  return { P, C, BP, BC };
}
/* the thousand strands of the forecast: from the driver's name to each finishing place */
export const SN = 1000;
export const SP = 24;
export const SW = 2048;
export const SH = Math.ceil((SN * SP) / SW);
/** how far along its strand every point is */
export const ST = new Float32Array(SW * SH);
for (let i = 0; i < SN * SP; i++) ST[i] = (i % SP) / (SP - 1);
const SA = new Float32Array(SW * SH * 4);
export function strands() {
  F.odds.before();
  const y0 = RY(ROW[BY[S.sel].i]),
    x0 = LEFT(),
    o: Out = [0, 0, 0, 0, 0, 0, 0, 1];
  for (let n = 0; n < SN; n++) {
    F.odds.dotN(n, o);
    const y1 = o[1],
      a = 0.3 + 0.34 * rnd(n),
      b = 0.44 + 0.3 * rnd(n + 0.5),
      e = rnd(n + 0.25) * TAU;
    for (let j = 0; j < SP; j++) {
      const u = j / (SP - 1),
        k = (n * SP + j) * 4;
      SA[k] = lerp(x0, odds.x - 4, u);
      SA[k + 1] = lerp(y0, y1, sm((u - a) / b + 0.5)) + Math.sin(u * 7 + e) * GEO.rh * 1.4 * u * (1 - u) * rnd(n + 0.7);
      SA[k + 2] = -1;
      SA[k + 3] = 0.55;
    }
  }
  return SA;
}

/** What a dot says when you point at it. */
export const dotSay = (n: Name, k: number): string => {
  if (n == "odds") {
    const [p] = place(odds, k);
    return p >= D.length
      ? ""
      : `One of the ${odds.n[p]} races, of 1,000, in which <b>${BY[S.sel].sn}</b> came ${nth(p + 1)}`;
  }
  if (n == "crews") {
    const q = STOPS[k];
    return q
      ? `<b>${q.c[0].replace(" F1 Team", "")}</b>: one stop, ${Math.abs(q.v).toFixed(2)} s ${q.v <= 0 ? "quicker" : "slower"} than usual`
      : "";
  }
  const d = D[(k / LAPS) | 0],
    l = k % LAPS;
  if (n == "plans") {
    const q = tries[(k / LAPS) | 0],
      t = q?.k[l],
      set = q?.stops.filter(s => s <= l).length ?? 0,
      old = l + 1 - (set && q.stops[set - 1]) + (q?.old[set] ?? 0);
    return !t
      ? ""
      : !q.mix
        ? lapSay(BY[S.sel], l)
        : `<b>${TY[t][0]}s</b> on lap ${l + 1}, ${plural(old, "lap")} old: ${((R.basis?.wear[t] ?? 0) * old).toFixed(1)} s slower than new`;
  }
  if (!d) return "";
  if (n == "season") {
    const a = ptsOf(d);
    return a && l < R.rounds.length
      ? `<b>${byTeam() ? teamN(d.team) : d.sn}</b>: ${a[l + 1]} points after ${R.rounds[l]}, ${a[l + 1] - a[l]} of them there`
      : "";
  }
  if (n == "left") {
    const q = quali[d.c]?.[7];
    return q && l < 3 ? `<b>${d.sn}</b> left ${q[l].toFixed(2)} s in part ${l + 1} of the lap` : "";
  }
  if (n == "start" || n == "loom")
    return `<b>${d.sn}</b>: from ${nth(d.grid)} to ${nth((n == "start" || !l ? PL[d.i][1] : finRow(d)) + 1)}`;
  if (n == "stops" && l + 1 >= lap()) {
    const w = plan(d),
      c = w?.[5][l + 1 - w[4]];
    return !w || c == null
      ? ""
      : `<b>${d.sn}</b>: stopping on lap ${l + 1} ${c < 0.05 ? "costs the least" : `costs ${c.toFixed(1)} s more than ${w[3] ? "going to the flag" : `on lap ${w[1]}`}`}`;
  }
  if (n == "cases") {
    const q = LOOKED.filter(q => q.d == d && q.lap == l + 1 && q.t <= S.t).at(-1);
    if (q) return `<b>${d.sn}</b>, lap ${l + 1}: ${kind(q.m).toLowerCase()}`;
  }
  return lapSay(d, l);
};
export const lapSay = (d: Driver, l: number) => {
  const t = d.lt[l],
    k = d.tyre[l],
    age = d.age[l];
  return (
    `<b>${d.sn}</b>, lap ${l + 1}: ${t ? mss(t).slice(0, -2) : "no time"}, ${nth(PL[d.i][l + 1] + 1)}.` +
    (TY[k] && k != "?" ? ` ${TY[k][0]}s${age == null ? "" : `, ${age} lap${age == 1 ? "" : "s"} old`}` : "")
  );
};
