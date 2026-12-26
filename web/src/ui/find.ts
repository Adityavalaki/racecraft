/* Search: drivers, views, laps, moments and everything that can be set. */
import { harmless } from "../api";
import { D, LEAD, N, R, S, clamp, clock } from "../race/engine";
import * as PAINT from "../draw/paint";
import { ALL, GROUPS, SCR } from "../views";
import { $, $$ } from "../views/parts";
import { MOM, seek } from "./dock";
import { plain } from "./dom";
import * as first from "./first";
import { pitWall } from "./keys";
import { follow, go, hide, layout } from "./page";
import { CAL } from "./session";
import { SECTIONS, miles, openSet } from "./settings";
import { openShelf } from "./shelf";
import * as studio from "./studio";
import { group } from "./view";
import { openWindow } from "./windows";

type Hit = [name: string, kind: string, act: () => void];
const el = $<HTMLDialogElement>("#find")!,
  word = $<HTMLInputElement>("#fq")!,
  fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
  when = (t: number) =>
    R.race
      ? "Lap " +
        clamp(
          LEAD.findIndex(v => v > t),
          1,
          N,
        )
      : clock(t);
const all = (): Hit[] => [
  ...ALL.map((k): Hit => [SCR[k].n, GROUPS[group(k)][0] + " view", () => go(k)]),
  ...D.map((d): Hit => ["Follow " + d.name, d.team, () => follow(d.c)]),
  ...MOM.filter(m => !S.hide || m.t <= S.t).map((m): Hit => [
    plain(m.s),
    when(m.t),
    () => {
      go("replay");
      seek(m.t + 0.4, m.s);
    },
  ]),
  ["Four screens", "Layout", () => layout("four")],
  ["Hide results", S.hide ? "On" : "Off", hide],
  ["Speeds in miles", S.mph ? "On" : "Off", () => miles()],
  ["Choose another race", "2023 to " + CAL.seasons[0]?.year, () => void openShelf()],
  ["Dark mode", studio.isDark() ? "On" : "Off", studio.flip],
  ["Colours", "Panel at the side", () => studio.open(true)],
  ["See every background at once", "Colours", studio.openWall],
  ...PAINT.SETS.map((s, i): Hit => [`${s[0]} colours`, "Ready-made", () => studio.wearSet(i)]),
  ["Pit wall", "Weather, flags and messages", pitWall],
  ...SECTIONS.map(([k, t]): Hit => [`Settings: ${t.toLowerCase()}`, "Settings", () => openSet(k)]),
  [`${SCR[S.cur].n} in its own window`, "Window", () => void openWindow()],
  ["First start", "Once more", first.open],
  ...CAL.seasons.flatMap(({ year, weekends }) =>
    weekends.map((w): Hit => [`${w.name} ${year}`, "Race", () => void openShelf({ year, round: w.round })]),
  ),
];
let hits: Hit[] = [],
  at = 0;
function search() {
  const q = fold(harmless(word.value.trim())), // as the names it is compared with
    l = +(q.match(/^(?:lap )?(\d{1,2})$/)?.[1] ?? 0);
  hits = all().filter(i => !q || q.split(" ").every(w => fold(i[0] + " " + i[1]).includes(w)));
  if (R.race && l >= 1 && l <= N && LEAD[l - 1] < Infinity)
    hits.unshift(["Go to lap " + l, clock(LEAD[l - 1]), () => seek(LEAD[l - 1] + 0.05)]);
  hits = hits.slice(0, 7);
  at = 0;
  $("#res")!.innerHTML =
    hits
      .map((h, i) => `<button data-h="${i}"${i ? "" : ' class="on"'}><b>${h[0]}</b><span>${h[1]}</span></button>`)
      .join("") || "<p>Nothing by that name. Try a driver, a view or a lap.</p>";
}
export const isOpen = () => el.open;
export const close = () => el.close();
export const open = () => {
  if (!R) return;
  word.value = "";
  el.showModal();
  search();
  word.focus();
};
export const move = (n: number) => {
  const b = $$("#res [data-h]");
  if (!b.length) return;
  b[at]?.classList.remove("on");
  at = (at + n + b.length) % b.length;
  b[at].classList.add("on");
};
export const take = () => $$("#res [data-h]")[at]?.click();
word.oninput = search;
$("form", el)!.onsubmit = e => e.preventDefault();
el.onclick = e => {
  const b = (e.target as Element).closest<HTMLElement>("[data-h]");
  if (b) {
    const h = hits[+b.dataset.h!];
    el.close();
    h[2]();
  } else if (e.target == el) el.close();
};
$("#bf")!.onclick = open;
