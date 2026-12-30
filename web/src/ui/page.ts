/* The page as a whole: where everything stands, what happens when another screen, driver or look is chosen, and the clock, which asks
   for the next frame only while something moves. */
import * as FO from "../draw/forms";
import * as world from "../draw/world";
import { BY, D, N, O, R, S, TE, V, clamp, clock, doneLap, ended, hidden, lap, part, rank, roundN, secret, win } from "../race/engine";
import * as real from "../race/real";
import { GROUPS, SCR } from "../views";
import { $, $$, dress } from "../views/parts";
import { bar, dock, icon, play, runEvents, runSeason, seasonOn, toNow, until } from "./dock";
import { app, line, nav, now, set, stage, toast, tower } from "./dom";
import { refit, sentence, spoken } from "./head";
import { sky } from "./keys";
import { LIST, caption, order_, rows } from "./list";
import { choose, controls, figure, figureLive, forgetScale, mapLive, panels, scale } from "./panel";
import { LOOK, paintOf } from "./look";
import { keep, kept } from "./store";
import { duel, free, live, point, tags, tagsOff } from "./stage";
import { LAY, P, SOLO, VIEW, early, fk, form, mode, rounds, weekends } from "./view";
import { tell } from "./windows";

/* ---------- the bar: the names stretch or squeeze to fill exactly the room there is */
nav.innerHTML = GROUPS.map(g =>
  g[1].map(k => `<button data-go="${k}" title="${g[0]}">${SCR[k].n}</button>`).join(""),
).join("<i></i>");
export function fitNav() {
  const c = nav.cloneNode(true) as HTMLElement;
  c.id = "nav";
  c.className = "m";
  Object.assign(c.style, { position: "absolute", visibility: "hidden", width: "max-content", flex: "none" });
  nav.parentElement!.append(c);
  const at = (f: number, s: number) => {
      c.style.setProperty("--nf", f + "px");
      c.style.setProperty("--ns", String(s));
      return c.getBoundingClientRect().width + 15 * (innerWidth > 1200 ? 9 : 5);
    },
    w = nav.clientWidth;
  let f = 17;
  for (; f > 13; f -= 0.5) if (at(f, 50) < w) break;
  const a = at(f, 50),
    b = at(f, 100),
    s = clamp(50 + ((w - a) / (b - a)) * 50, 50, 96);
  c.remove();
  nav.style.setProperty("--nf", f + "px");
  nav.style.setProperty("--ns", s.toFixed(1));
  const o = $("[aria-current]", nav);
  if (o) nav.scrollLeft = o.offsetLeft - nav.offsetLeft - (w - o.offsetWidth) / 2;
}

/* ---------- where everything stands. The picture, the list and the bar of laps share one grid, in pixels */
export function place(jump = false) {
  if (P.shelf) return; // the race shelf has the picture beside its list, and calls this when it closes
  const v = VIEW[S.cur],
    m = mode(),
    w = innerWidth,
    cars = D.length || 20;
  app.dataset.mode = m;
  app.dataset.m = S.cur;
  app.style.setProperty("--rows", String(cars + 1));
  const wide = v.wide && m == "model" && w > 819;
  wide ? (app.dataset.wide = ["g", "s", "t"][V.timing[0]]) : delete app.dataset.wide;
  app.style.setProperty("--tw", wide ? (w > 1180 ? 418 : 350) + "px" : "");
  app.style.setProperty("--sh", Math.round(Math.min(v.w || 480, (w - (w > 1180 ? 250 : 200)) * 0.56)) + "px");
  if (m == "four" && !$(".pn")) panels();
  const r = stage.getBoundingClientRect(),
    q = line.getBoundingClientRect(),
    t = tower.getBoundingClientRect(),
    h = r.height || t.height || q.height,
    wd = r.width || q.width;
  if (!wd) return;
  const mr = wd > 900 || (S.cur == "mates" && wd > 420) ? 112 : wd > 420 ? 88 : 68; // "VER +20.1" is the widest of what stands there
  Object.assign(FO.GEO, { w: wd, h: h || 400, rh: (h || 400) / cars, x0: wd > 420 ? 46 : 12, x1: wd - mr });
  tower.style.setProperty("--rh", (t.height || h) / cars + "px");
  tower.style.setProperty("--rf", clamp(((t.height || h) / cars) * 0.56, 13, 15.5).toFixed(1) + "px");
  const on = r.width ? r : q,
    side = S.cur == "replay" && m == "model" ? 30 : 0; // the words at its corners need some room
  P.box = { left: on.left + side, top: on.top, width: on.width - 2 * side, height: on.height };
  world.stage(P.box, jump);
  bar();
}

/* ---------- another screen, layout, driver or look */
export function go(k: string, first = false) {
  if (!VIEW[k]) return;
  const was = S.cur;
  S.cur = k;
  P.four = false;
  $$("button", nav).forEach(b =>
    b.dataset.go == k ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"),
  );
  fitNav();
  place();
  controls();
  $("#sheet")!.setAttribute("aria-label", SCR[fk()].n);
  spoken(true);
  sg = "";
  slow();
  show();
  figure(k != was || first);
}
export function layout(l: string) {
  P.four = l == "four";
  if (P.four) panels();
  else LAY[S.cur] = l as (typeof LAY)[string];
  place();
  controls();
  sg = "";
  slow();
  show();
  figure(true);
}
/** The picture that belongs here flies in. */
export function show() {
  if (!world.ok || !R) return;
  world.dirty();
  order_();
  if (form() == "road") FO.fitTime();
  const s = sig();
  world.to(form(), { again: s != sg }); // the same picture moves too when something else is chosen in it
  sg = s;
  point(-1);
  tagsOff();
  wake();
}
/** Another driver to follow, or to compare with. If it is the other one of the two already, they swap. */
export function follow(c: string, rival = false) {
  const k = rival ? "riv" : "sel",
    o = rival ? "sel" : "riv";
  if (!BY[c] || S[k] == c) return;
  if (S[o] == c) S[o] = S[k];
  S[k] = c;
  followed();
}
/** The season's screens show the team of the driver you follow. */
export function teams() {
  const m = R.mates.findIndex(q => q[2].includes(S.sel)),
    c = R.crews.findIndex(q => q[0] == BY[S.sel].team);
  if (m >= 0) V.mates[0] = m;
  if (V.crews[0] && c >= 0) V.crews[0] = c + 1;
}
export function followed() {
  teams();
  keep({ sel: S.sel, riv: S.riv });
  world.line(BY[S.sel]);
  controls();
  caption();
  order_();
  slow();
  figure();
  bar();
  wake();
  tell();
}
/** The colours of the look that is on; the race shelf is always dark. They run over the page as a wave, or are there at once. */
export function colour(at = false) {
  const p = paintOf(P.shelf || LOOK.dark);
  dress(p);
  world.paint(p, at);
  bar();
  wake();
  tell();
}
export function recolour() {
  colour();
  sg = "";
  forgetScale();
  slow();
  figure();
  tagsOff();
}
/** Before the flag the standings after this very race would give the result away. */
export const veil = () => {
  if (secret() && V.standings[0] == rounds() && rounds() > 1) V.standings[0]--;
};
export function hide() {
  S.hide = !S.hide;
  $("#bh")!.setAttribute("aria-pressed", String(S.hide));
  if (!SOLO) keep({ set: { ...kept().set, hide: S.hide } }); // at once: whoever hides results must not find them open next time
  if (!R) return;
  veil();
  controls(); // the slider of the weekends has moved with it
  world.L.hide = +hidden();
  world.dirty();
  bar();
  sg = "";
  slow();
  figure();
  wake();
}
$("#bh")!.onclick = hide;

/* ---------- what the picture on the page depends on. When this changes, everything slides to its new place */
let sg = "",
  redoAt = 0;
/** The picture is worked out again at the next look. */
export const stale = () => (sg = "");
/** what the picture on the page was made for */
export const stamp = () => sg;
const sig = () => {
  const f = form();
  return [
    f,
    ...(/track|shelf|blank/.test(f) ? [] : [S.sel, S.riv]),
    FO.GEO.w | 0,
    FO.GEO.h | 0,
    world.pal().n,
    hidden(),
    ...(/tyres|stops|cases|road|crews|braid/.test(f) ? [LIST.map(d => d.c).join("")] : []),
    ...(f == "stops"
      ? [lap(), win().at]
      : f == "plans"
        ? [...V.whatif, doneLap(O.find(o => o.d.c == S.sel)!)]
      : f == "cases"
        ? [FO.LOOKED.filter(q => q.t <= S.t).length]
        : f == "road"
          ? [O.reduce((a, o) => a + doneLap(o), 0), FO.TIME.k]
          : f == "season"
            ? [V.standings[0], V.standings[1] == 1]
            : f == "crews"
              ? V.crews
              : f == "braid"
                ? [V.mates[0]]
                : f == "loom"
                  ? [V.review[1]]
                  : []),
  ].join("|");
};
function check() {
  if (!world.ok) return;
  if (world.next() != form()) return show(); // its answer has come in
  order_();
  if (form() == "road") FO.fitTime();
  const s = sig();
  if (s == sg || now() - redoAt < (S.rate > 5 ? 700 : 260)) return;
  sg = s;
  redoAt = now();
  world.redo();
  if (!FO.form(form()).flat) tagsOff();
  wake();
}

/* ---------- ten times a second: the words and numbers */
const clockB = $("#clock b")!,
  clockS = $("#clock span")!,
  seekBar = $<HTMLInputElement>("#seek")!;
/** Beside the clock of a live session: whether what you see is now, and the way back to it. */
const sign = () => {
  const quiet = now() - P.heard > 90_000;
  return `<button data-now class="${quiet ? "q" : P.edge ? "on" : ""}" title="${
    quiet
      ? "Nothing new for a while. Either F1 sends nothing or the connection is lost"
      : P.edge
        ? `As it happens, ${Math.round(P.behind / 5) * 5} seconds later`
        : "Back to what is happening now"
  }">${quiet ? "Waiting" : P.edge ? "Live" : "Go live"}</button>`;
};
export function slow() {
  if (!R) return;
  rank();
  const l = lap(),
    end = ended(),
    k = P.four ? "replay" : S.cur;
  sentence(spoken() || early(k) || SCR[k].say(V[k]));
  const w = weekends(),
    v = V.standings[0];
  set(
    clockB,
    "t",
    w ? roundN(v) : end ? "Finished" : R.race ? `Lap ${l}` : R.knockout ? `Part ${part() + 1}` : clock(S.t),
  );
  set(
    clockS,
    "h",
    w
      ? (R.rounds[v - 1] ?? "")
      : end
        ? clock(TE)
        : R.race
          ? R.live
            ? `<i class="lg">of ${N}</i>${sign()}`
            : `of ${N}<i class="lg">, ${clock(S.t)}</i>`
          : R.knockout
            ? `<i class="lg">of 3, </i>${R.live ? sign() : clock(S.t)}`
            : R.live
              ? sign()
              : `of ${clock(TE)}`,
  );
  seekBar.max = String(w ? rounds() : TE);
  seekBar.min = w ? "1" : "0";
  seekBar.step = w ? "1" : "5";
  seekBar.value = String(w ? v : S.t);
  set(
    seekBar,
    "aria-valuetext",
    w ? `After ${R.rounds[v - 1] ?? "race " + v}` : (R.race ? `Lap ${l}, ` : "") + clock(S.t),
  );
  check();
  order_();
  rows();
  caption();
  world.L.hide = +hidden();
  if (S.cur == "replay" && app.dataset.mode == "model") duel();
  if (S.cur == "replay" && world.ok) scale();
  free();
  dock();
  sky();
}

/* ---------- one listener for everything that is drawn again and again */
let ptr = "";
const chosen = (b: HTMLElement) => choose(b.dataset.ck!, +b.dataset.ci!, +b.dataset.cv!);
document.addEventListener("click", e => {
  const q = (s: string) => (e.target as Element).closest<HTMLElement>(s),
    due = (b: HTMLElement) => e.detail == 0 || !b.closest(".fig") || ptr == "touch"; // or it was done at the press
  let b: HTMLElement | null;
  if ((b = q("[data-go]"))) go(b.dataset.go!);
  else if ((b = q("[data-l]"))) layout(b.dataset.l!);
  else if ((b = q("[data-cv]"))) due(b) && chosen(b);
  else if (q("[data-show]")) hide();
  else if (q("[data-now]")) toNow();
  else if ((b = q("[data-c]")) && b.dataset.c && due(b)) follow(b.dataset.c, e.shiftKey);
  icon();
});
// rows in a figure can be drawn again between press and release, so for a mouse they answer to the press
document.addEventListener("pointerdown", e => {
  ptr = e.pointerType;
  const b = (e.target as Element).closest<HTMLElement>(".fig :is([data-c],[data-cv])");
  if (b && ptr != "touch" && e.button == 0) {
    e.preventDefault();
    b.dataset.c ? follow(b.dataset.c, e.shiftKey) : chosen(b);
  }
});
document.addEventListener("contextmenu", e => {
  const b = (e.target as Element).closest<HTMLElement>("[data-c]");
  if (b?.dataset.c) {
    e.preventDefault();
    follow(b.dataset.c, true);
  }
});

/* ---------- time */
/** So many seconds go by, if the replay is running. */
export const run = (s: number) => {
  if (!S.on || P.scrub || P.shelf || weekends()) return;
  const t0 = S.t;
  S.t = Math.min(until(), S.t + s * S.rate);
  if (S.rate <= 10 && !document.hidden) runEvents(t0);
  if (S.t >= until() && !R.live) play(false);
};
let raf = 0,
  last = 0,
  acc = 0,
  drawn = 0,
  lapWas = "",
  busy = true,
  skip = 0;
const again = () => {
  raf = requestAnimationFrame(loop);
};
export const wake = () => {
  if (raf) return;
  last = 0;
  again();
};
document.addEventListener("visibilitychange", wake);
real.onNews(wake);
function loop(n: number) {
  raf = 0;
  const raw = last ? (n - last) / 1000 : 1 / 60;
  if (!busy && raw < 0.0087 && S.on && !P.scrub && S.rate < 6 && (skip ^= 1)) return again(); // on a 120 or 144 Hz screen the cars move a sixth of a pixel a frame: every second frame looks the same and costs half
  const dt = Math.min(0.1, raw);
  last = n;
  if (document.hidden) return;
  if (!R) {
    if (world.frame(raw, n)) again(); // only the ground and its colours yet
    return;
  }
  run(dt);
  runSeason(dt);
  acc += dt;
  const four = app.dataset.mode == "four";
  if (acc > 0.1) {
    drawn += acc;
    acc = 0;
    slow();
    const l = `${lap()} ${win().at} ${early(fk())}`; // a stop changes the plans, and a cover comes off, in the middle of a lap too
    if (((four || SCR[fk()].fast) && drawn >= 0.3) || l != lapWas) {
      drawn = 0;
      lapWas = l;
      figure();
    }
    figureLive();
  }
  if (!P.scrub && real.look(four || world.next() == "track" || (!world.ok && S.cur == "replay"))) {
    world.line(BY[S.sel]);
    slow();
    figure();
  }
  if (four) mapLive();
  live(dt);
  busy = world.frame(raw, n);
  tags();
  if (busy || (S.on && !P.shelf && !weekends()) || seasonOn() || P.scrub || spoken() || real.trust() < 1) again();
}

/* ---------- the window has another size, or the letters have arrived */
let sized = 0;
export const fit = () => {
  clearTimeout(sized);
  sized = window.setTimeout(() => {
    if (P.shelf) return;
    if (app.dataset.mode == "four") panels();
    fitNav();
    place();
    controls(); // another width can have another layout, and room for fewer of them
    refit();
    sg = "";
    slow();
    figure();
    wake();
  }, 60);
};
world.tell.size = fit;
world.tell.card = () => {
  place();
  controls();
  figure();
  if (!world.ok) toast("The graphics card stopped. The figures go on without pictures");
};
