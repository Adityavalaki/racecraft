export interface SessionSummary {
  session_key: string;
  year: number;
  round: number;
  session: string;
  event_name: string;
  location: string;
  session_name: string;
  date_utc: string;
  total_laps: number | null;
}

export interface Driver {
  driver_number: number;
  abbreviation: string | null;
  full_name: string | null;
  team_name: string | null;
  team_color: string | null;
  grid_position: number | null;
  position: number | null;
  classified_position: string | null;
  status: string | null;
}

export interface SessionInfo {
  session: Record<string, unknown> & { event_name: string; session_name: string; location: string };
  t_start: number;
  t_end: number;
  total_laps: number | null;
  drivers: Driver[];
  outline: [number, number][];
  bounds: { min_x: number; max_x: number; min_y: number; max_y: number } | Record<string, never>;
  has_position_data: boolean;
  /** Every change of track status in the session: 1 clear, 2 yellow, 4 SC, 5 red, 6 VSC, 7 VSC ending. */
  track_status?: { t: number; status: string; message: string }[];
  /**
   * Where DRS opens, as [first, last] indices into `outline` (first > last
   * wraps past the start line). Empty for 2026 (no DRS) and for live.
   */
  drs_zones?: [number, number][];
  /** 2026 on: race control switches overtake mode, the successor to DRS. */
  has_overtake?: boolean;
  /** Where each table came from, e.g. { table_name: "laps", source: "OpenF1 + TracingInsights" }. */
  sources?: { table_name: string; source: string }[];
}

/** One car in the whole-session answer. Its lists have one entry for each lap from the first; null where the feed lost it. */
export interface ReplayDriver {
  number: number;
  code: string;
  name: string;
  team: string;
  color: string | null;
  /** 0 is a start from the pit lane; null outside races */
  grid: number | null;
  position: number | null;
  classified: string | null;
  status: string;
  start: (number | null)[];
  end: (number | null)[];
  /** a letter for each lap: S, M, H, I, W or ? */
  tyre: string;
  age: (number | null)[];
  time: (number | null)[];
  sectors: (number | null)[][];
  place: (number | null)[];
  /** laps that ended in the pits, and laps whose time was deleted */
  pit: number[];
  deleted: number[];
  /** where nobody races: from when to when it was on the track. Between them it is in its garage */
  runs: [out: number, back: number][] | null;
  /** when it moved for the last time */
  stopped: number | null;
  /** the fastest lap with telemetry, at 212 even steps of distance from line to line */
  trace: { lap: number; time: number; t: number[]; speed: number[]; throttle: number[]; brake: number[];
           gear: number[] } | null;
}

/**
 * Everything about a session that does not change while it is replayed, in one answer. Times are seconds from the start of a
 * race, or of the session where nobody races; add `t0` for the session time the other requests want.
 */
export interface Replay {
  session_key: string;
  session: { year: number | null; round: number | null; event_name: string; session_name: string; location: string;
             date_utc: string | null };
  sources: string[];
  /** whether `/frames` has positions of the cars */
  positions: boolean;
  t0: number;
  end: number;
  laps: number;
  /** even steps round the lap, in tenths of a metre, without the point that would close it */
  track: { length_m: number | null; rotation_deg: number; x: number[]; y: number[]; z: number[] };
  /** at: share of the lap */
  corners: { name: string; x: number; y: number; at: number }[];
  drivers: ReplayDriver[];
  /** when each part of a qualifying began; empty for every other session */
  parts: number[];
  messages: [t: number, lap: number | null, kind: string, reason: string | null, codes: string[], flag: string | null,
             text: string][];
  /** [t, air, track, humidity, wind in m/s, 1 is rain] */
  weather: number[][];
  yellow: [from: number, to: number, lap: number | null, sectors: number[]][];
  neutral: [from: number, to: number, kind: "sc" | "vsc" | "red"][];
  /** each change: grip 1 is low, overtake 1 is on */
  grip: [t: number, low: number][];
  overtake: [t: number, on: number][];
}

/** A weekend in the calendar. No sessions: it was raced, but is not on this computer. */
export interface CalendarWeekend {
  round: number;
  /** without "Grand Prix" */
  name: string;
  circuit: string;
  date: string;
  laps: number | null;
  sessions: string[];
}

export interface Calendar {
  seasons: { year: number; weekends: CalendarWeekend[] }[];
  /** each circuit's shape as points in a box of 100, turned as maps show it */
  outlines: Record<string, [number, number][]>;
}

/** The weather expected at a session's start: forecast if upcoming, else as archived then. */
export interface SessionForecast {
  session: "Race" | "Sprint";
  starts_utc: string;
  upcoming: boolean;
  rain_chance: number | null;
  rain_mm: number | null;
  air_temp: number | null;
  wind_kmh: number | null;
}

export interface WeekendForecast {
  event: string;
  circuit: string;
  forecasts: SessionForecast[];
  /** Open-Meteo's licence asks for this line wherever the data is shown. */
  credit: string;
}

/** The three kinds of race control message. */
export type Topic = "stewards" | "track" | "noise";

/** How far along one thing the stewards are looking at has got. */
export interface Incident {
  stage: "noted" | "investigating" | "cleared" | "penalised";
  reason: string | null;
  cars: number[];
  opened_t: number;
  updated_t: number;
}

/** One race control message, read rather than raw. */
export interface RaceControlEvent {
  t: number;
  lap: number | null;
  kind: string;
  seconds: number | null;
  reason: string | null;
  cars: number[];
  incident: string | null;
  /** True when the message carries a verdict, which is what makes it the stewards'. */
  stewards: boolean;
  /** Which list it belongs in. See `api/penalties.Event.topic`. */
  topic: Topic;
  message: string;
  category?: string | null;
  flag?: string | null;
  scope?: string | null;
}

/**
 * What race control has said about one car, as of the clock's current time.
 *
 * `pending_s` is time the car still has to serve and `served_s` time it has;
 * `awarded_s` is the two together. Everything here is recomputed at each `t`,
 * so scrubbing back shows what was known then.
 */
export interface DriverPenalties {
  driver_number: number;
  pending_s: number;
  served_s: number;
  awarded_s: number;
  stop_go: number;
  drive_through: number;
  penalties: number;
  laps_deleted: number;
  black_and_white: number;
  reprimands: number;
  warnings: number;
  disqualified: boolean;
  under_investigation: number;
  noted: number;
  cleared: number;
  outstanding: boolean;
  incidents: Incident[];
  events: RaceControlEvent[];
}

export interface DriverTiming {
  driver_number: number;
  abbreviation: string | null;
  team_name: string | null;
  team_color: string | null;
  position: number;
  status: "racing" | "out" | "finished" | "not_started";
  laps_completed: number;
  gap_to_leader_s: number | null;
  gap_text: string;
  interval_s: number | null;
  interval_text: string;
  laps_down: number;
  last_lap_s: number | null;
  best_lap_s: number | null;
  is_session_best: boolean;
  is_personal_best: boolean;
  compound: string | null;
  tyre_life: number | null;
  laps_in_stint: number | null;
  stops: number;
  sectors: SectorTime[];
  /** null when race control has said nothing about this car yet. */
  penalties: DriverPenalties | null;
  /**
   * Overtake mode (2026 on), estimated from the timing interval: null for a
   * session without it.
   */
  overtake?: "eligible" | "not_eligible" | "disabled" | null;
}

export interface SectorTime {
  sector: number;
  seconds: number | null;
  state: "session_best" | "personal_best" | "normal" | "none";
}

export interface BestSector {
  sector: number;
  seconds: number | null;
  driver_number: number | null;
  driver: string | null;
}

export interface CarState {
  x: number | null;
  y: number | null;
  speed?: number | null;
  gear?: number | null;
  throttle?: number | null;
  brake?: number | null;
  drs?: number | null;
  rpm?: number | null;
}

export interface SessionState {
  t: number;
  leader_lap: number;
  best_sectors: BestSector[];
  ideal_lap_s: number | null;
  drivers: DriverTiming[];
  cars: Record<string, CarState>;
  track_status: { status: string; message: string } | null;
  weather: {
    air_temp: number | null;
    track_temp: number | null;
    rainfall: boolean | null;
    wind_speed?: number | null;
  } | null;
  /**
   * Where to draw the safety car while it is out: simulated, about 500 m ahead
   * of the leader, because F1 publishes no position for it.
   */
  safety_car?: { x: number; y: number; simulated: true } | null;
  /** Whether race control has overtake mode on; null for a session without it. */
  overtake?: { enabled: boolean } | null;
}

export interface Frames {
  t: number[];
  drivers: Record<string, { x: (number | null)[]; y: (number | null)[] }>;
}

export interface LapSeries {
  driver_number: number;
  abbreviation: string | null;
  team_color: string | null;
  laps: number[];
  gap_to_leader_s: (number | null)[];
  /** Classified position on that lap, from the feed. Null where it is missing. */
  position: (number | null)[];
  lap_time_s: (number | null)[];
  compound: (string | null)[];
  pit_in: boolean[];
}

export interface LapChart {
  drivers: LapSeries[];
  /** When the leader completed each lap, so the clock can jump to a lap exactly. */
  leader_crossings: { laps: number[]; t: number[] };
}

export interface PitLoss {
  circuit: string;
  seconds: number;
  spread_s: number;
  stops: number;
  seasons: number;
}

export interface SafetyCarRisk {
  circuit: string;
  races: number;
  share_of_races: number;
  /** Shrunk toward the league average: this is the one to quote. */
  probability: number;
  periods_per_race: number;
  per_lap: number;
  median_laps_lost: number;
}

export interface CurvePoint {
  age: number;
  /** The model's line at the scale actually used for the plans. */
  model_s: number;
  /** The same line before scaling: what was measured, unadjusted. */
  model_unscaled_s: number;
  /** What this race's tyres did at that age, or null where too few laps ran. */
  observed_s: number | null;
  laps: number;
}

export interface DegradationCurve {
  compound: string;
  points: CurvePoint[];
  observed_to_age: number;
}

export interface Plan {
  plan: string;
  stops: number;
  seconds_lost: number;
  tyre_seconds: number;
  compound_seconds: number;
  pit_seconds: number;
  behind_best_s: number;
  stint_laps: number[];
  stop_laps: number[];
  /** Orders this row stands for: the model cannot tell them apart. */
  orders: string[];
}

/** A plan costed over simulated races that can be neutralised. */
export interface RiskyPlan {
  plan: string;
  stops: number;
  expected_s: number;
  green_s: number;
  best_case_s: number;
  worst_case_s: number;
  /** How often at least one stop fell under a safety car. */
  cheap_stop_share: number;
  stop_laps: number[];
  behind_best_s: number;
}

/** One plan, raced against the whole field many times over. */
export interface PlaceRow {
  plan: string;
  stops: number;
  stop_laps: number[];
  mean_finish: number;
  /** Standard error of the mean finish: most plans sit inside each other's. */
  std_error: number;
  median_finish: number;
  best: number;
  worst: number;
  podium_share: number;
  points_share: number;
  gained: number;
  behind_best: number;
  /** Indistinguishable from the best plan at these run counts. */
  within_noise: boolean;
  /** Laps already on the set each stint starts on; all zeros on new tyres. */
  start_ages: number[];
  on_used_sets: boolean;
  expected_s?: number;
  green_s?: number;
}

/** What one car had in the garage when the race started. */
export interface TyreStock {
  driver: string;
  driver_number: number;
  grid: number | null;
  left: Record<string, { new: number; used: number[] }>;
  sets: number;
  notes: string[];
}

export interface PlacesAnswer {
  session_key: string;
  grid: number;
  runs: number;
  /** "car" when the sets that car actually had were raced, "new" for fresh ones. */
  tyres: "car" | "new";
  stock: TyreStock | null;
  /** Who started in each grid slot, when the race is in the lake. */
  grid_drivers: Record<string, string>;
  inputs: {
    circuit: string;
    season: number;
    event_name: string;
    total_laps: number;
    /** Fitted only on races that started before this one. */
    held_out: boolean;
    target_session: string | null;
    cutoff: string | null;
    fitted_on_count: number;
    pit_loss_s: number;
    pit_stops: number;
    periods_per_race: number;
    passes_per_race: number;
    following: {
      measured: boolean;
      penalties: { under_s: number; seconds: number }[];
      races: number;
      detail: string;
    };
    notes: string[];
  };
  study: {
    grid: number;
    plans: PlaceRow[];
    cheapest_in_seconds: string | null;
    best_in_places: string | null;
    field_plan: string;
    field_stop_window: [number, number];
    field_draws: number;
    stock: Record<string, { new: number; used: number[] }> | null;
    /** Plans the car had no sets for, and why. */
    dropped: { plan: string; reason: string }[];
  };
  verdict: {
    cheapest_in_seconds: string;
    best_in_places: string;
    agree: boolean;
    tied: string[];
    price: { plan: string; instead_of: string; extra_seconds: number; places_gained: number } | null;
    bad_plan: { plan: string; extra_seconds: number; places_lost: number } | null;
  };
  omissions: string[];
}

/** {"HARD": "C3", "MEDIUM": "C4", "SOFT": "C5", source}: Pirelli's nomination for a race. */
export interface Compounds {
  HARD: string;
  MEDIUM: string;
  SOFT: string;
  source: string;
}

/** A set a car held at the start of a session, and the laps on it. */
export interface HeldSet {
  set: number;
  laps: number;
}

/** A set fitted during the session, with when each of its laps ended. */
export interface SessionSet {
  set: number;
  compound: string;
  new_at_start: boolean;
  laps_at_start: number;
  /** Run here although the tracker had it handed back: its guess was wrong. */
  thought_returned: boolean;
  runs: { start_t: number | null; lap_end_t: number[] }[];
}

export interface CarSets {
  driver_number: number;
  driver: string;
  team: string;
  stand_ins: string[];
  at_start: Record<string, { new: number; used: HeldSet[] }>;
  returned: { set: number; compound: string; after: string; laps: number }[];
  /** New sets handed back where no used one was left: the compound is a guess. */
  new_returned: Record<string, number>;
  this_session: SessionSet[];
  notes: string[];
}

export interface TyreSets {
  session_key: string;
  session: string;
  event_name: string;
  year: number;
  sessions: string[];
  rules: {
    name: string;
    allocation: Record<string, number>;
    returns: { after: string; sets: number }[];
    q3_returns_soft: boolean;
    extra: Record<string, number>;
    hand_backs_known: boolean;
  };
  returns_so_far: { after: string; sets: number }[];
  /** Which Pirelli compound each label is this weekend, and where that was read. */
  compounds: Compounds | null;
  cars: CarSets[];
  notes: string[];
}

/** Whether one car can run one of the model's plans on the sets it had. */
export interface PlanCheck {
  plan: string;
  feasible: boolean;
  reason: string | null;
  stints: { compound: string; laps: number; set_laps: number }[];
  extra_s: number;
  /** The plan's cost on a green race, on new tyres. */
  green_s: number | null;
  /** The same, on this car's tyres. */
  total_s: number | null;
  /** Behind this car's cheapest plan, on its tyres. */
  behind_best_s: number | null;
}

export interface CarPlanChecks {
  driver: string;
  left: Record<string, { new: number; used: number[] }>;
  plans: PlanCheck[];
}

export interface StintRun {
  compound: string;
  laps: number;
  first_lap: number;
  last_lap: number;
}

export interface DriverStints {
  driver: string;
  driver_number: number;
  stops: number;
  stints: StintRun[];
}

export interface LiveStatus {
  attached: boolean;
  recording: string | null;
  bytes?: number;
  laps?: number;
  drivers?: number;
  session?: { year: number; round: number; name: string };
  built_ago_s?: number | null;
  last_read_ago_s?: number | null;
  error?: string | null;
}

/** One session a sync looked at. */
export interface SyncItem {
  key: string;
  season: number;
  round: number;
  ident: string;
  event: string;
  name: string;
  /** pending, ingesting, written, present (already in the lake), failed */
  state: string;
  detail: string;
}

/** How much a person chose to keep on this computer. */
export type DataChoice = "last5" | "season" | "everything";

/** Bringing the latest race weekends into the lake, from the interface. */
export interface SyncStatus {
  state: "idle" | "planning" | "running" | "done" | "failed";
  weekends: string[];
  items: SyncItem[];
  counts: Record<string, number>;
  /** Sessions that were not in the lake when the sync looked. */
  to_fetch: number;
  /** The session being ingested now, if any. */
  current: string | null;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  /** Results that came in beyond the sessions written: a late source's points, a past round's. */
  topped_up: number;
}

/** The one session key that is not in the lake. */
export const LIVE_KEY = "live";

export interface Insight {
  session_key: string;
  circuit: string;
  event_name: string;
  year: number;
  is_race: boolean;
  total_laps: number | null;
  pit_loss: PitLoss | null;
  safety_car: SafetyCarRisk | null;
  scale: number;
  degradation_measured: Record<string, number>;
  degradation_used: Record<string, number>;
  compound_offset_s: Record<string, number>;
  fuel_s_per_lap: number;
  /** Which races the degradation was fitted on — never this one. */
  fitted_on: string[];
  fitted_on_count: number;
  held_out: boolean;
  /** Pirelli's nomination for this race, when known. */
  compounds?: Compounds | null;
  /** True when the session is still happening, so nothing was held out of the fit. */
  is_live?: boolean;
  caveats: string[];
  degradation_curve: DegradationCurve[];
  plans: Plan[];
  plans_with_risk: RiskyPlan[];
  plans_unavailable?: string;
  /** Set when the session is not a race, so nothing observed is comparable. */
  observed_unavailable?: string;
  stints: DriverStints[];
  /** For a race: each car's plans checked against the tyres it had. */
  tyre_sets?: { unavailable: string | null; cars: Record<string, CarPlanChecks> } | null;
}

/**
 * A request the server answered with an error. `status` lets a caller tell
 * "not ready yet" (409, live waiting for data) from something actually wrong.
 */
export class HttpError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/** One driver in a race prediction: chances, expected finish, and the readings behind them. */
export interface PredictionDriver {
  driver_number: number;
  abbreviation: string;
  team_name: string | null;
  team_color: string | null;
  grid: number;
  win: number;
  podium: number;
  points: number;
  dnf: number;
  expected: number;
  /** The chance of each place, P1 first; missing from predictions saved before it was kept. Retirements sit at the back. */
  finish?: number[];
  /** The likely range if the car finishes (10th to 90th percentile). */
  p10: number;
  /** The median finish, if the car finishes. */
  p50: number;
  p90: number;
  pace_s: number;
  pace_sd: number;
  signals: Record<string, number | null>;
}

export interface PredictionScore {
  rho: number;
  winner_hit: boolean;
  podium_hits: number;
  brier_win: number;
  brier_podium: number;
  logloss_win: number;
}

/** The weekend's race, predicted from before it started; with the result once there is one. */
/** One Grand Prix finish in a driver's form strip: the place, or why there was none ("R", "D", ...). */
export interface StandingsFinish {
  round: number;
  event_name: string;
  position: number | null;
  status: string | null;
}

export interface DriverStanding {
  position: number;
  driver_number: number;
  abbreviation: string;
  full_name: string | null;
  team_name: string | null;
  team_color: string | null;
  points: number;
  gap: number;
  wins: number;
  podiums: number;
  sprint_wins: number;
  /** Places gained (+) or lost since before the latest weekend counted; null for a first appearance. */
  change: number | null;
  form: StandingsFinish[];
  /** Points scored each round (sprint and race together), lined up with `Standings.rounds`. */
  points_by_round?: number[];
}

export interface ConstructorStanding {
  position: number;
  team: string;
  team_color: string | null;
  points: number;
  gap: number;
  wins: number;
  podiums: number;
  drivers: { abbreviation: string; points: number }[];
  /** Points scored each round, lined up with `Standings.rounds`. */
  points_by_round?: number[];
}

export type StandingsMoment = "before" | "after";

/** The championships as they stood when a session started, or once it was over. */
export interface Standings {
  year: number;
  moment: StandingsMoment;
  drivers: DriverStanding[];
  constructors: ConstructorStanding[];
  races: number;
  sprints: number;
  last: { round: number; event_name: string; session: string } | null;
  /** The rounds counted, in order. */
  rounds?: { round: number; event_name: string }[];
  notes: string[];
}

/** The rest of the season simulated from the standings: each driver's and team's chance of the title. */
export interface TitleOdds {
  year: number;
  moment: StandingsMoment;
  drivers: { abbreviation: string; driver_number: number; points: number; title: number; expected_points: number;
             p10: number; p90: number; max_points: number; alive: boolean }[];
  constructors: { team: string; points: number; title: number; expected_points: number; max_points: number;
                  alive: boolean }[];
  remaining: { round: number; event_name: string; session: string }[];
  runs: number;
  notes: string[];
  /** A second opinion from finishing places alone, by driver code; null if it could not be worked out. */
  second_opinion?: Record<string, number> | null;
}

/** One team's pit crew over the season: its stops against each race's typical stop, in seconds. */
export interface CrewStanding {
  position: number;
  team: string;
  team_color: string | null;
  stops: number;
  typical_s: number;
  spread_s: number;
  q1_s: number;
  q3_s: number;
  /** Every counted stop against its race's typical one. */
  stop_times_s?: number[];
  slow_share: number;
  /** Too few stops yet to be a pattern: ranked last. */
  thin: boolean;
}

/** One trip down the pit lane in this session. `excluded` says why it is not a crew's stop. */
export interface PitLaneTrip {
  t: number;
  lap: number;
  driver_number: number;
  abbreviation: string | null;
  team: string | null;
  team_color: string | null;
  lane_s: number;
  vs_typical_s: number | null;
  excluded: string | null;
}

/** Who placed ahead, first driver then second, and the median gap (first minus second: negative, the first was quicker). */
export interface TeammateQualifying {
  ahead: [number, number];
  sessions: number;
  gap_s: number | null;
  pct: number | null;
}

/** How many sessions each was quicker in, and the median gap. */
export interface TeammateGap {
  faster: [number, number];
  sessions: number;
  gap_s: number | null;
}

export interface TeammateFinishes {
  ahead: [number, number];
  races: number;
  retired: [number, number];
}

/** One round's gaps for the chart; null where there was nothing to compare. */
export interface TeammateRound {
  round: number;
  event_name: string;
  quali_gap_s: number | null;
  quali_pct: number | null;
  race_gap_s: number | null;
  sprint_gap_s: number | null;
  practice_gap_s: number | null;
}

/** Two drivers of one team, over the rounds they drove together (see model/teammates.py). */
export interface TeammatePair {
  team: string;
  team_color: string | null;
  drivers: { abbreviation: string; driver_number: number; full_name: string | null }[];
  rounds_together: number;
  qualifying: TeammateQualifying;
  race_pace: TeammateGap;
  practice: TeammateGap;
  results: TeammateFinishes & { points: [number, number] };
  sprint: TeammateFinishes & { qualifying: TeammateQualifying; pace: TeammateGap };
  rounds: TeammateRound[];
}

export interface Teammates {
  year: number;
  moment: StandingsMoment;
  pairs: TeammatePair[];
  rounds: number;
  notes: string[];
}

/** A start: the grid slot, the place after lap 1, and the places gained. */
export interface StartRecord {
  event_name: string;
  grid: number;
  lap1: number;
  gain: number;
}

/** One driver's lap-1 record (see model/starts.py); vs_normal is against their grid slots' averages. */
export interface DriverStarts {
  abbreviation: string;
  full_name: string | null;
  team: string;
  team_color: string | null;
  starts: number;
  gained: number | null;
  vs_normal: number | null;
  up: number;
  same: number;
  down: number;
  best: StartRecord | null;
  worst: StartRecord | null;
  out_lap1: number;
}

export type StartKind = "races" | "sprints" | "both";

/** One start: every car's grid slot and place after lap 1 (null: out on it). */
export interface StartRace {
  session_key: string;
  round: number;
  code: string;
  event_name: string;
  cars: { abbreviation: string; team_color: string | null; grid: number; lap1: number | null }[];
}

export interface Starts {
  year: number;
  moment: StandingsMoment;
  drivers: Record<StartKind, DriverStarts[]>;
  sessions: Record<StartKind, number>;
  races?: StartRace[];
  notes: string[];
}

/** One driver in the last qualifying (see model/quali_laps.py): best lap against their own best sectors added up. */
export interface QualiDriver {
  abbreviation: string;
  full_name: string | null;
  team: string | null;
  team_color: string | null;
  position: number | null;
  best_s: number | null;
  ideal_s: number | null;
  left_s: number | null;
  sectors_left: number[] | null;    // add up to left_s
  driver_number?: number | null;
  /** The lap to ask `/compare` for: it otherwise picks the car's last lap. */
  best_lap?: number | null;
  /** The driver's own best sector times, from any lap. */
  sectors?: number[] | null;
  q1_s?: number | null;
  q2_s?: number | null;
  q3_s?: number | null;
  season_left_s: number | null;
  season_sessions: number;
}

export type QualiKind = "Q" | "SQ";

export interface QualiLaps {
  year: number;
  moment: StandingsMoment;
  session_key: string | null;
  event_name: string | null;
  sessions: number;
  drivers: QualiDriver[];
  notes: string[];
}

/** One stop in the race review (see model/race_review.py): places lost to cars that stayed out. */
export interface ReviewStop {
  lap: number;
  kind: "green" | "safety car" | "VSC" | "red flag" | "penalty";
  places: number;
}

export interface ReviewDriver {
  abbreviation: string;
  full_name: string | null;
  team: string | null;
  team_color: string | null;
  position: string | null;          // classified position; null with a status (R, D, W...) when not classified
  status: string | null;
  passes_made: number;
  passes_lost: number;
  stops: ReviewStop[];
  pit_places: number;
}

export interface RaceReview {
  year: number;
  moment: StandingsMoment;
  session_key: string | null;
  event_name: string | null;
  green_stop_places: number | null;  // the median places a green-flag stop cost in this race
  /** The race's laps, for drawing each driver's stops along it. */
  laps: number | null;
  drivers: ReviewDriver[];
  /** Laps the field was slowed, as periods; empty for a race without one. */
  neutralised?: { kind: "safety car" | "VSC" | "red flag"; from: number; to: number }[];
  notes: string[];
}

export interface PitCrews {
  year: number;
  moment: StandingsMoment;
  teams: CrewStanding[];
  stops: number;
  races: number;
  excluded: Record<string, number>;
  notes: string[];
  session_stops: PitLaneTrip[];
}

/** A weekend's sessions in the lake, in running order, and whether it has a sprint. */
export interface WeekendInfo {
  sessions: string[];
  sprint: boolean;
}

export type PredictionKind = "race" | "sprint";

export interface Prediction {
  race_key: string;
  /** The weekend's Grand Prix or its sprint; predictions saved before sprints were predicted say "race". */
  kind?: PredictionKind;
  event_name: string;
  year: number;
  round: number;
  drivers: PredictionDriver[];
  basis: {
    sessions: string[];
    form_races: string[];
    grid_source: string;
    retire_rate: number;
    runs: number;
    /** The sprint's distance; a race prediction leaves it out. */
    laps?: number;
    reference_plan: string;
    calibration: { fitted_on: string[]; scale?: Record<string, number>; noise_sd?: Record<string, number> };
    notes: string[];
  };
  made_at: string;
  saved_at?: string;
  /** Saved before the race started, rather than rebuilt from pre-race data afterwards. */
  before_race: boolean;
  /** The race's season was one the signals were weighed on. */
  in_sample: boolean;
  result: { finish: Record<string, number>; scores: { model: PredictionScore; grid: PredictionScore } } | null;
}

/** One lap of one car by distance, every five metres: the pedal map and the traces. */
export interface LapTrace {
  driver_number: number;
  abbreviation: string | null;
  lap: number;
  lap_time_s: number | null;
  compound: string | null;
  tyre_life: number | null;
  start_t: number;
  length_m: number;
  step_m: number;
  distance: number[];
  /** Seconds since the lap started. */
  t: number[];
  speed: number[];
  throttle: number[];
  /** On or off: the public feed never says how hard. */
  brake: boolean[];
  gear: number[];
  x: (number | null)[];
  y: (number | null)[];
  brake_zones: { start_m: number; end_m: number; duration_s: number; entry_speed: number; min_speed: number }[];
  corners: { number: number; letter: string | null; distance: number }[];
  summary: { top_speed: number; min_speed: number; full_throttle_share: number; braking_share: number; brake_zones: number };
}

/** The last half-minute of one car, by time: t runs from -seconds to 0. */
export interface RecentTrace {
  driver_number: number;
  seconds: number;
  t: number[];
  speed: (number | null)[];
  throttle: (number | null)[];
  brake: (boolean | null)[];
  gear: (number | null)[];
  rpm?: (number | null)[];
}

export interface LapComparison {
  subject: LapTrace;
  reference: LapTrace;
  /** Positive where the subject is behind. */
  delta: { distance: number[]; delta_s: number[]; final_s: number | null };
}

/** When each car is best off stopping, and who can jump whom, at a moment in a race. */
export interface PitWindows {
  session_key: string;
  t: number;
  lap: number;
  total_laps: number;
  model: { degradation: Record<string, number>; compound_offset_s: Record<string, number>; pit_loss_s: number;
           pit_spread_s: number; fitted_on_count: number | null; held_out: boolean | null };
  cars: {
    driver_number: number;
    abbreviation: string | null;
    team_color: string | null;
    position: number | null;
    status: string;
    compound: string | null;
    age: number | null;
    laps_completed: number;
    stops: number | null;
    used: string[];
    /** `costs`: [stop lap, seconds more than the cheapest stop] for every lap it could stop on (D-033). */
    window: { laps_until: number; window: [number, number]; most_likely_lap: number; next_compound: string; no_stop: boolean;
              costs?: [number, number][] } | null;
  }[];
  undercuts: { chaser: number; target: number; gap_s: number; gain_s: number; chance: number; fresh_compound: string }[];
  notes: string[];
}

async function failure(response: Response): Promise<HttpError> {
  const detail = await response.json().catch(() => ({ detail: response.statusText }));
  return new HttpError(harmless(detail.detail) ?? `request failed: ${response.status}`, response.status);
}

async function post<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { method: "POST", signal });
  if (!response.ok) throw await failure(response);
  return harmless((await response.json()) as T);
}

/**
 * The season screens' answers, kept for the session so a screen opens at once and
 * opening it twice costs nothing: they change only when new data arrives, which
 * clears them. One fetch however many ask, and a screen leaving does not cancel it
 * for the next: its own signal only stops it listening. A failure is not kept.
 */
const answers = new Map<string, Promise<unknown>>();

export function clearAnswers(): void {
  answers.clear();
}

function shared<T>(key: string, path: string, signal?: AbortSignal): Promise<T> {
  if (key === LIVE_KEY) return get<T>(path, signal);          // a live session grows while it is watched
  let answer = answers.get(path) as Promise<T> | undefined;
  if (!answer) {
    const asked = get<T>(path);
    answer = asked;
    answers.set(path, asked);
    asked.catch(() => {
      if (answers.get(path) === asked) answers.delete(path);   // not a newer one, after new data cleared this
    });
  }
  if (!signal) return answer;
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    answer!.then(resolve, reject);
  });
}

/**
 * Fetches a session's season screens ahead, one at a time so the replay stays smooth, and for a
 * race as they will be at the flag too; each then opens at once. Stops when `signal` says the
 * session changed, or a quick run through sessions would stack up work for ones nobody is watching.
 */
export async function prefetchSeason(key: string, signal?: AbortSignal): Promise<void> {
  const moments: StandingsMoment[] = /_(R|S)$/.test(key) ? ["before", "after"] : ["before"];
  const steps: (() => Promise<unknown>)[] = [
    () => api.qualifying(key, "before", "Q"), () => api.tyreSets(key),
    ...moments.flatMap((m) => [
      () => api.standings(key, m), () => api.title(key, m), () => api.pitCrews(key, m),
      () => api.teammates(key, m), () => api.starts(key, m), () => api.raceReview(key, m),
    ]),
  ];
  for (const step of steps) {
    if (signal?.aborted) return;
    await step().catch(() => undefined);
  }
}

/**
 * Outside words go into HTML that is put together from strings (names from the timing feed, what race control wrote, events),
 * so the characters that could start a tag or end an attribute are swapped for their printed forms as the answer comes in.
 * An & alone is harmless: what it spells is only ever text.
 */
const PRINTED: Record<string, string> = { "<": "\u2039", ">": "\u203a", '"': "\u201d", "'": "\u2019", "`": "\u2019" };
export function harmless<T>(value: T): T {
  if (typeof value === "string") return value.replace(/[<>"'`]/g, (c) => PRINTED[c]!) as T;
  if (Array.isArray(value)) return value.map(harmless) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [harmless(k), harmless(v)])) as T;
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw await failure(response);
  return harmless((await response.json()) as T);
}

export const api = {
  sessions: (signal?: AbortSignal) => get<SessionSummary[]>("/api/sessions", signal),
  /** Every weekend since the first season covered, with the sessions this computer has, and each circuit's shape. */
  calendar: (signal?: AbortSignal) => get<Calendar>("/api/calendar", signal),
  /** The whole of a session that does not change while it is replayed. */
  replay: (key: string, signal?: AbortSignal) => get<Replay>(`/api/sessions/${key}/replay`, signal),
  info: (key: string, signal?: AbortSignal) => get<SessionInfo>(`/api/sessions/${key}`, signal),
  state: (key: string, t: number, signal?: AbortSignal) =>
    get<SessionState>(`/api/sessions/${key}/state?t=${t.toFixed(2)}`, signal),
  frames: (key: string, start: number, end: number, hz: number, signal?: AbortSignal) =>
    get<Frames>(`/api/sessions/${key}/frames?start=${start.toFixed(2)}&end=${end.toFixed(2)}&hz=${hz}`, signal),
  laps: (key: string, signal?: AbortSignal) =>
    get<LapChart>(`/api/sessions/${key}/laps`, signal),
  /** Slow the first time a season is asked for — the server fits it — then cached. */
  insight: (key: string, signal?: AbortSignal) =>
    get<Insight>(`/api/sessions/${key}/insight`, signal),
  /**
   * Race control up to `t`, newest first. Follows the clock like everything else.
   *
   * `topic` picks one of "stewards" (verdicts), "track" (safety car, flags, pit
   * exit, DRS, conditions) or "noise" (blue and sector flags); omit it for all
   * three. Filtering server-side matters — the limit is applied after it, so
   * asking for the stewards' last twenty gets twenty of theirs.
   */
  messages: (key: string, t: number, limit = 40, topic?: Topic, signal?: AbortSignal) =>
    get<RaceControlEvent[]>(
      `/api/sessions/${key}/messages?until=${t.toFixed(2)}&limit=${limit}` +
        (topic === undefined ? "" : `&topic=${topic}`),
      signal,
    ),
  /** Slow the first time for a race and grid slot — a few thousand races — then cached. */
  places: (key: string, grid: number, tyres: "car" | "new" = "car", signal?: AbortSignal) =>
    get<PlacesAnswer>(`/api/sessions/${key}/places?grid=${grid}&tyres=${tyres}`, signal),
  tyreSets: (key: string, signal?: AbortSignal) =>
    shared<TyreSets>(key, `/api/sessions/${key}/tyre-sets`, signal),
  /** Slow the first time for a season (the model is fitted), then quick. */
  pitWindows: (key: string, t: number, signal?: AbortSignal) =>
    get<PitWindows>(`/api/sessions/${key}/pit-windows?t=${t.toFixed(2)}`, signal),
  /** One lap by distance: `lap`, or the latest finished by `t`. */
  /** `orEarlier`: that lap, or the latest before it whose telemetry the feed did not break. */
  lap: (key: string, driver: number, opts: { lap?: number; t?: number; orEarlier?: boolean }, signal?: AbortSignal) =>
    get<LapTrace>(`/api/sessions/${key}/lap?driver=${driver}`
      + (opts.lap != null ? `&lap=${opts.lap}` : "") + (opts.t != null ? `&t=${opts.t.toFixed(2)}` : "")
      + (opts.orEarlier ? "&or_earlier=true" : ""), signal),
  recent: (key: string, driver: number, t: number, seconds = 30, signal?: AbortSignal) =>
    get<RecentTrace>(`/api/sessions/${key}/recent?driver=${driver}&t=${t.toFixed(2)}&seconds=${Math.round(seconds)}`, signal),
  compare: (key: string, driver: number, ref: number, opts: { lap?: number; refLap?: number; t?: number },
            signal?: AbortSignal) =>
    get<LapComparison>(`/api/sessions/${key}/compare?driver=${driver}&ref=${ref}`
      + (opts.lap != null ? `&lap=${opts.lap}` : "") + (opts.refLap != null ? `&ref_lap=${opts.refLap}` : "")
      + (opts.t != null ? `&t=${opts.t.toFixed(2)}` : ""), signal),
  /** Twenty seconds the first time for a weekend, then saved for good. */
  prediction: (key: string, kind: PredictionKind, signal?: AbortSignal) =>
    get<Prediction>(`/api/sessions/${key}/prediction${kind === "sprint" ? "?kind=sprint" : ""}`, signal),
  weekend: (key: string, signal?: AbortSignal) => get<WeekendInfo>(`/api/sessions/${key}/weekend`, signal),
  /** The weekend's race (and sprint) forecast at the circuit, from Open-Meteo. */
  forecast: (key: string, signal?: AbortSignal) => get<WeekendForecast>(`/api/sessions/${key}/forecast`, signal),
  /** The season's championships, from results before this session (or with it, `after`). */
  standings: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<Standings>(key, `/api/sessions/${key}/standings?moment=${moment}`, signal),
  pitCrews: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<PitCrews>(key, `/api/sessions/${key}/pit-crews?moment=${moment}`, signal),
  teammates: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<Teammates>(key, `/api/sessions/${key}/teammates?moment=${moment}`, signal),
  starts: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<Starts>(key, `/api/sessions/${key}/starts?moment=${moment}`, signal),
  qualifying: (key: string, moment: StandingsMoment, kind: QualiKind, signal?: AbortSignal) =>
    shared<QualiLaps>(key, `/api/sessions/${key}/qualifying?moment=${moment}&kind=${kind}`, signal),
  raceReview: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<RaceReview>(key, `/api/sessions/${key}/race-review?moment=${moment}`, signal),
  /** A few seconds the first time for a season: the rest of it is simulated. */
  title: (key: string, moment: StandingsMoment, signal?: AbortSignal) =>
    shared<TitleOdds>(key, `/api/sessions/${key}/title?moment=${moment}`, signal),
  /** Points live at the newest recording. Attaching again to the same one changes nothing. */
  liveAttach: (signal?: AbortSignal) => post<LiveStatus>("/api/live/attach", signal),
  /** Starts a sync of what was chosen, or reports the one running. */
  sync: () => post<SyncStatus>("/api/sync"),
  syncStatus: (signal?: AbortSignal) => get<SyncStatus>("/api/sync", signal),
  dataChoice: () => get<{ choice: DataChoice | null; ask: boolean }>("/api/data-choice"),
  /** Saves how much to download and begins. */
  chooseData: (choice: DataChoice) => post<SyncStatus>(`/api/data-choice?choice=${choice}`),
};

/** 92.608 -> "1:32.608", the way lap times are always written. */
export function formatLapTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes > 0 ? `${minutes}:${rest.toFixed(3).padStart(6, "0")}` : rest.toFixed(3);
}

/** A sector time: shorter than a lap, so no minutes. */
export function formatSector(seconds: number | null | undefined): string {
  return seconds === null || seconds === undefined || !Number.isFinite(seconds) ? "—" : seconds.toFixed(3);
}

/** Session time as a clock, for the scrubber. */
export function formatClock(seconds: number): string {
  const sign = seconds < 0 ? "-" : "";
  const total = Math.abs(Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${sign}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const COMPOUND_COLORS: Record<string, string> = {
  SOFT: "#FF3B30",
  MEDIUM: "#FFD60A",
  HARD: "#F2F2F2",
  INTERMEDIATE: "#3DD68C",
  WET: "#3E8EF7",
};

/** Track status codes from the feed, as the flag bar shows them. */
export const TRACK_STATUS: Record<string, { label: string; color: string }> = {
  "1": { label: "TRACK CLEAR", color: "#2ecc71" },
  "2": { label: "YELLOW FLAG", color: "#f2c53d" },
  "4": { label: "SAFETY CAR", color: "#f2c53d" },
  "5": { label: "RED FLAG", color: "#e8323c" },
  "6": { label: "VIRTUAL SAFETY CAR", color: "#f2c53d" },
  "7": { label: "VSC ENDING", color: "#f2c53d" },
};
