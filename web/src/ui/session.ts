/* What there is to watch: the list of sessions and the calendar, putting a session on screen, a live one that grows, and the
   download that brings new ones. */
import {
  HttpError,
  LIVE_KEY,
  api,
  clearAnswers,
  type Calendar,
  type DataChoice,
  type SessionSummary,
  type SyncStatus,
} from "../api";
import * as FO from "../draw/forms";
import { forget } from "../draw/paint";
import * as track from "../draw/track";
import * as world from "../draw/world";
import * as ask from "../race/ask";
import { BY, R, S, clock, take } from "../race/engine";
import { build, type Race } from "../race/race";
import * as real from "../race/real";
import * as views from "../views";
import { $ } from "../views/parts";
import * as dock from "./dock";
import { now, toast } from "./dom";
import * as first from "./first";
import { event } from "./head";
import * as list from "./list";
import { controls, figure } from "./panel";
import { colour, go, place, slow, stale, teams, veil, wake } from "./page";
import * as settings from "./settings";
import { pick } from "./shelf";
import * as stage from "./stage";
import { P } from "./view";

/** Every session on this computer, the newest first; a live one stands before them all. */
export let SESSIONS: SessionSummary[] = [];
/** Every weekend that was raced, on this computer or not. It takes the server some seconds the first time. */
export let CAL: Calendar = { seasons: [], outlines: {} };

/** Done when the calendar that was asked for last is here, or cannot be had. Nobody else waits for it. */
export let calendar: Promise<void> = Promise.resolve();

/** Reads the lists again. */
export async function lists() {
  calendar = api.calendar().then(
    c => {
      CAL = c;
      settings.renew();
    },
    () => {}, // the next time
  );
  SESSIONS = await api.sessions();
}
/** What to open when nobody chose, the best first: what is live, the races, all the rest, each from the newest on. */
export const best = () => {
  const rank = (s: SessionSummary) => (s.session_key == LIVE_KEY ? 0 : s.session == "R" ? 1 : 2);
  return [...SESSIONS].sort((a, b) => rank(a) - rank(b)).map(s => s.session_key);
};
export const newest = (): string | undefined => best()[0];
/** "São Paulo", as the calendar has it */
export const short = (event: string) => event.replace(/ Grand Prix$/, "");

/* ---------- a session on screen */
/** the circuit the way maps show it, in a box of 100 */
function shape() {
  const a = (R.rot * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)],
    p = R.x.map((x, i) => [x * c - R.y[i] * s, -x * s - R.y[i] * c]).filter((_, i) => i % 8 == 0),
    ends = [0, 1].map(k => [Math.min(...p.map(q => q[k])), Math.max(...p.map(q => q[k]))]),
    k = 100 / Math.max(...ends.map(([a, b]) => b - a));
  return (
    "M" + p.map(q => q.map((v, i) => ((v - (ends[i][0] + ends[i][1]) / 2) * k).toFixed(1)).join(" ")).join("L") + "Z"
  );
}
/** The button in the bar says which session is on. */
function sign() {
  const b = $("#race")!;
  b.innerHTML = `<svg class="o" viewBox="-60 -60 120 120" aria-hidden="true"><path d="${shape()}" fill="none" stroke="currentColor" stroke-width="7.5" stroke-linejoin="round"/></svg><span>${short(R.event)} <i>${R.race ? (R.year ?? "") : R.session}</i></span><svg class="v" viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M1 1.5l5 5 5-5"/></svg>`;
  b.title = `${R.event} ${R.year ?? ""}, ${R.session.toLowerCase()}. Choose another race`;
}
/** The order matters: what a later step reads, an earlier one has written. */
function put(r: Race) {
  const end = R?.end,
    again = take(r);
  if (!again || r.end > end) {
    const took = (now() - P.heard) / 1000 + 2;
    if (again && took < 45) P.behind = Math.max(12, took); // the next ones will take as long
    P.heard = now();
  }
  ask.fresh(again, SESSIONS.find(s => s.session_key != LIVE_KEY && s.year == r.year)?.session_key); // from here on a screen may ask for its answers
  real.fresh(again);
  views.fresh(again);
  if (!again) {
    track.fresh(R);
    forget(); // a paint holds the colours of the cars
  }
  FO.fresh();
  colour(true); // the names are painted in these colours
  world.fresh(again);
  list.fresh();
  stage.fresh();
  dock.fresh();
  sign();
  teams();
  veil();
  world.line(BY[S.sel]);
  if (R.live && P.edge) dock.ride();
  if (!again) {
    go(S.cur, true);
    if (R.live) dock.toNow();
    if (R.joined)
      event(
        `Racecraft joined ${R.race ? "in lap " + dock.lapAt(R.joined) : "after " + clock(R.joined)}. The laps before that are only roughly known`,
        9000,
      );
    return;
  }
  stale();
  slow();
  figure();
  wake();
}
async function read(id: string, signal?: AbortSignal) {
  if (id == LIVE_KEY) await api.liveAttach(signal);
  const a = await api.replay(id, signal);
  if (!a.drivers.length) throw new HttpError("Nobody is on the track yet", 409);
  return build(a);
}
let asked = new AbortController(),
  later = 0;
/** Opens a session. ready: it has arrived, and is on screen in a moment. Fails with the server's own words; says false when
    another one was asked for meanwhile. */
export async function open(id: string, ready = () => {}) {
  asked.abort();
  const { signal } = (asked = new AbortController()),
    r = await read(id, signal).catch(e => {
      if (!signal.aborted) throw e;
    });
  if (!r || signal.aborted) return false;
  clearTimeout(later);
  P.edge = true;
  ready();
  put(r);
  if (r.live) grow();
  return true;
}
export const cancel = () => asked.abort();
/** A live session is read again as often as the server builds it. */
function grow() {
  later = window.setTimeout(async () => {
    const r = await read(LIVE_KEY).catch(() => null); // not now, then in ten seconds
    if (!R.live) return;
    if (r) put(r);
    grow();
  }, 10_000);
}

/* an answer is in: the picture and the numbers that waited for it */
ask.onAnswer(() => {
  views.fresh(true); // some choices go by the number of races
  FO.learn();
  teams();
  veil();
  place(); // an answer without a picture leaves the room to the numbers
  controls();
  stale();
  slow();
  figure();
  dock.bar();
  wake();
});

/* ---------- the download, which the server does. shortcut: the times and sizes are from one connection in November 2026; work them out
   from the calendar when they are far off */
export const PLANS: [id: DataChoice, title: string, cost: string, what: string][] = [
  [
    "last5",
    "Last 5 races",
    "About 1.5 hours · 100 MB",
    "Enough to replay recent races and see the latest predictions.",
  ],
  [
    "season",
    "Latest season",
    "Up to 6.5 hours · 450 MB",
    "Every race this year, so season screens and models read the whole season.",
  ],
  [
    "everything",
    "Everything since 2023",
    "About 24 hours · 1.6 GB",
    "Every session on record since 2023, for the fullest history and comparisons.",
  ],
];
/** What it is doing. */
export let SYNC: SyncStatus | null = null;
export const loading = () => /planning|running/.test(SYNC?.state ?? "");
/** The session that is arriving now. */
export const coming = () => SYNC?.items.find(i => i.state == "ingesting");

let told = false; // that a session is live
/** Says so when one can be watched, which takes until somebody has finished a lap. */
async function live() {
  const on = (await api.live()).now;
  if (!on) {
    if (told) await lists(); // it is over
    told = false;
  } else if (!told && (await read(LIVE_KEY).catch(() => null))) {
    told = true;
    await lists();
    if (!R?.live)
      toast(`${SESSIONS[0].session_name} is live now`, false, ["Watch", () => void pick(LIVE_KEY, "the live session")]);
  }
}
let job: string | null | undefined, // when the download that was seen last began; undefined: nobody has looked yet
  had = 0, // sessions of it that are here already
  ended: string | null = null,
  looks = 0;
/** Looks how far it is: often while there is one, now and then to notice one that began by itself. */
export function look(ms = loading() ? 2000 : 30_000) {
  clearTimeout(looks);
  looks = window.setTimeout(async () => {
    try {
      const s = await api.syncStatus(),
        here = s.counts.written ?? 0;
      SYNC = s;
      if (s.started_at !== job) {
        const news = job !== undefined;
        job = s.started_at;
        had = news ? 0 : here;
        ended = news ? null : s.finished_at;
      }
      const n = here - had,
        results = s.finished_at != ended && s.topped_up > 0; // more is known about sessions that were here
      had = here;
      ended = s.finished_at;
      if (n > 0 || results) {
        clearAnswers();
        await lists();
        // the race on screen may be one of those: it goes on from where it is
        const r = results && R && !R.live && (await read(R.id).catch(() => null));
        if (r && r.id == R.id) put(r);
        if (R && n > 0) toast(n > 1 ? `${n} new sessions are here` : "A new session is here");
      }
      settings.renew();
      first.renew();
      await live();
    } catch {
      // the server is busy or gone: the next look says
    }
    look();
  }, ms);
}
/** Asks for new sessions of what was chosen; or for something else, from now on. */
export async function bring(what?: DataChoice) {
  SYNC = await (what ? api.chooseData(what) : api.sync());
  look();
}
