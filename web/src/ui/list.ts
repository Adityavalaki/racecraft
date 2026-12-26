/* The list of drivers: every line in the picture starts at one of these names. Its order is the picture's, and so are the numbers in
   it. Beside the timing road it has columns. */
import * as FO from "../draw/forms";
import { L } from "../draw/world";
import {
  D,
  LEAD,
  N,
  O,
  R,
  S,
  TE,
  V,
  age,
  bests,
  doneLap,
  gapT,
  me,
  mss,
  nth,
  plural,
  stints,
  tyre,
  type Place,
} from "../race/engine";
import type { Driver } from "../race/race";
import { $, $$, TG, chip } from "../views/parts";
import { app, set, tower } from "./dom";
import { wake } from "./page";
import { P, VIEW, drv, form } from "./view";

let TB: Record<string, { b: HTMLButtonElement; i?: number }> = {};
/** The drivers in the order of the list. */
export let LIST: Driver[] = [];
/** Another session has other names. */
export function fresh() {
  tower.innerHTML = D.map(
    d => `<li><button data-c="${d.c}" title="${d.name}, ${d.team}. Right click to compare"></button></li>`,
  ).join("");
  TB = Object.fromEntries($$<HTMLButtonElement>("button", tower).map(b => [b.dataset.c, { b }]));
}

function sorted(): Driver[] {
  const run = O.filter(o => o.d.run).map(o => o.d),
    off = D.filter(d => !d.run),
    how = app.dataset.mode == "figures" ? "now" : FO.form(form()).sort,
    by = (f: (d: Driver) => number) => [...D].sort((a, b) => f(a) - f(b) || a.i - b.i);
  switch (how) {
    case "grid":
      return [...run.sort((a, b) => a.grid - b.grid), ...off];
    case "quali":
      return by(d => R.quali.find(q => q[0] == d.c)?.[2] ?? 99);
    case "odds":
      return [...D].sort(
        (a, b) => FO.chance(b.c, V.prediction[0]) - FO.chance(a.c, V.prediction[0]) || a.grid - b.grid,
      );
    case "points":
      return by(d => -(FO.SUM[d.c]?.[V.standings[0]] ?? -1));
    case "teams": {
      const t = (S.cur == "mates" ? R.mates : FO.CREW).map(q => q[0]);
      return by(d => (t.indexOf(d.team) + 99) % 99);
    }
    default:
      return [...run, ...off];
  }
}
/** Puts the list in the order of the picture, and the lines on its rows. */
export const order_ = () => {
  LIST = sorted();
  LIST.forEach((d, i) => (FO.ROW[d.i] = i));
};

/* after the flag, how far behind the winner */
const gapF = (o: Place) => (S.t >= TE && o.i && !o.out && o.d.last == N ? "+" + (o.d.T[N] - TE).toFixed(1) : gapT(o));
const signed = (v: number) => (v > 0 ? "+" + v : v < 0 ? "−" + -v : "same");
let best: ReturnType<typeof bests>;
function cell(d: Driver, i: number) {
  const o = O.find(q => q.d == d)!,
    k = doneLap(o),
    j = o.i,
    p = O[j - 1],
    g = o.out || o.gap == null || !p || p.gap == null ? null : o.gap - p.gap,
    gone = o.out || !d.run,
    end = S.t >= TE,
    f = form(),
    bar = `<i class="c" style="--t:${d.gc}"></i>`;
  let n: number | string = i + 1,
    v: number | string = "",
    hot = false;
  if (app.dataset.wide) {
    const l = Math.max(0, k - 1),
      w = V.timing[1],
      me_ = me(),
      z = app.dataset.wide,
      h = `<span class="n">${n}</span>${bar}<b>${z == "t" ? d.c : d.sn}</b>`;
    if (z == "g") {
      const gap =
        w == 1 && g != null && !o.lap
          ? "+" + g.toFixed(1)
          : w == 2 && o == me_
            ? "0.0"
            : w == 2 && o.gap != null && me_.gap != null && !o.lap
              ? (o.gap > me_.gap ? "+" : "−") + Math.abs(o.gap - me_.gap).toFixed(1)
              : gapF(o);
      return (
        h +
        `<span class="r">${gone ? "Out" : gap}</span><span class="r v">${k && d.lt[l] ? mss(d.lt[l]).slice(0, -2) : ""}</span>` +
        (d.run ? `<span class="ty" style="--t:${TG[tyre(o)]}">${age(o) ?? ""}</span>` : "<span></span>")
      );
    }
    if (z == "s") return h + ((k && d.s[l]) || [null, null, null]).map((x, q) => chip(x, q, d.c, best)).join("");
    const s = stints(d).filter(q => q[1] <= k + 1);
    return (
      h +
      `<span class="st">${s.map(q => `<i style="--t:${TG[q[0]]};width:${((Math.min(q[2], k + 1) - q[1] + 1) / N) * 100}%"></i>`).join("")}</span><span class="r v">${s.length ? plural(s.length - 1, "stop") : ""}</span>`
    );
  }
  if (f == "season") v = FO.SUM[d.c]?.[V.standings[0]] ?? "";
  else if (f == "odds") v = Math.round(FO.chance(d.c, V.prediction[0]) * 1000) || "none";
  else if (f == "left") {
    const q = R.quali.find(x => x[0] == d.c);
    v = q?.[3] ? mss(q[3]).slice(0, -1) : "";
    n = q?.[2] ?? n;
  } else if (FO.form(f).sort == "grid") {
    const dark = f == "loom" && FO.hidden(),
      u = f == "start" || dark ? 1 : f == "loom" ? N : k,
      to = f == "loom" && !dark ? d.fin : FO.PL[d.i][u] + 1;
    n = d.run ? d.grid : "";
    v = d.run ? signed(d.grid - to) : "Out";
  } else if (f == "crews" || f == "braid") {
    n = j + 1;
    v = f == "crews" ? "" : d.run ? gapF(o) : "Out";
  } else if (f == "tyres") {
    const a = age(o);
    v = gone ? "Out" : a == null ? "" : plural(a, "lap");
  } else if (f == "gap") v = d.run ? gapF(o) : "Out";
  else {
    v = gone ? "Out" : end ? signed(d.grid - d.fin) : !j ? "Leads" : "+" + (g || 0).toFixed(g && g > 99 ? 0 : 1);
    hot = g != null && g < 1 && !end && !o.out && S.t > LEAD[1];
  }
  return `<span class="n">${n}</span>${bar}<b>${d.c}</b><span class="v${hot ? " hot" : ""}">${v}</span>`;
}
/** The numbers of every row. */
export function rows() {
  best = bests();
  LIST.forEach((d, i) => {
    const e = TB[d.c],
      o = O.find(q => q.d == d)!,
      gone = !d.run || o.out;
    if (e.i !== i) {
      e.i = i;
      e.b.style.setProperty("--n", String(i));
    }
    set(e.b, "h", cell(d, i));
    set(e.b, "class", (gone ? "off " : "") + (d.c == S.riv ? "vs" : ""));
    set(e.b, "aria-pressed", d.c == S.sel);
    set(e.b, "aria-label", `${d.name}, ${gone ? "out" : nth(o.i + 1)}`);
  });
}

/* ---------- what the numbers are, and the line over the picture */
const CAPS: Partial<Record<FO.Name, () => string>> = {
  season: () => (V.standings[1] == 1 ? "Points of each driver" : "Points so far"),
  odds: () => (V.prediction[0] == 1 ? "Wins, of 1,000 races" : `Top ${V.prediction[0]}, of 1,000 races`),
  left: () => "Place and best lap",
  start: () => "Grid slot, first lap",
  place: () => "Grid slot, places won",
  loom: () => "Grid slot, places won",
  crews: () => "Crews, quickest first",
  braid: () => "Behind the leader",
  tyres: () => "Age of the tyres",
  gap: () => "Behind the leader",
  road: () =>
    ({
      g: [
        "Behind the leader, last lap, tyres",
        "Behind the car ahead, last lap, tyres",
        `Next to ${drv()}, last lap, tyres`,
      ][V.timing[1]],
      s: "The three parts of the last lap",
      t: "Tyres used so far",
    })[app.dataset.wide ?? ""] ?? "Behind the car ahead",
};
const words = $("#sc p")!;
let said = "";
/* when there is no room for all of it, its first sentence stays, and half a sentence is worse than none */
const say = (h: string) => {
  const id = h + words.clientWidth,
    tight = () => words.scrollWidth > words.clientWidth + 1;
  if (said == id) return;
  said = id;
  words.innerHTML = h;
  if (tight() && !h.includes('class="k"')) words.innerHTML = h.replace(/<\/em>.*/s, "</em>");
  if (tight()) words.innerHTML = "";
};
export function caption() {
  set(
    $("#tc")!,
    "t",
    P.four ? "" : (CAPS[form()]?.() ?? (S.t >= TE ? "Places won since the grid" : "Behind the car ahead")),
  );
  say(
    P.four
      ? `${$$(".pn").length == 2 ? "Two" : "Four"} screens at once. Pick any view for each.`
      : app.dataset.mode == "figures"
        ? ""
        : VIEW[S.cur].say(),
  );
}

/* the car of the name under the pointer grows a little */
const point = (c: string) => {
  P.hov = c;
  L.stir = true;
  wake();
};
tower.onpointerover = e => {
  point((e.target as Element).closest<HTMLElement>("[data-c]")?.dataset.c ?? "");
};
tower.onpointerleave = () => point("");
