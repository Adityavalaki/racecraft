/* The race shelf: point at a race and the dots become its circuit. Every weekend since 2023, with the sessions this computer has. */
import type { CalendarWeekend } from "../api";
import * as FO from "../draw/forms";
import * as world from "../draw/world";
import { R } from "../race/engine";
import { $, $$ } from "../views/parts";
import { app, toast } from "./dom";
import { colour, place, show, wake } from "./page";
import { CAL, SESSIONS, calendar, cancel, lists, open as openSession } from "./session";
import { openSet } from "./settings";
import { P } from "./view";

const el = $<HTMLDialogElement>("#shelf")!,
  say = (t: string) => {
    if (P.shelf) $("#rn")!.innerHTML = t;
    else toast(t); // a session can be picked without the shelf, when one goes live
  };
let year = 0,
  round = 0;
/** What a session of a weekend is called. */
const called = (code: string) =>
  /^FP/.test(code)
    ? "Practice " + code[2]
    : ({ SQ: year == 2023 ? "Sprint shootout" : "Sprint qualifying", S: "Sprint", Q: "Qualifying", R: "Race" }[code] ??
      code);
const weekends = () => CAL.seasons.find(s => s.year == year)?.weekends ?? [],
  weekend = (r: number) => weekends().find(w => w.round == r),
  id = (r: number, code: string) => `${year}_${String(r).padStart(2, "0")}_${code}`,
  // a weekend that is not over yet says how far it is
  far = (w: CalendarWeekend) =>
    w.laps ? w.laps + " laps" : w.sessions.length ? called(w.sessions[w.sessions.length - 1]) : "not here yet";
function draw() {
  const live = SESSIONS[0]?.session_key == "live";
  $("#yr")!.innerHTML =
    (live ? "<button data-live>Live now</button>" : "") +
    [...CAL.seasons]
      .reverse()
      .map(s => `<button data-y="${s.year}" aria-pressed="${s.year == year}">${s.year}</button>`)
      .join("");
  $("#rl")!.innerHTML = weekends()
    .map(
      w =>
        `<button data-r="${w.round}"${year == R?.year && w.round == R.round ? ' aria-current="true"' : ""}${w.sessions.length ? "" : ' class="no"'}><small>${w.round}</small>${w.name}<em>${far(w)}</em></button>`,
    )
    .join("");
}
/** The dots become the circuit of this weekend, and its sessions stand below. */
let shown = "";
function peek(r: number) {
  const w = weekend(r);
  if (!w) return;
  round = r;
  // the Tab key stops at this race only: so the sessions one step before it are the ones of this race
  for (const b of $$("#rl button")) b.tabIndex = +b.dataset.r! == r ? 0 : -1;
  const pts = CAL.outlines[w.circuit];
  if (pts && shown != year + w.circuit) {
    shown = year + w.circuit;
    FO.shelf.pts = pts;
    if (world.next() == "shelf") world.redo(0.6);
  }
  const day = new Date(w.date + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  $("#rd")!.innerHTML = `<b>${w.name} ${year}</b>${day}${w.laps ? `, ${w.laps} laps` : ""}`;
  $("#ss")!.innerHTML = w.sessions
    .map(s => `<button data-s="${s}"${id(r, s) == R?.id ? ' class="on"' : ""}>${called(s)}</button>`)
    .join("");
  say(
    w.sessions.length
      ? ""
      : 'This weekend is not on this computer. <button class="tb" data-more>Choose what to download</button>',
  );
  wake();
}
const leave = () => {
  P.shelf = false;
  app.classList.remove("away");
};
export async function pick(key: string, name: string) {
  if (key == R?.id) return el.close();
  say(`Opening ${name}.`);
  try {
    await openSession(key, () => {
      leave();
      el.close();
    });
  } catch (e) {
    say((e as Error).message);
  }
}
const pickSession = (code: string) => {
  const w = weekend(round);
  if (w) void pick(id(round, code), `${called(code).toLowerCase()} of ${w.name} ${year}`);
};
/** Opens the shelf, at the session that is on screen or at another weekend. */
export async function openShelf(at?: { year: number; round: number }) {
  P.shelf = true;
  el.showModal();
  app.classList.add("away");
  colour();
  const r = el.getBoundingClientRect(),
    q = { left: r.width * 0.03, top: r.height * 0.17, width: r.width * 0.43, height: r.height * 0.56 };
  Object.assign(FO.GEO, { w: q.width, h: q.height });
  world.stage(q);
  shown = "";
  if (!CAL.seasons.length) {
    say("Reading the calendar.");
    await calendar;
    if (!CAL.seasons.length)
      await lists().then(
        () => calendar,
        () => {},
      );
    if (!P.shelf) return;
  }
  const first = CAL.seasons[0];
  year = at?.year ?? R?.year ?? first?.year ?? 0;
  if (!weekends().length) year = first?.year ?? 0;
  draw();
  peek(at?.round ?? R?.round ?? first?.weekends.at(-1)?.round ?? 1);
  if (!first) say("The calendar did not come. Close this and open it again.");
  show();
  ($(`[data-r="${round}"]`, el) ?? $(".x", el))!.focus({ preventScroll: true });
}
el.addEventListener("close", () => {
  if (!P.shelf) return; // another race is on screen already
  cancel();
  leave();
  place();
  colour();
  show();
});
let under: Element | null = null;
for (const t of ["pointerover", "focusin"])
  el.addEventListener(t, e => {
    const b = (e.target as Element).closest<HTMLElement>("[data-r]");
    if (!b || b == under) return;
    under = b;
    peek(+b.dataset.r!);
  });
/* the arrows go from race to race, in two columns of twelve */
$("#rl")!.onkeydown = e => {
  const all = $$("#rl button"),
    i = all.indexOf(e.target as HTMLElement),
    to = { ArrowUp: i - 1, ArrowDown: i + 1, ArrowLeft: i - 12, ArrowRight: i + 12, Home: 0, End: all.length - 1 }[
      e.code
    ];
  if (to == null) return;
  e.preventDefault();
  all[to]?.focus();
};
el.onclick = e => {
  const q = (s: string) => (e.target as Element).closest<HTMLElement>(s);
  let b: HTMLElement | null;
  if (q(".x")) el.close();
  else if ((b = q("[data-y]"))) {
    year = +b.dataset.y!;
    draw();
    $(`[data-y="${year}"]`, el)!.focus();
    peek(weekend(round) ? round : 1);
  } else if (q("[data-live]")) void pick("live", "the live session");
  else if (q("[data-more]")) {
    el.close();
    openSet("data");
  } else if ((b = q("[data-s]"))) pickSession(b.dataset.s!);
  else if ((b = q("[data-r]"))) {
    peek(+b.dataset.r!);
    const s = weekend(round)?.sessions ?? [];
    if (s.length) pickSession(s.includes("R") ? "R" : s[s.length - 1]);
  }
};
$("#race")!.onclick = () => void openShelf();
