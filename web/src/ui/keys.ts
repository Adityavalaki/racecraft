/* Shortcuts, by the place of the button on the keyboard; and the day in two words at the end of the bar: flag, grip, temperature. */
import * as world from "../draw/world";
import { R, S, V, clamp, cond, spd, unit } from "../race/engine";
import { ALL, SCR } from "../views";
import { $ } from "../views/parts";
import { RATES, jump, play, round, seek, setRate } from "./dock";
import { line, toast } from "./dom";
import * as find from "./find";
import { flip } from "./look";
import { go, hide, layout } from "./page";
import { choose } from "./panel";
import { openSet } from "./settings";
import { SOLO, noLaps, weekends } from "./view";
import { press } from "./windows";

const speed = (d: number) => {
    setRate(RATES[clamp(RATES.indexOf(S.rate) + d, 0, RATES.length - 1)]);
    toast(`${S.rate}× speed`);
  },
  nudge = (s: number) => (weekends() ? round(V.standings[0] + Math.sign(s)) : seek(S.t + s)),
  turn = (d: number) => go(ALL[(ALL.indexOf(S.cur) + d + ALL.length) % ALL.length]),
  cycle = (i: number, say: string) => {
    const w = SCR.replay.k[i]!.words!;
    choose("replay", i, (V.replay[i] + 1) % w.length);
    toast(`${say}: ${w[V.replay[i]].toLowerCase()}`);
  };
export const PRESS: Record<string, (shift: boolean) => void> = {
  Space: () => play(),
  ArrowLeft: s => nudge(s ? -30 : -5),
  ArrowRight: s => nudge(s ? 30 : 5),
  ArrowUp: () => speed(1),
  ArrowDown: () => speed(-1),
  Home: () => (weekends() ? round(1) : seek(0)),
  KeyN: s => jump(s ? -1 : 1),
  BracketLeft: () => turn(-1),
  BracketRight: () => turn(1),
  KeyL: () => cycle(1, "Names"),
  KeyD: () => cycle(2, "Close fights"),
  KeyH: () => {
    hide();
    toast(S.hide ? "Results are hidden" : "Results are shown");
  },
  KeyT: () => flip(),
};
/** The list of them in Settings. */
export const LEGEND: [string[], string][] = [
  [["Space"], "Play or pause"],
  [["←", "→"], "5 seconds back or ahead, with Shift 30"],
  [["↑", "↓"], "Faster or slower"],
  [["Home"], "Back to the start"],
  [["N"], "The next thing that happens, with Shift the one before"],
  [["[", "]"], "The view before, the next view"],
  [["Ctrl K"], "Search drivers, views, laps and settings"],
  [["T"], "Light or dark"],
  [["H"], "Hide or show results"],
  [["L"], "Names on the cars"],
  [["D"], "Close fights on the track"],
  [["?"], "This list"],
  [["Esc"], "Close what is open"],
];

let mouse = false;
addEventListener("pointerdown", () => (mouse = true), true);
document.addEventListener("change", e => {
  const t = e.target as HTMLElement;
  // the choices may have been written anew already, and then the new one has the focus
  if (mouse && t.matches("select") && !t.closest("dialog")) (document.activeElement as HTMLElement | null)?.blur();
}); // after a choice with the mouse the arrows belong to the replay again
addEventListener("keydown", e => {
  mouse = false;
  const c = e.code,
    ctrl = e.ctrlKey || e.metaKey,
    t = e.target as Element,
    is = (q: string) => t.matches?.(q);
  if (ctrl && c == "KeyK") {
    e.preventDefault();
    if (find.isOpen()) find.close();
    else if (!$("dialog[open]") && !SOLO && R) find.open();
    return;
  }
  if (find.isOpen()) {
    if (c == "ArrowDown" || c == "ArrowUp") {
      e.preventDefault();
      find.move(c == "ArrowDown" ? 1 : -1);
    } else if (/Enter$/.test(c)) {
      e.preventDefault();
      find.take();
    }
    return;
  }
  if (ctrl || e.altKey || $("dialog[open]") || is("input[type=text],textarea,select") || !R) return;
  if (/^(Arrow|Space|Home)/.test(c) && is("input")) return; // a slider under the keys keeps them
  if (c == "Slash" && e.shiftKey && !SOLO) {
    e.preventDefault();
    return openSet("keys");
  }
  if (!Object.hasOwn(PRESS, c) || (e.repeat && !c.startsWith("Arrow"))) return;
  e.preventDefault();
  SOLO ? press(c, e.shiftKey) : PRESS[c](e.shiftKey);
});

/* ---------- the track in two words, under the speed. It opens the pit wall */
const wx = $("#wx")!,
  STOP = { sc: "Safety car", vsc: "Virtual safety car", red: "Red flag" };
export const pitWall = () => {
  go("replay");
  layout("figures");
};
wx.onclick = pitWall;
let was = "";
export function sky() {
  const off = weekends() || noLaps(),
    c = cond(S.t),
    p = world.pal(),
    w = c.end
      ? "Finished"
      : c.stop
        ? STOP[c.stop]
        : c.yellow
          ? "Yellow flag"
          : c.rain
            ? "Rain"
            : c.low
              ? "Low grip"
              : "Clear",
    t = c.end ? p.k : c.stop == "red" ? p.pen : c.stop || c.yellow || c.low ? p.look : p.up,
    h = off
      ? ""
      : `<i style="--t:${t}"></i>${w}${line.clientWidth < 900 || c.air == null ? "" : `, ${Math.round(c.air)}°`}`;
  if (h == was) return;
  was = h;
  wx.hidden = off;
  wx.innerHTML = h;
  const day = [
    c.air != null && `Air ${c.air.toFixed(1)}°`,
    c.track != null && `track ${Math.round(c.track)}°`,
    c.wind != null && `wind ${spd(c.wind * 3.6)} ${unit()}`,
    c.rain && "rain",
  ].filter(Boolean);
  wx.title = `${day.join(", ")}${day.length ? ". " : ""}Opens the pit wall`;
  wx.setAttribute("aria-label", `${w}. ${wx.title}`);
}
