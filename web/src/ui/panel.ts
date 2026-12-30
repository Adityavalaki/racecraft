/* The panel beside the picture, the four panels, and a screen's own choices: as words, a menu or a slider, in the panel or on the
   picture. */
import { mix } from "../draw/paint";
import * as track from "../draw/track";
import * as world from "../draw/world";
import { BY, D, O, R, S, V, calm, clamp, plural, secret, spd, tel, unit } from "../race/engine";
import { GROUPS, SCR } from "../views";
import { $, $$, HTOP, VMAX, VMIN, drawMap, pair } from "../views/parts";
import { app, set, sheet } from "./dom";
import { firstTwo } from "./head";
import { followed, place, show, slow } from "./page";
import { P, VIEW, bare, early, fk, rounds, without } from "./view";

/* ---------- choices */
const ctl = (k: string, only?: number[]) =>
  SCR[k].k
    .map((q, i) => {
      if (!q || (only && !only.includes(i)) || (q.race && !R?.race)) return "";
      const v = q.now ? q.now() : q.get ? q.get() : V[k][i];
      if (v == null) return "";
      const l = typeof q.l == "function" ? q.l(v) : q.l,
        a = `data-ck="${k}" data-ci="${i}"`;
      if (q.words)
        return `<div class="seg" role="group" aria-label="${l}"><span>${l}</span>${q.words.map((w, j) => `<button ${a} data-cv="${j}" aria-pressed="${j == v}">${w}</button>`).join("")}</div>`;
      if (q.get)
        return `<label class="dd"><span>${l}</span><select ${a}>${D.map((d, j) => `<option value="${j}" ${j == v ? "selected" : ""}>${d.sn}</option>`).join("")}</select></label>`;
      return `<label class="sl"><span>${l}</span><b>${q.f(v)}</b><input type="range" ${a} min="${q.min}" max="${q.max}" step="${q.step}" value="${v}"></label>`;
    })
    .join("");
/* a slider that is held with the mouse must stay the same element, or it stops in the middle of the way */
let held = false,
  late = false;
document.addEventListener("pointerdown", e => (held = (e.target as Element).matches("input[data-ck]")));
for (const end of ["pointerup", "pointercancel"])
  document.addEventListener(end, () => {
    held = false;
    if (late) controls();
  });
export function controls() {
  late = held;
  if (held) return;
  const m = app.dataset.mode,
    c = VIEW[S.cur].cam,
    replay = S.cur == "replay",
    w = innerWidth,
    // above the picture stand the choices that have room there; all of them are beside the numbers
    some = S.cur == "timing" && w < 1720 ? [0] : S.cur == "whatif" && w < 1410 ? (w < 850 ? [] : [1, 2]) : c,
    on = m == "model" && some ? ctl(S.cur, some) : "",
    was = document.activeElement as HTMLElement | null,
    // every choice is written anew here, so the one under the keys is found again by what it is about
    { ck, ci, cv } = was?.dataset ?? {};
  forgetScale();
  $(".ct", sheet)!.innerHTML = m == "both" || (m == "figures" && !replay) ? ctl(fk()) : "";
  $("#cam")!.innerHTML = !replay
    ? ""
    : on
      ? ctl("replay", [0]) +
        '<div class="ms" hidden></div>' +
        ctl("replay", [1, 2]) +
        '<button id="f2" title="Put the first two in the headline"></button>'
      : m == "both"
        ? '<div class="ms" hidden></div>'
        : "";
  $("#pick")!.innerHTML = replay ? "" : on;
  $("#lay")!.hidden = bare(); // there is only one way to look at it
  for (const b of $$("#lay [data-l]")) {
    b.setAttribute("aria-pressed", String(b.dataset.l == (P.four ? "four" : m)));
    b.hidden = !!without() && /model|both/.test(b.dataset.l!); // it has no picture here
  }
  if (ck && !was!.isConnected) $(`[data-ck="${ck}"][data-ci="${ci}"]${cv ? `[data-cv="${cv}"]` : ""}`)?.focus();
}
/** While slider i is moving, the others of its screen go where they belong now; -1: once it is let go, all of them. */
const along = (k: string, i: number) =>
  SCR[k].k.forEach((q, j) => {
    const v = j == i ? null : q?.now?.(),
      e = v != null && $<HTMLInputElement>(`input[data-ck="${k}"][data-ci="${j}"]`);
    if (!e) return;
    e.value = String(v);
    e.previousElementSibling!.textContent = String(q!.f(v!));
  });
/** A choice was made; live: a slider is still moving. */
export function choose(k: string, i: number, v: number, live = false) {
  const q = SCR[k].k[i];
  if (!q) return;
  if (q.set) {
    q.set(v);
    return followed();
  }
  if (k == "standings" && !i && secret()) v = Math.min(v, Math.max(1, rounds() - 1));
  V[k][i] = v;
  q.then?.(V[k]);
  if (live) along(k, i);
  else controls();
  if (k == "timing") place();
  show();
  slow();
  figure();
}
document.addEventListener("input", e => {
  const t = e.target as HTMLInputElement;
  if (!t.matches("input[data-ck]")) return;
  const { ck, ci } = t.dataset,
    q = SCR[ck!].k[+ci!]!,
    b = t.previousElementSibling!;
  b.textContent = String(q.f(+t.value));
  if (typeof q.l == "function") b.previousElementSibling!.textContent = q.l(+t.value);
  choose(ck!, +ci!, +t.value, true);
});
document.addEventListener("change", e => {
  const t = e.target as HTMLSelectElement;
  if (t.matches("select[data-ck]")) choose(t.dataset.ck!, +t.dataset.ci!, +t.value);
  if (t.matches("input[data-ck]")) along(t.dataset.ck!, -1); // it may have been pushed further than it can go
  if (t.dataset.p4) {
    const i = +t.dataset.p4,
      j = P4.indexOf(t.value);
    if (j >= 0) P4[j] = P4[i];
    P4[i] = t.value;
    panels();
    figure();
  }
});

/* ---------- on the picture of the replay: the scale of the track in the very colours it is painted with (cfd in draw/world.ts), a mark
   for the driver you follow, and the first two while the headline is about others */
const RAMP = ["#1a4aed", "#05a8cc", "#1ab861", "#ffcc05", "#ff730f", "#eb2414"],
  hue = (v: number) => {
    const p = world.pal();
    if (!p.cf) return mix(p.r0, p.r1, v * v * (3 - 2 * v));
    const k = v * 5,
      i = Math.min(4, k | 0);
    return mix(RAMP[i], RAMP[i + 1], k - i);
  };
let scaled = "";
/** The colours have changed, or the element is new. */
export const forgetScale = () => (scaled = "");
export function scale() {
  const two = $("#f2");
  if (two) {
    const a = O[0].d.c,
      b = O[1]?.d.c ?? a,
      on = [S.sel, S.riv];
    set(two, "h", S.t < 4 || (on.includes(a) && on.includes(b)) ? "" : pair(a, b));
  }
  const e = $(".ms");
  if (!e || !world.ok) return;
  const k = V.replay[0],
    id = [k, world.pal().n, S.mph].join();
  if (id != scaled) {
    scaled = id;
    e.hidden = !k;
    const bar = (a: string | number, b: string) =>
      `<span>${a}</span><i style="--ramp:linear-gradient(90deg,${Array.from({ length: 11 }, (_, i) => hue(i / 10)).join()})"><u></u></i><span>${b}</span>`;
    e.innerHTML =
      k == 1
        ? bar(spd(VMIN), `${spd(VMAX)} ${unit()}`)
        : k == 3
          ? bar("0 m", `${Math.round(HTOP)} m up`)
          : k
            ? (
                [
                  ["Flat out", 0.4],
                  ["Part", 0.62],
                  ["Braking", 1],
                ] as const
              )
                .map(([t, v]) => `<em style="--t:${hue(v)}">${t}</em>`)
                .join("")
            : "";
  }
  if (!k) return;
  const T = tel(BY[S.sel], S.t);
  if (k == 2) {
    const on = !T ? -1 : T.br ? 2 : T.th > 95 ? 0 : 1;
    $$("em", e).forEach((q, i) => q.classList.toggle("on", i == on));
    return;
  }
  const u = $("u", e)!,
    v = k == 3 ? track.at(world.L.s0)[1] / HTOP : T ? (T.v - VMIN) / (VMAX - VMIN) : null;
  u.hidden = v == null;
  u.style.setProperty("--v", (clamp(v ?? 0) * 100).toFixed(1));
}
$("#cam")!.addEventListener("click", e => {
  if ((e.target as Element).closest("#f2")) firstTwo();
});

/* ---------- figures */
const cover = (why: string) =>
  why && `<div class="cov"><p>${why}</p><button class="btn" data-show>Show them</button></div>`;
/* next to its picture the review needs only its numbers */
const short = () => {
  const r = R.review.find(q => q[0] == S.sel),
    d = BY[S.sel];
  if (!r) return "";
  const g = d.grid - d.fin;
  return `<div class="stat"><div><span class="big">${g > 0 ? "+" : g < 0 ? "−" : ""}${Math.abs(g)}</span> <span class="d" style="font-size:17px">place${Math.abs(g) == 1 ? "" : "s"}</span></div><div>${r[3]} made and ${r[4]} lost on the track<br>${r[6]} lost in the pit lane</div><div>${r[5].map(q => `<div class="row" style="grid-template-columns:78px 1fr"><b>Lap ${q[0]}</b><span class="d">${q[1] ? `Stop cost ${plural(q[1], "place")}` : "Stop cost nothing"}</span></div>`).join("")}</div></div>`;
};
function paintFig(f: HTMLElement, k: string) {
  const s = SCR[k],
    w = f.clientWidth,
    h = f.clientHeight;
  if (!w) return;
  if (k == "replay") {
    if (!$("canvas", f)) f.innerHTML = '<canvas role="img" aria-label="Every car on the circuit"></canvas>';
    drawMap($<HTMLCanvasElement>("canvas", f)!, S.t, V.replay[0]);
    return;
  }
  f.innerHTML = cover(early(k)) || (k == "review" && app.dataset.mode == "both" && short()) || s.r(w, h, V[k]);
  s.live?.(S.t, V[k]);
}
/** The row of a figure that is under the keys. The figure is written anew, so it is found again by what it is about. */
const keyed = (f: HTMLElement) => {
  const a = document.activeElement as HTMLElement | null;
  if (!a || !f.contains(a)) return "";
  return a.dataset.c ? `[data-c="${a.dataset.c}"]` : a.dataset.cv ? `[data-cv="${a.dataset.cv}"]` : "";
};
let seen = ""; // the order in the timing table, to see when it changes
/** Draws the panel; enter: it comes in as a wave of dots. */
export function figure(enter = false) {
  if (!R) return;
  const m = app.dataset.mode;
  if (m == "four") {
    for (const p of $$(".pn")) {
      const k = P4[+p.dataset.i!],
        f = $(".fig", p)!,
        c = keyed(f);
      paintFig(f, k);
      if (c) $(c, f)?.focus();
      $("p", p)!.innerHTML = early(k) ? "" : SCR[k].say(V[k]);
    }
    return;
  }
  if (m == "model") return;
  const f = $(".fig", sheet)!,
    k = fk(),
    c = keyed(f),
    o = k == "timing" ? O.map(q => q.d.c).join() : "",
    move = !calm && !enter && !!o && !!seen && seen != o,
    was = new Map(move ? $$("[data-c]", f).map(e => [e.dataset.c, e.getBoundingClientRect()]) : []);
  seen = o;
  paintFig(f, k);
  if (c) $(c, f)?.focus();
  if (move)
    for (const e of $$("[data-c]", f)) {
      const p = was.get(e.dataset.c),
        q = e.getBoundingClientRect();
      if (p && (Math.abs(p.top - q.top) > 2 || Math.abs(p.left - q.left) > 2))
        e.animate(
          [
            { transform: `translate(${p.left - q.left}px,${p.top - q.top}px)`, zIndex: 2, position: "relative" },
            { transform: "none", position: "relative" },
          ],
          { duration: 480, easing: "cubic-bezier(.3,1.1,.4,1)" },
        );
    } // rows slide when places change
  if (enter) {
    f.classList.remove("in");
    void f.offsetWidth;
    f.classList.add("in");
  }
}
sheet.addEventListener("animationend", e => (e.target as Element).classList.remove("in"));
/** What moves in the figures from one frame to the next. */
export function figureLive() {
  const m = app.dataset.mode;
  if (m == "model") return;
  for (const k of m == "four" ? $$(".pn").map(p => P4[+p.dataset.i!]) : [fk()])
    if (k != "replay") SCR[k].live?.(S.t, V[k]);
}

/* ---------- four panels */
let P4 = ["replay", "timing", "trace", "strategy"];
/** The map in a panel moves with every frame. */
export function mapLive() {
  for (const p of $$(".pn")) if (P4[+p.dataset.i!] == "replay") paintFig($(".fig", p)!, "replay");
}
export function panels() {
  const n = innerWidth >= 1160 && innerHeight >= 740 ? 4 : 2,
    q = $("#four")!;
  q.style.gridTemplateRows = n == 4 ? "" : "minmax(0,1fr)";
  q.innerHTML = P4.slice(0, n)
    .map(
      (k, i) =>
        `<article class="card pn" data-i="${i}"><header><select data-p4="${i}" aria-label="View in panel ${i + 1}">${GROUPS.map(g => `<optgroup label="${g[0]}">${g[1].map(v => `<option value="${v}" ${v == k ? "selected" : ""}>${SCR[v].n}</option>`).join("")}</optgroup>`).join("")}</select><p></p><button class="ib" data-go="${k}" aria-label="Open ${SCR[k].n}" title="Open"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-8 8M10 5H5v14h14v-5"/></svg></button></header><div class="fig"></div></article>`,
    )
    .join("");
}
