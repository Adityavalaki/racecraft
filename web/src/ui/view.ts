/* Which screen is on, and what belongs to each: its picture, where the panel stands, which of its choices lie on the picture, and one
   line that says what you are looking at. */
import { form as shape, type Name } from "../draw/forms";
import * as world from "../draw/world";
import { lacks, type Part } from "../race/ask";
import { BY, LEAD, R, S, V, eachPlace, hidden, secret } from "../race/engine";
import { ALL, GROUPS, SCR } from "../views";
import { app } from "./dom";

export type Mode = "model" | "both" | "figures" | "four";
interface View {
  f: Name | (() => Name);
  /** the answer its picture cannot do without */
  of?: Part;
  lay: Mode;
  /** how wide the panel is, in pixels */
  w?: number;
  /** which of the screen's choices lie on the picture */
  cam?: number[];
  /** the list has columns here */
  wide?: 1;
  /** its picture goes from the grid to the flag: where nobody races there is only the panel; 2: not even that, the track stays in view */
  race?: 1 | 2;
  say: () => string;
}
const key = (c: string, t: string) => `<i class="k" style="--t:${c}"></i>${t}`;
/** what the others are compared with */
export const first = () => (R.race ? "leader" : "fastest");
export const drv = () => BY[S.sel].sn;
const tyres = () => world.pal().tyC;

export const VIEW: Record<string, View> = {
  replay: {
    f: "track",
    lay: "model",
    cam: [0, 1, 2],
    say: () =>
      R.race
        ? '<em>Every ring under the track is one lap</em><span class="lg">, in the colour of whoever led it.</span>'
        : "<em>Every ring under the track is one lap.</em>",
  },
  timing: {
    f: "road",
    lay: "model",
    cam: [0, 1],
    wide: 1,
    say: () =>
      `<em>The space between two cars is time.</em>${innerWidth < 1720 && innerWidth > 1360 ? " The dots behind a car are its last ten laps." : innerWidth > 1900 ? " The dots behind a car are where it was on its last ten laps." : ""}`,
  },
  trace: {
    f: () => (["gap", "place", "pace"] as const)[V.trace[2]],
    lay: "model",
    cam: [2],
    say: () =>
      [
        `<em>Each line is a driver, each dot a lap.</em> The lower the line, the further behind the ${first()}.`,
        `<em>Each line is a driver, each dot a lap.</em> It ${R.race ? "starts at the name and " : ""}shows the place, lap by lap.`,
        `<em>Each dot is a lap.</em> The higher, the faster. ${drv()}'s are in the colours of the tyres.`,
      ][V.trace[2]],
  },
  pedals: {
    f: "walls",
    lay: "both",
    w: 640,
    say: () => "<em>The wall is the track.</em> The higher it stands, the faster the car goes there.",
  },
  review: {
    f: "loom",
    race: 2,
    lay: "both",
    w: 350,
    say: () => "<em>From the grid to the flag.</em> The first dot is the end of lap 1.",
  },
  driver: {
    f: "pace",
    lay: "both",
    w: 500,
    say: () => `<em>Each dot is a lap.</em> The higher, the faster. ${drv()}'s are in the colours of the tyres.`,
  },
  strategy: {
    f: "stops",
    race: 2,
    of: "win",
    lay: "both",
    w: 632,
    say: () => "<em>Each dot is a lap to stop on.</em> The bigger the dot, the better the lap.",
  },
  whatif: {
    f: "plans",
    of: "insight",
    lay: "both",
    w: 540,
    cam: [1, 2, 3],
    say: () =>
      `<em>Each row is a race, each dot a lap.</em>${key(tyres().S, "soft")}${key(tyres().M, "medium")}${key(tyres().H, "hard")}`,
  },
  tyres: {
    f: "tyres",
    lay: "model",
    w: 560,
    cam: [],
    say: () =>
      `<em>Each dot is a lap.</em> It shrinks as the tyre gets old.${key(tyres().I, "rain")}${key(tyres().S, "soft")}${key(tyres().M, "medium")}${key(tyres().H, "hard")}`,
  },
  prediction: {
    f: "odds",
    of: "prediction",
    lay: "both",
    w: 430,
    say: () => `<em>Each dot is one of 1,000 simulated races</em>, at the place where ${drv()} finished in it.`,
  },
  stewards: {
    f: "cases",
    lay: "both",
    w: 590,
    say: () =>
      `<em>Each dot is a lap.</em>${key(world.pal().look, "looked at")}${key("var(--sig)", "ring: time deleted")}${key(world.pal().pen, "penalty")}`,
  },
  standings: {
    f: "season",
    of: "standings",
    lay: "both",
    w: 390,
    say: () =>
      `<em>Each dot is a race weekend.</em> The higher the line, the more points${V.standings[1] == 1 ? " for the team" : ""}.`,
  },
  crews: {
    f: "crews",
    of: "crews",
    lay: "model",
    cam: [0, 1],
    say: () =>
      `<em>Each dot is one pit stop this season.</em>${innerWidth > 1700 ? " The further left, the quicker." : ""}`,
  },
  mates: {
    f: "braid",
    of: "mates",
    lay: "both",
    w: 450,
    say: () =>
      "<em>Two team-mates are two lines.</em> They twist while they are close and cross when one passes. The number is who is ahead now.",
  },
  starts: {
    f: "start",
    race: 1,
    lay: "model",
    cam: [],
    w: 600,
    say: () => "<em>Grid slots on the left, places after one lap on the right.</em>",
  },
  quali: {
    f: "left",
    of: "quali",
    lay: "model",
    cam: [],
    w: 620,
    say: () =>
      "<em>The longer the line, the more time was left out there.</em> The dots are the three parts of the lap.",
  },
};

/** A window of its own holds one screen and follows the main window; else empty. */
export const SOLO = ALL.find(k => k == new URLSearchParams(location.search).get("feature")) ?? "";
/** what is going on on the page */
export const P = {
  /** four panels at once; the race shelf is open; the first start is open */
  four: false,
  shelf: false,
  first: false,
  /** the bar of laps is under the pointer */
  scrub: false,
  /** in a live session the clock rides along with the newest second, so many seconds behind it */
  edge: true,
  behind: 16,
  /** when something new came last */
  heard: 0,
  /** the driver under the pointer in the list */
  hov: "",
  /** where the picture belongs, in pixels of the page */
  box: null as Pick<DOMRect, "left" | "top" | "width" | "height"> | null,
};
/** how each screen was laid out by hand */
export const LAY: Record<string, Mode> = {};
/** 0 the race, 1 the plan, 2 the season */
export const group = (k: string) => GROUPS.findIndex(g => g[1].includes(k));
/** What the screen that is on has to do without: 1 its picture, 2 all of it. Some need a race, where nobody races, and the review
    one that is over; the picture of the forecast needs a chance for every place, and a plan a circuit that was measured. */
export const without = () =>
  !R || P.four
    ? 0
    : R.live && S.cur == "review"
      ? 2
      : (!R.race && VIEW[S.cur].race) || +(S.cur == "prediction" ? !eachPlace() : S.cur == "whatif" && !!R.noplan);
/** Under the sentence of a screen without anything the cars go on round the track. */
export const bare = () => without() == 2 && world.ok;
/** what the layout should be; app.dataset.mode is what it is */
export const mode = (): Mode =>
  P.four
    ? "four"
    : bare()
      ? "model"
      : !world.ok || without()
        ? "figures"
        : LAY[S.cur] || (innerWidth < 820 ? "model" : VIEW[S.cur].lay);
/** the figure for the panel: beside the replay stands the pit wall */
export const fk = () => (S.cur == "replay" ? "wall" : S.cur);
/** The picture that belongs on the stage now. It stays empty where there is no room for one, and until its answer is here. */
export const form = (): Name => {
  const { f, of } = VIEW[S.cur];
  if (P.shelf) return "shelf";
  if (bare() && !P.first) return "track";
  if (!R || P.first || P.four || app.dataset.mode == "figures" || (of && lacks(of))) return "blank";
  // the pictures of the review and of the teammates leave out by themselves what is still to come
  if (S.cur == "review" ? hidden() && S.t < LEAD[1] : S.cur != "mates" && early(S.cur)) return "blank";
  return typeof f == "function" ? f() : f;
};
/** the bar at the bottom counts weekends here; or it is only a scale */
export const weekends = () => !!shape(form()).weekends;
export const noLaps = () => form() == "crews";
export const rounds = () => Math.max(1, R.rounds.length);
/** With hidden results: why a screen has to wait. "" when there is nothing on it that has not happened yet. */
export const early = (k: string): string => {
  if (!S.hide || !R) return "";
  const undriven = (c: string) => {
    const { tel, T } = BY[c];
    return tel && S.t < T[tel.lap];
  };
  switch (k) {
    case "starts":
      return R.race && !V.starts[0] && S.t < LEAD[1] ? "The places after lap 1 stay hidden until then" : "";
    case "pedals":
      return undriven(S.sel) || undriven(S.riv) ? "These laps stay hidden until they are driven" : "";
    case "prediction": // before the race it is made from the grid, which a practice or a qualifying does not know yet
      return R.race || R.live || (R.knockout && !hidden()) ? "" : "The chances stay hidden: they give the grid away";
    case "quali": // it is about this very session
      return R.knockout && !R.live && hidden() ? FLAG : "";
    default:
      return secret() &&
        SCR[k].res &&
        !(k == "standings" && V.standings[0] < rounds()) &&
        !(k == "mates" && !V.mates[1])
        ? FLAG
        : "";
  }
};
const FLAG = "Results stay hidden until the flag";
