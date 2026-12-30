/* Settings: every choice that is not about one screen, what is on this computer and what is still to come, and what this program is. */
import { version } from "../../package.json";
import { api, type DataChoice } from "../api";
import { switchView } from "../switchView";
import { R, S, V, plural } from "../race/engine";
import { SCR } from "../views";
import { $ } from "../views/parts";
import { RATES, setRate } from "./dock";
import { CROSS, toast } from "./dom";
import * as first from "./first";
import { LOOK, setLook } from "./look";
import { LEGEND } from "./keys";
import { choose, figure } from "./panel";
import { go, hide, slow } from "./page";
import { CAL, PLANS, SYNC, bring, coming, loading, look, short } from "./session";
import { keep, kept, wasMiles } from "./store";
import { SOLO, VIEW } from "./view";

/* ---------- what was set the last time. It can be old, or changed by hand, so every value is checked */
const START = [...V.replay];
function wear(q: { mph?: boolean; hide?: boolean; rate?: number; replay?: number[] }) {
  S.mph = !!q.mph;
  S.hide = !!q.hide;
  setRate(RATES.includes(q.rate ?? 0) ? q.rate! : 1);
  SCR.replay.k.forEach((d, i) => {
    const v = q.replay?.[i];
    if (d && Number.isInteger(v) && v! >= 0 && v! <= d.max) V.replay[i] = v!;
  });
  $("#bh")!.setAttribute("aria-pressed", String(S.hide));
}
const store = () => {
  if (!SOLO) keep({ set: { mph: S.mph, hide: S.hide, rate: S.rate, replay: V.replay }, cur: S.cur });
};
/** Puts everything back to how it was left. */
export function restore() {
  const k = kept();
  wear({ mph: wasMiles(), ...k.set });
  S.sel = typeof k.sel == "string" ? k.sel : "";
  S.riv = typeof k.riv == "string" ? k.riv : "";
  S.cur = SOLO || (k.cur && Object.hasOwn(VIEW, k.cur) ? k.cur : "replay");
}
addEventListener("pagehide", store);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) store();
});

/* ---------- the pieces */
const box = $<HTMLDialogElement>("#set")!,
  so = (h: string, p: string, c = "", wide = false) =>
    `<div class="so"><h4>${h}</h4>${p ? `<p>${p}</p>` : ""}${wide ? `<div class="wd">${c}</div>` : c}</div>`,
  seg = (k: string, o: [string | number, string][], v: string | number, l: string) =>
    `<div class="seg" role="group" aria-label="${l}">${o.map(([a, t]) => `<button data-sv="${k}" data-v="${a}" id="sv-${k}${a}" aria-pressed="${a == v}">${t}</button>`).join("")}</div>`,
  sw = (k: string, on: boolean, l: string) =>
    `<button class="sw" role="switch" data-sv="${k}" id="sv-${k}" aria-checked="${on}" aria-label="${l}"></button>`,
  dial = (i: number) => SCR.replay.k[i]!.words!.map((w, j): [number, string] => [j, w]);
/** every race there was, newest first, a row of dots for each season. Filled: on this computer */
const races = () => {
  const now = coming();
  return CAL.seasons
    .map(
      ({ year, weekends }) =>
        `<div class="yr_"><span>${year}</span>${[...weekends]
          .reverse()
          .map(
            w =>
              `<i class="${w.sessions.includes("R") ? "on" : now?.season == year && now.round == w.round ? "now" : ""}" title="${w.name} ${year}"></i>`,
          )
          .join("")}</div>`,
    )
    .join("");
};
const progress = () => {
  const s = SYNC,
    now = coming(),
    left = s?.items.filter(i => /pending|ingesting/.test(i.state)).length ?? 0,
    { locked = 0, failed = 0, busy = 0 } = s?.counts ?? {},
    missing = [
      locked && `No free source has ${plural(locked, "session")} yet.`,
      failed && `${plural(failed, "session")} did not come.`,
      busy && `Another program is fetching ${plural(busy, "session")}.`,
    ].filter(Boolean);
  if (s?.state == "planning") return "Looking for what there is.";
  if (loading())
    return now
      ? `${short(now.event)} ${now.season}, ${now.name.toLowerCase()}, is arriving. ${left > 1 ? `${left - 1} more to come.` : "It is the last one."}`
      : "Almost done.";
  if (s?.state == "failed") return `The last download stopped: ${s.error ?? "nobody knows why"}`;
  if (missing.length) return `${missing.join(" ")} Racecraft asks again each time.`;
  return s?.state == "done" ? "Everything you chose is here." : "";
};
/** A page of the project on GitHub. It opens in the browser, never in this window. */
const hub = (page: string, t: string) =>
  `<a class="tb" href="https://github.com/Adityavalaki/racecraft/${page}" target="_blank" rel="noopener noreferrer">${t}</a>`;
let plan: DataChoice | null = null, // what is chosen, once the server has said
  saved: DataChoice | null = null;
const choice = async () => {
  const c = await api.dataChoice().catch(() => null);
  if (!c) return;
  saved = c.choice;
  plan ??= c.choice;
  renew();
};

const SECT: Record<string, [string, () => string]> = {
  display: [
    "Display",
    () =>
      so(
        "View",
        "Aesthetic is this one: the race as one moving picture. Simple shows it in panels and tables, always dark.",
        seg(
          "view",
          [
            ["simple", "Simple"],
            ["aesthetic", "Aesthetic"],
          ],
          "aesthetic",
          "View",
        ),
      ) +
      so(
        "Light or dark",
        "The key T switches too.",
        seg(
          "dark",
          [
            [0, "Light"],
            [1, "Dark"],
          ],
          +LOOK.dark,
          "Light or dark",
        ),
      ) +
      so("Easier to tell apart", "No red beside green, on the track too.", sw("cb", LOOK.cb, "Easier to tell apart")) +
      so(
        "Speeds",
        "On every screen.",
        seg(
          "mph",
          [
            [0, "km/h"],
            [1, "mph"],
          ],
          +S.mph,
          "Speeds",
        ),
      ) +
      so("Names on the cars", "On the map.", seg("names", dial(1), V.replay[1], "Names on the cars")) +
      so(
        "Close fights",
        "A coloured edge round a car that is within a second of the one ahead.",
        seg("fights", dial(2), V.replay[2], "Close fights"),
      ),
  ],
  replay: [
    "Replay",
    () =>
      so(
        "Colour of the track",
        "What the road shows: speed, pedals or height. A scale beside it says what the colours mean.",
        seg("track", dial(0), V.replay[0], "Colour of the track"),
      ) +
      so(
        "Speed",
        "1× is as fast as the real race.",
        seg(
          "rate",
          RATES.map(r => [r, r + "×"]),
          S.rate,
          "Speed",
        ),
      ) +
      so("Hide results", "Nothing that has not happened yet, on any screen.", sw("hide", S.hide, "Hide results")),
  ],
  data: [
    "Data",
    () => {
      const all = CAL.seasons.flatMap(s => s.weekends),
        same = plan == saved;
      return (
        so(
          "Races on this computer",
          all.length
            ? `${all.filter(w => w.sessions.includes("R")).length} of ${all.length}. Every dot is a race, the newest first.`
            : "Counting them.",
          `<div class="rs_">${races()}</div>`,
          true,
        ) +
        so(
          "What to download",
          "Newest race first. It only downloads while Racecraft is open, and carries on from where it stopped.",
          `<div class="pl_" role="group" aria-label="What to download">${PLANS.map(([id, title, cost]) => `<button data-sv="plan" data-v="${id}" id="sv-plan${id}" aria-pressed="${id == plan}"><b>${title}</b><span>${cost}</span></button>`).join("")}</div><div class="go_"><button class="btn" data-sv="bring" id="sv-bring"${!plan || (same && loading()) ? " disabled" : ""}>${same && loading() ? "Downloading" : "Download"}</button><span role="status">${progress()}</span></div>`,
          true,
        ) +
        so(
          "New sessions",
          "Racecraft looks for them every fifteen minutes while it is open.",
          `<button class="tb" data-sv="look" id="sv-look"${loading() ? " disabled" : ""}>Look now</button>`,
        ) +
        so(
          "Where it comes from",
          "FastF1 (MIT), OpenF1 (free, non-commercial), Jolpica F1 API and TracingInsights (Apache-2.0). Since October 2026 F1's archive needs an F1 TV login, so new sessions are built from free sources." +
            (R?.sources.length ? ` ${short(R.event)} ${R.year ?? ""} is from ${R.sources.join(", ")}.` : ""),
        )
      );
    },
  ],
  keys: [
    "Keyboard",
    () =>
      `<dl class="ks">${LEGEND.map(([k, t]) => `<dt>${k.map(q => `<kbd>${q}</kbd>`).join("")}</dt><dd>${t}</dd>`).join("")}</dl>`,
  ],
  models: [
    "Models",
    () =>
      `<p class="d" style="font-size:15px;padding-bottom:14px;max-width:62ch">Each one was replayed over past races it had never seen, and compared with a simple rule that is hard to beat.</p><div class="md">${[
        [
          "Race prediction",
          "The predicted order against the real one: 1 is exact, 0 is a guess. The grid alone reaches 0.66. 69 races, 2023 to 2025.",
          "0.69",
        ],
        ["Race winner", "Named correctly before the start in the same races. Pole position alone names 58%.", "62%"],
        ["Sprint prediction", "How honest its win chances are, where lower is better. The grid alone: 0.59.", "0.53"],
        [
          "Title odds",
          "The average chance it gave the later champion, round by round. The points table alone: 49%.",
          "66%",
        ],
        [
          "Race simulator",
          "How far a car finished from where it said, on average, in 35 races. From the grid: 3.7.",
          "3.2 places",
        ],
        ["Tyre sets", "Sets it had tracked correctly before the race, of the 4,494 that were raced.", "97.2%"],
        [
          "Pit crews",
          "How well the first half of a team's season predicts the second, where 1 is perfect.",
          "0.80 to 0.91",
        ],
        ["Race times", "Within 0.33 s of the official time.", "104 of 107"],
      ]
        .map(([a, b, c]) => `<div><b>${a}</b><span>${b}</span><em>${c}</em></div>`)
        .join(
          "",
        )}</div><p class="d" style="font-size:15px;padding-top:14px;max-width:62ch">The race prediction is a small, real edge over the grid, not a crystal ball.</p>`,
  ],
  about: [
    "About",
    () =>
      so(
        `Racecraft ${version}`,
        "An independent, non-commercial F1 replay and strategy workbench. Not affiliated with Formula 1, the FIA or any team. Copyright © 2026 Aditya Valaki, all rights reserved.",
      ) +
      so(
        "A mistake, or an idea",
        "Write it on GitHub. Everybody can read it there, and you need a free account.",
        hub("issues/new/choose", "Write on GitHub"),
      ) +
      so(
        "New versions",
        "Racecraft does not look for them itself. Each one is on GitHub.",
        hub("releases/latest", "See the newest"),
      ) +
      so(
        "Your data",
        /^(localhost|127\.|\[::1)/.test(location.hostname)
          ? "It keeps no personal data and answers this computer only, unless it is opened to the network on purpose."
          : "It keeps no personal data. It is open to the network now: whoever is in it can use this page.",
      ) +
      so(
        "First start",
        "Pick a driver, light or dark, and how much data, once more.",
        '<button class="tb" data-sv="first" id="sv-first">Show it again</button>',
      ) +
      so(
        "Start settings",
        "Light, and every other setting as it was on the first day.",
        '<button class="tb" data-sv="reset" id="sv-reset">Put it all back</button>',
      ),
  ],
};
/** The sections, for the search. */
export const SECTIONS = Object.entries(SECT).map(([k, q]): [string, string] => [k, q[0]]);

/* ---------- what a press does */
const failed = (e: Error) => toast(e.message);
export const miles = (on = !S.mph) => {
  S.mph = on;
  slow();
  figure();
};
const SET: Record<string, (v: string) => void> = {
  view: v => {
    if (v == "simple") switchView(v).catch(failed);
  },
  dark: v => setLook({ dark: v == "1" }),
  cb: () => setLook({ cb: !LOOK.cb }),
  mph: v => miles(v == "1"),
  names: v => choose("replay", 1, +v),
  fights: v => choose("replay", 2, +v),
  track: v => choose("replay", 0, +v),
  rate: v => setRate(+v),
  hide,
  plan: v => (plan = v as DataChoice),
  bring: () => {
    if (plan) bring(plan).then(choice, failed);
  },
  look: () => {
    bring().then(() => toast("Looking for new sessions"), failed);
  },
  first: () => {
    box.close();
    first.open();
  },
  reset: () => {
    setLook({ dark: false, cb: false });
    if (S.hide) hide();
    wear({ replay: START });
    go(S.cur);
    toast("Everything is as on the first day");
  },
};
let sec = "display";
function draw() {
  const f = document.activeElement?.id,
    y = $("#sb")?.scrollTop || 0;
  box.innerHTML = `<h2>Settings</h2><button class="ib x" id="sx" aria-label="Close">${CROSS}</button><nav aria-label="Sections">${SECTIONS.map(
    ([k, t]) => `<button data-se="${k}" id="se-${k}"${k == sec ? ' aria-current="true"' : ""}>${t}</button>`,
  ).join("")}</nav><div id="sb" tabindex="-1"><h3>${SECT[sec][0]}</h3>${SECT[sec][1]()}</div>`;
  $("#sb")!.scrollTop = y;
  if (f) document.getElementById(f)?.focus({ preventScroll: true });
}
/** The download went on, or the calendar came in. */
export const renew = () => {
  if (box.open && sec == "data") draw();
};
export function openSet(s = sec) {
  sec = s;
  draw();
  box.showModal();
  $("#se-" + sec)!.focus();
  if (sec == "data") data();
}
const data = () => {
  void choice();
  look(0);
};
box.onclick = e => {
  const q = (s: string) => (e.target as Element).closest<HTMLElement>(s);
  let b: HTMLElement | null;
  if (e.target == box || q(".x")) return box.close();
  if ((b = q("[data-se]"))) {
    sec = b.dataset.se!;
    $("#sb")!.scrollTop = 0;
    draw();
    if (sec == "data") data();
  } else if ((b = q("[data-sv]"))) {
    SET[b.dataset.sv!](b.dataset.v ?? "");
    store();
    if (box.open) draw();
  }
};
$("#bs")!.onclick = () => openSet();
