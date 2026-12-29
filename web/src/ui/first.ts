/* The first start: a driver, light or dark, how much data. Behind it is only the ground, so that the other look can be seen to arrive. On a
   computer without any data the driver comes last: there is nobody to pick from before the first session is here. */
import { api, type DataChoice } from "../api";
import { D, R, S, calm } from "../race/engine";
import { $ } from "../views/parts";
import { play } from "./dock";
import { app, toast } from "./dom";
import { LOOK, paintOf, setLook } from "./look";
import { follow, go, show } from "./page";
import { PLANS, SESSIONS, SYNC, bring, coming, look, newest, open as openSession, short } from "./session";
import { keep } from "./store";
import { P } from "./view";

const el = $<HTMLDialogElement>("#first")!;
let steps: string[] = [],
  at = 0,
  plan: DataChoice = "season",
  saved: DataChoice | null = null, // nothing is fetched as long as nobody has chosen
  trouble = "";

const card = (dark: boolean, t: string, s: string) =>
  `<button class="ch" data-fm="${+dark}" id="fm-${+dark}" data-look="${dark ? "dark" : "light"}" aria-pressed="${LOOK.dark == dark}"><span class="cs_">${[...new Set(paintOf(dark).tm)].map(h => `<i style="background:${h}"></i>`).join("")}</span><b>${t}</b><span>${s}</span></button>`;
/** The sessions of the weekend that is on its way. */
const waiting = () => {
  const now = coming() ?? SYNC?.items.find(i => i.state != "present");
  return SYNC?.items.filter(i => i.season == now?.season && i.round == now.round) ?? [];
};
const HOW: Record<string, string> = {
  written: "is here",
  present: "is here",
  ingesting: "is arriving",
  pending: "comes after that",
  busy: "is being fetched by another program",
  locked: "is not free to get yet",
  failed: "did not come. It is asked for again",
};
const STEPS: Record<string, () => string> = {
  driver: () =>
    `<h2>Who do you follow?</h2><p>Every screen tells the race from this driver's side. You can switch at any time: press another name in the list.</p><div class="dg">${[
      ...D,
    ]
      .sort((a, b) => (a.team < b.team ? -1 : a.team > b.team ? 1 : a.i - b.i))
      .map(
        d =>
          `<button data-fd="${d.c}" id="fd-${d.c}" aria-pressed="${d.c == S.sel}" title="${d.name}, ${d.team}" style="--t:${d.gc}"><i></i>${d.sn}</button>`,
      )
      .join("")}</div>`,
  look: () =>
    `<h2>Light or dark?</h2><p>You can switch at any time, with the button at the top or the key T.</p><div class="two2">${card(false, "Light", "For a bright room.")}${card(true, "Dark", "For the evening. Your driver's line glows.")}</div>`,
  data: () =>
    `<h2>How much race data do you want?</h2><p>Racecraft downloads it from free public sources, newest race first. You can use the app while it downloads, and each session appears as it arrives.</p><div class="three">${PLANS.map(([id, title, cost, what]) => `<button class="ch" data-fp="${id}" id="fp-${id}" aria-pressed="${id == plan}"><b>${title}</b><span>${cost}</span><span>${what}</span></button>`).join("")}</div><p>It only downloads while Racecraft is open. Close it whenever you like: it carries on from where it stopped. You can get more later in Settings. Times are estimates and depend on your connection.</p>`,
  wait: () => {
    const q = waiting(),
      sad = trouble || (SYNC?.state == "failed" ? (SYNC.error ?? "") : "");
    return `<h2>${SESSIONS.length ? "The first session is here" : "Your first race is on its way"}</h2><p role="status">${
      sad
        ? `That did not work: ${sad}`
        : q.length
          ? `${short(q[0].event)} ${q[0].season} comes first.`
          : "Looking for the newest race."
    } A practice takes some three minutes, a race about six.</p><dl class="ks">${q
      .map(i => `<dt>${i.name}</dt><dd>${HOW[i.state] ?? ""}</dd>`)
      .join("")}</dl>`;
  },
};
function draw() {
  const f = document.activeElement?.id,
    k = steps[at],
    last = at == steps.length - 1,
    stuck = k == "wait" && !SESSIONS.length;
  el.innerHTML = `<div>${STEPS[k]()}<footer><span>Step ${at + 1} of ${steps.length}</span>${at && steps[at - 1] != "wait" && k != "wait" ? '<button class="tb" data-ft="-1" id="ft-b">Back</button>' : ""}${R ? '<button class="tb" data-ft="9" id="ft-s">Skip</button>' : ""}${stuck && (trouble || SYNC?.state == "failed") ? '<button class="tb" data-again id="ft-a">Try again</button>' : ""}<button class="btn" data-ft="1" id="ft-n" autofocus${stuck ? " disabled" : ""}>${last ? "Open the race" : "Next"}</button></footer></div>`;
  ((f ? document.getElementById(f) : null) ?? $("#ft-n")!).focus({ preventScroll: true });
}
const fetchIt = () => {
  trouble = "";
  saved = plan;
  bring(plan).then(
    () => R && toast("It downloads while you watch. Settings says how far it is"),
    (e: Error) => {
      saved = null; // so that it can be chosen again
      trouble = e.message;
      if (R) toast(`The download did not start: ${trouble}`);
      renew();
    },
  );
};
/** The questions, from the first one. */
export async function open() {
  const c = await api.dataChoice().catch(() => null);
  saved = c?.choice ?? null;
  plan = saved ?? "season";
  steps = R ? ["driver", "look", "data"] : saved ? ["wait", "driver"] : ["look", "data", "wait", "driver"];
  at = 0;
  P.first = true;
  app.classList.add("away");
  play(false);
  show();
  draw();
  if (!el.open) el.showModal();
  $("#ft-n")!.focus();
  if (!R) look(0);
}
/** The download went on. */
export const renew = () => {
  if (el.open && steps[at] == "wait") draw();
};
el.addEventListener("close", () => {
  if (!R) return void open(); // there is nothing else to look at yet
  keep({ first: 1 });
  P.first = false;
  app.classList.remove("away");
  go(S.cur);
  play(!calm);
});
let opening = false;
async function next(by: number) {
  if (opening) return; // a second press while the session is on its way
  if (steps[at] == "data" && by == 1 && plan != saved) fetchIt();
  if (steps[at] == "wait") {
    const id = newest();
    if (!id) return;
    opening = true;
    try {
      await openSession(id);
    } catch (e) {
      trouble = (e as Error).message;
      return draw();
    } finally {
      opening = false;
    }
  }
  at += by;
  if (at >= steps.length) return el.close();
  el.scrollTop = 0;
  draw();
}
el.onclick = e => {
  const d = (e.target as Element).closest<HTMLElement>("button")?.dataset;
  if (!d) return;
  if (d.ft) return void next(+d.ft);
  if (d.fd) follow(d.fd);
  else if (d.fm) setLook({ dark: d.fm == "1" });
  else if (d.fp) plan = d.fp as DataChoice;
  else if ("again" in d) fetchIt();
  draw();
};
