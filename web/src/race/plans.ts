/* What a whole race costs on a plan of tyres and stops. These are the sums of model/strategy.py and model/simulate.py once more, here
   so that a slider has its answer at once; plans.test.ts holds them against answers of the server (D-046). */
import { R, S, V, clamp } from "./engine";

/** What was measured on earlier races, for the Grand Prix of the weekend on screen. */
export interface Basis {
  laps: number;
  /** the seconds a stop costs */
  pit: number;
  /** by tyre: the seconds it gets slower with every lap, and how much slower a new one is than a new soft */
  wear: Record<string, number>;
  slow: Record<string, number>;
  /** the fewest stops the rules allow, and the most laps they allow on a set */
  least: number;
  most: number;
  /** safety cars: how many a race has, when they come, as a weight for each part of the race, and what that was counted from: so many
      in so many earlier races here; null: nobody has counted */
  cars: number;
  when: number[];
  past: [cars: number, races: number] | null;
  /** the session on screen is that Grand Prix, and not one before it */
  here: boolean;
}
export interface Plan {
  /** which of MIX */
  mix: number;
  /** the tyres in the order they are run, and the laps they are changed on */
  tyres: string;
  stops: number[];
  /** the seconds it costs: what the tyres lose, and what the stops take */
  cost: number;
  wear: number;
  pit: number;
  /** in what share of the simulated races a stop fell under a safety car */
  cheap: number;
  /** the tyre the driver has too few sets of; "" for none */
  lack: string;
}
/** Laps on every set a driver has, freshest first. */
type Sets = Record<string, number[]>;

/** Every mix of two or three sets with two kinds of tyre, which a dry race asks for. */
export const MIX = ["SM", "SH", "MH", "SSM", "SSH", "SMM", "SMH", "SHH", "MMH", "MHH"];
/* as in model/simulate.py: what a stop costs under a safety car, how many laps one stays out, and how old the tyres must be, and how
   far the flag, for a stop to come forward */
const CHEAP = 0.61,
  OUT = 3,
  READY = 8,
  /** the shortest stint a plan is given, as in api/insight.py */
  SHORT = 10,
  RACES = 2000,
  NEVER = 255;
/** What a set loses in n laps; old: the laps that were on it before */
const loss = (b: Basis, k: string, n: number, old: number) => b.wear[k] * n * ((n + 1) / 2 + old);
/** The other orders of a mix. */
const orders = (m: string): string[] =>
  m.length < 2
    ? [m]
    : [...new Set([...m].flatMap((c, i) => orders(m.slice(0, i) + m.slice(i + 1)).map(rest => c + rest)))];

/* ---------- races with safety cars: the same ones for every plan, so that two plans differ by the plan and not by luck */
interface Races {
  w: number;
  /** by race and lap: the safety car is out; the next lap from here on which it is and a stop still pays */
  out: Uint8Array;
  next: Uint8Array;
}
function draw(b: Basis): Races {
  const w = b.laps + READY + 2,
    out = new Uint8Array(w * RACES),
    next = new Uint8Array(w * RACES).fill(NEVER),
    part = (l: number) => b.when[Math.min(b.when.length - 1, Math.floor(((l - 1) * b.when.length) / b.laps))] ?? 1;
  let seed = 1;
  const dice = () => {
    // mulberry32: small, quick, and the same on every computer
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let o = 0; o < out.length; o += w) {
    for (let l = 1; l <= b.laps; l++)
      if (dice() < (b.cars / b.laps) * part(l))
        out.fill(1, o + l, o + Math.min(b.laps, l + Math.max(1, Math.round(-Math.log(1 - dice()) * OUT))) + 1);
    for (let l = b.laps - READY; l > 0; l--) next[o + l] = out[o + l] ? l : next[o + l + 1];
  }
  return { w, out, next };
}
/** Runs the stops of a plan through all of them: how often each set was on for how many laps, how many whole stops were paid for,
    and how often one was cheap. A stop that is due later is made as soon as a safety car is out and the sets after it may last.
    shortcut: where the rules limit a set, the laps from before the race count only in the plan itself, not in a stop that comes
    forward. Worth it when such a race comes back and drivers have used sets for it. */
function through({ w, out, next }: Races, laps: number, stops: number[], most: number) {
  const on = [...stops, 0].map(() => new Float64Array(laps + 1));
  let paid = 0,
    cheap = 0;
  for (let o = 0; o < out.length; o += w) {
    let from = 0,
      any = 0;
    for (let i = 0; i < stops.length; i++) {
      const at = Math.min(stops[i], from + most, next[o + Math.max(from + READY, laps - most * (stops.length - i))]),
        c = out[o + at];
      on[i][at - from]++;
      paid += c ? CHEAP : 1;
      any |= c;
      from = at;
    }
    on[stops.length][laps - from]++;
    cheap += any;
  }
  return { on, paid: paid / RACES, cheap: cheap / RACES };
}

/* ---------- plans */
/** Which tyre of a mix the driver has too few sets of. */
const lacking = (mix: string, have?: Sets) =>
  (have && [...new Set(mix)].find(k => (have[k]?.length ?? 0) < mix.split(k).length - 1)) || "";
/** How many laps each set of a plan is on. */
export const stints = (b: Basis, stops: number[]) => [...stops, b.laps].map((l, i) => l - (i && stops[i - 1]));
/** The laps that are on these sets before: of one kind of tyre the freshest goes on for the longest stint. */
export const before = (tyres: string, lens: number[], have: Sets) => {
  const a = lens.map(() => 0);
  for (const k of new Set(tyres))
    [...a.keys()]
      .filter(i => tyres[i] == k)
      .sort((i, j) => lens[j] - lens[i])
      .forEach((i, n) => (a[i] = have[k][n]));
  return a;
};
/** Every choice of n laps to stop on. given: laps that are settled, 0 where one is free; no set is on for less than `short` laps
    unless the given ones leave no other way. */
const laps = (n: number, given: number[], total: number, short: number): number[][] => {
  const at = (i: number, from: number): number[] => {
    const lap = given[i] && clamp(given[i], i + 1, total - n + i);
    if (lap) return lap > from ? [lap] : [];
    const last = (given[i + 1] || total - short * (n - i - 1)) - short,
      a: number[] = [];
    for (let l = from + short; l <= last; l++) a.push(l);
    return a;
  };
  return n == 1 ? at(0, 0).map(a => [a]) : at(0, 0).flatMap(a => at(1, a).map(b => [a, b]));
};
/** The cheapest plan of each of these mixes, each in one of the given orders. */
function cheapest(b: Basis, runs: [mix: number, tyres: string][], have?: Sets, races?: Races, given: number[] = []): Plan[] {
  const won: Plan[] = [];
  for (const n of [1, 2]) {
    const here = runs.filter(q => q[1].length == n + 1).map(([mix, t]) => ({ mix, t, lack: lacking(MIX[mix], have) }));
    if (!here.length) continue;
    const all = [SHORT, 1].map(short => laps(n, given, b.laps, short)).find(a => a.length) ?? [];
    for (const stops of all) {
      const lens = stints(b, stops),
        fit = here
          .map(q => ({ ...q, on: have && !q.lack ? before(q.t, lens, have) : [] }))
          .filter(q => lens.every((l, i) => l + (q.on[i] ?? 0) <= b.most));
      if (!fit.length) continue;
      const run = races && through(races, b.laps, stops, b.most),
        pit = (run?.paid ?? n) * b.pit;
      for (const { mix, t, lack, on } of fit) {
        let wear = 0;
        for (let i = 0; i <= n; i++) {
          const k = t[i],
            old = on[i] ?? 0;
          wear += b.slow[k] * lens[i]; // like the server: over the planned laps, whenever a stop comes forward
          if (!run) wear += loss(b, k, lens[i], old);
          else for (let l = 1; l <= b.laps; l++) if (run.on[i][l]) wear += (run.on[i][l] / RACES) * loss(b, k, l, old);
        }
        if (wear + pit < (won[mix]?.cost ?? Infinity))
          won[mix] = { mix, tyres: t, stops, cost: wear + pit, wear, pit, cheap: run?.cheap ?? 0, lack };
      }
    }
  }
  return won.filter(Boolean).sort((p, q) => +!!p.lack - +!!q.lack || p.cost - q.cost);
}
/** Every mix at its best, the cheapest first and those the driver has no sets for last; risky: safety cars are counted in. */
export function plans(b: Basis, have?: Sets, risky = false): Plan[] {
  const mixes = MIX.map((_, i) => i).filter(
    i => MIX[i].length > b.least && MIX[i].length * b.most >= b.laps && [...MIX[i]].every(k => b.wear[k] != null),
  );
  // without a safety car the order makes no difference to the sums
  return cheapest(b, mixes.flatMap(i => (risky ? orders(MIX[i]) : [MIX[i]]).map((t): [number, string] => [i, t])), have, risky ? races(b) : undefined);
}
/** One of them with other laps to stop on, or with the nearest that the rules allow; 0: whichever is best with the other one. */
export function tryOut(b: Basis, p: Plan, given: number[], have?: Sets, risky = false): Plan {
  for (let far = 0; far < b.laps; far++)
    for (const by of [-far, far]) {
      const [q] = cheapest(b, [[p.mix, p.tyres]], have, risky ? races(b) : undefined, given.map(l => l && Math.max(1, l + by)));
      if (q) return q;
    }
  return p;
}
let drawn: { b?: Basis; r?: Races } = {};
const races = (b: Basis) => (drawn.b == b ? drawn : (drawn = { b, r: draw(b) })).r!;

/* ---------- the screen What if */
/** Its choices, in V.whatif: a mix by its number from 1, the laps of the stops, and whether safety cars count; 0 is what is best. */
let seen: { b?: Basis; sets?: object; risky?: boolean; have?: Sets; all: Plan[]; id?: string; mine?: Plan } = { all: [] };
/** Every mix at its best, the plan that is being tried, and the sets the driver has. null: nothing is there to plan with. */
export function tried(): { b: Basis; all: Plan[]; mine: Plan; have?: Sets } | null {
  const b = R?.basis,
    [mix, first, second, cars] = V.whatif;
  if (!b) return null;
  const sets = b.here ? R.sets[S.sel] : undefined,
    risky = !!cars;
  if (seen.b != b || seen.sets != sets || seen.risky != risky) {
    const have =
      sets &&
      Object.fromEntries(
        ["SOFT", "MEDIUM", "HARD"].map(k => {
          const [fresh, used] = sets[k] ?? [0, []];
          return [k[0], [...Array<number>(fresh).fill(0), ...used].sort((x, y) => x - y)];
        }),
      );
    seen = { b, sets, risky, have, all: plans(b, have, risky) };
  }
  const { all, have } = seen,
    id = [mix, first, second].join();
  if (!all.length) return null;
  if (seen.id != id) {
    const p = all.find(p => p.mix == mix - 1);
    seen.id = id;
    seen.mine = p && (first || second) ? tryOut(b, p, [first, second], have, risky) : (p ?? all[0]);
  }
  return { b, all, mine: seen.mine!, have };
}
