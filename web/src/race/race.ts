/* One session the way every picture reads it: the server's whole-session answer (api/replay_view.py) under short names, with
   what follows from it. Times are seconds from the start of the race, or of the session where nobody races. */
import type { Replay, ReplayDriver } from "../api";
import { NOTHING, type Answers } from "./answers";

type Lost<T> = T | null; // null: the feed lost it
/** One fast lap of a car at even steps of distance, from line to line: seconds, km/h, throttle in percent, brake 1 or 0, gear. */
export interface Tel {
  lap: number;
  time: number;
  /** when it began. Only a lap fetched for itself has this: its t can be read by the clock */
  from?: number;
  t: number[];
  v: number[];
  th: number[];
  br: number[];
  g: number[];
}
export interface Driver {
  /** place in the list of cars, which is also the car's number in the shaders */
  i: number;
  /** three letters, race number, full name, surname */
  c: string;
  n: number;
  name: string;
  sn: string;
  team: string;
  /** the team's own colour, #rrggbb in small letters. two: the second car of its team, with a yellow helmet */
  hex: string;
  two: boolean;
  /** 1 is pole position. A start from the pit lane comes after the last slot */
  grid: number;
  /** place in the result. In a session nobody wins, the place of the best lap */
  fin: number;
  /** "Finished", "Lapped", "Retired", "Did not start", … as the result has it */
  st: string;
  /** it took part; out: it stopped before the flag, and off: when that was */
  run: boolean;
  out: boolean;
  off: number;
  /** one entry for each lap from the first: lap time, sectors, place, laps on the tyre. tyre has a letter for each lap */
  lt: Lost<number>[];
  s: Lost<number>[][];
  pos: Lost<number>[];
  age: Lost<number>[];
  tyre: string;
  /** laps that ended in the pits, and laps whose time was taken away */
  pit: number[];
  del: number[];
  /** its fastest lap, at even steps round the circuit; null: the feed has nothing from this car */
  tel: Tel | null;
  /** laps as they were driven, by number, once real.ts has them; null: the feed broke that one */
  own: (Tel | null)[];
  /** when each lap ended. T[0] is the start, last the number of laps */
  T: number[];
  last: number;
  /** when it passed the timing lines of each lap: the start line, the two between the sectors, the start line again */
  F: Lines[];
  /** where nobody races: when it was on the track, else it is in its garage; and the laps whose time counts */
  runs: [out: number, back: number][];
  good: [when: number, time: number][];
  /** the team's colour fitted to a panel and to the open ground, from the paint that is on */
  pc: string;
  gc: string;
}
export type Lines = [number, number, number, number];
export type Message = [
  t: number,
  lap: Lost<number>,
  kind: string,
  reason: Lost<string>,
  codes: string[],
  flag: Lost<string>,
  text: string,
];
export interface Race extends Answers {
  id: string;
  year: Lost<number>;
  round: Lost<number>;
  /** "São Paulo Grand Prix", "São Paulo", "Race", "2026-11-08 17:00:00" */
  event: string;
  place: string;
  session: string;
  date: Lost<string>;
  /** Somebody wins it, by laps and gaps. Practice and qualifying go by the best lap instead */
  race: boolean;
  live: boolean;
  /** when a live one was joined, if that was late: the laps before it are a guess. Else 0 */
  joined: number;
  /** it is over. A live session is not, until its last flag */
  done: boolean;
  /** a qualifying: after each part the slowest are out. When each part began; everything else has one */
  knockout: boolean;
  parts: number[];
  /** the usual lap: which share of its time has passed at even steps of distance, and at its timing lines */
  pace: number[];
  cut: Lines;
  /** add this for the session time that the server's other answers want */
  t0: number;
  /** the last second there is */
  end: number;
  /** real positions of the cars can be had */
  positions: boolean;
  sources: string[];
  laps: number;
  drv: Driver[];
  /** the road at even steps, closed: x and y in tenths of a metre, z above its lowest point. len is the lap in metres, rot the
      turn of the official map */
  x: number[];
  y: number[];
  z: number[];
  len: number;
  rot: number;
  /** near: the closest point of the road above */
  cor: [name: string, x: number, y: number, metres: number, near: number][];
  msg: Message[];
  /** [second, air, track, humidity, wind in m/s, 1 is rain] */
  wx: number[][];
  /** yellow: sectors. neutral: nobody could race. grip: 1 is low. over: overtake mode, 1 is on; empty where there is none */
  flags: [from: number, to: number, lap: Lost<number>, sectors: number[]][];
  neutral: [from: number, to: number, kind: "sc" | "vsc" | "red"][];
  grip: [t: number, low: number][];
  over: [t: number, on: number][];
  /** when the leader ended each lap, and the flag */
  LEAD: number[];
  TE: number;
}

const GREY = "#8a8f98"; // a car whose team the feed did not name
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const ACCENTS: [string, string][] = [
  ["Perez", "Pérez"],
  ["Hulkenberg", "Hülkenberg"],
  ["Camara", "Câmara"],
];
/** The feeds write some names with their accents and some without. Here everybody has one spelling. */
export const spelt = (name: string) => ACCENTS.reduce((s, [a, b]) => s.replace(a, b), name);
/** Everybody has one word, but "Nyck De Vries" is De Vries. */
export const surname = (name: string) => name.match(/((?:de|van|von|di|da|del) )?\S+$/i)?.[0] ?? name;
export const colour = (c: Lost<string> | undefined) =>
  c && /^#?[0-9a-f]{6}$/i.test(c) ? "#" + c.slice(-6).toLowerCase() : GREY;

/** Every car's place. Whoever has none comes after the others, in the order `by` gives. */
function ranked<T>(all: T[], place: (d: T) => Lost<number>, by: (d: T) => number) {
  const known = all.filter(d => place(d)), // 0 is a start from the pit lane
    rest = all.filter(d => !place(d)).sort((a, b) => by(a) - by(b)),
    top = Math.max(0, ...known.map(d => place(d) ?? 0));
  return new Map([
    ...known.map((d): [T, number] => [d, place(d) ?? 0]),
    ...rest.map((d, i): [T, number] => [d, top + 1 + i]),
  ]);
}

/** When each lap ended, from the start on. What the feed lost is spread evenly; a last lap without an end is as long as that lap was
    for the others, or as long as the car would have needed after coming only so far before it stopped. more: the car goes on, so
    there is a lap after the last known one. */
function ends(
  from: number,
  d: ReplayDriver,
  laps: number,
  more: boolean,
  each: (lap: number) => number,
  cut: Lines,
  round: number,
  now: number,
) {
  const known = d.end.slice(0, laps).map((v, i) => v ?? d.start[i + 1] ?? null),
    T = [from];
  if (more && known.at(-1) !== null) known.push(null);
  known.forEach((v, i) => {
    if (v == null) {
      const j = known.findIndex((q, k) => k > i && q != null),
        [a, b] = d.sectors[i] ?? [],
        usual = each(i),
        far = (d.reached_m ?? 0) / round;
      v =
        j >= 0
          ? T[i] + ((known[j] ?? 0) - T[i]) / (j - i + 1)
          : far > 0.02 && d.stopped != null
            ? T[i] + (d.stopped - T[i]) / Math.min(1, far)
            : T[i] + (a == null ? usual : b == null ? a + usual * (1 - cut[1]) : a + b + usual * (1 - cut[2]));
      if (more && i == known.length - 1) v = Math.max(v, now); // it is not over yet, however long it takes
    }
    T.push(Math.max(T[i] + 0.1, v)); // time only runs forward, whatever the feed says
  });
  return T;
}
/** For the feed a lap that ends in the garage goes on until the car leaves again. Here it ends when the car is back. */
const home = (T: number[], runs: Driver["runs"]) =>
  T.map((v, i) => {
    const back = i ? runs.findLast(q => q[1] > T[i - 1] && q[1] < v)?.[1] : undefined;
    return back == null || runs.some(q => q[0] > back && q[0] < v - 5) ? v : back;
  });
/** The timing lines of a lap from second a to second b. Those that the feed lost are where a usual lap has them. */
function lines(a: number, b: number, [s1, s2, s3]: Lost<number>[], cut: Lines): Lines {
  let x = s1 != null ? a + s1 : s2 != null && s3 != null ? b - s3 - s2 : null;
  const y =
    s3 != null
      ? b - s3
      : x == null
        ? a + (b - a) * cut[2]
        : s2 != null
          ? x + s2
          : x + ((b - x) * (cut[2] - cut[1])) / (1 - cut[1]);
  x ??= a + ((y - a) * cut[1]) / cut[2];
  return a < x && x < y && y < b ? [a, x, y, b] : [a, a + (b - a) * cut[1], a + (b - a) * cut[2], b];
}

export function build(a: Replay): Race {
  const race = /^(race|sprint)$/i.test(a.session.session_name),
    live = a.session_key == "live",
    flags = a.messages.filter(m => /^CHEQUERED FLAG/i.test(m[6])),
    // a day of winter testing, round 0, has a lunch break and goes on with a green light
    noon = a.session.round == 0 && a.messages.findLast(m => /^(CHEQUERED FLAG|GREEN LIGHT)/i.test(m[6])),
    driven = Math.max(1, ...a.drivers.map(d => d.end.findLastIndex(v => v != null) + 1)),
    // The feed says the flag first and the winner's last lap a second later: until then a lap is missing.
    // After a minute it is over anyway: a race that was stopped for good never has that lap.
    flag = flags[flags.length - 1]?.[0] ?? 0,
    missing =
      race && a.end < flag + 60 && Math.min(...a.drivers.map(d => d.end[driven - 1] ?? Infinity)) < flag - 10,
    done =
      !live || (flags.length >= (a.parts.length ? 3 : 1) && !(noon && /^GREEN/i.test(noon[6])) && !missing),
    laps = done ? driven : Math.max(driven, a.laps), // more can have been planned than was driven
    usual = middle(a.drivers.flatMap(d => d.time.filter(v => v != null))) ?? 90,
    fast = a.drivers.flatMap(d => (d.trace ? [d.trace.t.map((v, _, t) => v / t[t.length - 1])] : [])),
    pace = fast[0]?.map((_, i) => middle(fast.map(q => q[i]))) ?? [0, 1],
    whole = a.drivers.flatMap(d => d.sectors.filter((s): s is number[] => s.length == 3 && s.every(v => v != null))),
    at = (n: number) =>
      middle(whole.map(s => s.slice(0, n).reduce((x, y) => x + y, 0) / (s[0] + s[1] + s[2]))) ?? n / 3,
    // One pace for everybody: two cars then only change places where their times say so, also behind a safety car
    cut: Lines = [0, at(1), at(2), 1],
    /** what the field needed for a lap: the first one takes longer, and the ones behind a safety car */
    field = Array.from({ length: laps + 1 }, (_, l) =>
      middle(a.drivers.flatMap(d => (d.start[l] != null && d.end[l] != null ? [d.end[l] - d.start[l]] : []))),
    ),
    each = (l: number) => (race && field[l]) || usual,
    news = Math.max(0, ...a.drivers.flatMap(d => d.end.filter(v => v != null))), // when a car last crossed the line
    // before the result is there: the others have crossed the line for two and a half laps, and this one has not
    gone = (last: number) => race && news - last > 2.5 * usual,
    low = Math.min(...a.track.z),
    seen = new Set<string>();
  const cars = a.drivers.map(d => {
    const real = d.end.findLastIndex(v => v != null) + 1, // its last lap with a known end
      never = /did not start|withdrew/i.test(d.status),
      run = real > 0 || (d.end.length > 0 && !never && (!race || live || (d.stopped ?? 0) > 5)), // some crash on the first lap
      runs = d.runs ?? [],
      // a live car is on a lap nobody knows more of yet, unless it stands in its garage
      more = !done && run && (race ? d.end.length < laps : !runs.length || runs[runs.length - 1][1] > a.end - 1),
      T = home(
        ends(
          race ? 0 : (d.start[0] ?? 0),
          d,
          run ? laps : 0,
          more,
          each,
          cut,
          a.track.length_m || Infinity,
          gone(d.end[real - 1] ?? 0) ? 0 : a.end + 1,
        ),
        runs,
      ), // no lap for a car that never left
      good = d.time.flatMap((v, i): [number, number][] =>
        v != null && T[i + 1] && !d.deleted.includes(i + 1) && !d.pit.includes(i + 1) ? [[T[i + 1], v]] : [],
      );
    return { d, run, real, T, runs, good, best: Math.min(9e9, ...good.map(q => q[1])) };
  });
  const grid = ranked(
      cars,
      q => q.d.grid,
      q => q.d.place[0] ?? 99,
    ),
    fin = ranked(
      cars,
      q => q.d.position, // a practice has none
      q => (!race ? q.best : q.run ? q.T[q.T.length - 1] - q.T.length * 1e6 : 0), // more laps, sooner
    );
  const drv = cars.map((q, i): Driver => {
    const { d, T, runs, good } = q,
      n = T.length - 1,
      hex = colour(d.color),
      two = seen.has(d.team);
    if (d.team) seen.add(d.team);
    return {
      i,
      c: d.code,
      n: d.number,
      name: spelt(d.name),
      sn: surname(spelt(d.name)),
      team: d.team,
      hex,
      two,
      grid: grid.get(q) ?? 0,
      fin: fin.get(q) ?? 0,
      st: d.status,
      run: q.run,
      out: false,
      off: Infinity,
      lt: d.time.slice(0, n),
      s: d.sectors.slice(0, n),
      pos: d.place.slice(0, n),
      age: d.age.slice(0, n),
      tyre: d.tyre.slice(0, n),
      pit: d.pit.filter(l => l <= n),
      del: d.deleted,
      tel: d.trace && {
        lap: d.trace.lap,
        time: d.trace.time,
        t: d.trace.t,
        v: d.trace.speed,
        th: d.trace.throttle,
        br: d.trace.brake,
        g: d.trace.gear,
      },
      own: [],
      T,
      last: n,
      F: T.slice(1).map((end, i) => {
        let from = T[i],
          to = end;
        for (const [out, back] of runs) {
          if (out > from && out < to) from = out; // the time before that was spent in the garage
          if (back > from && back < to) to = back;
        }
        return lines(from, to, from == T[i] && to == end ? (d.sectors[i] ?? []) : [], cut);
      }),
      runs,
      good,
      pc: hex,
      gc: hex,
    };
  });
  const going = cars.filter(q => q.run),
    LEAD = Array.from({ length: laps + 1 }, (_, l) => Math.min(...going.filter(q => q.real >= l).map(q => q.T[l]))),
    TE = race && done ? LEAD[laps] : a.end;
  cars.forEach(({ run, real, T, d: { stopped } }, i) => {
    const d = drv[i],
      out = done ? T[d.last] < TE - 1 && !/^(finished|lapped)$/i.test(d.st) : gone(T[real]);
    if (!race || !run || !out) return;
    d.out = true;
    d.off = Math.max(T[d.last - 1], Math.min(T[d.last], stopped ?? Infinity));
  });
  const { x, y, z } = a.track,
    round = x.reduce((sum, v, i) => sum + Math.hypot(v - x[(i + 1) % x.length], y[i] - y[(i + 1) % x.length]), 0) / 10,
    len = a.track.length_m ?? round;
  return {
    ...NOTHING,
    id: a.session_key,
    year: a.session.year,
    round: a.session.round,
    event: a.session.event_name,
    place: a.session.location,
    session: a.session.session_name,
    date: a.session.date_utc,
    race,
    live,
    joined: a.joined ?? 0,
    done,
    knockout: a.parts.length > 0,
    parts: a.parts.length ? a.parts : [0],
    pace,
    cut,
    t0: a.t0,
    end: a.end,
    positions: a.positions,
    sources: a.sources,
    laps,
    drv,
    x,
    y,
    z: z.map(v => v - low),
    len,
    rot: a.track.rotation_deg,
    cor: a.corners.map(c => {
      const away = x.map((v, i) => Math.hypot(v - c.x, y[i] - c.y));
      return [c.name, c.x, c.y, c.at * len, away.indexOf(Math.min(...away))];
    }),
    msg: a.messages,
    wx: a.weather,
    flags: a.yellow,
    neutral: a.neutral,
    grip: a.grip,
    over: a.overtake,
    LEAD,
    TE,
  };
}
