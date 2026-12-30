/* What the screens are made of: the colours that are on, a name in the sentence, lines and boxes, the small choices of a screen,
   the map, race control's news, the timing board. No figure holds a colour of its own: teams (d.pc), tyres (TY) and good or bad
   (CP) come from draw/paint.ts, fitted to the panel; d.gc and TG are the same for the open ground. */
import { GLOW, type Paint } from "../draw/paint";
import * as track from "../draw/track";
import type { Part } from "../race/ask";
import {
  BY,
  D,
  N,
  O,
  R,
  S,
  age,
  away,
  bests,
  cap,
  clamp,
  cond,
  cum,
  doneLap,
  ended,
  fate,
  gapT,
  laptel,
  list,
  me,
  mss,
  clock,
  noTime,
  nth,
  pos,
  prog,
  sec,
  spd,
  tel,
  tyre,
  unit,
  type Place,
} from "../race/engine";
import { surname, type Driver, type Message, type Tel } from "../race/race";

type Conditions = ReturnType<typeof cond>;
/** One small choice of a screen: words side by side, a slider, or (get, set) a list of drivers. */
export interface Dial {
  l: string | ((v: number) => string);
  readonly min: number;
  readonly max: number;
  step: number;
  /** where it starts */
  readonly v0: number;
  words: string[] | null;
  f: (v: number) => string | number;
  /** its range or its start follows the session: a lap, a round, a team */
  follows?: boolean;
  get?: () => number;
  set?: (v: number) => void;
  /** it is only there where somebody wins */
  race?: 1;
  /** where it stands, if that is worked out; null: there is no such choice at the moment */
  now?: () => number | null;
  /** what else changes on its screen when it is made */
  then?: (v: number[]) => void;
}
export interface Screen {
  /** its name in the menu */
  n: string;
  /** its choices, up to four */
  k: (Dial | null)[];
  /** one plain sentence, and the figure for a box; v: the choices made, one for each of k */
  say: (v: number[]) => string;
  r: (w: number, h: number, v: number[]) => string;
  /** what moves in the figure from one frame to the next */
  live?: (t: number, v: number[]) => void;
  /** drawn again a few times a second, or on every lap */
  fast?: 1;
  lap?: 1;
  /** it tells how the race ends */
  res?: 1;
  /** the answers it cannot do without, besides the session itself */
  needs?: (v: number[]) => Part[];
}
/** One line of the championship: a driver or a team, its colour on a panel and on the ground, its points round by round. */
export interface Row {
  c: string;
  s: string;
  h: string;
  g: string;
  b: number[];
  p: number;
}
export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [
  ...r.querySelectorAll<T>(s),
];

export const TY: Record<string, string[]> = {
  S: ["Soft", GLOW.S],
  M: ["Medium", GLOW.M],
  H: ["Hard", GLOW.H],
  I: ["Intermediate", GLOW.I],
  W: ["Wet", GLOW.W],
  "?": ["Unknown", GLOW["?"]],
};
/** tyre colours for the open ground */
export const TG: Record<string, string> = {};
export const CP = {} as Paint["P"];
let TEAM: Record<string, Driver> = {};
export const pcOf = (c: string) => TEAM[c]?.pc || c;
export const gcOf = (c: string) => TEAM[c]?.gc || c;
export const dress = (p: Paint) => {
  D.forEach((d, i) => {
    d.gc = p.tm[i];
    d.pc = p.tp[i];
  });
  Object.assign(TG, p.tyG);
  Object.assign(CP, p.P);
};

/** A driver by three letters, also one who is not in the session on screen but in its season. */
export const who = (c: string): Pick<Driver, "c" | "name" | "sn" | "pc" | "gc"> => {
  if (BY[c]) return BY[c];
  const q = R.stand.find(q => q[0] == c),
    name = q?.[1] ?? c;
  return { c, name, sn: surname(name), pc: pcOf(q?.[3] ?? "#8a8f98"), gc: gcOf(q?.[3] ?? "#8a8f98") };
};
/* a name in the sentence is a choice: pressing it opens the list of drivers. 0 changes the driver you follow, 1 the one you compare with */
export const nm = (c: string, k: string | 0 = 0, n = +(c == S.riv)) =>
  `<b data-who="${n}" data-d="${c}" style="--t:${who(c).gc}">${k || who(c).sn}</b>`;
/** " in part 3", where a driver has no time in that part of a qualifying but one from before it. */
export const inPart = (o: Place, t = S.t) =>
  R.knockout && o.d.good.some(q => q[0] <= t) ? ` in part ${o.part + 1}` : "";
/** Where nobody races: what to say of a driver without a lap time. */
export const untimed = (o: Place, t = S.t) =>
  ended(t) ? `set no time${inPart(o, t)}` : `has no time${inPart(o, t)} yet`;
/** How far behind a car is: behind the leader, the car ahead of it (1) or the driver you follow (2). */
export const behind = (o: Place, from = 0) => {
  const to = from == 2 ? me() : from ? O[o.i - 1] : null;
  if (o.out || o.gap == null || to?.gap == null || (from == 1 && o.lap)) return gapT(o);
  return o == to ? sec(0) : (o.gap < to.gap ? "−" : "+") + sec(o.gap - to.gap);
};
/* two cars in one sentence. It begins with the driver you follow, so that a name keeps its place when the order turns round */
export const pair = (c: string, e: string): string => {
  const a = O[pos(c)],
    b = O[pos(e)],
    x = nm(c, 0, 0),
    y = nm(e, 0, 1),
    // what became of a car that is out, or has no time; else ""
    no = (o: Place) => (o.out ? fate(o.d) : noTime(o) ? untimed(o) : ""),
    at = (o: Place) => nth(o.i + 1),
    first = !a.i && b.i == 1;
  if (S.t < 4) return R.race ? `Lights out in ${R.place}` : `${R.session} in ${R.place}`;
  if (no(a) && no(a) == no(b)) return `${x} and ${y} ${no(a).replace("is", "are").replace("has", "have")}`;
  if (no(a) || no(b)) return `${x} ${no(a) || "is " + at(a)}, ${y} ${no(b) || "is " + at(b)}`;
  if (ended() && (R.race || R.knockout)) {
    const wins = R.race ? "wins" : "takes pole";
    return first
      ? `${x} ${wins} ${R.race ? "from" : "ahead of"} ${y}`
      : a.i
        ? `${x} comes ${at(a)}, ${y} ${at(b)}`
        : `${x} ${wins}, ${y} comes ${at(b)}`;
  }
  if (!R.race) {
    const d = (a.best ?? 0) - (b.best ?? 0);
    return !d
      ? `${x} and ${y} are equally fast`
      : first
        ? `${x} is fastest, ${sec(d)} s ahead of ${y}`
        : `${x} is ${sec(d)} s ${d < 0 ? "faster" : "slower"} than ${y}`;
  }
  const l = Math.floor(Math.abs(a.p - b.p)),
    by = l ? (l == 1 ? "a lap" : l + " laps") : Math.abs((a.gap ?? 0) - (b.gap ?? 0)).toFixed(1) + " s";
  return first ? `${x} leads ${y} by ${by}` : `${x} is ${by} ${a.i < b.i ? "ahead of" : "behind"} ${y}`;
};

/* ---------- drawing helpers */
export const svg = (w: number, h: number, s: string, l: string) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${l}">${s}</svg>`;
export const tx = (x: number, y: number, t: string | number, a = "start", c = "") =>
  `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${t}</text>`;
export const ln = (p: number[][], c: string, w = 2, o = 1) =>
  `<path d="M${p.map(q => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const rc = (x: number, y: number, w: number, h: number, c: string, r = 3, o = 1) =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${h.toFixed(1)}" rx="${r}" fill="${c}" fill-opacity="${o}"/>`;
/** a plain line where a figure would be */
export const note = (words: string) => `<p class="d" style="font-size:16px">${words}</p>`;
export const ty = (k: string, n: string | number = "") =>
  `<span class="ty" style="--t:${TY[k][1]}" title="${TY[k][0]}">${n}</span>`;
const HEAT: number[][][] = [
  [
    [37, 99, 235],
    [16, 185, 205],
    [46, 204, 113],
    [255, 214, 10],
    [255, 122, 26],
    [240, 48, 30],
  ],
  [
    [38, 78, 190],
    [72, 118, 214],
    [128, 160, 214],
    [196, 196, 170],
    [240, 205, 96],
    [255, 190, 20],
  ],
];
export const heat = (v: number) => {
  const s = HEAT[CP.cb || 0],
    k = clamp(v) * 5,
    i = Math.min(4, k | 0),
    f = k - i;
  return `rgb(${s[i].map((a, j) => Math.round(a + (s[i + 1][j] - a) * f))})`;
}; // one ramp everywhere: blue is slow or low, red is fast or high
export const spread = (a: number[], gap = 15) => {
  const o = a.map((y, i) => [y, i]).sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < o.length; i++) if (o[i][0] - o[i - 1][0] < gap) o[i][0] = o[i - 1][0] + gap;
  const r: number[] = [];
  o.forEach(q => (r[q[1]] = q[0]));
  return r;
};
export const VMIN = 75;
export const VMAX = 325;
/** laps to write under a figure: the first, every tenth, the last */
export const lapTicks = () => [1, ...Array.from({ length: 9 }, (_, i) => (i + 1) * 10).filter(l => l < N - 3), N];
/** the highest point of the lap, in metres above the lowest */
export let HTOP = 1;

/* ---------- the views. k: up to four dials [label, min, max, step, start, words or format]; r: the figure; say: one plain sentence */
export const drvDial = (l: string, key: "sel" | "riv"): Dial => ({
  l,
  min: 0,
  get max() {
    return D.length - 1;
  },
  step: 1,
  v0: 0,
  words: null,
  get: () => D.findIndex(d => d.c == S[key]),
  set: v => {
    const other = key == "sel" ? "riv" : "sel";
    if (S[other] == D[v].c) S[other] = S[key]; // the two swap, nobody is compared with himself
    S[key] = D[v].c;
  },
  f: v => D[v].sn,
});
/** max and v0 can follow the session: laps, drivers, rounds */
export const dl = (
  l: string | ((v: number) => string),
  min: number,
  max: number | (() => number),
  step: number,
  v0: number | (() => number),
  f?: string[] | ((v: number) => string | number),
): Dial => ({
  l,
  min,
  get max() {
    return typeof max == "function" ? max() : max;
  },
  step,
  get v0() {
    return typeof v0 == "function" ? v0() : v0;
  },
  words: Array.isArray(f) ? f : null,
  follows: typeof max == "function" || typeof v0 == "function",
  f: Array.isArray(f) ? v => f[v] : f || (v => v),
});
export const pick = (l: string, words: string[], v0 = 0) => dl(l, 0, words.length - 1, 1, v0, words);
export const turnName = (v: number) => (v ? "Turn " + R.cor[v - 1][0] : "Whole lap");
/** The road laid flat into a box, turned the way that makes it largest. */
let MV = { id: "", X: [] as number[], Y: [] as number[] };
function mapView(w: number, h: number, pad: number) {
  const id = [w, h, pad].join();
  if (MV.id == id) return MV;
  let best = 0;
  for (let deg = 0; deg < 180; deg += 5) {
    const c = Math.cos((deg * Math.PI) / 180),
      s = Math.sin((deg * Math.PI) / 180),
      X = R.x.map((x, i) => x * c - R.y[i] * s),
      Y = R.x.map((x, i) => -(x * s + R.y[i] * c)),
      x0 = Math.min(...X),
      x1 = Math.max(...X),
      y0 = Math.min(...Y),
      y1 = Math.max(...Y),
      k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
    if (k > best) {
      best = k;
      MV = { id, X: X.map(v => w / 2 + (v - (x0 + x1) / 2) * k), Y: Y.map(v => h / 2 + (v - (y0 + y1) / 2) * k) };
    }
  }
  return MV;
}
/** The flat map of a panel, and of a computer without a graphics card: the road (paint: 1 speed, 2 pedals, 3 height), every car,
    names for your two and the leader. */
export function drawMap(c: HTMLCanvasElement, t: number, paint: number) {
  const w = c.clientWidth,
    h = c.clientHeight,
    r = Math.min(2, devicePixelRatio || 1);
  if (c.width != w * r || c.height != h * r) {
    c.width = w * r;
    c.height = h * r;
  }
  const g = c.getContext("2d")!,
    cs = getComputedStyle(c),
    ink = cs.getPropertyValue("--i"),
    dim = cs.getPropertyValue("--i2"),
    road = cs.getPropertyValue("--s3"),
    bg = cs.getPropertyValue("--s"),
    slim = w < 520,
    low = h < 340,
    top = low ? 6 : slim ? 84 : 46;
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  g.translate(0, top);
  const { X, Y } = mapView(w, h - top - (slim ? 26 : 0), low || slim ? 32 : 40),
    PTS = X.length,
    d = BY[S.sel],
    T = laptel(d),
    far = (d: Driver) => track.car(d).s / track.LEN,
    at = (p: number): [number, number] => {
      const u = (((p % 1) + 1) % 1) * PTS,
        i = u | 0,
        j = (i + 1) % PTS;
      return [X[i] + (X[j] - X[i]) * (u - i), Y[i] + (Y[j] - Y[i]) * (u - i)];
    },
    loop = (colour: string, width: number) => {
      g.beginPath();
      X.forEach((x, i) => g.lineTo(x, Y[i]));
      g.closePath();
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.stroke();
    },
    disc = (p: [number, number], r: number, colour: string) => {
      g.beginPath();
      g.arc(...p, r, 0, 7);
      g.fillStyle = colour;
      g.fill();
    };
  g.lineJoin = g.lineCap = "round";
  loop(road, 15);
  if (paint == 3 || (paint && T)) {
    g.lineWidth = 7;
    for (let i = 0; i < PTS; i++) {
      const j = (i + 1) % PTS,
        k = Math.round((i / PTS) * ((T?.v.length ?? 1) - 1));
      g.strokeStyle =
        paint == 3 || !T
          ? heat(R.z[i] / 10 / HTOP)
          : paint == 1
            ? heat((T.v[k] - VMIN) / (VMAX - VMIN))
            : T.br[k]
              ? CP.dn
              : T.th[k] > 95
                ? CP.up
                : T.th[k] > 5
                  ? CP.mid
                  : dim;
      g.beginPath();
      g.moveTo(X[i], Y[i]);
      g.lineTo(X[j], Y[j]);
      g.stroke();
    }
  } else loop(dim, 2);
  g.font = '650 12.5px "Science Gothic",sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = dim;
  const near = Math.round(PTS * 0.043); // how much of the road says which side of it is outside
  for (const [n, , , , i] of R.cor) {
    const a = (i + PTS - near) % PTS,
      b = (i + near) % PTS,
      mx = (X[a] + X[b]) / 2 - X[i],
      my = (Y[a] + Y[b]) / 2 - Y[i],
      l = Math.hypot(mx, my) || 1;
    g.fillText(n, X[i] - (mx / l) * 24, Y[i] - (my / l) * 24);
  }
  g.save();
  g.translate(X[0], Y[0]);
  g.rotate(Math.atan2(Y[near >> 2] - Y[0], X[near >> 2] - X[0]));
  g.fillStyle = ink;
  g.fillRect(-2, -13, 4, 26);
  g.restore();
  g.strokeStyle = ink;
  const o = far(d) - prog(d, t); // from the reckoned place to the recorded one
  for (let k = 0; k < 25; k++) {
    const p = prog(d, t - (k + 1) * 0.16);
    if (p < 0 && t > 3) break;
    g.globalAlpha = (1 - k / 26) * 0.85;
    g.lineWidth = 6 * (1 - k / 30);
    g.beginPath();
    g.moveTo(...at(prog(d, t - k * 0.16) + o));
    g.lineTo(...at(p + o));
    g.stroke();
  }
  g.globalAlpha = 1;
  const last = (o: Place) => (o.d.c == S.sel ? 2 : o.d.c == S.riv ? 1 : 0), // yours on top
    mine = at(far(d));
  for (const o of [...O].reverse().sort((a, b) => last(a) - last(b))) {
    if (o.out || away(o.d)) continue;
    const p = at(far(o.d)),
      f = o.d.c == S.sel,
      e = o.d.c == S.riv,
      rr = f ? 14 : e ? 12 : 9.5;
    disc(p, rr + (f ? 4 : 2), f ? ink : bg);
    disc(p, rr, o.d.pc);
    disc(p, f ? 4.5 : 3.2, o.d.two ? "#e8ff2a" : "#0a0a0a");
    if (f || e || !o.i) {
      g.font = `700 ${f ? 16 : 13}px "Science Gothic",sans-serif`;
      const wd = g.measureText(o.d.c).width,
        // beside its car where your driver's name leaves no room above it
        side = f || Math.abs(p[0] - mine[0]) > 44 || Math.abs(p[1] - mine[1]) > 30 ? 0 : p[0] < mine[0] ? -1 : 1,
        y = side ? p[1] : p[1] - rr - (f ? 15 : 11);
      if (f) {
        g.fillStyle = ink;
        g.beginPath();
        g.roundRect(p[0] - wd / 2 - 7, y - 11, wd + 14, 22, 5);
        g.fill();
      }
      g.fillStyle = f ? bg : ink;
      g.fillText(o.d.c, p[0] + side * (rr + wd / 2 + 6), y + 1);
    }
  }
  if (!paint) return;
  const W = 150,
    x = w - W - 18,
    y = h - 20 - top;
  g.textAlign = "left";
  g.font = '560 13px "Google Sans Flex",sans-serif';
  if (paint == 2) {
    let left = x - 90;
    for (const [c, l] of [
      [CP.up, "Flat out"],
      [CP.mid, "Part"],
      [CP.dn, "Braking"],
    ]) {
      g.fillStyle = c;
      g.fillRect(left, y, 14, 6);
      g.fillStyle = dim;
      g.fillText(l, left + 20, y + 3);
      left += g.measureText(l).width + 38;
    }
    return;
  }
  const gr = g.createLinearGradient(x, 0, x + W, 0);
  for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, heat(k / 6));
  g.fillStyle = gr;
  g.fillRect(x, y, W, 6);
  g.fillStyle = dim;
  g.fillText(paint == 1 ? `${spd(VMIN)}` : "0 m", x, y - 11);
  g.textAlign = "right";
  g.fillText(paint == 1 ? `${spd(VMAX)} ${unit()}` : `${HTOP.toFixed(0)} m higher`, x + W, y - 11);
}
export const row = (d: Driver, cols: string, html: string, cls = "") =>
  `<button class="row ${d.c == S.sel ? "me" : ""} ${cls}" data-c="${d.c}" style="--t:${d.pc};grid-template-columns:${cols}">${html}</button>`;
export const two = (a: string[], n = 2) => {
  const k = Math.ceil(a.length / n);
  return `<div class="cols" ${n == 1 ? 'style="grid-template-columns:1fr"' : ""}>${Array.from({ length: n }, (_, i) => `<div class="col" style="grid-template-rows:repeat(${k},minmax(0,1fr))">${a.slice(i * k, i * k + k).join("")}</div>`).join("")}</div>`;
};
export const kinds: Record<string, string> = {
  noted: "Noted",
  investigate_after_race: "To be looked at after the race",
  no_further_action: "No action",
  under_investigation: "Under investigation",
  lap_deleted: "Lap deleted",
  time_penalty: "Time penalty",
  served: "Penalty served",
  black_and_white: "Warning flag",
  stop_go: "Stop and go penalty",
  drive_through: "Drive-through penalty",
  disqualified: "Disqualified",
  reprimand: "Reprimand",
  warning: "Warning",
  other: "Race control",
};
/** What a message says, with the seconds of a penalty. */
export const kind = (m: Message) => {
  const s = m[2] == "time_penalty" && m[6].match(/(\d+) SECOND/)?.[1];
  return s ? `${s} s time penalty` : (kinds[m[2]] ?? kinds.other);
};
export const what: Record<string, string> = {
  Noted: "The stewards have seen it. Most of these go no further.",
  "To be looked at after the race": "Nothing changes now. A penalty could still be added to the result.",
  "No action": "Looked at and closed.",
  "Under investigation": "A decision is coming, and it can still cost time in this race.",
  "Lap deleted": "The lap time no longer counts. Four of these bring a penalty.",
  "Time penalty": "Seconds added at the next stop, or to the result if there is none.",
  "Penalty served": "Done. It cannot be used against the driver again.",
  "Warning flag": "One more and it becomes a penalty.",
  "Stop and go penalty": "The car must stand still at its pit box before it may go on.",
  "Drive-through penalty": "The car must drive through the pit lane, at the speed allowed there.",
  Disqualified: "Out of the result.",
  Reprimand: "On the record. Five in a season cost ten places on a grid.",
  Warning: "Told once. The next time it can become a penalty.",
  "Race control": "A message to every team.",
};
/** which lap, or in a session without laps in common, which minute */
export const when = (m: Message) => (m[0] < 0 ? "Before" : !R.race ? clock(m[0]) : m[1] == null ? "" : "Lap " + m[1]);
/** the button for passing: overtake mode since 2026, the rear wing before */
export const overtake = () => ((R.year ?? 2026) < 2026 ? "DRS" : "Overtake mode");
/** what race control wrote, with the yellow flags among it */
let FEED: Message[] = [];
export const says = (m: Message) =>
  /other|yellow/.test(m[2])
    ? cap(m[6])
    : `<b>${list(m[4].map(c => (BY[c] ? BY[c].sn : c))) || "Race control"}</b> ${kind(m).toLowerCase()}${m[3] ? ", " + m[3].toLowerCase().replace(/fia/g, "FIA") : ""}`;
const flagIcon = (c: Conditions) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 2v20" stroke="var(--i)" stroke-width="2.4" stroke-linecap="round"/>${c.end ? '<path d="M5 3h15v11H5z" fill="#fff"/><path d="M5 3h5v3.7H5zM15 3h5v3.7h-5zM10 6.7h5v3.6h-5zM5 10.3h5V14H5zM15 10.3h5V14h-5z" fill="#16181a"/><path d="M5 3h15v11H5z" fill="none" stroke="var(--i3)"/>' : `<path d="M5 3c5-2 9 2 15 0v11c-6 2-10-2-15 0z" fill="${c.stop == "red" ? CP.dn : c.stop || c.yellow ? CP.mid : CP.up}"/>`}</svg>`;
const halted = { sc: "Safety car", vsc: "Virtual safety car", red: "Red flag" };
/** the track, the grip, overtake mode and the weather at this second; whatever nobody measured is left out */
export const strip = (w: number) => {
  const c = cond(S.t),
    f = (a: string, b: string, i = "") => `<div>${i}<b>${a}</b><span>${b}</span></div>`,
    all = [
      f(
        c.end ? "Finished" : c.stop ? halted[c.stop] : c.yellow ? "Yellow flag" : "Clear",
        c.yellow && !c.end && !c.stop ? "Sector" + (c.yellow.length > 1 ? "s " : " ") + list(c.yellow) : "Track",
        flagIcon(c),
      ),
      R.grip.length && f(c.low ? "Low grip" : "Normal grip", "Race control"),
      R.over.length && f(c.over ? "On" : "Off", overtake()),
      c.air != null && f(c.air.toFixed(1) + "°", "Air"),
      c.track != null && f(Math.round(c.track) + "°", "Track surface"),
      R.wx.some(q => q[5]) && f(c.rain ? "Rain" : "Dry", "Weather"), // only where it rained at all
      c.wind != null && f(`${spd(c.wind * 3.6)} ${unit()}`, "Wind"),
    ].filter(Boolean);
  return `<div class="cond" style="grid-template-columns:repeat(${w < 340 ? 2 : w < 620 ? 3 : all.length},auto)">${all.join("")}</div>`;
};
export const feed = (_w: number, h: number) => {
  const a = FEED.filter(m => m[0] <= S.t)
    .reverse()
    .slice(0, Math.max(3, Math.floor(h / 42)));
  return `<div class="feed">${a.map(m => `<div class="row"><span class="d">${when(m)}</span><span>${says(m)}</span></div>`).join("")}</div>`;
};
/* the lap being driven, by distance: the driver you follow in the words' colour, the other one in the team's */
let WL = { w: 0, Y: (v: number) => v };
export const telem = (w: number, h: number) => {
  const a = BY[S.sel],
    b = BY[S.riv],
    A = laptel(a),
    B = laptel(b),
    cb = a.team == b.team ? "var(--i2)" : b.pc,
    nb = 74,
    lane = 30,
    y0 = nb + 22,
    y1 = h - lane * 2 - 34,
    Y = (v: number) => y1 - clamp((v - 60) / 280) * (y1 - y0),
    ln_ = (T: Tel | null, c: string, q: number) =>
      T &&
      ln(
        T.v.map((v, i) => [(i / (T.v.length - 1)) * w, Y(v)]),
        c,
        q,
      );
  WL = { w, Y };
  const lane_ = (T: Tel | null, y: number, c: string) => {
    if (!T) return "";
    let d = "";
    T.th.forEach((v, i) => (d += `L${((i / (T.th.length - 1)) * w).toFixed(1)} ${(y + 20 - v * 0.19).toFixed(1)}`));
    return (
      `<path d="M0 ${y + 20}${d}L${w} ${y + 20}Z" fill="${c}" fill-opacity=".8"/>` +
      T.br
        .map((q, i) => (q ? rc((i / (T.br.length - 1)) * w, y, w / (T.br.length - 1) + 0.7, 20, CP.dn, 0) : ""))
        .join("")
    );
  };
  let l = -99;
  const who = (d: Driver, x: number, an: string, id: string, c: string) =>
    `<circle cx="${an == "end" ? w - 6 : 6}" cy="8" r="5.5" fill="${c}"/>` +
    tx(an == "end" ? w - 18 : 18, 13, d.sn, an, "hi") +
    `<text id="${id}" x="${x}" y="62" text-anchor="${an}" class="big" style="font-size:50px;fill:var(--i)">0</text>`;
  return svg(
    w,
    h,
    who(a, 0, "start", "wv", "var(--i)") +
      who(b, w, "end", "wu", cb) +
      `<text id="wg" x="${w / 2}" y="58" text-anchor="middle"></text>` +
      [100, 200, 300]
        .map(v => `<path d="M0 ${Y(v)}H${w}" stroke="var(--ln)"/>` + tx(w, Y(v) - 4, S.mph ? spd(v) : v, "end"))
        .join("") +
      (ln_(B, cb, 2) ?? "") +
      (ln_(A, "var(--i)", 3.2) ?? "") +
      lane_(A, y1 + 12, "var(--i)") +
      lane_(B, y1 + 12 + lane - 4, cb) +
      R.cor
        .map(c => {
          const x = (c[3] / R.len) * w;
          if (x - l < 30 || x > w - 10) return "";
          l = x;
          return tx(x, h - 4, c[0] == "1" ? "Turn 1" : c[0], "middle");
        })
        .join("") +
      `<circle id="wb" r="7" fill="${cb}" stroke="var(--s)" stroke-width="3"/><circle id="wa" r="9" fill="var(--a)" stroke="var(--s)" stroke-width="3"/>`,
    `Speed of ${a.name} and ${b.name} round this lap`,
  );
};
export const telLive = (t: number) => {
  for (const [c, dot, number] of [
    [S.sel, "#wa", "#wv"],
    [S.riv, "#wb", "#wu"],
  ]) {
    const m = $<SVGElement>(dot),
      n = $<SVGElement>(number),
      d = BY[c],
      T = tel(d, t);
    if (!m || !n) return;
    m.style.display = T ? "" : "none";
    if (T) {
      m.setAttribute("cx", (T.s * WL.w).toFixed(1));
      m.setAttribute("cy", WL.Y(T.v).toFixed(1));
    }
    n.textContent = T ? String(spd(T.v)) : "–";
    if (dot == "#wa") $<SVGElement>("#wg")!.textContent = T ? `${unit()}, gear ${T.g || 1}` : "No telemetry";
  }
};
/** a sector's colour: purple the best of all, green the driver's own best */
export const mark = (x: number | null, q: number, c: string, best: ReturnType<typeof bests>) =>
  !x ? "none" : x <= best.b[q] + 0.0005 ? "#b98bff" : x <= best.p[c][q] + 0.0005 ? "#35c46a" : "#e9c93a";
export const chip = (x: number | null, q: number, c: string, best: ReturnType<typeof bests>) =>
  `<span class="se" style="background:${mark(x, q, c, best)}">${x ? x.toFixed(1) : ""}</span>`;
/** a driver's best lap so far, of those that count, in a qualifying of the part that is on; Infinity before there is one */
export const best = (o: Place) =>
  R.race
    ? Math.min(...o.d.lt.slice(0, doneLap(o)).map((v, i) => (v && !o.d.del.includes(i + 1) ? v : Infinity)))
    : (o.best ?? Infinity);
/* the full timing board, when there is room for it */
export const board = () => {
  const cols = "28px 7px minmax(120px,1.5fr) repeat(4,minmax(66px,1fr)) repeat(3,58px) 58px 50px",
    all = Math.min(...O.map(best)),
    sectors = bests();
  return (
    `<div class="board"><div class="row hd" style="grid-template-columns:${cols}">${["", "", "Driver", "Gap", "Car ahead", "Last lap", "Best lap", "Part 1", "Part 2", "Part 3", "Tyre", "Stops"].map((t, i) => `<span class="${(i > 2 && i < 7) || i == 11 ? "r" : i > 6 && i < 11 ? "c" : ""}">${t}</span>`).join("")}</div>` +
    O.map((o, i) => {
      const d = o.d,
        k = doneLap(o),
        L = Math.max(0, k - 1),
        b = best(o),
        x = (k && d.s[L]) || [null, null, null];
      return row(
        d,
        cols,
        `<span class="d r">${i + 1}</span><span class="tm"></span><b>${d.sn}</b><span class="r">${gapT(o)}</span><span class="r d">${o.out || !i || o.gap == null || o.lap ? "" : behind(o, 1)}</span><span class="r">${k && d.lt[L] ? mss(d.lt[L]) : ""}</span><span class="r" ${b == all ? `style="color:${CP.best};font-weight:750"` : ""}>${b < 999 ? mss(b) : ""}</span>${x.map((v, q) => chip(v, q, d.c, sectors)).join("")}<span class="c">${o.out ? "" : ty(tyre(o), age(o) ?? "")}</span><span class="r d">${!d.run ? "" : d.pit.filter(q => q <= k).length}</span>`,
        o.out ? "gone" : "",
      );
    }).join("") +
    "</div>"
  );
};
/* the championship: drivers or teams, after any race */
export const teamN = (n: string) => n.replace(" F1 Team", "").replace(/ Racing$/, "");
export const champ = (v: number[]): Row[] =>
  (v[1] == 1
    ? R.cons.map(c => ({ c: teamN(c[0]), s: teamN(c[0]), h: pcOf(c[1]), g: gcOf(c[1]), b: R.tpts[c[0]] ?? [] }))
    : R.stand.map(q => ({ c: q[0], s: surname(q[1]), h: pcOf(q[3]), g: gcOf(q[3]), b: q[7] }))
  )
    .map(q => ({ ...q, p: cum(q.b, v[0]) }))
    .sort((x, y) => y.p - x.p);

/** what follows from the session on screen */
export function fresh() {
  HTOP = Math.max(1, ...R.z) / 10;
  MV.id = "";
  TEAM = Object.fromEntries(D.map(d => [d.hex, d]));
  FEED = [
    ...R.msg,
    ...R.flags.map((f): Message => [
      f[0],
      f[2],
      "yellow",
      null,
      [],
      "YELLOW",
      `YELLOW FLAG IN SECTOR${f[3].length > 1 ? "S" : ""} ${list(f[3])}`,
    ]),
  ].sort((a, b) => a[0] - b[0]);
}
