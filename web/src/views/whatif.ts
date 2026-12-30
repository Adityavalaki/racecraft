/* What if: a whole race on any tyres, with the stops where you want them, worked out from what was measured on earlier races. */
import { BY, R, S, V, cap, plural, share_ } from "../race/engine";
import { MIX, tried, type Plan } from "../race/plans";
import { TY, dl, nm, note, pick, ty, type Dial, type Screen } from "./parts";

const softs = (k: string) => TY[k][0].toLowerCase() + "s",
  /** "softs to lap 24, then mediums"; and the same to begin a sentence with */
  told = (p: Plan) => [...p.stops.map((l, i) => `${softs(p.tyres[i])} to lap ${l}`), "then " + softs(p.tyres.at(-1)!)].join(", "),
  Told = (p: Plan) => told(p).replace(/^./, c => c.toUpperCase()),
  /** the laps of a stop. It stands where that is best until somebody moves it; then the other one goes where that is best with it */
  stop = (i: 0 | 1): Dial =>
    Object.assign(
      dl(i ? "Second stop" : "First stop", i + 1, () => (R?.basis?.laps ?? 3) - 1, 1, 0, v => "Lap " + v),
      {
        now: () => tried()?.mine.stops[i] ?? null,
        then: (v: number[]) => {
          v[0] ||= tried()!.mine.mix + 1; // the tyres stay the same while a stop moves
          if (v[1] && v[2] && "" + tried()!.mine.stops != "" + v.slice(1, 3)) v[2 - i] = 0; // the two of them cannot be
        },
      },
    );
/** how much more than the best plan */
const more = (p: Plan, best: Plan) => Math.max(0, p.cost - best.cost),
  few = (p: Plan, have: Record<string, number[]> = {}) => {
    const n = have[p.lack]?.length ?? 0;
    return n ? `only ${plural(n, "set")} of ${softs(p.lack)}` : `no ${softs(p.lack)}`;
  };

export const whatif: Screen = {
  n: "What if",
  k: [
    // the tyres are chosen in the figure, or in the picture
    Object.assign(dl("Tyres", 0, () => MIX.length, 1, 0), {
      now: () => null,
      then: (v: number[]) => (v[1] = v[2] = 0),
    }),
    stop(0),
    stop(1),
    Object.assign(pick("Safety cars", ["Left out", "Counted in"]), { now: () => (tried() ? V.whatif[3] : null) }),
  ],
  needs: () => ["insight"],
  say: () => {
    const t = tried();
    if (!t) return R.noplan;
    const { b, all, mine, have } = t,
      d = more(mine, all[0]);
    if (mine.lack) return `${nm(S.sel)} has ${few(mine, have)} for this plan.`;
    return d < 0.05
      ? `${b.here ? "" : "In the Grand Prix "}${nm(S.sel)} does best on ${told(mine)}.`
      : `${Told(mine)}, would cost ${nm(S.sel)} ${d.toFixed(1)} s more than the best plan.`;
  },
  r: (w, h, v) => {
    const t = tried();
    if (!t) return note(R.noplan);
    const { b, all, mine, have } = t,
      tall = h > 330,
      room = Math.max(1, Math.floor((h - (tall ? 170 : 0)) / 27)),
      // the one that is being tried is always among the rows that fit
      list = all.filter((p, i) => i < room - +(all.findIndex(q => q.mix == mine.mix) >= room) || p.mix == mine.mix),
      top = Math.max(mine.cost, ...all.map(p => p.cost)),
      big = (n: string, words: string) =>
        `<div><span class="big" style="font-size:${Math.min(40, w / 13).toFixed(1)}px;white-space:nowrap">${n}</span><br><span class="d">${words}</span></div>`,
      bar = (s: number, o: number) =>
        `<i style="width:${((s / top) * 100).toFixed(1)}%;background:currentColor;opacity:${o};border-radius:3px"></i>`;
    return (
      `<div style="position:absolute;inset:0;display:grid;grid-template-rows:${tall ? "auto auto " : ""}minmax(0,1fr)${tall ? " auto" : ""};gap:12px">` +
      (tall
        ? `<div style="display:grid;grid-template-columns:max-content max-content 1fr;gap:${w > 470 ? 24 : 14}px">${mine.lack ? big("–", few(mine, have)) : big(more(mine, all[0]).toFixed(1) + " s", "over the best plan")}${big(b.pit.toFixed(1) + " s", "for a stop here")}${b.past ? big(String(b.past[0]), `real or virtual safety car${b.past[0] == 1 ? "" : "s"} in ${plural(b.past[1], "race")} here`) : ""}</div>` +
          `<div class="d" style="display:flex;gap:18px;font-size:14px"><span>Seconds lost to</span>${[
            ["worn tyres", 0.38],
            ["stops", 0.9],
          ]
            .map(
              ([n, o]) =>
                `<span style="display:flex;align-items:center;gap:6px;color:var(--i)"><i style="width:13px;height:13px;border-radius:3px;background:currentColor;opacity:${o}"></i>${n}</span>`,
            )
            .join("")}</div>`
        : "") +
      `<div style="display:grid;grid-auto-rows:minmax(0,42px);min-height:0">${list
        .map(p => {
          const on = p.mix == mine.mix,
            q = on ? mine : p,
            d = more(q, all[0]),
            is = d < 0.05 ? "Best" : `+${d.toFixed(1)} s`;
          return `<button class="row${on ? " me" : ""}" data-ck="whatif" data-ci="0" data-cv="${p.mix + 1}" aria-pressed="${on}" aria-label="${Told(q)}: ${p.lack ? `${BY[S.sel].sn} has ${few(p, have)}` : d < 0.05 ? "the best plan" : `${d.toFixed(1)} s more than the best plan`}" style="grid-template-columns:80px ${w > 420 ? "62px " : ""}minmax(0,1fr) 62px"><span style="display:flex;gap:4px${p.lack ? ";opacity:.5" : ""}">${[...q.tyres].map(k => ty(k)).join("")}</span>${w > 420 ? `<span class="d">${q.stops.join(", ")}</span>` : ""}${p.lack ? `<span class="d" style="grid-column:span 2">${cap(few(p, have))}</span>` : `<span style="display:flex;gap:2px;height:13px">${bar(q.wear, 0.38)}${bar(q.pit, 0.9)}</span><span class="r">${is}</span>`}</button>`;
        })
        .join("")}</div>` +
      (tall
        ? `<p class="d" style="margin:0;font-size:14px">${
            v[3]
              ? `Over 2,000 simulated races, in which a stop under a safety car costs 39% less. This plan gets one in ${share_(mine.cheap)} of them.`
              : "For a dry race, from worn tyres and stops alone. It knows no traffic, and no tyre that suddenly gives up. Our model stops about five laps later than real teams do."
          }${b.most < b.laps ? ` A set may do ${b.most} laps at most in this race.` : ""}${have ? "" : " Every set counts as new."}</p>`
        : "") +
      "</div>"
    );
  },
  lap: 1,
};
