/* The bar at the bottom: a dot for every lap of the driver you follow, in the colour of the tyre; filled is driven, the ring is now. On
   the championship it counts weekends. And everything that moves the clock: play, jump, drag. */
import * as FO from "../draw/forms";
import * as world from "../draw/world";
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
  clamp,
  clock,
  doneLap,
  ended,
  fate,
  list,
  me,
  mss,
  noTime,
  nth,
  order,
  roundN,
  secret,
} from "../race/engine";
import type { Driver } from "../race/race";
import { $, TY, inPart, nm, untimed } from "../views/parts";
import { line, set } from "./dom";
import { event, spoken } from "./head";
import { controls, figure } from "./panel";
import { slow, wake } from "./page";
import { P, form, noLaps, rounds, weekends } from "./view";
import { tell } from "./windows";

/* ---------- where things stand on the bar: exactly under the picture. Laps, which a race has in common, or else the clock */
/** the lap the leader is on at a second */
export const lapAt = (t: number) => {
  const i = LEAD.findIndex(v => v > t);
  return i < 0 ? N : clamp(i, 1, N);
};
const across = (u: number) => FO.GEO.x0 + (FO.GEO.x1 - FO.GEO.x0) * clamp(u),
  XL = (d: Driver, l: number) => across(R.race ? l / N : (d.T[l] ?? TE) / TE),
  XT = (t: number) => {
    if (!R.race) return across(t / TE);
    const l = lapAt(t) - 1;
    return across((l + clamp((t - LEAD[l]) / (LEAD[l + 1] - LEAD[l]))) / N);
  },
  /** the second, or the weekend, at a place on the bar */
  at = (e: PointerEvent) => {
    const u = clamp((e.clientX - line.getBoundingClientRect().left - FO.GEO.x0) / (FO.GEO.x1 - FO.GEO.x0));
    if (weekends()) return u * rounds();
    if (!R.race) return u * TE;
    const i = Math.min(N - 1, (u * N) | 0);
    return LEAD[i + 1] < Infinity ? LEAD[i] + (LEAD[i + 1] - LEAD[i]) * (u * N - i) : TE; // nobody has been there yet
  };

/* ---------- the picture of it */
const lc = $<HTMLCanvasElement>("canvas", line)!,
  ph = $("#ph")!,
  nowl = $("#nowl")!,
  rate = $<HTMLSelectElement>("#rate")!;
let had = ""; // what the last drawing was made for
export function bar() {
  had = "";
  dock();
}
export function dock() {
  const w = line.clientWidth,
    h = line.clientHeight;
  if (!w || !R) return;
  const d = BY[S.sel],
    wk = weekends(),
    none = noLaps(),
    v = V.standings[0],
    k = wk ? v : doneLap(me()),
    pal = world.pal(),
    cs = getComputedStyle(line), // the bar changes colour when the wave reaches it
    ink = cs.getPropertyValue("--k"),
    f = FO.form(form());
  ph.style.opacity = none ? "0" : "1";
  rate.hidden = none || wk;
  const x = across(wk ? v / rounds() : R.race ? O[0].p / N : S.t / TE),
    now = (f.flat && !f.full && !world.busy() && !ended()) || form() == "stops";
  ph.style.transform = `translateX(${x.toFixed(1)}px)`;
  nowl.classList.toggle("on", now && !world.turned());
  if (now) nowl.style.transform = `translateX(${x.toFixed(1)}px)`;
  const id = [
    w,
    h,
    S.sel,
    k,
    wk,
    N,
    TE,
    rounds(),
    S.hide,
    FO.GEO.x0,
    FO.GEO.x1,
    none && V.crews[1],
    pal.n,
    ink,
    marks().length,
  ];
  if (id.join() == had) return;
  had = id.join();
  const r = Math.min(2, devicePixelRatio || 1);
  if (lc.width != Math.round(w * r) || lc.height != Math.round(h * r)) {
    lc.width = Math.round(w * r);
    lc.height = Math.round(h * r);
  }
  const g = lc.getContext("2d")!,
    n = wk ? rounds() : R.race ? N : d.last,
    X = (l: number) => (wk ? across(l / n) : XL(d, l)),
    pitch = (FO.GEO.x1 - FO.GEO.x0) / (wk || R.race ? n : Math.max(1, TE / 80)), // from dot to dot; a lap takes some 80 seconds
    y = innerHeight <= 760 ? 20 : 24,
    r0 = clamp(pitch * (wk ? 0.2 : 0.34), 1.6, wk ? 8 : 5.4),
    disc = (x: number, r: number) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
    };
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  if (none) {
    g.fillStyle = ink;
    for (const v of [-2, 0, 2, 4, 6, 8, 10, 12].filter(v => v <= FO.QX())) {
      const x = FO.CX(v) + FO.GEO.w / 2;
      g.globalAlpha = v ? 0.5 : 1;
      g.fillRect(x - 1, 4, 2, v ? 7 : 12);
      g.globalAlpha = v ? 0.76 : 1;
      g.font = `${v ? 560 : 760} 13.5px "Google Sans Flex",sans-serif`;
      g.fillText(!v ? "Usual stop" : v < 0 ? `${-v} s quicker` : `${v} s slower`, Math.min(x, w - 40), 30);
    }
    g.globalAlpha = 1;
    return;
  }
  for (let l = 1; l <= n; l++) {
    const x = X(l),
      t = wk ? "" : d.tyre[l - 1],
      on = l <= k,
      c = wk ? cs.getPropertyValue("--sig") : t ? pal.tyC[t] : ink;
    if (!wk && ((!on && S.hide) || !d.run || l > d.last)) {
      g.globalAlpha = 0.25;
      g.fillStyle = ink;
      disc(x, Math.max(1, r0 * 0.32));
      g.fill();
      continue;
    }
    g.globalAlpha = 1;
    disc(x, on ? r0 : r0 * 0.62);
    if (on) {
      g.fillStyle = c;
      g.fill();
      g.globalAlpha = t == "H" || t == "M" || wk ? 0.55 : 0.18;
      g.lineWidth = 1;
      g.strokeStyle = !wk && pal.dark ? "#fff" : ink;
      g.stroke();
    } else {
      g.globalAlpha = 0.9;
      g.lineWidth = Math.max(1.2, r0 * 0.34);
      g.strokeStyle = wk ? ink : c;
      g.stroke();
    }
    if (!wk && d.pit.includes(l - 1)) {
      g.globalAlpha = 0.8;
      g.fillStyle = ink;
      g.fillRect((x + X(l - 1)) / 2 - 0.75, y - 9, 1.5, 18);
    }
  } // a thin bar where the driver stopped for tyres
  if (!wk) {
    g.globalAlpha = 0.5;
    g.fillStyle = ink;
    for (const t of R.parts.slice(1)) g.fillRect(XT(t) - 0.75, y - 16, 1.5, 48); // from here on a qualifying has another part
  }
  if (!wk)
    for (const [t, red] of marks()) {
      const x = XT(t);
      g.globalAlpha = 1;
      g.fillStyle = ink;
      g.fillRect(x, y - 19, 1.6, 9);
      g.fillStyle = red ? pal.pen : pal.look;
      g.beginPath();
      g.moveTo(x + 1.6, y - 19);
      g.lineTo(x + 9, y - 16.5);
      g.lineTo(x + 1.6, y - 13.5);
      g.fill();
    } // a small flag where yellow or red flags were shown, or the safety car was out
  g.globalAlpha = 0.74;
  g.fillStyle = ink;
  g.font = '560 13px "Google Sans Flex",sans-serif';
  for (const [x, q] of ticks(w)) g.fillText(q, x, y + 27);
  g.globalAlpha = 1;
}
/** flags on the bar; with hidden results only those that have been shown */
const marks = () =>
  [
    ...R.flags.map((f): [number, boolean] => [f[0], false]),
    ...R.neutral.map((f): [number, boolean] => [f[0], f[2] == "red"]),
  ].filter(f => !S.hide || f[0] <= S.t);
const ticks = (w: number): [number, string][] => {
  if (R.knockout && !weekends())
    return R.parts.map((t, k) => [(XT(t) + XT(R.parts[k + 1] ?? TE)) / 2, `Part ${k + 1}`]);
  const [a, b, x]: [number[], number, (v: number) => number] = weekends()
    ? [[1, 5, 10, 15, 20], rounds(), v => across(v / rounds())]
    : R.race
      ? [w < 500 ? [1, 20, 40, 60] : [1, 10, 20, 30, 40, 50, 60, 70], N, v => across(v / N)]
      : [[10, 20, 30, 40, 50, 60, 70, 80, 90], TE / 60, v => across((v * 60) / TE)];
  return a.filter(v => v <= b).map(v => [x(v), weekends() || R.race ? String(v) : `${v} min`]);
};

/* ---------- the turning points, found in the data: who led, what the field was on, who stopped, who was punished */
export let MOM: { t: number; s: string }[] = [];
const count = (a: number[], one: string) => `${one}${a.length > 1 ? "s" : ""} ${list(a)}`;
function inRace() {
  let first: Driver | undefined,
    most = "";
  for (let l = 1; l <= N && LEAD[l] < Infinity; l++) {
    const a = D.find(d => d.pos[l - 1] == 1);
    if (a && a != first) {
      if (first) {
        let t = LEAD[Math.max(0, l - 2)];
        while (t < LEAD[l] && order(t)[0].d != a) t += 1;
        MOM.push({ t, s: `${nm(a.c)} takes the lead` });
      }
      first = a;
    }
    const on: Record<string, number> = {};
    for (const d of D) if (TY[d.tyre[l - 1]] && d.tyre[l - 1] != "?") on[d.tyre[l - 1]] = (on[d.tyre[l - 1]] || 0) + 1;
    const b = Object.entries(on).sort((x, y) => y[1] - x[1])[0]?.[0] ?? most;
    if (most && b != most)
      MOM.push({ t: LEAD[l - 1], s: `Most of the field is on ${TY[b][0].toLowerCase()} tyres now` });
    most = b;
  }
  for (const d of D) if (d.out) MOM.push({ t: d.off, s: `${nm(d.c)} ${fate(d)}` });
  for (const m of R.msg)
    if (m[2] == "time_penalty" && m[0] > 0 && BY[m[4][0]])
      MOM.push({ t: m[0], s: `A ${m[6].match(/(\d+) SECOND/)?.[1] ?? "time"} second penalty for ${nm(m[4][0])}` });
  for (const g of R.grip)
    if (g[0] > 0)
      MOM.push({ t: g[0], s: g[1] ? "Race control calls low grip" : "Race control calls normal grip again" });
}
/* where nobody races: every time somebody goes fastest, and who does not go on to the next part of a qualifying */
function forTime() {
  const laps = D.flatMap(d => d.good.map(([t, v]) => ({ d, t, v }))).sort((a, b) => a.t - b.t),
    out = (t: number) => order(t).filter(o => o.out && o.d.run);
  R.parts.forEach((from, k) => {
    if (k) {
      const now = out(from),
        gone = now.slice(0, now.length - out(from - 0.1).length); // those of the parts before stand behind them
      MOM.push({ t: from, s: `Part ${k + 1} begins${gone.length ? ` without ${list(gone.map(o => o.d.sn))}` : ""}` });
    }
    let best = Infinity;
    for (const { d, t, v } of laps)
      if (t > from && t <= (R.parts[k + 1] ?? Infinity) && v < best) {
        best = v;
        MOM.push({ t, s: `${nm(d.c)} is fastest with ${mss(v)}` });
      }
  });
}
/** Another session is on screen, or the same one has grown. */
export function fresh() {
  MOM = [{ t: 0.2, s: R.race ? `Lights out in ${R.place}` : `${R.session} in ${R.place} begins` }];
  R.race ? inRace() : forTime();
  const w = D.find(d => d.fin == 1);
  if (w?.run && R.done)
    MOM.push({ t: TE, s: `${nm(w.c)} ${R.race ? "wins" : R.knockout ? "takes pole" : "is fastest"} in ${R.place}` });
  for (const f of R.flags) MOM.push({ t: f[0], s: `Yellow flag in ${count(f[3], "sector")}` });
  for (const f of R.neutral)
    MOM.push({
      t: f[0],
      s: {
        sc: "The safety car is out",
        vsc: "Virtual safety car: everybody slows down",
        red: "Red flag: everybody stops",
      }[f[2]],
    });
  MOM.sort((a, b) => a.t - b.t);
  bar();
}
/** The sentences for what happened since a second. */
export const runEvents = (since: number) => {
  for (const m of MOM) if (m.t > since && m.t <= S.t) event(m.s);
};

/* ---------- moving the clock */
/** the replay goes on until the last car is home, and a moment more; a live session ends now */
export const until = () => (R.live ? R.end : Math.max(TE, ...D.filter(d => d.run && !d.out).map(d => d.T[d.last])) + 6);
const move = (t: number) => {
  S.t = clamp(t, 0, until());
  world.L.stir = true;
  world.dirty();
};
const near = () => R.live && S.t >= R.end - P.behind - 1;
/** Follows a live session: far enough behind the newest second that the clock runs on until the next ones are here. */
export const ride = () => {
  const t = Math.max(0, R.end - P.behind);
  if (Math.abs(S.t - t) > P.behind) S.t = t;
};
export const toNow = () => {
  setRate(1);
  seek(R.end - P.behind);
  play(true);
};
/** To a second, with what happened there. */
export const seek = (t: number, say = "") => {
  if (!R) return;
  move(t);
  P.edge = near();
  spoken(true);
  if (say) event(say, 6000);
  slow();
  figure();
  wake();
  tell();
};
/** the weekends whose points may be seen */
const open = () => Math.max(1, rounds() - +secret());
export const round = (v: number) => {
  V.standings[0] = clamp(Math.round(v), 1, open());
  controls();
  slow();
  figure();
  wake();
};
/** To the next thing that happens, or the last one. */
export const jump = (n: number) => {
  if (weekends()) return round((V.standings[0] % open()) + 1);
  const a = n > 0 ? MOM.find(m => m.t > S.t + 1.5) : MOM.findLast(m => m.t < S.t - 3);
  if (a) seek(a.t + 0.4, a.s);
};
let season = false,
  since = 0;
/** The season is played, a weekend at a time. */
export const seasonOn = () => season && weekends();
export const runSeason = (dt: number) => {
  if (!seasonOn() || (since += dt) <= 0.55) return;
  since = 0;
  if (V.standings[0] < open()) round(V.standings[0] + 1);
  else {
    season = false;
    icon();
  }
};
export const play = (v?: boolean) => {
  if (weekends() && v == null) {
    season = !season;
    if (season && V.standings[0] >= open()) round(1);
  } else {
    season = false;
    S.on = v ?? !S.on;
    if (S.on && S.t >= until() && !R.live) S.t = 0;
    if (!S.on) {
      P.edge = false;
      slow(); // the sign beside the clock
    }
  }
  icon();
  wake();
};
const btn = $("#play")!;
export const icon = () => {
  const on = weekends() ? season : S.on;
  set(
    btn,
    "h",
    on
      ? '<svg viewBox="0 0 24 24"><path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M6 3.500v17l15-8.500z"/></svg>',
  );
  set(btn, "aria-label", on ? "Pause" : weekends() ? "Play the season" : "Play");
};
btn.onclick = () => play();
$("#nm")!.onclick = () => jump(1);
export const RATES = [1, 2, 5, 10, 30];
export const setRate = (v: number) => {
  if (!RATES.includes(v)) return;
  S.rate = v;
  rate.value = String(v);
  wake();
};
rate.onchange = () => setRate(+rate.value);
const seekBar = $<HTMLInputElement>("#seek")!;
seekBar.oninput = () => (weekends() ? round(+seekBar.value) : seek(+seekBar.value));

/* ---------- pointing at it, and dragging */
const hint = $("#tip")!;
const saysAt = (t: number) => {
  if (weekends()) {
    const v = clamp(Math.round(t), 1, open()),
      a = Object.entries(FO.SUM).sort((x, y) => y[1][v] - x[1][v])[0];
    return `${roundN(v)}, ${R.rounds[v - 1]}. ${BY[a[0]]?.sn || a[0]} leads with ${a[1][v]} points`;
  }
  const when = R.race ? `Lap ${lapAt(t)}` : clock(t);
  if (S.hide && t > S.t) return when;
  const a = order(t),
    i = a.findIndex(o => o.d.c == S.sel),
    o = a[i];
  if (noTime(a[0])) return `${when}. Nobody has a time${inPart(a[0], t)} yet`;
  return (
    `${when}. ${a[0].d.sn} ${R.race ? "leads" : "is fastest"}` +
    (i ? `, ${o.d.sn} ${o.out ? "is out" : noTime(o) ? untimed(o, t) : "is " + nth(i + 1)}` : "")
  );
};
const tip = (html: string, x: number) => {
  hint.innerHTML = html;
  hint.classList.add("on");
  const q = hint.offsetWidth / 2;
  hint.style.left = clamp(x, q, line.clientWidth - q) + "px";
};
const mine = (e: Event) => (e.target as Element).id != "rate" && !noLaps(),
  drag = (t: number) => {
    if (weekends()) return round(t);
    move(t);
    P.edge = near();
    slow();
    wake();
  };
line.onpointermove = e => {
  if (!R || !mine(e)) return hint.classList.remove("on");
  const t = at(e);
  tip(saysAt(t), e.clientX - line.getBoundingClientRect().left);
  if (P.scrub) drag(t);
};
line.onpointerdown = e => {
  if (!R || !mine(e)) return;
  line.setPointerCapture(e.pointerId);
  P.scrub = true;
  line.classList.add("dr");
  spoken(true);
  drag(at(e));
};
line.onpointerup = line.onpointercancel = () => {
  if (!P.scrub) return;
  P.scrub = false;
  line.classList.remove("dr");
  figure();
};
