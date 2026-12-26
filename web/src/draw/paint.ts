/* The colours. Two picks are enough: a background and a highlight. Ink, lines, panels, buttons, team and tyre colours are worked
   out from them here, so that every pair can be read.
   A paint's short names are the names of the style variables they become (see `css` in make): --g is the ground, --k the ink on it,
   --s a panel, --i the words on that. */

type Triple = [number, number, number];
/** A name and its colour. */
export type Named = [name: string, colour: string];
/** One ready-made set for day or night: the ground of the race, plan and season screens, the highlight, the kind of panel. */
export type Side = [race: string, plan: string, season: string, highlight: string, panels: string];
/** What the colours need to know of a car: its team and the team's own colour. */
export type Car = [team: string, colour: string];
/** pan: panels dark, light or like the background. ln: driver lines automatic, team or two colours. cb: no red beside green. */
export interface Options {
  pan?: string;
  ln?: string;
  cb?: number | boolean;
}
/** Shades set by hand for a ground that looks better a little off the rule. Same letters as in Paint; n is the panel. */
interface Tuned {
  l?: string;
  k?: string;
  p?: string;
  a?: string;
  b?: string;
  s?: [highlight: string, instead: string];
  r?: [low: string, high: string];
  n?: string[];
}
export interface Paint {
  /** its name in data-p */
  n: string;
  /** ground, ink, highlight as it can be read on the ground, highlight as it was picked */
  g: string;
  k: string;
  s: string;
  ac: string;
  /** 1: light words on this ground. dark: a night ground. mono: a ground too loud for team colours, lines in two colours */
  d: 0 | 1;
  dark: boolean;
  mono: boolean;
  /** the light on the ground, paper, clay light and dark (the body of the track) */
  l: string;
  p: string;
  a: string;
  b: string;
  /** a two-colour ramp for the track, used when cf is 0; else blue is slow and red is fast */
  r0: string;
  r1: string;
  cf: 0 | 1;
  /** how faint small words may be here */
  dim: number;
  /** ink for the second driver */
  k2: string;
  /** team colours of every car, on the ground and on a panel */
  tm: string[];
  tp: string[];
  /** tyre colours: as they are, fitted to the ground, fitted to a panel */
  tyC: Record<string, string>;
  tyG: Record<string, string>;
  tyP: Record<string, string>;
  /** a dark strip under the tyre colours where the ground swallows them */
  cap: string;
  up: string;
  dn: string;
  pen: string;
  look: string;
  /** the panel is dark. P: good, bad, between and best on a panel */
  pd: boolean;
  P: { up: string; dn: string; mid: string; best: string; cb: 0 | 1 };
  /** measured contrasts, for the colour panel */
  read: Record<"text" | "small" | "mark" | "panel" | "quiet" | "button" | "play", number>;
  css: string;
  /** g, l, k, s, p, a, b, r0 and r1 as red, green and blue from 0 to 1, for the shaders */
  vg: number[];
  vl: number[];
  vk: number[];
  vs: number[];
  vp: number[];
  va: number[];
  vb: number[];
  v0: number[];
  v1: number[];
}

const clip = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const hex = (a: number[]) =>
  "#" +
  a
    .map(v =>
      Math.round(clip(v) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const lum = (h: string) => {
  const [r, g, b] = rgb(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const con = (a: string, b: string) => {
  const x = lum(a) + 0.05,
    y = lum(b) + 0.05;
  return Math.max(x, y) / Math.min(x, y);
}; // contrast as WCAG counts it: 1 is the same, 21 is black on white
export const mix = (a: string, b: string, k: number) => {
  const p = rgb(a),
    q = rgb(b);
  return hex(p.map((v, i) => v + (q[i] - v) * k));
};
/* OKLab and OKLCH: lightness, strength and hue the way the eye orders them */
const lab = (h: string): Triple => {
  const [r, g, b] = rgb(h).map(lin),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
export const lch = (h: string): Triple => {
  const [L, a, b] = lab(h);
  return [L, Math.hypot(a, b), Math.atan2(b, a)];
};
export const far = (a: string, b: string) => {
  const p = lab(a),
    q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
const raw = (L: number, C: number, H: number): Triple => {
  const a = C * Math.cos(H),
    b = C * Math.sin(H),
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};
const col = (L: number, C: number, H: number) => {
  L = clip(L);
  const ok = (a: number[]) => a.every(v => v > -1e-4 && v < 1.0001);
  let a = raw(L, C, H);
  if (!ok(a)) {
    let lo = 0,
      hi = C;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      ok(raw(L, m, H)) ? (lo = m) : (hi = m);
    }
    a = raw(L, lo, H);
  }
  return hex(a.map(gam));
}; // outside what a screen can show: less strength, same hue
/* the same hue, lighter or darker, until it stands out enough from what is behind it. Of the two ways it takes the shorter */
const fit = (c: string, on: string, min: number): string => {
  if (con(c, on) >= min) return c;
  const [L, C, H] = lch(c),
    way = (end: number) => {
      if (con(col(end, C, H), on) < min) return null;
      let lo = L,
        hi = end;
      for (let i = 0; i < 16; i++) {
        const m = (lo + hi) / 2;
        con(col(m, C, H), on) >= min ? (hi = m) : (lo = m);
      }
      return hi;
    },
    u = way(1),
    d = way(0);
  if (u == null && d == null) return con("#ffffff", on) > con("#000000", on) ? "#ffffff" : "#000000";
  return col(u == null || (d != null && L - d <= u - L) ? d! : u, C, H);
};
const best = (on: string, k: string, w: string) => {
  const a = con(k, on),
    b = con(w, on),
    q = a >= b ? k : w;
  return Math.max(a, b) >= 5 ? q : con("#000000", on) > con("#ffffff", on) ? "#000000" : "#ffffff";
};
const onto = (c: string) => {
  const [, C, H] = lch(c);
  return best(c, col(0.2, Math.min(0.06, C), H), "#fffdf8");
}; // words on a button. On a middle tone only pure black or white is enough

/* ---------- what can be picked */
export const BG: Record<string, Named[]> = {
  Light: [
    ["White", "#ffffff"],
    ["Chalk", "#efece4"],
    ["Sand", "#e6d6b8"],
    ["Butter", "#fae9a8"],
    ["Peach", "#fbd9c0"],
    ["Blush", "#f4d3d3"],
    ["Lilac", "#dfd7f0"],
    ["Ice", "#d9e6f2"],
    ["Mint", "#cfe8dc"],
    ["Sage", "#d8dfca"],
    ["Stone", "#d5d2ca"],
    ["Silver", "#d3d7db"],
  ],
  Dark: [
    ["Black", "#000000"],
    ["Carbon", "#0e1110"],
    ["Graphite", "#1a1b1e"],
    ["Slate", "#232a31"],
    ["Midnight", "#0a0f1f"],
    ["Navy", "#141a33"],
    ["Ocean", "#06222b"],
    ["Pine", "#0b2018"],
    ["Moss", "#1b2110"],
    ["Ember", "#27120a"],
    ["Oxblood", "#260a0c"],
    ["Plum", "#1d1024"],
  ],
  Bold: [
    ["Racing orange", "#ff5a26"],
    ["Papaya", "#ff8a1f"],
    ["Signal yellow", "#ffc917"],
    ["Lime", "#b6dc2c"],
    ["Works green", "#1f5142"],
    ["Emerald", "#0a7d57"],
    ["Teal", "#0b7680"],
    ["Sky", "#5fb2ea"],
    ["Racing blue", "#1746d1"],
    ["Violet", "#5a32c8"],
    ["Magenta", "#c01c68"],
    ["Rosso", "#b3150e"],
  ],
};
export const AC: Named[] = [
  ["Orange", "#ff5a26"],
  ["Amber", "#ffb020"],
  ["Yellow", "#ffd21f"],
  ["Lime", "#b8e62e"],
  ["Green", "#2fcf74"],
  ["Teal", "#00cfb4"],
  ["Cyan", "#25c4ee"],
  ["Blue", "#3b82ff"],
  ["Violet", "#9a6bff"],
  ["Pink", "#ff4d97"],
  ["Red", "#f5322a"],
  ["None", "ink"],
];
export const PAN: Named[] = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["same", "Like the background"],
];
export const LN: Named[] = [
  ["auto", "Automatic"],
  ["team", "Team colours"],
  ["two", "Two colours"],
];
// ready-made pairs: by day and by night [race, plan, season, highlight, panels]
const one = (g: string, a: string, p: string): Side => [g, g, g, a, p];
export const SETS: [string, Side, Side][] = [
  ["Racecraft", one("#efece4", "#b8e62e", "dark"), one("#0e1110", "#b8e62e", "same")],
  ["Works", ["#efece4", "#1f5142", "#ff5a26", "#ff5a26", "dark"], ["#0e1110", "#0b2018", "#27120a", "#ff5a26", "same"]],
  ["Pure", one("#ffffff", "#f5322a", "light"), one("#000000", "#f5322a", "same")],
  [
    "Midnight",
    ["#d9e6f2", "#141a33", "#d9e6f2", "#3b82ff", "dark"],
    ["#0a0f1f", "#0a0f1f", "#141a33", "#ffb020", "same"],
  ],
  ["Scuderia", one("#b3150e", "#ffd21f", "dark"), one("#260a0c", "#ffd21f", "same")],
  ["Papaya", ["#ff8a1f", "#1a1b1e", "#ff8a1f", "#ff8a1f", "dark"], one("#1a1b1e", "#ff8a1f", "same")],
  ["Green car", ["#d8dfca", "#1f5142", "#d8dfca", "#b8e62e", "dark"], one("#0b2018", "#b8e62e", "same")],
  ["Violet hour", ["#dfd7f0", "#5a32c8", "#dfd7f0", "#9a6bff", "dark"], one("#1d1024", "#ff4d97", "same")],
  ["Rain", ["#d3d7db", "#0b7680", "#d9e6f2", "#25c4ee", "dark"], ["#232a31", "#06222b", "#232a31", "#25c4ee", "same"]],
  [
    "Desert",
    ["#e6d6b8", "#27120a", "#fbd9c0", "#f5322a", "dark"],
    ["#27120a", "#1b2110", "#27120a", "#ffb020", "same"],
  ],
  ["Marshal", ["#ffc917", "#1a1b1e", "#ffc917", "#ffd21f", "dark"], one("#000000", "#ffd21f", "same")],
];
export const ALL = Object.values(BG).flat();
export const nameOf = (h: string) => ALL.find(b => b[1] == h)?.[0] || "Your own";
export const acName = (h: string) => (h == "team" ? "My driver's team" : AC.find(b => b[1] == h)?.[0] || "Your own");

/* ---------- fine tuning by hand, from the first version of this option: grounds that look better a little off the rule */
const HAND: Record<string, Tuned> = {
  "#efece4": {
    l: "#fbfaf6",
    k: "#14201b",
    p: "#ffffff",
    a: "#fdfcf8",
    b: "#c9c4b6",
    s: ["#ff5a26", "#f04a16"],
    n: ["#121b17", "#1c2722", "#2c3933", "#27342e", "#f4f3ec", "#aab6af", "#697870"],
  },
  "#1f5142": {
    l: "#2a6452",
    k: "#eef1e6",
    p: "#0c241c",
    a: "#2f6d5a",
    b: "#123a2e",
    s: ["#ff5a26", "#ff7a45"],
    r: ["#7fd0b4", "#ffe7bd"],
    n: ["#0a211a", "#123027", "#1d4436", "#193b2f", "#f1f4ea", "#a6c2b5", "#628777"],
  },
  "#ff5a26": {
    l: "#ff7142",
    k: "#2a0b02",
    p: "#fff6ea",
    a: "#ff8458",
    b: "#cf3d10",
    s: ["#ff5a26", "#fff6ea"],
    r: ["#8f2404", "#fff1df"],
    n: ["#240b04", "#36140a", "#4e2012", "#451c10", "#fff4ea", "#ddb5a5", "#956352"],
  },
  "#b3150e": {
    l: "#c42a20",
    k: "#fff3ee",
    p: "#4d0503",
    a: "#cf3127",
    b: "#7d0b07",
    r: ["#ff9a86", "#fff4d6"],
    n: ["#2b0402", "#400b07", "#5c1611", "#50120e", "#fff3ee", "#e5aca3", "#9f5a52"],
  },
  "#0e1110": { l: "#1a201d", k: "#eef1ec", a: "#28302d", b: "#0b0e0d" },
  "#141a33": { l: "#1d2546", k: "#eff2ff", p: "#0a0e20", a: "#2a3460", b: "#0d1226" },
};
/* team colours that melt into each other or into the ground get a neighbouring one: on light and on dark */
const DAY: Record<string, string> = {
  Cadillac: "#2b2f36",
  "Haas F1 Team": "#8f949b",
  Audi: "#a3122c",
  Mercedes: "#00a78e",
  "Racing Bulls": "#6e7cf0",
  McLaren: "#f47600",
};
const DUSK: Record<string, string> = {
  Cadillac: "#d3d7db",
  "Haas F1 Team": "#8b9198",
  Audi: "#ff7587",
  Williams: "#3a82ee",
};
const BASE: Record<string, string> = {
  S: "#f23a2d",
  M: "#ffc51f",
  H: "#ffffff",
  I: "#1fae58",
  W: "#2f7bff",
  "?": "#888888",
};
const GLOW: Record<string, string> = {
  S: "#ff4a3d",
  M: "#ffcf2e",
  H: "#eef1f0",
  I: "#35c46a",
  W: "#4a92ff",
  "?": "#888888",
};

/* ---------- panels. dark: as in the first version. light: paper. same: the background itself, one step towards the reader */
function panel(kind: string, g: string, k: string, d: number, h: Tuned): string[] {
  const [L, C, H] = lch(g),
    dim = (i: string, s: string) => {
      let o = 0.34;
      while (o > 0 && con(mix(i, s, o), s) < 5) o -= 0.02;
      return mix(i, s, Math.max(0, o));
    };
  if ((kind == "same" && L < 0.34) || (kind == "dark" && L < 0.2)) {
    const b = Math.max(0.195, L + 0.052),
      c = Math.min(C, 0.05),
      i = k;
    return [
      col(b, c, H),
      col(b + 0.04, c, H),
      col(b + 0.095, c * 1.05, H),
      col(b + 0.07, c, H),
      i,
      dim(i, col(b, c, H)),
      col(b + 0.3, Math.min(0.04, c + 0.01), H),
    ];
  }
  if (kind == "same") {
    let s = d
      ? col(L - 0.075, C * 0.9, H)
      : L > 0.965
        ? col(L - 0.032, Math.min(C, 0.01), H)
        : col(Math.min(0.988, L + (L > 0.86 ? 0.038 : 0.07)), C * 0.72, H);
    for (let q = 0.095; q < 0.4 && con(k, s) < 7; q += 0.02) s = col(L + (d ? -q : q), C * 0.75, H);
    return [s, mix(s, k, 0.06), mix(s, k, 0.15), mix(s, k, 0.14), k, dim(k, s), mix(s, k, 0.42)];
  }
  if (kind == "light") {
    const s = L > 0.965 ? "#f3f4f4" : col(0.988, Math.min(C, 0.012), H),
      i = col(0.2, Math.min(0.03, C), H);
    return [s, mix(s, i, 0.05), mix(s, i, 0.12), mix(s, i, 0.12), i, dim(i, s), mix(s, i, 0.4)];
  }
  if (h.n) return h.n;
  const c = Math.min(0.05, C * 0.45 + 0.004),
    b = L < 0.34 ? Math.max(0.135, L - 0.075) : 0.205;
  return [
    col(b, c, H),
    col(b + 0.045, c, H),
    col(b + 0.11, c * 1.1, H),
    col(b + 0.085, c, H),
    "#f4f3ec",
    col(0.765, Math.min(0.03, c), H),
    col(0.53, Math.min(0.035, c), H),
  ];
}

/* ---------- one background and one highlight, worked out. ac may be "ink": no highlight at all */
const made: Map<string, Paint> = new Map();
export function make(g: string, ac: string, o: Options = {}, cars: Car[] = []): Paint {
  const id = "p" + [g, ac, o.pan, o.ln, o.cb ? 1 : ""].join("").replace(/\W/g, "");
  const had = made.get(id);
  if (had) return had;
  if (made.size > 300) made.clear();
  const h = HAND[g] || {},
    [L, C, H] = lch(g),
    lk = col(0.965, Math.min(0.014, C), H),
    dk = col(L > 0.8 ? 0.225 : 0.17, Math.min(0.036, C * 0.5 + 0.004), H),
    d = con(lk, g) >= con(dk, g) ? (1 as const) : (0 as const),
    k = h.k || best(g, dk, lk),
    dark = L < 0.34,
    other = d ? dk : lk; // d: light words on this ground
  const mono = o.ln == "two" || (o.ln != "team" && L > 0.36 && L < 0.86 && C > 0.055),
    ink = ac == "ink";
  let s = ink ? k : h.s?.[0] == ac ? h.s[1] : fit(ac, g, 3);
  if (!ink && far(s, ac) > 0.2 && con(other, g) > 2.4) s = h.p && !d ? h.p : other; // the highlight has no chance on its own colour: take the light or dark one that is not the ink
  const pn = panel(o.pan || "dark", g, k, d, h),
    pd = lum(pn[0]) < 0.2,
    a = ink ? pn[4] : fit(ac, pn[0], 3),
    bg = ink || far(ac, g) < 0.17 || con(ac, g) < 1.3 ? k : ac;
  const teams = (on: string, dk_: number | boolean, min: number) => {
      const m: Record<string, string> = {};
      return cars.map(([t, c]) => (m[t] ??= fit((dk_ ? DUSK : DAY)[t] || c, on, min)));
    },
    tyres = (on: string, dk_: number | boolean): Record<string, string> =>
      Object.fromEntries(
        Object.entries(dk_ ? GLOW : BASE).map(([n, c]) => [
          n,
          dk_ || n == "M" ? c : n == "H" ? mix(on, "#30383c", 0.46) : fit(c, on, 2),
        ]),
      );
  let dim = 0.62;
  while (dim < 1 && con(mix(g, k, dim), g) < 4.6) dim += 0.02;
  const hv = fit(s, g, 4.5),
    hot = !ink && far(hv, s) < 0.16 && far(hv, k) > 0.12 ? hv : "";
  const cold = o.cb || mono,
    r = o.cb
      ? d
        ? ["#3f7bff", "#ffe07a"]
        : ["#1c49b8", "#f0a400"]
      : h.r || (d ? [col(0.8, 0.09, H), "#ffecc8"] : [col(0.42, 0.14, H), "#fff6e2"]),
    near = ["S", "M", "I", "W"].some(t => far(BASE[t], g) < 0.165);
  const t: Omit<Paint, "read" | "css" | "vg" | "vl" | "vk" | "vs" | "vp" | "va" | "vb" | "v0" | "v1"> = {
    n: id,
    g,
    k,
    s,
    ac,
    d,
    dark,
    mono,
    l: h.l || col(L + (dark ? 0.055 : L > 0.86 ? 0.03 : 0.04), C, H),
    p: h.p || (d ? mix(g, "#000000", 0.4) : "#ffffff"),
    a: h.a || col(L + (dark ? 0.12 : 0.06), C, H),
    b: h.b || col(L - (dark ? 0.03 : 0.1), C, H),
    r0: cold ? r[0] : "#000000",
    r1: cold ? r[1] : "#000000",
    cf: cold ? 0 : 1,
    dim: +dim.toFixed(2),
    k2: far(s, k) < 0.12 ? mix(k, g, 0.42) : k,
    tm: teams(g, d, mono ? 1.45 : 2.3),
    tp: teams(pn[0], pd, 2.4),
    tyC: { ...BASE, H: d || mono ? "#eef1f0" : "#ffffff" },
    tyG: tyres(g, d),
    tyP: tyres(pn[0], pd),
    cap: near ? col(0.2, Math.min(0.05, C * 0.45 + 0.004), H) : "",
    up: fit(o.cb ? "#2f7bff" : "#1fae58", g, 2.4),
    dn: fit(o.cb ? "#ff8a1f" : "#e8372c", g, 2.4),
    pen: fit("#ff4a3d", g, 2),
    look: fit("#ffc51f", g, L > 0.86 ? 1.25 : 1.5),
    pd,
    P: {
      up: fit(o.cb ? "#4a92ff" : "#35c46a", pn[0], 2.4),
      dn: fit(o.cb ? "#ff9a3d" : "#ff4a3d", pn[0], 2.4),
      mid: fit("#ffcf2e", pn[0], 1.5),
      best: fit("#b98bff", pn[0], 3.2),
      cb: o.cb ? 1 : 0,
    },
  };
  const read = {
    text: con(k, g),
    small: con(mix(g, k, dim), g),
    mark: con(s, g),
    panel: con(pn[4], pn[0]),
    quiet: con(pn[5], pn[0]),
    button: con(onto(a), a),
    play: con(onto(bg), bg),
  };
  const css = Object.entries({
    k,
    g,
    sig: s,
    s: pn[0],
    s2: pn[1],
    s3: pn[2],
    ln: pn[3],
    i: pn[4],
    i2: pn[5],
    i3: pn[6],
    a,
    at: onto(a),
    pb: bg,
    pt: onto(bg),
    dim: t.dim,
    hot: hot || "inherit",
    hu: hot ? "none" : "underline",
    cs: d ? "dark" : "light",
    pcs: pd ? "dark" : "light",
    edge: far(pn[0], g) < 0.06 ? pn[3] : "#0000",
  })
    .map(([n, v]) => `--${n}:${v}`)
    .join(";");
  const paint: Paint = {
    ...t,
    read,
    css,
    vg: rgb(t.g),
    vl: rgb(t.l),
    vk: rgb(t.k),
    vs: rgb(t.s),
    vp: rgb(t.p),
    va: rgb(t.a),
    vb: rgb(t.b),
    v0: rgb(t.r0),
    v1: rgb(t.r1),
  };
  made.set(id, paint);
  return paint;
}
/** Another race has other teams: what was worked out for the last one is no longer right. */
export const forget = () => made.clear();
