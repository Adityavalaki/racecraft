/* On the picture: the cars, the big numbers of the two drivers you follow, the words that stand at lines and corners, and what the
   pointer does: point at a dot, press it, turn the circuit. */
import * as FO from "../draw/forms";
import * as track from "../draw/track";
import * as world from "../draw/world";
import {
  BY,
  D,
  N,
  O,
  R,
  S,
  TE,
  V,
  age,
  away,
  calm,
  clamp,
  clock,
  doneLap,
  ended,
  fate,
  flagged,
  lap,
  me,
  mss,
  noTime,
  nth,
  plural,
  spd,
  tel,
  tyre,
  unit,
  vs,
  type Place,
} from "../race/engine";
import type { Driver } from "../race/race";
import { $, $$, TY, inPart } from "../views/parts";
import { set, stage } from "./dom";
import { round, seek } from "./dock";
import { follow, stamp, wake } from "./page";
import { choose } from "./panel";
import { P, form } from "./view";

const { L } = world;

/* ---------- the two you follow, at the lower corners */
const du = [".duel.l", ".duel.r"].map((s, i) => {
  const e = $(s)!;
  e.innerHTML = `<h2><select data-who="${i}" aria-label="${i ? "Compare with" : "Follow"}"></select><small></small></h2><strong>0</strong><p><span class="un"></span></p><p class="ti"></p><div class="dots"><i><u></u></i>Throttle</div><div class="dots b"><i><u></u></i>Brake</div>`;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => $<T>(s, e)!,
    pick = q<HTMLSelectElement>("select");
  pick.onchange = () => follow(pick.value, i == 1);
  return {
    e,
    h2: q("h2"),
    pick,
    small: q("small"),
    big: q("strong"),
    under: q(".un"),
    tyre: q(".ti"),
    th: q(".dots u"),
    br: q(".dots.b u"),
  };
});
/** Another session has other names. */
export const fresh = () => {
  for (const e of du) e.pick.innerHTML = D.map(d => `<option value="${d.c}">${d.sn}</option>`).join("");
};
const wide = (e: HTMLElement, v: number) => {
  if (e.style.fontStretch != v + "%") e.style.fontStretch = v + "%";
};
/** Their speed and pedals; after the flag, their places. A car nobody has telemetry of shows its last lap: in a live session, all. */
export function duel() {
  [S.sel, S.riv].forEach((c, i) => {
    const e = du[i],
      d = BY[c],
      o = i ? vs() : me(),
      garage = d.run && away(d),
      T = garage ? null : tel(d, S.t),
      f = flagged(d),
      lost = fate(d),
      last = d.tel || garage ? null : d.lt[doneLap(o) - 1];
    set(e.big, "t", f ? nth(d.fin) : T ? spd(T.v) : last ? mss(last).slice(0, -2) : !d.tel ? "" : garage ? "0" : "–");
    wide(e.big, f || last ? 90 : i ? 84 : 112);
    e.e.classList.toggle("mute", !d.tel);
    set(
      e.under,
      "t",
      !d.run
        ? lost[0].toUpperCase() + lost.slice(1)
        : !f
          ? T
            ? `${unit()}, gear ${T.g || 1}`
            : garage
              ? "In the garage"
              : last
                ? "last lap"
                : "No telemetry"
          : !R.race
            ? noTime(o)
              ? "No time" + inPart(o)
              : mss(o.best)
            : d.fin == 1
              ? `in ${clock(TE)}`
              : d.last < N
                ? `${plural(N - d.last, "lap")} down`
                : `${(d.T[N] - TE).toFixed(1)} s behind`,
    );
    e.th.style.setProperty("--v", String(Math.round((T?.th ?? 0) / 7) * 7));
    e.br.style.setProperty("--v", T?.br ? "100" : "0");
    if (e.pick.value != c) e.pick.value = c;
    set(e.small, "t", o.out ? "out" : noTime(o) && !(f && inPart(o)) ? "no time" : nth(o.i + 1));
    e.h2.style.setProperty("--t", d.gc);
    const a = age(o),
      t = tyre(o);
    set(
      e.tyre,
      "t",
      o.out || garage || t == "?" ? "" : `${TY[t][0]} tyres` + (a == null ? "" : `, ${plural(a, "lap")} old`),
    );
  });
}

/* ---------- a name on a car is only written where it can be read: inside the picture, and not behind the words that lie on it */
let FREE: DOMRect[] = [];
export const free = () => {
  FREE = [$("#cam")!, $("#pick")!, ...$$(".duel")].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
  if (P.box) world.keep(P.box, FREE);
};
const clear = (x: number, y: number) => {
  const r = P.box!;
  return (
    x > r.left - 8 &&
    x < r.left + r.width + 8 &&
    y > r.top + 8 &&
    y < r.top + r.height - 6 &&
    !FREE.some(q => x > q.left - 26 && x < q.right + 26 && y > q.top - 9 && y < q.bottom + 9)
  );
};

/* ---------- the race moves the cars */
const yours = (d: Driver) => d.c == S.sel || d.c == S.riv,
  wasAt = new Float32Array(FO.MAX * 2);
/** names on the map: yours first, and nobody's over another one */
function mapNames() {
  const n = V.replay[1],
    put: { x: number; y: number; i: number }[] = [];
  if (n)
    for (const { d, out } of [me(), vs(), ...O]) {
      if (out || away(d) || put.some(q => q.i == d.i) || (n < 2 && !yours(d))) continue;
      const i = d.i * 4,
        q = world.pt([L.cars[i], L.cars[i + 1] + 0.06, L.cars[i + 2]]);
      if (!q) continue;
      const x = q[0];
      let y = q[1] - 13;
      if (!clear(x, y) && !clear(x, (y = q[1] + 21))) continue;
      const hit = put.some(e => Math.abs(e.x - x) < 37 && Math.abs(e.y - y) < 15);
      if (hit && !yours(d)) continue;
      put.push({ x, y: hit ? y - 15 : y, i: d.i });
    }
  L.names = put;
}
/** cars seen from the side on the timing road, the leader's on top */
function sideCars() {
  L.side = O.filter(o => L.size[o.d.i])
    .map(({ d: { i } }) => {
      const q = world.pt([L.cars[i * 4], L.cars[i * 4 + 1], 0]) ?? [0, 0];
      return { x: q[0], y: q[1] - FO.CARW() * 0.045, i };
    })
    .reverse();
}
/** Where every car is at this moment, for the picture that is on. */
export function live(dt: number) {
  if (!world.ok) return;
  const d = BY[S.sel],
    f = world.next();
  L.t = S.t;
  L.on = S.on && !P.scrub && !document.hidden;
  L.track = V.replay[0];
  if (f == "track") {
    L.wake = away(d) ? 0 : (tel(d, S.t)?.v ?? 0) * 0.9;
    L.stir = true; // the clock runs, or another second or a recorded place has come in
    const up = 0.045 + FO.PILE();
    for (const q of O) {
      const { i } = q.d,
        on = !q.out && !away(q.d),
        { s, p } = track.car(q.d),
        a: Place | undefined = O[q.i - 1];
      if (q.d == d) L.s0 = s;
      L.cars.set([p[0], p[1] + up, p[2], track.dir(s)], i * 4);
      L.size[i] = !on ? 0 : q.d.c == S.sel ? 0.039 : q.d.c == S.riv || q.d.c == P.hov ? 0.034 : 0.027;
      L.fight[i] = +(
        !!V.replay[2] &&
        R.race &&
        on &&
        !ended() &&
        a?.gap != null &&
        q.gap != null &&
        !q.lap &&
        q.gap - a.gap < 1
      );
    }
    L.place = mapNames;
    return;
  }
  L.names = [];
  if (f != "road") {
    L.on = false;
    L.place = null;
    return;
  }
  let far = 0;
  const e = 1 - Math.exp(-dt * 8);
  for (const o of O) {
    const { i } = o.d,
      x = FO.ROADX(o.lap || noTime(o) ? FO.TIME.k * 1.02 : (o.gap ?? 0)) - FO.CARW() * 0.52,
      y = FO.RY(FO.ROW[i]);
    let u = L.cars[i * 4],
      v = L.cars[i * 4 + 1];
    if ((!u && !v) || calm) {
      u = x;
      v = y;
    }
    u += (x - u) * e;
    v += (y - v) * e;
    far = Math.max(far, Math.abs(u - wasAt[i * 2]), Math.abs(v - wasAt[i * 2 + 1]));
    L.cars[i * 4] = u;
    L.cars[i * 4 + 1] = v;
    L.size[i] = +!o.out;
  }
  L.place = sideCars;
  if (far > 0.2 || L.stir || world.busy()) {
    L.stir = true;
    for (const { d } of O) {
      wasAt[d.i * 2] = L.cars[d.i * 4];
      wasAt[d.i * 2 + 1] = L.cars[d.i * 4 + 1];
    }
  } else L.on = false; // they stand still: nothing to draw
}

/* ---------- labels. They stand still, so they are placed once, when a picture has settled */
const box = $("#tags")!,
  pool: HTMLElement[] = [];
let placed = "";
box.style.transition = "opacity .16s";
export const tagsOff = () => {
  placed = "";
  box.style.opacity = "0";
};
export function tags() {
  const f = form();
  if (world.busy() || world.cur() != f || !world.ok) {
    if (placed) tagsOff();
    return;
  }
  const id = world.turned()
    ? performance.now()
    : [
        stamp(),
        ended(),
        /^(gap|place|pace)$/.test(f) ? S.hide && lap() : f == "braid" ? lap() : f == "walls" ? V.pedals[0] : 0,
      ].join();
  if (id == placed) return;
  placed = String(id);
  const flat = FO.form(f).flat,
    r = stage.getBoundingClientRect();
  let n = 0;
  for (const q of FO.form(f).tags?.() ?? []) {
    const p = world.pt([q.x, q.y, q.z || 0]);
    if (!p || p[2] < 0.8 || (!q.t && q.t !== 0)) continue;
    let e = pool[n];
    if (!e) {
      e = document.createElement("div");
      box.append(e);
      pool.push(e);
    }
    set(e, "class", "lb" + (q.g ? " ax" : q.c ? "" : " nb") + (q.b ? " h" + q.b : ""));
    set(e, q.h ? "h" : "t", q.t);
    if (e.dataset.c != (q.c || "")) e.dataset.c = q.c || "";
    e.style.display = "";
    const w = e.offsetWidth,
      h = e.offsetHeight,
      in_ = q.g && FO.GEO.x0 < 30, // a narrow window: the scale stands on its line
      x = in_ ? r.left + 3 : p[0] - (q.a == "r" ? w : q.a == "c" ? w / 2 : 0),
      y = p[1] - (in_ ? h + 1 : h / 2);
    if (!flat && (y < r.top || y > r.bottom - 16)) {
      e.style.display = "none";
      continue;
    }
    if (q.g) e.style.setProperty("--w", r.right - p[0] - (FO.GEO.w - FO.GEO.x1) + "px");
    e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    n++;
  }
  for (; n < pool.length; n++) pool[n].style.display = "none";
  box.style.opacity = "1";
}

/* ---------- pointing at a dot */
const dot = $("#dot")!,
  gc = $<HTMLCanvasElement>("#gl")!;
let over = -1;
/** Dot n is under the pointer; -1: none. */
export function point(n: number, x = 0, y = 0) {
  if (n == over && n < 0) return;
  if (n != over) {
    L.hov = over = n;
    world.dirty();
    wake();
  }
  const h = n < 0 ? "" : FO.dotSay(form(), n);
  if (n >= 0 && !h) return point(-1);
  dot.classList.toggle("on", !!h);
  gc.style.cursor = h ? "pointer" : "";
  if (!h) return;
  set(dot, "h", h);
  const w = dot.offsetWidth,
    t = dot.offsetHeight;
  dot.style.transform = `translate(${clamp(x - w / 2, 8, innerWidth - w - 8)}px,${y - t - 16 < 4 ? y + 20 : y - t - 16}px)`;
}
function nearest(ex: number, ey: number) {
  const n = form(),
    f = FO.form(n);
  if (!R || world.busy() || !f.flat || n == "blank" || P.shelf || world.turned()) return -1;
  const r = stage.getBoundingClientRect(),
    x = ex - r.left - r.width / 2,
    y = r.top + r.height / 2 - ey;
  let b = -1,
    m = 9;
  for (let k = 0; k < FO.NB; k++) {
    const w = FO.BP[k * 4 + 3];
    if (!w || (!f.full && !ended() && FO.BT[k] > S.t)) continue;
    const q = Math.hypot(FO.BP[k * 4] - x, FO.BP[k * 4 + 1] - y) - w;
    if (q < m) {
      m = q;
      b = k;
    }
  }
  return b;
}
let down: [number, number] | null = null;
gc.onpointerdown = e => {
  gc.setPointerCapture(e.pointerId);
  down = [e.clientX, e.clientY];
  world.grab(e.clientX, e.clientY);
};
gc.onpointermove = e => {
  if (!down) {
    if (e.pointerType == "mouse") point(nearest(e.clientX, e.clientY), e.clientX, e.clientY);
  } else if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) {
    point(-1);
    tagsOff();
    world.pull(e.clientX, e.clientY);
    wake();
  }
};
gc.onpointerup = gc.onpointercancel = e => {
  const press = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 5;
  down = null;
  world.drop();
  wake();
  if (!press || e.type != "pointerup" || !R) return;
  if (form() == "track") {
    const q = L.names.find(q => Math.abs(q.x - e.clientX) < 24 && Math.abs(q.y - e.clientY) < 22);
    if (q) follow(D[q.i].c, e.shiftKey);
    return;
  }
  const n = nearest(e.clientX, e.clientY),
    f = FO.form(form()),
    l = (n % FO.LAPS) + 1;
  if (n >= 0 && form() == "plans" && FO.mixAt(n)) return choose("whatif", 0, FO.mixAt(n));
  if (n < 0 || f.dotN) return;
  if (f.weekends) return round(l);
  const d = D[(n / FO.LAPS) | 0];
  follow(d.c);
  if (!f.full) seek(d.T[l] - 0.05);
};
gc.onpointerleave = () => point(-1);
gc.ondblclick = () => {
  world.reset();
  wake();
};
gc.addEventListener(
  "wheel",
  e => {
    if (!R || FO.form(form()).flat) return;
    world.zoom(Math.exp(-e.deltaY * 0.0012));
    tagsOff();
    wake();
  },
  { passive: true },
);
