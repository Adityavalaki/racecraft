/* What the season and the models say about a session, under short names. Each is a request of its own, made when a picture
   needs it (ask.ts); until it is there, its place is empty. */
import type {
  Insight,
  PitCrews,
  PitWindows,
  Prediction,
  QualiLaps,
  RaceReview,
  Standings,
  Starts,
  Teammates,
  TitleOdds,
  TyreSets,
} from "../api";
import type { Basis } from "./plans";
import { colour, spelt, type Race } from "./race";

/** What stopping would cost a car: the good window, the cheapest lap, the tyre that fits next, whether it can go to the flag on
    what it has, and the seconds lost for each lap from `from` on: against the cheapest lap, or against going to the flag. */
export type Cost = [
  window: [number, number],
  best: number,
  next: string,
  none: boolean,
  from: number,
  seconds: number[],
];
/** The costs as they were worked out at one second of the race. */
export interface Win {
  at: number;
  cars: Record<string, Cost>;
}
export type Chance = [
  code: string,
  win: number,
  podium: number,
  points: number,
  expected: number,
  p10: number,
  p50: number,
  p90: number,
  places: number[],
];
export type Stand = [
  code: string,
  name: string,
  team: string,
  colour: string,
  points: number,
  wins: number,
  podiums: number,
  byRound: number[],
];
export type Crew = [team: string, colour: string, typical: number, q1: number, q3: number, stops: number[]];
export type Mates = [
  team: string,
  colour: string,
  codes: string[],
  qualiAhead: [number, number],
  qualiGap: number | null,
  paceAhead: [number, number],
  paceGap: number | null,
  resultsAhead: [number, number],
  points: [number, number],
  qualiGaps: (number | null)[],
];
export type Start = [code: string, colour: string, gained: number, usual: number, starts: number, up: number];
export type Quali = [
  code: string,
  colour: string,
  place: number | null,
  best: number | null,
  ideal: number | null,
  left: number | null,
  sectors: number[] | null,
  sectorsLeft: number[] | null,
];
export type Review = [
  code: string,
  colour: string,
  place: string | null,
  made: number,
  lost: number,
  stops: [lap: number, places: number][],
  pitPlaces: number,
];
export interface Answers {
  win: Win[];
  pred: Chance[];
  /** how many times the race and the season were simulated */
  sims: { race: number; season: number };
  /** the forecast was saved before the race, not worked out later from what was known before it */
  foretold: boolean;
  stand: Stand[];
  cons: [team: string, colour: string, points: number, wins: number][];
  /** the rounds counted in stand and tpts, without "Grand Prix"; tpts has each team's points round by round */
  rounds: string[];
  tpts: Record<string, number[]>;
  title: [code: string, chance: number, points: number][];
  crews: Crew[];
  mates: Mates[];
  starts: Start[];
  quali: Quali[];
  /** where that qualifying was, if it is not the one of the weekend on screen */
  qualiAt: string;
  review: Review[];
  /** seconds a lap lost to wear, by laps on the tyre, for each compound */
  deg: Record<string, number[]>;
  pitloss: number | null;
  /** what a whole race is planned with, or why there is nothing */
  basis: Basis | null;
  noplan: string;
  /** the sets each driver had at the start: new ones, and the laps on the used ones */
  sets: Record<string, Record<string, [fresh: number, used: number[]]>>;
}
export const NOTHING: Answers = {
  win: [],
  pred: [],
  sims: { race: 1000, season: 10000 },
  foretold: false,
  stand: [],
  cons: [],
  rounds: [],
  tpts: {},
  title: [],
  crews: [],
  mates: [],
  starts: [],
  quali: [],
  qualiAt: "",
  review: [],
  deg: {},
  pitloss: null,
  basis: null,
  noplan: "",
  sets: {},
};

/** A sentence from the server's own words. */
export const said = (words: string) => words.charAt(0).toUpperCase() + words.slice(1).replace(/\.?$/, ".");
/** A team keeps the colour it has in the session on screen, also where the season gives a later one. */
const tint = (r: Race, team: string | null, own: string | null) => r.drv.find(d => d.team == team)?.hex ?? colour(own);

/** lap: how many laps were done when it was asked */
export const windows = ({ a, at }: { a: PitWindows; at: number }, r: Race): Partial<Answers> => {
  const cars = Object.fromEntries(
    a.cars.flatMap(({ abbreviation, window: w }) =>
      w?.costs?.length && abbreviation
        ? [
            [
              abbreviation,
              [w.window, w.most_likely_lap, w.next_compound, w.no_stop, w.costs[0][0], w.costs.map(c => c[1])],
            ] as [string, Cost],
          ]
        : [],
    ),
  );
  return { pitloss: r.pitloss ?? a.model.pit_loss_s, win: [...r.win, { at, cars }].sort((x, y) => x.at - y.at) };
};
export const prediction = (a: Prediction, r: Race): Partial<Answers> => ({
  sims: { ...r.sims, race: a.basis.runs },
  foretold: a.before_race,
  pred: a.drivers.map(d => [
    d.abbreviation,
    d.win,
    d.podium,
    d.points,
    d.expected,
    d.p10,
    d.p50,
    d.p90,
    d.finish ?? [],
  ]),
});
export const standings = (a: Standings, r: Race): Partial<Answers> => ({
  stand: a.drivers.map(d => [
    d.abbreviation,
    spelt(d.full_name ?? d.abbreviation),
    d.team_name ?? "",
    tint(r, d.team_name, d.team_color),
    d.points,
    d.wins,
    d.podiums,
    d.points_by_round ?? [],
  ]),
  cons: a.constructors.map(c => [c.team, tint(r, c.team, c.team_color), c.points, c.wins]),
  tpts: Object.fromEntries(a.constructors.map(c => [c.team, c.points_by_round ?? []])),
  rounds: (a.rounds ?? []).map(q => q.event_name.replace(" Grand Prix", "")),
});
export const title = (a: TitleOdds, r: Race): Partial<Answers> => ({
  sims: { ...r.sims, season: a.runs },
  title: a.drivers.slice(0, 6).map(d => [d.abbreviation, d.title, Math.round(d.expected_points)]),
});
export const crews = (a: PitCrews, r: Race): Partial<Answers> => ({
  crews: a.teams.map(t => [t.team, tint(r, t.team, t.team_color), t.typical_s, t.q1_s, t.q3_s, t.stop_times_s ?? []]),
});
/** Pairs that drove together for more than five rounds; early in a season, or in a team that keeps changing, the longest there is. */
export const mates = (a: Teammates, r: Race): Partial<Answers> => {
  const longest = (team: string) => Math.max(...a.pairs.filter(p => p.team == team).map(p => p.rounds_together));
  return {
    mates: a.pairs
      .filter(p => p.rounds_together > 5 || p.rounds_together == longest(p.team))
      .map(p => [
        p.team,
        tint(r, p.team, p.team_color),
        p.drivers.map(d => d.abbreviation),
        p.qualifying.ahead,
        p.qualifying.gap_s,
        p.race_pace.faster,
        p.race_pace.gap_s,
        p.results.ahead,
        p.results.points,
        p.rounds.map(q => q.quali_gap_s),
      ]),
  };
};
export const starts = (a: Starts, r: Race): Partial<Answers> => ({
  starts: a.drivers.both.map(d => [
    d.abbreviation,
    tint(r, d.team, d.team_color),
    d.gained ?? 0,
    d.vs_normal ?? 0,
    d.starts,
    d.up,
  ]),
});
export const qualifying = (a: QualiLaps, r: Race): Partial<Answers> => ({
  qualiAt: a.event_name && a.event_name != r.event ? a.event_name.replace(" Grand Prix", "") : "",
  quali: a.drivers.map(d => [
    d.abbreviation,
    tint(r, d.team, d.team_color),
    d.position,
    d.best_s,
    d.ideal_s,
    d.left_s,
    d.sectors ?? null,
    d.sectors_left,
  ]),
});
export const review = (a: RaceReview, r: Race): Partial<Answers> => ({
  review: a.drivers.map(d => [
    d.abbreviation,
    tint(r, d.team, d.team_color),
    d.position,
    d.passes_made,
    d.passes_lost,
    d.stops.map(s => [s.lap, s.places]),
    d.pit_places,
  ]),
});
export const insight = (a: Insight, r: Race): Partial<Answers> => ({
  deg: Object.fromEntries(a.degradation_curve.map(c => [c.compound, c.points.map(p => p.model_s)])),
  pitloss: a.pit_loss?.seconds ?? r.pitloss,
  basis:
    a.plans?.length && a.pit_loss && a.total_laps
      ? {
          laps: a.total_laps,
          pit: a.pit_loss.seconds,
          wear: byLetter(a.degradation_used),
          slow: byLetter(a.compound_offset_s),
          least: a.min_stops ?? 0,
          most: a.max_stint ?? Infinity,
          cars: a.safety_car?.periods_per_race ?? 0.021 * a.total_laps, // what a circuit nobody has measured gets on the server too
          when: a.neutralisation_profile,
          past: a.safety_car && [Math.round(a.safety_car.periods_per_race * a.safety_car.races), a.safety_car.races],
          here: a.is_race,
        }
      : null,
  noplan: a.plans_unavailable ? said(a.plans_unavailable) : "",
});
const byLetter = (a: Record<string, number>) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k[0], v]));
export const tyreSets = (a: TyreSets): Partial<Answers> => ({
  sets: Object.fromEntries(
    a.cars.map(c => [
      c.driver,
      Object.fromEntries(Object.entries(c.at_start).map(([k, s]) => [k, [s.new, s.used.map(u => u.laps)]])),
    ]),
  ),
});
