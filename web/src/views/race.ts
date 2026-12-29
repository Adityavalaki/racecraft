/* The screens about the race itself: who is where, the timing, the laps, the pedals, how it went, one driver, the pit wall. */
import * as FO from "../draw/forms";
import {
  BY,
  D,
  LEAD,
  N,
  O,
  R,
  S,
  TE,
  V,
  age,
  away,
  bests,
  clamp,
  doneLap,
  ended,
  fate,
  lap,
  laptel,
  me,
  mss,
  noTime,
  nth,
  plural,
  sec,
  spd,
  stints,
  tel,
  tyre,
  unit,
  type Place,
} from "../race/engine";
import type { Driver, Tel } from "../race/race";
import {
  $,
  CP,
  TY,
  behind,
  board,
  dl,
  drvDial,
  feed,
  heat,
  lapTicks,
  ln,
  mark,
  nm,
  pair,
  pick,
  rc,
  row,
  strip,
  svg,
  telLive,
  telem,
  turnName,
  two,
  tx,
  ty,
  inPart,
  untimed,
  type Dial,
  type Screen,
} from "./parts";

/** a choice that has a meaning only where somebody wins */
const racing = (q: Dial): Dial => Object.assign(q, { race: 1 as const });

export const timing: Screen = {
  n: "Timing",
  k: [
    pick("Show", ["Gaps", "Sectors", "Tyres"]),
    pick("Measure from", ["The leader", "Car ahead", "My driver"]),
    pick("Rows", ["Everyone", "Around me"]),
    null,
  ],
  say: () => {
    const o = me(),
      // after the flag a penalty can stand between two places: then the seconds say nothing
      a = o.i && (O[o.i - 1].gap ?? Infinity) <= (o.gap ?? -1) ? O[o.i - 1] : null,
      b = o.gap != null && !O[o.i + 1]?.out && (O[o.i + 1]?.gap ?? -1) >= o.gap ? O[o.i + 1] : null,
      g = o.gap ?? 0;
    return o.out || noTime(o)
      ? `${nm(S.sel)} ${o.out ? fate(o.d) : untimed(o)}.`
      : `${nm(S.sel)} is ${nth(o.i + 1)}${a ? `, ${sec(g - (a.gap ?? 0))} s behind ${a.d.sn}` : ""}${b ? `${a ? " and" : ","} ${sec((b.gap ?? 0) - g)} s ahead of ${b.d.sn}` : ""}.`;
  },
  r: (w, h, v) => {
    if (!v[0] && !v[2] && w >= 900 && h >= (D.length + 1) * 17) return board();
    const o0 = me(),
      sectors = bests(),
      from = clamp(o0.i - 4, 0, O.length - 9),
      a = v[2] ? O.slice(from, from + 9) : O,
      sm = w < 640 && innerWidth > 860,
      n = v[2] || innerWidth <= 860 || (w < 420 && h > 360) ? 1 : 2;
    return two(
      a.map(o => {
        const d = o.d,
          k = doneLap(o),
          g = behind(o, v[1]),
          head = `<span class="d">${o.i + 1}</span><span class="tm"></span><b>${(n > 1 && w < 860) || w < 420 ? d.c : d.sn}</b>`,
          last = k ? d.lt[k - 1] : null;
        if (v[0] == 0 && sm)
          return row(
            d,
            "16px 6px minmax(0,1fr) 52px 24px",
            `<span class="d">${o.i + 1}</span><span class="tm" style="width:6px"></span><b>${d.c}</b><span class="r">${g}</span>${ty(tyre(o), age(o) ?? "")}`,
          );
        if (v[0] == 0)
          return row(
            d,
            w < 420 ? "18px 6px minmax(0,1fr) 54px 70px 24px" : "22px 8px minmax(0,1fr) 76px 82px 26px",
            head +
              `<span class="r">${g}</span><span class="r d">${last ? mss(last) : ""}</span>${ty(tyre(o), age(o) ?? "")}`,
          );
        if (v[0] == 1)
          return row(
            d,
            "22px 8px minmax(0,1fr) repeat(3,58px)",
            head +
              ((k && d.s[k - 1]) || [])
                .map(
                  (x, q) =>
                    `<span style="text-align:center;border-radius:5px;padding:2px 0;font-weight:700;color:#0b0d0f;background:${mark(x, q, d.c, sectors)}">${x ? x.toFixed(1) : ""}</span>`,
                )
                .join(""),
          );
        const st = stints(d).filter(q => q[1] <= k + 1);
        return row(
          d,
          "22px 8px 74px minmax(0,1fr) 62px",
          head +
            `<span style="display:flex;gap:2px">${st.map(q => `<i style="height:14px;border-radius:3px;background:${TY[q[0]][1]};width:${((Math.min(q[2], k + 1) - q[1] + 1) / N) * 100}%"></i>`).join("")}</span><span class="r d">${plural(Math.max(0, st.length - 1), "stop")}</span>`,
        );
      }),
      n,
    );
  },
  fast: 1,
};

export const replay: Screen = {
  n: "Replay",
  k: [
    pick("Track", ["Plain", "Speed", "Pedals", "Height"], 1),
    pick("Names", ["None", "Two", "All"], 2),
    pick("Close fights", ["Off", "On"]),
  ],
  say: () => pair(S.sel, S.riv),
  r: (w, h) => timing.r(w, h, V.timing),
  fast: 1,
};

export const wall: Screen = {
  n: "Pit wall",
  k: [pick("Show", ["Race control", "Telemetry", "Order"])],
  fast: 1,
  say: () => pair(S.sel, S.riv),
  live: telLive,
  r: (w, h, v) => {
    const wide = w >= 860,
      H = h - (w < 340 ? 152 : w < 620 ? 104 : 58),
      box = (W: number, f: (w: number, h: number) => string) =>
        `<div style="width:${W}px;height:${H}px;position:relative">${f(W, H)}</div>`,
      parts: ((w: number, h: number) => string)[] = [
        feed,
        telem,
        (w, h) => timing.r(w, h, [0, 0, w < 420 && h <= 360 ? 1 : 0]),
      ];
    if (!wide) return strip(w) + box(w, parts[v[0]]);
    const a = Math.round((w - 56) * 0.3),
      b = w - 56 - a * 2;
    return strip(w) + `<div style="display:flex;gap:28px">${box(a, feed)}${box(b, telem)}${box(a, parts[2])}</div>`;
  },
};

export const trace: Screen = {
  n: "Trace",
  k: [
    racing(dl("From lap", 1, () => Math.max(1, N - 4), 1, 1)),
    racing(
      dl(
        "To lap",
        5,
        () => N,
        1,
        () => N,
      ),
    ),
    pick("Show", ["Gap", "Place", "Lap time"]),
    dl("Other cars", 0, 100, 10, 40, v => v + "%"),
  ],
  say: () => {
    const d = BY[S.sel],
      o = me(),
      low = Math.max(0, ...d.pos.map(Number)),
      all = ended() || (!S.hide && R.done),
      k = all ? d.last : doneLap(o);
    if (!d.run) return `${nm(S.sel)} ${fate(d)}.`;
    if (!R.race) {
      const best = Math.min(...d.good.filter(q => all || q[0] <= S.t).map(q => q[1]));
      return `${nm(S.sel)} ${best < Infinity ? `did ${plural(k, "lap")}, the best in ${mss(best)}` : untimed(o)}.`;
    }
    return !all
      ? k
        ? `${nm(S.sel)} after lap ${k}.`
        : `${nm(S.sel)} starts ${nth(d.grid)}.`
      : `${nm(S.sel)} started ${nth(d.grid)}${low > d.grid ? `, ran as low as ${nth(low)}` : ""} and ${d.out ? `stopped on lap ${d.last}` : `finished ${nth(d.fin)}`}.`;
  },
  r: (w, h, v) => {
    // laps, which a race has in common; else everybody's own laps by the clock
    const a = R.race ? Math.max(1, Math.min(v[0], v[1] - 3)) : 1,
      b = R.race ? v[1] : N,
      end = (d: Driver) =>
        Math.min(d.last, S.hide ? (R.race ? Math.min(b, lap() - 1) : d.T.findLastIndex(t => t <= S.t)) : b),
      far = Math.max(...D.map(end)),
      U = (u: number) => 34 + clamp(u) * (w - 34 - 66),
      X = (l: number, d?: Driver) => U(R.race || !d ? (l - a) / (b - a) : d.T[l] / TE),
      H = h - 24,
      val = (d: Driver, l: number) => {
        if (R.race) return v[2] == 0 ? d.T[l] - LEAD[l] : v[2] == 1 ? d.pos[l - 1] : d.lt[l - 1];
        const g = FO.gapEnd(d, l);
        return v[2] == 2 ? d.lt[l - 1] : g > 1e6 ? null : v[2] ? FO.PL[d.i][l] + 1 : g;
      };
    let lo = 9e9,
      hi = 0;
    for (const d of D)
      for (let l = a; l <= end(d); l++) {
        const q = val(d, l);
        if (q != null) {
          lo = Math.min(lo, q);
          hi = Math.max(hi, q);
        }
      }
    if (v[2] == 0) {
      lo = 0;
      hi = Math.min(hi, R.race ? 95 : 5);
    }
    if (v[2] == 2) {
      lo -= 1;
      hi = Math.min(hi, lo + (R.race ? 38 : 12)); // a lap behind the safety car still fits, a stop under a red flag does not
    }
    const Y = (q: number) => 8 + ((clamp(q, lo, hi) - lo) / (hi - lo || 1)) * (H - 16),
      tk =
        v[2] == 0
          ? R.race
            ? [0, 30, 60, 90]
            : [0, 1, 2, 3, 4, 5]
          : v[2] == 1
            ? [1, 5, 10, 15, 20]
            : [0, 10, 20, 30].map(q => Math.ceil(lo / 5) * 5 + q),
      names: [y: number, c: string][] = []; // at the end of the lines; the two you follow come last
    return svg(
      w,
      h,
      tk
        .filter(q => q >= lo && q <= hi)
        .map(q => `<path d="M34 ${Y(q)}H${w - 62}" stroke="var(--ln)"/>` + tx(28, Y(q) + 4, q, "end"))
        .join("") +
        (R.race
          ? lapTicks()
              .filter(l => l >= a && l <= b)
              .map(l => tx(X(l), h - 4, l == a ? "Lap " + l : l, "middle"))
          : [1, 2, 3, 4, 5, 6, 7, 8, 9]
              .map(k => k * ([10, 20, 30].find(m => ((w - 100) * m * 60) / TE > 40) ?? 30))
              .filter(m => m < TE / 60 - 2)
              .map((m, i) => tx(U((m * 60) / TE), h - 4, i ? m : m + " min", "middle"))
        ).join("") +
        [...D]
          .sort((x, y) => +(x.c == S.sel) - +(y.c == S.sel) || +(x.c == S.riv) - +(y.c == S.riv))
          .map(d => {
            const f = d.c == S.sel,
              e = d.c == S.riv,
              P: number[][] = [];
            for (let l = a; l <= end(d); l++) {
              const q = val(d, l);
              if (q != null) P.push([X(l, d), Y(q)]);
            }
            if (!P.length) return "";
            if (f || e || (v[3] > 30 && v[2] == 1 && end(d) > far - 4)) names.push([P[P.length - 1][1], d.c]);
            return (
              ln(P, f ? "var(--i)" : d.pc, f ? 5 : e ? 3.5 : 2, f || e ? 1 : v[3] / 100) +
              (f ? ln(P, d.pc, 2.2) : "") +
              d.pit
                .filter(l => l >= a && l <= end(d) && (f || e))
                .map(
                  l =>
                    `<circle cx="${X(l, d)}" cy="${Y(val(d, l) ?? lo)}" r="${f ? 5.5 : 4}" fill="var(--s)" stroke="${f ? "var(--i)" : d.pc}" stroke-width="2.5"/>`,
                )
                .join("")
            );
          })
          .join("") +
        names
          .reverse()
          .map(([y, c], i, all) => {
            const near = all.slice(0, i).find(q => Math.abs(q[0] - y) < 13);
            if (near && c != S.riv) return ""; // no room for it
            if (near) all[i][0] = y = near[0] + (y < near[0] || near[0] > H - 18 ? -13 : 13);
            return tx(w - 56, y + 4, c, "start", c == S.sel ? "hi" : "");
          })
          .join("") +
        `<path d="M${R.race ? X(clamp(lap() - 1, a, b)) : U(S.t / TE)} 0V${H}" stroke="var(--a)" stroke-width="2"/>`,
      "Race trace, lap by lap",
    );
  },
  lap: 1,
};

export const pedals: Screen = {
  n: "Pedals",
  k: [
    dl("Look at", 0, () => R.cor.length, 1, 0, turnName),
    dl("Window", 200, 1200, 100, 500, v => v + " m"),
    pick("Line", ["Speed", "Throttle", "Gear"]),
    drvDial("Against", "riv"),
  ],
  say: () => {
    const a = BY[S.sel].tel,
      b = BY[S.riv].tel;
    if (S.sel == S.riv) return "Pick a second driver to compare with.";
    if (!a || !b) return "No telemetry for this pair.";
    const d = a.time - b.time,
      // a car's pedals are known for its fastest lap with telemetry, which need not be its best one
      best = [S.sel, S.riv].every(c => Math.abs(Math.min(...BY[c].good.map(q => q[1])) - BY[c].tel!.time) < 0.0015),
      laps =
        R.race && a.lap == b.lap
          ? `On lap ${a.lap}`
          : best
            ? "Best lap against best lap"
            : `Lap ${a.lap} against lap ${b.lap}, the fastest with telemetry`;
    return `${laps}, ${nm(d < 0 ? S.sel : S.riv)} was ${Math.abs(d).toFixed(2)} s quicker than ${nm(d < 0 ? S.riv : S.sel)}.`;
  },
  r: (w, h, v) => {
    const A = BY[S.sel],
      Z = BY[S.riv],
      ta = A.tel,
      tz = Z.tel;
    if (!ta || !tz) return "";
    const c = v[0] ? R.cor[v[0] - 1][3] : 0,
      a = v[0] ? Math.max(0, c - v[1] * 0.55) : 0,
      b = v[0] ? Math.min(R.len, a + v[1]) : R.len,
      X = (m: number) => ((m - a) / (b - a)) * w,
      line = (["v", "th", "g"] as const)[v[2]],
      mx = [335, 104, 8.4][v[2]],
      mn = [60, -4, 0.6][v[2]],
      h1 = h * 0.56,
      h2 = h * 0.2,
      P = (T: Tel, K: "v" | "th" | "g", y0: number, hh: number, lo: number, hi: number) =>
        T[K].map((q, i) => [X((i / (T[K].length - 1)) * R.len), y0 + hh - ((q - lo) / (hi - lo)) * hh]).filter(
          p => p[0] > -60 && p[0] < w + 60,
        ),
      S_ = (T: Tel, m: number) => {
        const u = (m / R.len) * (T.t.length - 1),
          i = Math.min(T.t.length - 2, u | 0);
        return T.t[i] + (T.t[i + 1] - T.t[i]) * (u - i);
      };
    const dT = Array.from({ length: 120 }, (_, i) => {
        const m = a + ((b - a) * i) / 119;
        return [X(m), S_(ta, m) - S_(tz, m)];
      }),
      md = Math.max(0.08, ...dT.map(q => Math.abs(q[1]))),
      y2 = h1 + 30 + h2 / 2,
      yb = h - 34;
    const lane = (T: Tel, y: number, col: string) =>
      T.br
        .map((q, i) => {
          const x = X((i / (T.br.length - 1)) * R.len),
            x2 = X(((i + 1) / (T.br.length - 1)) * R.len);
          return x2 < 0 || x > w
            ? ""
            : rc(x, y + 14 - T.th[i] * 0.14, x2 - x + 0.6, T.th[i] * 0.14, col, 0, 0.9) +
                (q ? rc(x, y, x2 - x + 0.6, 14, CP.dn, 0) : "");
        })
        .join("");
    return (
      `<div style="position:absolute;inset:0;overflow:hidden">` +
      svg(
        w,
        h,
        R.cor
          .filter(q => q[3] >= a && q[3] <= b)
          .map(q => `<path d="M${X(q[3])} 16V${h}" stroke="var(--ln)"/>` + tx(X(q[3]), 12, q[0], "middle"))
          .join("") +
          ln(P(tz, line, 20, h1 - 20, mn, mx), A.team == Z.team ? "var(--i2)" : Z.pc, 3) +
          ln(P(ta, line, 20, h1 - 20, mn, mx), "var(--i)", 4) +
          `<path d="M${dT.map(q => q[0].toFixed(1) + " " + (y2 + ((q[1] / md) * h2) / 2).toFixed(1)).join("L")}L${w} ${y2}L0 ${y2}Z" fill="${A.pc}" fill-opacity=".8"/><path d="M0 ${y2}H${w}" stroke="var(--i3)"/>` +
          tx(4, y2 - h2 / 2 - 1, `Time against ${Z.sn}: above the line is quicker, up to ${md.toFixed(2)} s`) +
          lane(ta, yb, "var(--i)") +
          lane(tz, yb + 19, A.team == Z.team ? "var(--i2)" : Z.pc),
        "Two laps compared by distance",
      ) +
      "</div>"
    );
  },
};

const cardinal = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const review: Screen = {
  n: "Review",
  k: [drvDial("Driver", "sel"), pick("Colour by", ["Team", "Places gained"]), null, null],
  res: 1,
  needs: () => ["review"],
  say: () => {
    const d = BY[S.sel],
      n = R.review.find(q => q[0] == S.sel)?.[3] ?? 0,
      way = d.out
        ? `started ${nth(d.grid)} and stopped on lap ${d.last}`
        : d.grid != d.fin
          ? `went from ${nth(d.grid)} to ${nth(d.fin)}`
          : `started and finished ${nth(d.fin)}`;
    return !d.run
      ? `${nm(S.sel)} did not start.`
      : `${nm(S.sel)} ${way}${n ? `, with ${cardinal[n] || n} pass${n > 1 ? "es" : ""} on the track` : ""}.`;
  },
  r: (w, h, v) => {
    const W = w > 540 ? w * 0.62 : w,
      xs = [44, W * 0.42, W - 46],
      Y = (p: number) => 22 + ((p - 1) / (D.length - 1 || 1)) * (h - 34),
      g = (d: Driver) => d.grid - d.fin,
      r = R.review.find(q => q[0] == S.sel),
      d = BY[S.sel];
    return (
      `<div class="two" style="position:absolute;inset:0;grid-template-columns:${w > 540 ? "62% 1fr" : "1fr"}"><div>` +
      svg(
        W,
        h,
        tx(xs[0], 10, "Grid", "middle") +
          tx(xs[1], 10, "After lap 1", "middle") +
          tx(xs[2], 10, "Flag", "middle") +
          [...D]
            .sort((a, b) => +(a.c == S.sel) - +(b.c == S.sel))
            .map(q => {
              const a = Y(q.grid),
                b = Y(q.pos[0] ?? D.length),
                c = Y(q.fin),
                f = q.c == S.sel,
                col = v[1] ? heat(0.5 + g(q) / D.length) : q.pc,
                cv = (x: number, y: number, X: number, Y_: number) =>
                  `C${x + (X - x) * 0.45} ${y} ${x + (X - x) * 0.55} ${Y_} ${X} ${Y_}`;
              return (
                `<path d="M${xs[0]} ${a}${cv(xs[0], a, xs[1], b)}${cv(xs[1], b, xs[2], c)}" fill="none" stroke="${f ? "var(--i)" : col}" stroke-width="${f ? 7 : 2.6}" stroke-opacity="${f ? 1 : 0.62}"/>` +
                tx(xs[0] - 10, a + 4, q.grid, "end", f ? "hi" : "") +
                tx(xs[2] + 10, c + 4, q.c, "start", f ? "hi" : "")
              );
            })
            .join(""),
        "Places from the grid to the flag",
      ) +
      `</div>` +
      (w > 540 && r
        ? `<div style="display:grid;align-content:start;gap:14px;padding-top:8px"><div><span class="big">${g(d) > 0 ? "+" : g(d) < 0 ? "−" : ""}${Math.abs(g(d))}</span> <span class="d" style="font-size:16px">${Math.abs(g(d)) == 1 ? "place" : "places"}</span></div><div style="font-size:16px;line-height:1.55">${r[3]} made and ${r[4]} lost on the track<br>${plural(r[6], "place")} lost in the pit lane</div><div>${r[5].map(q => `<div class="row" style="grid-template-columns:78px 1fr;padding:8px 0"><b>Lap ${q[0]}</b><span class="d">${q[1] ? `Stop cost ${plural(q[1], "place")}` : "Stop cost nothing"}</span></div>`).join("")}</div></div>`
        : "") +
      "</div>"
    );
  },
};

/* where the dot of the lap being driven goes: the width of the lap, and a speed's height */
let DW = { w: 0, y: (v: number) => v };
export const driver: Screen = {
  n: "Driver",
  k: [drvDial("Driver", "sel"), dl("Laps shown", 5, 35, 5, 20), null, null],
  say: () => {
    const o = me(),
      a = age(o),
      on =
        tyre(o) == "?"
          ? ""
          : `, on ${TY[tyre(o)][0].toLowerCase()}s${a == null ? "" : ` with ${plural(a, "lap")} on them`}`;
    return o.out
      ? `${nm(S.sel, o.d.name)} ${fate(o.d)}.`
      : `${nm(S.sel, o.d.name)}, ${noTime(o) ? "no time" + inPart(o) : nth(o.i + 1)}${away(o.d) ? ", in the garage" : on}.`;
  },
  // each lap a dot in the colour of its tyre, the rival's laps as rings; under them the lap being driven, by distance
  r: (w, h, v) => {
    const d = BY[S.sel],
      e = BY[S.riv],
      k = doneLap(me()),
      a = Math.max(0, k - v[1]),
      wide = w > 540,
      top = wide ? (h < 330 ? h : Math.round(h * 0.55)) : Math.min(h, 228),
      lw = wide ? Math.max(214, Math.round(w * 0.33)) : w,
      W = wide ? w - lw - 22 : 0,
      q = d.lt.slice(a, k),
      n = q.length,
      ok = q.filter(v => v != null),
      low = Math.min(...ok),
      hi = Math.max(low + 3, Math.min(low + 13, Math.max(...ok))),
      st = hi - low > 8 ? 5 : hi - low > 4 ? 2 : 1,
      X = (i: number) => 56 + (n > 1 ? (i * (W - 70)) / (n - 1) : 0),
      Y = (t: number) => top - 32 - clamp((t - low) / (hi - low)) * (top - 88),
      r = clamp((W - 70) / Math.max(1, n - 1) / 2 - 2, 4, 7.5),
      y0 = top + 36,
      y1 = h - 26,
      y = (v: number) => y1 - clamp((v - 60) / 280) * (y1 - y0),
      T = laptel(d),
      Q = laptel(e),
      row_ = (x: number, X: number, Y: number) =>
        `<path d="M${x} ${Y}H${X}" stroke="var(--i3)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="0 9" opacity=".6"/>`,
      tr = (t: Tel, c: string, lw: number) =>
        ln(
          t.v.map((q, i) => [(i / (t.v.length - 1)) * G, y(q)]),
          c,
          lw,
        ),
      G = w - (wide ? 66 : 44);
    DW = { w: G, y };
    let s = "";
    if (W && ok.length) {
      for (let t = Math.ceil(low / st) * st; t <= hi; t += st)
        s +=
          row_(lw + 76, w, Y(t)) + tx(lw + 62, Y(t) + 4.5, `${(t / 60) | 0}:${String(t % 60).padStart(2, "0")}`, "end");
      const pt = (l: (number | null)[], f: (q: number[]) => string) =>
        l.map((t, i) => (t ? f([X(i) + lw + 22, Y(t), t, i]) : "")).join("");
      s +=
        pt(e.lt.slice(a, k), q =>
          q[2] > hi
            ? ""
            : `<circle cx="${q[0]}" cy="${q[1]}" r="${r * 0.62}" fill="none" stroke="${e.pc}" stroke-width="2"/>`,
        ) +
        pt(
          q,
          q =>
            `<circle cx="${q[0]}" cy="${q[1]}" r="${r}" fill="${q[2] == low ? CP.best : TY[d.tyre[a + q[3]]][1]}" opacity="${q[2] > hi ? 0.4 : 1}"/>` +
            ((q[3] % 5 == 0 && n - 1 - q[3] > 2) || q[3] == n - 1 ? tx(q[0], top - 6, a + q[3] + 1, "middle") : ""),
        );
      s +=
        tx(lw + 22, 13, `${n > 1 ? `Last ${n} laps` : "Last lap"}. Best <tspan style="fill:${CP.best}" font-weight="750">${mss(low)}</tspan>`) +
        `<circle cx="${w - e.sn.length * 7.6 - 14}" cy="8.5" r="4.5" fill="none" stroke="${e.pc}" stroke-width="2"/>` +
        tx(w, 13, e.sn, "end");
    } else if (W) s += tx(lw + 22, 13, me().out ? "No timed laps" : "Lap times start after lap 1");
    if (h - top > 110 && !T) s += tx(0, top + 18, d.tel ? "No telemetry for this lap" : "No telemetry from this car");
    else if (h - top > 110) {
      s += tx(0, top + 18, "Speed round this lap");
      for (const v of S.mph ? [60, 120, 180] : [100, 200, 300]) {
        const q = y(S.mph ? v / 0.6214 : v);
        s += row_(0, G, q) + tx(G + 12, q + 4.5, wide && v == (S.mph ? 180 : 300) ? `${v} ${unit()}` : v);
      }
      if (Q) s += tr(Q, e.pc, 2);
      s +=
        tr(T!, "var(--i)", 3.6) +
        `<rect id="dd" y="${y0 - 8}" width="${G + 3}" height="${y1 - y0 + 16}" fill="var(--s)" fill-opacity=".66"/>`;
      let l = -99;
      for (const c of R.cor) {
        const x = (c[3] / R.len) * G;
        if (x - l < 30) continue;
        s += tx(x, h - 4, c[0] == "1" ? "Turn 1" : c[0], "middle");
        l = x + (c[0] == "1" ? 16 : 0);
      }
      s += `<circle id="dm" r="9" fill="var(--a)" stroke="var(--s)" stroke-width="3"/>`;
    }
    return (
      svg(w, h, s, `Lap times and speed of ${d.name}`) +
      `<div style="position:absolute;left:0;top:0;width:${lw}px;height:${top - (h - top > 110 ? 14 : 0)}px;display:grid;align-content:space-between"><div><span id="dv" style="display:block;font:860 ${clamp(Math.round(top * 0.42), 60, 132)}px/.8 'Science Gothic',sans-serif;margin-left:-.03em">0</span><span class="d" style="display:block;margin-top:12px;font-size:16.5px">${unit()}, gear <b id="dg" style="color:var(--i)"></b></span></div><div style="display:grid;gap:7px"><div class="dots"><i><u id="dt"></u></i>Throttle</div><div class="dots b"><i><u id="db"></u></i>Brake</div></div><div id="dn" style="font-size:15.5px;line-height:1.45"></div></div>`
    );
  },
  live: t => {
    const d = BY[S.sel],
      T = tel(d, t),
      e = $("#dv");
    if (!e) return;
    e.textContent = T ? String(spd(T.v)) : "–";
    e.style.fontStretch = Math.round(62 + ((T?.v ?? 0) / 330) * 34) + "%";
    $("#dg")!.textContent = T ? String(T.g || 1) : "–";
    $("#dt")!.style.setProperty("--v", String(T?.th ?? 0));
    $("#db")!.style.setProperty("--v", String((T?.br ?? 0) * 100));
    const m = $("#dm"),
      rest = $("#dd");
    if (m && rest && T) {
      const x = T.s * DW.w;
      m.setAttribute("cx", x.toFixed(1));
      m.setAttribute("cy", DW.y(T.v).toFixed(1));
      rest.setAttribute("x", x.toFixed(1));
      rest.setAttribute("width", String(Math.max(0, DW.w + 3 - x)));
    }
    const o = me(),
      near = (q: Place | undefined, words: string, way: 1 | -1) => {
        const g = q?.gap == null || o.gap == null || q.out || o.out ? -1 : (q.gap - o.gap) * way;
        return q && g >= 0 ? `${q.d.sn} is ${sec(g)} s ${words}` : "";
      };
    $("#dn")!.innerHTML = [
      near(O[o.i - 1], R.race ? "ahead" : "faster", -1),
      near(O[o.i + 1], R.race ? "behind" : "slower", 1),
    ]
      .filter(Boolean)
      .join("<br>");
  },
  lap: 1,
};
