/* The circuit on the stage: one even, smooth, closed line, turned and sized so that every circuit fills the stage the same way; the
   road that lies on it, as a body and as thousands of evenly spaced dots; and where on the stage any metre of a lap is. */
import { S, clamp, prog } from "../race/engine";
import type { Driver, Race, Tel } from "../race/race";
import { trust, where } from "../race/real";

type Point = [x: number, height: number, z: number];

/** points of the line, as the shaders have it */
export const CN = 1024;
/** hills are drawn twice as high as they are */
export const HILL = 2.1;
/** metres round; stage units in a metre; the highest point and half the size of the circuit, in units */
export let LEN = 1;
export let KM = 1 / 205;
export let TOP = 0;
export let BOX: [number, number] = [1, 1];
let C: Point[] = []; // metres from the middle of the circuit
let turn = [1, 0],
  mid = [0, 0]; // the middle, once turned

/** The stage looks at a circuit from this side (yaw, in radians). */
export const YAW = 1.32;
const COS = Math.cos(YAW),
  SIN = Math.sin(YAW);

const catmull = (P: number[][], i: number, f: number) => {
  const n = P.length,
    [a, b, c, d] = [-1, 0, 1, 2].map(k => P[(i + k + n) % n]);
  return b.map(
    (q, k) =>
      0.5 *
      (2 * q +
        (c[k] - a[k]) * f +
        (2 * a[k] - 5 * q + 4 * c[k] - d[k]) * f * f +
        (3 * q - a[k] - 3 * c[k] + d[k]) * f ** 3),
  );
};
const span = (a: number[]) => [Math.min(...a), Math.max(...a)];

/** A circuit is turned, five degrees at a time, to where it can be drawn largest, and so that the start line is on your side.
    The two limits, across and into the stage, are São Paulo's at 205 metres to a unit. */
function fit(raw: Point[]) {
  let best = { km: 0, a: 0 };
  for (let g = 0; g < 360; g += 5) {
    const a = (g * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      [x0, x1] = span(raw.map(p => p[0] * c - p[2] * s)),
      [z0, z1] = span(raw.map(p => p[0] * s + p[2] * c)),
      w = (x1 - x0) / 2,
      h = (z1 - z0) / 2,
      km = Math.min(2.8534 / (w * COS + h * SIN), 2.1754 / (w * SIN + h * COS)),
      start = [raw[0][0] * c - raw[0][2] * s - (x0 + x1) / 2, raw[0][0] * s + raw[0][2] * c - (z0 + z1) / 2];
    if (start[1] * COS - start[0] * SIN >= 0 && km > best.km) best = { km, a };
  }
  return best;
}

export function fresh(r: Pick<Race, "x" | "y" | "z">) {
  const raw = r.x.map((x, i): Point => [x / 10, r.z[i] / 10, -r.y[i] / 10]),
    { km, a } = fit(raw);
  KM = km;
  turn = [Math.cos(a), Math.sin(a)];
  const P = raw.map((p): Point => [p[0] * turn[0] - p[2] * turn[1], p[1], p[0] * turn[1] + p[2] * turn[0]]);
  BOX = [0, 2].map((k, i) => {
    const [lo, hi] = span(P.map(p => p[k]));
    mid[i] = (lo + hi) / 2;
    P.forEach(p => (p[k] -= mid[i]));
    return ((hi - lo) / 2) * KM;
  }) as [number, number];
  TOP = (Math.max(...r.z) / 10) * KM * HILL;
  const M = [0]; // metres driven at each point
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length];
    M.push(M[i] + Math.hypot(q[0] - p[0], q[2] - p[2]));
  });
  LEN = M[P.length];
  let i = 0;
  C = Array.from({ length: CN }, (_, j) => {
    const s = (j / CN) * LEN;
    while (M[i + 1] <= s) i++;
    return catmull(P, i, (s - M[i]) / (M[i + 1] - M[i])) as Point;
  });
  for (let n = 0; n < 3; n++)
    C = C.map((p, j) => p.map((q, k) => (C[(j + CN - 1) % CN][k] + 2 * q + C[(j + 1) % CN][k]) / 4) as Point);
}

/** The point s metres after the start line, in metres. */
export const at = (s: number): Point => {
  const q = ((((s / LEN) % 1) + 1) % 1) * CN,
    i = q | 0,
    a = C[i % CN],
    b = C[(i + 1) % CN];
  return a.map((v, k) => v + (b[k] - v) * (q - i)) as Point;
};
/** The way the road runs there. */
export const dir = (s: number, k = 5) => {
  const a = at(s - k),
    b = at(s + k);
  return Math.atan2(b[2] - a[2], b[0] - a[0]);
};
/** The same point on the stage. */
export const map = (s: number): Point => {
  const p = at(s);
  return [p[0] * KM, p[1] * KM * HILL, p[2] * KM];
};
/** The point of the line that is nearest to a place, among n points from the first on, and how many metres away it is. */
function near(x: number, z: number, first: number, n: number) {
  let j = 0,
    best = Infinity;
  for (let k = first; k < first + n; k++) {
    const c = C[(k + CN) % CN],
      q = (c[0] - x) ** 2 + (c[2] - z) ** 2;
    if (q < best) {
      best = q;
      j = (k + CN) % CN;
    }
  }
  return [j, Math.sqrt(best)];
}
/** Where a car is at this moment: s metres after the start line, and p on the stage. The recorded place counts, so a car in the pit
    lane is beside the road; where there is none it is reckoned from the lap times, and then it is on the road. */
export function car(d: Driver): { s: number; p: Point } {
  const s = (((prog(d, S.t) % 1) + 1) % 1) * LEN,
    r = where(d);
  if (!r) return { s, p: map(s) };
  const a = r.x / 10,
    b = -r.y / 10,
    x = a * turn[0] - b * turn[1] - mid[0],
    z = a * turn[1] + b * turn[0] - mid[1];
  // roads run side by side and cross, so it is looked for around the reckoned place first
  let [j, far] = near(x, z, Math.round((s / LEN - 0.12) * CN), Math.round(CN * 0.24));
  if (far > 40) [j] = near(x, z, 0, CN);
  const u = C[(j + CN - 1) % CN],
    v = C[(j + 1) % CN],
    w = [v[0] - u[0], v[2] - u[2]],
    q = ((j - 1 + 2 * (((x - u[0]) * w[0] + (z - u[2]) * w[1]) / (w[0] ** 2 + w[1] ** 2 || 1))) / CN) * LEN,
    k = trust(),
    on = s + ((((q - s) % LEN) + 1.5 * LEN) % LEN - LEN / 2) * k, // the short way round
    p = map(s),
    h = map(on)[1];
  return { s: (on + LEN) % LEN, p: [p[0] + (x * KM - p[0]) * k, h, p[2] + (z * KM - p[2]) * k] };
}
/** The line for the shaders, with a lap on it. First row: x, height, z in metres, speed 0..1. Second row: throttle, brake,
    height 0..1. Without a lap the speed and the throttle are -1, and the road stays plain. */
export function line(t: Tel | null) {
  const o = new Float32Array(CN * 8),
    top = Math.max(...C.map(p => p[1])) || 1;
  C.forEach((p, j) => {
    const n = t ? Math.round((j / CN) * (t.v.length - 1)) : 0;
    o.set([...p, t ? clamp((t.v[n] - 75) / 250) : -1], j * 4);
    o.set([t ? t.th[n] / 100 : -1, t?.br[n] ? 1 : 0, p[1] / top, 0], (CN + j) * 4);
  });
  return o;
}

/* ---------- the road: a strip along the line, a little above it. Eight numbers a corner or a dot: place, the way it faces, 0, share of the lap */
const LONG = 420,
  WIDE = 4,
  HALF = 0.075; // half the road, in units
function strip() {
  const P = Array.from({ length: LONG + 1 }, (_, i) => {
      const s = (i / LONG) * LEN,
        p = map(s),
        h = dir(s);
      return Array.from({ length: WIDE + 1 }, (_, j) => {
        const k = (j / WIDE - 0.5) * 2 * HALF;
        return [p[0] - Math.sin(h) * k, p[1] + 0.024, p[2] + Math.cos(h) * k];
      });
    }),
    corner = (i: number, j: number) => {
      const [a, b, c, d] = [
          P[Math.min(LONG, i + 1)][j],
          P[Math.max(0, i - 1)][j],
          P[i][Math.min(WIDE, j + 1)],
          P[i][Math.max(0, j - 1)],
        ],
        u = a.map((q, k) => q - b[k]),
        w = c.map((q, k) => q - d[k]),
        n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]],
        l = Math.hypot(...n) || 1;
      return [...P[i][j], n[0] / l, n[1] / l, n[2] / l, 0, i / LONG];
    },
    o: number[] = [];
  for (let i = 0; i < LONG; i++)
    for (let j = 0; j < WIDE; j++) {
      const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      for (const k of [0, 1, 2, 0, 2, 3]) o.push(...q[k]);
    }
  return new Float32Array(o);
}
/** Even dots on it: darts are thrown at the strip, and one stays only where no other is closer than r. The same darts every time. */
export function road(N: number) {
  const mesh = strip(),
    v = mesh,
    nt = v.length / 24,
    cum = new Float32Array(nt);
  let A = 0,
    seed = 399;
  const rnd = () => {
    let i = (seed = (seed + 0x6d2b79f5) | 0);
    i = Math.imul(i ^ (i >>> 15), 1 | i);
    i ^= i + Math.imul(i ^ (i >>> 7), 61 | i);
    return ((i ^ (i >>> 14)) >>> 0) / 4294967296;
  };
  for (let t = 0; t < nt; t++) {
    const k = t * 24,
      a = [8, 9, 10].map((q, j) => v[k + q] - v[k + j]),
      b = [16, 17, 18].map((q, j) => v[k + q] - v[k + j]);
    A += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
    cum[t] = A;
  }
  const r = 0.82 * Math.sqrt(A / N),
    H = 1 << 17,
    head = new Int32Array(H).fill(-1),
    next = new Int32Array(N),
    out = new Float32Array(N * 8),
    cell = (x: number, y: number, z: number) =>
      (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (H - 1);
  const free = (x: number, y: number, z: number, X: number, Y: number, Z: number) => {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let l = -1; l < 2; l++)
          for (let e = head[cell(X + i, Y + j, Z + l)]; e >= 0; e = next[e])
            if ((out[e * 8] - x) ** 2 + (out[e * 8 + 1] - y) ** 2 + (out[e * 8 + 2] - z) ** 2 < r * r) return false;
    return true;
  };
  for (let n = 0, tries = 0; n < N; tries++) {
    const q = rnd() * A;
    let lo = 0,
      hi = nt - 1;
    while (lo < hi) {
      const c = (lo + hi) >> 1;
      cum[c] < q ? (lo = c + 1) : (hi = c);
    }
    let a = rnd(),
      b = rnd();
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    const k = lo * 24,
      c = 1 - a - b,
      x = v[k] * c + v[k + 8] * a + v[k + 16] * b,
      y = v[k + 1] * c + v[k + 9] * a + v[k + 17] * b,
      z = v[k + 2] * c + v[k + 10] * a + v[k + 18] * b,
      X = Math.floor(x / r),
      Y = Math.floor(y / r),
      Z = Math.floor(z / r);
    if (tries < N * 7 && !free(x, y, z, X, Y, Z)) continue; // later there is no room left, and any dart will do
    out.set([x, y, z], n * 8);
    for (let j = 3; j < 8; j++) out[n * 8 + j] = j < 6 ? v[k + j] * c + v[k + 8 + j] * a + v[k + 16 + j] * b : v[k + j];
    const h = cell(X, Y, Z);
    next[n] = head[h];
    head[h] = n++;
  }
  // neighbours along x keep neighbouring numbers, so a change of picture moves as one wind and not as noise
  const by = (i: number) => out[i * 8] + out[i * 8 + 1] * 0.18,
    dots = new Float32Array(N * 8);
  Array.from({ length: N }, (_, i) => i)
    .sort((a, b) => by(a) - by(b))
    .forEach((k, i) => dots.set(out.subarray(k * 8, k * 8 + 8), i * 8));
  return { mesh, dots, r };
}
