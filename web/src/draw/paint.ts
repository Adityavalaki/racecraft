/* The colours of the two looks, light and dark, for the pictures and the lap bar. The page has its own in ui/page.css, under
   [data-look]; ground, ink, highlight and panel stand in both, and paint.test.ts compares them. Only the team colours are worked
   out here, because every season brings others. */

type Triple = [number, number, number];
/** What the colours need to know of a car: its team and the team's own colour. */
export type Car = [team: string, colour: string];
export interface Paint {
  /** light or dark, with a mark when no red stands beside green */
  n: string;
  dark: 0 | 1;
  /** the ground, the ink on it, the highlight as it can be read there, and a panel */
  g: string;
  k: string;
  s: string;
  on: string;
  /** the light on the ground, and clay in the light and in the shade: the body of the track */
  l: string;
  a: string;
  b: string;
  /** the road. cf 1: blue is slow and red is fast; 0: from r0 to r1 */
  cf: 0 | 1;
  r0: string;
  r1: string;
  /** team colours of every car, on the ground and on a panel */
  tm: string[];
  tp: string[];
  /** tyre colours: as they are, and so that all of them can be seen on the ground */
  tyC: Record<string, string>;
  tyG: Record<string, string>;
  /** on the ground: better, worse, a penalty, something to look at */
  up: string;
  dn: string;
  pen: string;
  look: string;
  /** on a panel: better, worse, between, best. cb 1: no red beside green */
  P: { up: string; dn: string; mid: string; best: string; cb: 0 | 1 };
  /** g, l, k, s, a, b, r0 and r1 as red, green and blue from 0 to 1, for the shaders */
  vg: number[];
  vl: number[];
  vk: number[];
  vs: number[];
  va: number[];
  vb: number[];
  v0: number[];
  v1: number[];
}

/* ---------- the two looks */
const TYRES: Record<string, string> = {
  S: "#f23a2d",
  M: "#ffc51f",
  H: "#ffffff",
  I: "#1fae58",
  W: "#2f7bff",
  "?": "#888888",
};
/** The same a little brighter, for a dark place. Panels are dark in both looks. */
export const GLOW: Record<string, string> = {
  S: "#ff4a3d",
  M: "#ffcf2e",
  H: "#eef1f0",
  I: "#35c46a",
  W: "#4a92ff",
  "?": "#888888",
};
const LIGHT = {
    dark: 0 as const,
    g: "#efece4",
    k: "#14201b",
    s: "#749300",
    on: "#121b17",
    l: "#fbfaf6",
    a: "#fdfcf8",
    b: "#c9c4b6",
    tyC: TYRES,
    tyG: { ...TYRES, H: "#979997" },
  },
  DARK = {
    dark: 1 as const,
    g: "#0e1110",
    k: "#eef1ec",
    s: "#b8e62e",
    on: "#1a1d1c",
    l: "#1a201d",
    a: "#28302d",
    b: "#0b0e0d",
    tyC: { ...TYRES, H: GLOW.H },
    tyG: GLOW,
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

/* ---------- sums with colours */
const clip = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  gam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055),
  hex = (a: number[]) =>
    "#" +
    a
      .map(v =>
        Math.round(clip(v) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join(""),
  lum = (h: string) => {
    const [r, g, b] = rgb(h).map(lin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
export const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/** Contrast as WCAG counts it: 1 is the same, 21 is black on white. */
export const con = (a: string, b: string) => {
  const x = lum(a) + 0.05,
    y = lum(b) + 0.05;
  return Math.max(x, y) / Math.min(x, y);
};
export const mix = (a: string, b: string, k: number) => {
  const p = rgb(a),
    q = rgb(b);
  return hex(p.map((v, i) => v + (q[i] - v) * k));
};
/* OKLCH: lightness, strength and hue the way the eye orders them */
const lch = (h: string): Triple => {
    const [r, g, b] = rgb(h).map(lin),
      l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
      m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
      s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
      x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), Math.atan2(y, x)];
  },
  raw = (L: number, C: number, H: number): Triple => {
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
  },
  /** Outside what a screen can show: less strength, same hue. */
  col = (L: number, C: number, H: number) => {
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
  },
  /** The same hue, lighter on a dark ground and darker on a light one, until it stands out enough from it. */
  fit = (c: string, on: string, min: number) => {
    if (con(c, on) >= min) return c;
    const [L, C, H] = lch(c);
    let lo = L,
      hi = lum(on) < 0.18 ? 1 : 0;
    for (let i = 0; i < 16; i++) {
      const m = (lo + hi) / 2;
      con(col(m, C, H), on) >= min ? (hi = m) : (lo = m);
    }
    return col(hi, C, H);
  };

/* ---------- a look for the cars of one session */
const made: Map<string, Paint> = new Map();
/** cb: no red beside green, on the road and in the figures. */
export function make(dark: boolean, cb = false, cars: Car[] = []): Paint {
  const n = (dark ? "dark" : "light") + (cb ? "-cb" : ""),
    had = made.get(n);
  if (had) return had;
  const t = dark ? DARK : LIGHT,
    [r0, r1] = !cb ? ["#000000", "#000000"] : dark ? ["#3f7bff", "#ffe07a"] : ["#1c49b8", "#f0a400"],
    paint: Paint = {
      ...t,
      n,
      cf: cb ? 0 : 1,
      r0,
      r1,
      tm: cars.map(([team, c]) => fit((dark ? DUSK : DAY)[team] ?? c, t.g, 2.3)),
      tp: cars.map(([team, c]) => fit(DUSK[team] ?? c, t.on, 2.4)),
      up: cb ? "#2f7bff" : "#1fae58",
      dn: !cb ? "#e8372c" : dark ? "#ff8a1f" : "#ec7b00",
      pen: "#ff4a3d",
      look: "#ffc51f",
      P: cb
        ? { up: "#4a92ff", dn: "#ff9a3d", mid: "#ffcf2e", best: "#b98bff", cb: 1 }
        : { up: "#35c46a", dn: "#ff4a3d", mid: "#ffcf2e", best: "#b98bff", cb: 0 },
      vg: rgb(t.g),
      vl: rgb(t.l),
      vk: rgb(t.k),
      vs: rgb(t.s),
      va: rgb(t.a),
      vb: rgb(t.b),
      v0: rgb(r0),
      v1: rgb(r1),
    };
  made.set(n, paint);
  return paint;
}
/** Another race has other teams: what was worked out for the last one is no longer right. */
export const forget = () => made.clear();
