/* The season's and the models' answers about the session on screen: sent for when a picture needs one, and quietly ahead of that.
   Until an answer is here a plain sentence takes its place; where there is none, the sentence says why. */
import { HttpError, api } from "../api";
import * as make from "./answers";
import { said } from "./answers";
import { R, S, since } from "./engine";
import type { Race } from "./race";

/** A sentence to wait with, the request, and what to put on the race. get says why there is nothing to show, "" if there is:
    before the first race of a season the lists are empty, and a note tells why. */
const part = <T>(
  wait: string,
  get: (signal: AbortSignal) => Promise<T>,
  put: (answer: T, r: Race) => Partial<make.Answers>,
) => ({
  wait,
  get: async (signal: AbortSignal) => {
    const answer = await get(signal);
    if (signal.aborted) return "";
    const has = put(answer, R),
      { notes } = answer as { notes?: string[] };
    Object.assign(R, has);
    return Object.values(has).some(v => Array.isArray(v) && v.length) || !notes?.length ? "" : said(notes[0]);
  },
});
/** The season's numbers know nothing of a live session: there they come with the newest one on this computer. */
let before = "";
const about = () => (R.live ? before : R.id);
/** A race counts in its season's numbers; a practice or qualifying shows the season as it stood. */
const counted = () => (/_[RS]$/.test(about()) ? "after" : "before");
const sprint = () => /^sprint/i.test(R.session);
/** What is only there in a race. */
const RACE: Partial<Record<Part, string>> = {
  win: "Pit stops are planned for a race only.",
  review: "The review is about a race, from the grid to the flag.",
};
/** Why there is nothing to ask for on this session; "" when there is. */
const none = (p: Part): string => {
  if (!R.race && RACE[p]) return RACE[p];
  if (!R.live || /^(win|sets|insight)$/.test(p)) return "";
  if (p == "review") return "The review comes after the race, once it is on this computer.";
  if (!before) return "There is nothing of this season on this computer yet.";
  return p == "prediction" && !before.startsWith(`${R.year}_${String(R.round).padStart(2, "0")}_`)
    ? "The forecast needs this weekend's practice or qualifying, and it is not on this computer yet."
    : "";
};
/** The sets are here, or it is clear that they are not coming. */
const setsIn = (): Promise<void> | undefined => ask("sets");
const stop = (signal: AbortSignal) => {
  const at = since();
  return api.pitWindows(R.id, R.t0 + at + 0.5, signal).then(a => ({ a, at }));
};

const PARTS = {
  standings: part("Adding up the season.", s => api.standings(about(), counted(), s), make.standings),
  crews: part("Reading every pit stop of the season.", s => api.pitCrews(about(), counted(), s), make.crews),
  mates: part("Comparing the teammates.", s => api.teammates(about(), counted(), s), make.mates),
  starts: part("Looking through every start.", s => api.starts(about(), counted(), s), make.starts),
  quali: part(
    "Looking through qualifying.",
    s => api.qualifying(about(), R.knockout || R.live ? "after" : "before", sprint() ? "SQ" : "Q", s), // a qualifying on screen counts itself
    make.qualifying,
  ),
  review: part("Going through the race.", s => api.raceReview(R.id, counted(), s), make.review),
  title: part(
    "Simulating the rest of the season.",
    s => api.title(about(), R.live ? counted() : "before", s),
    make.title,
  ),
  sets: part("Counting the tyre sets.", s => api.tyreSets(R.id, s), make.tyreSets),
  insight: part(
    "Measuring how the tyres wear.",
    s =>
      // with the sets, so that no plan is named that the driver has no tyres for
      Promise.all([api.insight(R.id, s), setsIn()]).then(([a]) => ({
        ...a,
        notes: a.degradation_curve.length
          ? []
          : ["Wear is measured on earlier races, and there is none on this computer"],
      })),
    make.insight,
  ),
  prediction: part(
    "Making the forecast.",
    s => api.prediction(about(), sprint() ? "sprint" : "race", s),
    make.prediction,
  ),
  win: part("Working out what a stop costs.", stop, make.windows),
};
export type Part = keyof typeof PARTS;
/** Fetched before anybody looks. The models wait until they are wanted: they take the computer seconds of work. */
const AHEAD: Part[] = ["quali", "sets", "standings", "title", "crews", "mates", "starts", "review"];

let state: Partial<Record<Part, string>> = {}; // "" it is here, a sentence it is not, nothing: nobody asked
let sent: Partial<Record<Part, Promise<void>>> = {};
let here = new AbortController(); // ends with the session
let came = () => {};
/** What to do when an answer is in, or when it is clear that there is none. */
export const onAnswer = (f: () => void) => (came = f);

async function send(p: Part) {
  const { signal } = here;
  state[p] = PARTS[p].wait;
  let why = "";
  try {
    why = await PARTS[p].get(signal);
  } catch (e) {
    if (e instanceof HttpError && e.status < 500) why = said(e.message);
    else {
      why = "That did not work. Trying again.";
      setTimeout(() => {
        if (signal.aborted) return;
        delete state[p];
        if (p == "sets") void ask(p); // no screen waits for them by itself, so none would ask again
        came();
      }, 5000);
    }
  }
  if (signal.aborted) return; // another session is on screen by now
  state[p] = why;
  came();
}

/** Sends for it, unless somebody has. */
const ask = (p: Part): Promise<void> | undefined => (state[p] == null ? (sent[p] = send(p)) : sent[p]);

/** "" when the answer is here, else what to show in its place. The first to look sends for it. */
export function lacks(p: Part): string {
  const no = none(p);
  if (no) return no;
  if (p == "win" && state.win == "" && !R.win.some(q => q.at == since())) delete state.win; // every lap and every stop has its own
  void ask(p);
  return p == "win" && R.win.some(q => q.at <= S.t) ? "" : (state[p] ?? ""); // an earlier one will do for the moment
}

/** Another session is on screen: nothing that was asked for the last one arrives any more. newest: the last session of its season
    on this computer, which a live one asks about. */
export function fresh(again: boolean, newest = "") {
  before = newest;
  if (again) return;
  here.abort();
  here = new AbortController();
  state = {};
  sent = {};
  const { signal } = here;
  setTimeout(async () => {
    for (const p of AHEAD) if (!signal.aborted && state[p] == null && !none(p)) await ask(p);
  }, 1500); // the picture first
}
