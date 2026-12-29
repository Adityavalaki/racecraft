/* The screens for planning ahead: when to stop, how the tyres wear, who may win, what the stewards say. */
import {
  BY,
  D,
  N,
  O,
  R,
  S,
  age,
  cap,
  clamp,
  chance,
  doneLap,
  eachPlace,
  ended,
  fate,
  lap,
  me,
  nth,
  plan,
  plural,
  pos,
  rejoin,
  share_,
  stints,
  top,
  tyre,
} from "../race/engine";
import {
  TY,
  dl,
  heat,
  kind,
  kinds,
  lapTicks,
  ln,
  nm,
  note,
  pick,
  rc,
  svg,
  tx,
  ty,
  what,
  when,
  who,
  type Screen,
} from "./parts";

/** the tyres every driver has used, for whoever has no stop left: as many rows as can be read, around yours */
const used = (w: number, h: number) => {
  const l = lap(),
    n = clamp(Math.floor((h - 24) / 14), 1, O.length),
    first = clamp(pos(S.sel) - (n >> 1), 0, O.length - n),
    rh = (h - 24) / n,
    X = (q: number) => 58 + ((q - 1) / N) * (w - 66),
    f = clamp(Math.round(rh * 0.62), 12, 15);
  return svg(
    w,
    h,
    O.slice(first, first + n).map((o, i) => {
      const y = i * rh,
        m = o.d.c == S.sel;
      return (
        (m ? rc(0, y, w, rh - 1, "var(--s3)", 5) : "") +
        `<text x="8" y="${(y + rh / 2 + f * 0.33).toFixed(1)}" class="hi" style="font-size:${f}px">${o.d.c}</text>` +
        stints(o.d)
          .filter(s => s[1] <= l)
          .map(s =>
            rc(X(s[1]), y + rh * 0.24, X(Math.min(s[2], l) + 1) - X(s[1]) - 3, rh * 0.5, TY[s[0]][1], 3, m ? 1 : 0.82),
          )
          .join("")
      );
    }).join("") +
      tx(58, h - 3, "Lap 1") +
      lapTicks()
        .filter(q => q > 1 && q < l - 4)
        .map(q => tx(X(q), h - 3, q, "middle"))
        .join("") +
      (X(l + 1) - X(1) > 60 ? tx(X(l + 1) - 3, h - 3, l, "end") : ""),
    "The tyres every driver has used",
  );
};
export const strategy: Screen = {
  n: "Strategy",
  k: [
    dl(
      "Stop on lap",
      1,
      () => Math.max(1, N - 4),
      1,
      () => Math.round(N * 0.62),
      v => Math.max(v, Math.min(lap(), N - 4)), // a lap that is gone is no choice any more
    ),
    dl(
      "Time in the pits",
      18,
      32,
      0.5,
      () => clamp(Math.round((R.pitloss ?? 21.5) * 2) / 2, 18, 32),
      v => v.toFixed(1) + " s",
    ),
    pick("Show", ["My driver", "Whole field"]),
    null,
  ],
  needs: () => ["win"],
  say: () => {
    const c = plan(BY[S.sel]);
    if (!c && !ended() && !me().out && /[IW]/.test(tyre(me())))
      return `${nm(S.sel)} is on wet-weather tyres. The model plans dry stops only.`;
    if (!c && R.live && !me().out && me().d.pit.includes(doneLap(me())))
      return `${nm(S.sel)} has just stopped. The new tyres are known when this lap is done.`;
    if (!c || me().out) return `No stop left to plan for ${nm(S.sel)}.`;
    const now = c[5][0];
    if (c[3]) return `${nm(S.sel)} can go to the flag without another stop. One now would cost ${now.toFixed(1)} s.`;
    return now < 1
      ? `Now is as good as any: ${nm(S.sel)} loses under a second by stopping this lap.`
      : `Stay out, ${nm(S.sel)}. Lap ${c[1]} is cheapest, and stopping now costs ${now.toFixed(1)} s more.`;
  },
  r: (w, h, v) => {
    const l = lap();
    if (v[2]) {
      const a = O.filter(o => !o.out && plan(o.d)).slice(0, 20),
        rh = (h - 22) / a.length,
        X = (q: number) => 84 + ((q - l) / (N - l || 1)) * (w - 100);
      if (!a.length) return used(w, h);
      return svg(
        w,
        h,
        a
          .map((o, i) => {
            const c = plan(o.d)!,
              y = i * rh,
              f = o.d.c == S.sel;
            return (
              (f ? rc(0, y, w, rh - 1, "var(--i)", 5) : "") +
              `<text x="8" y="${y + rh / 2 + 5}" class="hi" style="${f ? "fill:var(--s)" : ""}">${o.d.c}</text>` +
              c[5]
                .map((q, k) =>
                  rc(
                    X(c[4] + k),
                    y + 3,
                    (w - 100) / (N - l || 1) - 1,
                    rh - 7,
                    heat(1 - Math.min(q, 12) / 12),
                    2,
                    q > 12 ? 0.18 : 0.92,
                  ),
                )
                .join("") +
              `<circle cx="${X(c[1]) + (w - 100) / (N - l || 1) / 2}" cy="${y + rh / 2 - 0.5}" r="4.5" fill="#0a0c0d" stroke="#fff" stroke-width="2"/>`
            );
          })
          .join("") +
          tx(84, h - 3, "Now, lap " + l) +
          tx(w, h - 3, "Red is cheap, blue is dear. The dot is the cheapest lap.", "end"),
        "What a stop costs each car on each lap",
      );
    }
    const c = plan(BY[S.sel]);
    if (!c || me().out) return used(w, h);
    const L = clamp(v[0], l, c[4] + c[5].length - 1),
      W = w > 540 ? w * 0.66 : w,
      mx = Math.min(26, Math.max(...c[5])) || 1,
      X = (q: number) => 8 + ((q - l) / (c[4] + c[5].length - 1 - l || 1)) * (W - 16),
      Y = (q: number) => h - 34 - (Math.min(q, mx) / mx) * (h - 64),
      pt = c[5].map((q, k) => [X(c[4] + k), Y(q)]),
      cost = c[5][L - c[4]] ?? 0,
      rj = rejoin(S.sel, v[1]),
      [from, to] = c[0];
    return (
      `<div class="two" style="position:absolute;inset:0;grid-template-columns:${w > 540 ? "66% 1fr" : "1fr"}"><div>` +
      svg(
        W,
        h,
        (c[3]
          ? tx(W / 2, 24, "No stop needed. This is what one would cost.", "middle")
          : rc(X(from), 6, X(to) - X(from), h - 40, "var(--i)", 8, 0.1) +
            tx(
              clamp((X(from) + X(to)) / 2, 90, W - 90),
              24,
              `Good window, lap${from < to ? `s ${from} to ${to}` : " " + from}`,
              "middle",
            )) +
          `<path d="M${pt.map(q => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L")}L${pt[pt.length - 1][0]} ${h - 30}L${pt[0][0]} ${h - 30}Z" fill="${BY[S.sel].pc}" fill-opacity=".28"/>` +
          ln(pt, "var(--i)", 4) +
          `<path d="M${X(L)} 34V${h - 30}" stroke="var(--a)" stroke-width="3"/><circle cx="${X(L)}" cy="${Y(cost)}" r="10" fill="var(--a)" stroke="var(--s)" stroke-width="3"/>` +
          [l, ...lapTicks().filter(q => q % 10 == 0 && X(q) - X(l) > 96)]
            .map(q => tx(X(q), h - 8, q == l ? "Now, lap " + q : q, q == l ? "start" : "middle"))
            .join(""),
        "Cost of stopping on each lap",
      ) +
      `</div>` +
      (w > 540
        ? `<div style="display:grid;align-content:start;gap:16px;padding-top:6px"><div><span class="d">Stopping on lap ${L}</span><br><span class="big" style="white-space:nowrap;font-stretch:${clamp(100 - ((cost < 9.95 ? 202 : 258) - (w * 0.34 - 28)) / 1.4, 50, 100) | 0}%">${cost < 0.05 ? "0.0" : "+" + cost.toFixed(1)}<span style="font-size:.4em"> s</span></span></div><div style="border-top:1px solid var(--ln);padding-top:14px;font-size:16px;line-height:1.5"><b style="font-size:19px">If ${BY[S.sel].sn} stops now</b><br>back out ${nth(rj.p)}${rj.ah ? `, ${(rj.g - rj.ah.gap).toFixed(1)} s behind ${rj.ah.d.sn}` : ""}${rj.be ? ` and ${(rj.be.gap - rj.g).toFixed(1)} s ahead of ${rj.be.d.sn}` : ""}.</div>${c[3] ? "" : `<div class="row" style="grid-template-columns:auto 1fr;border:0;padding:0">${ty(c[2][0])}<span>${TY[c[2][0]][0]}s fit best next</span></div>`}<p class="d" style="margin:0;font-size:14px">Our model stops about five laps later than real teams do.</p></div>`
        : "") +
      "</div>"
    );
  },
  lap: 1,
};

const DRY = [
  ["SOFT", "S"],
  ["MEDIUM", "M"],
  ["HARD", "H"],
];
/** seconds a lap a tyre has lost to wear after so many laps; null for tyres the model does not cover */
const wear = (k: string, laps: number) => {
  const g = R.deg[TY[k][0].toUpperCase()];
  return g ? (g[Math.min(laps, g.length) - 1] ?? 0) : null;
};
export const tyres: Screen = {
  n: "Tyres",
  k: [
    dl("Laps from now", 0, 20, 1, 0, v => (v ? "+" + v : "Now")),
    pick("Cars", ["Everyone", "Top ten", "My two"]),
    pick("Compound", ["All", "Soft", "Medium", "Hard"]),
    null,
  ],
  needs: () => ["insight"],
  say: v => {
    const o = me(),
      wet = (q: string) => /[IW]/.test(q),
      g = wear(tyre(o), (age(o) ?? 0) + v[0]);
    if (o.out) return `${nm(S.sel)} ${fate(o.d)}.`;
    if (g == null)
      return !wet(tyre(o))
        ? `Nobody measured the tyres ${nm(S.sel)} is on.`
        : `${O.every(q => q.out || wet(tyre(q))) ? "Everyone" : nm(S.sel)} is on wet-weather tyres. The wear model covers dry tyres only.`;
    return `${v[0] ? `In ${plural(v[0], "lap")}, ` : ""}${nm(S.sel)} ${v[0] ? "will lose" : "loses"} ${g.toFixed(1)} s a lap to a fresh set.`;
  },
  r: (w, h, v) => {
    const W = w > 540 ? w * 0.66 : w,
      K = DRY.filter(([n]) => R.deg[n]?.length),
      long = Math.max(...K.map(([n]) => R.deg[n].length)),
      high = Math.max(...K.flatMap(([n]) => R.deg[n])) * 1.185, // room above the worst for its name
      step = high > 1.4 ? 1 : 0.5,
      X = (a: number) => 40 + (a / long) * (W - 60),
      Y = (q: number) => h - 30 - (q / high) * (h - 54),
      car = O.filter(
        (o, i) => !o.out && (v[1] == 0 || (v[1] == 1 && i < 10) || (v[1] == 2 && (o.d.c == S.sel || o.d.c == S.riv))),
      );
    const set = R.sets[S.sel];
    return (
      `<div class="two" style="position:absolute;inset:0;grid-template-columns:${w > 540 ? "66% 1fr" : "1fr"}"><div>` +
      svg(
        W,
        h,
        [0, 1, 2, 3, 4, 5]
          .map(q => q * step)
          .filter(q => q < high)
          .map(q => `<path d="M40 ${Y(q)}H${W}" stroke="var(--ln)"/>` + tx(24, Y(q) + 4, q ? q + " s" : "0", "end"))
          .join("") +
          [10, 20, 30, 40, 50, 60]
            .filter(q => q <= long)
            .map(q => tx(X(q), h - 8, q + " laps", "middle"))
            .join("") +
          tx(40, h - 8, "New") +
          K.map(([n, k]) => {
            if (v[2] && DRY[v[2] - 1][0] != n) return "";
            const x = X(R.deg[n].length),
              over = n == "SOFT" || x + 68 > W; // the name stands over the end of the line, or beside it where there is room
            return (
              ln([[X(0), Y(0)], ...R.deg[n].map((q, j) => [X(j + 1), Y(q)])], k == "H" ? "var(--i)" : TY[k][1], 6) +
              tx(
                x + (over ? -6 : 8),
                Y(R.deg[n][R.deg[n].length - 1]) + (over ? -12 : n == "HARD" ? 0 : 14),
                TY[k][0],
                over ? "end" : "start",
                "hi",
              )
            );
          }).join("") +
          [...car]
            .sort((a, b) => +(a.d.c == S.sel) - +(b.d.c == S.sel))
            .map(o => {
              const d = o.d,
                a = Math.min(long, (age(o) ?? 0) + v[0]),
                g = wear(tyre(o), a);
              if (g == null) return "";
              const f = d.c == S.sel,
                y = Y(g);
              return `<g transform="translate(${X(a)} ${y})"><circle r="${f ? 13 : 8}" fill="${d.pc}" stroke="${f ? "var(--i)" : "var(--s)"}" stroke-width="${f ? 4 : 2}"/><circle r="${f ? 4 : 2.6}" fill="${d.two ? "#e8ff2a" : "#0a0a0a"}"/></g>`;
            })
            .join(""),
        "Tyre wear by age",
      ) +
      "</div>" +
      (w > 540 && set
        ? `<div style="display:grid;align-content:start;gap:12px;padding-top:4px"><b style="font-size:18px">Sets ${BY[S.sel].sn} had at the start</b>${DRY.map(
            ([n, k]) => {
              const q = set[n] || [0, []];
              return `<div class="row" style="grid-template-columns:76px 1fr;padding:9px 0"><span>${TY[k][0]}</span><span style="display:flex;gap:7px;flex-wrap:wrap">${Array(q[0]).fill(ty(k)).join("")}${q[1].map(a => `<span style="opacity:.75">${ty(k, a)}</span>`).join("")}${q[0] + q[1].length ? "" : '<span class="d">None left</span>'}</span></div>`;
            },
          ).join(
            "",
          )}<p class="d" style="margin:0;font-size:14px">An empty ring is a new set. A number is the laps already on it.</p></div>`
        : "") +
      "</div>"
    );
  },
  lap: 1,
};

export const prediction: Screen = {
  n: "Prediction",
  k: [
    dl(
      "Finish in the top",
      1,
      () => Math.max(1, D.length - 2),
      1,
      1,
      v => (top(v) == 1 ? "Win" : top(v)),
    ),
    pick("Drivers", ["Ten", "All"]),
    Object.assign(pick("Result", ["Hidden", "Shown"]), { race: 1 as const }),
    null,
  ],
  needs: () => ["prediction"],
  say: ([n]) => {
    const runs = R.sims.race.toLocaleString("en"),
      p = (c: string) => share_(chance(c, n));
    return top(n) == 1
      ? `${nm(S.sel)} won ${p(S.sel)} of ${runs} simulated races, ${nm(S.riv)} ${p(S.riv)}.`
      : `${nm(S.sel)} finished in the top ${top(n)} in ${p(S.sel)} of ${runs} simulated races.`;
  },
  r: (w, h, v) => {
    const a = R.pred
        .map((q): [string, number, number[], number[]] => [q[0], chance(q[0], v[0]), q[8], q.slice(5, 8) as number[]])
        .sort((x, y) => y[1] - x[1])
        .slice(0, v[1] ? 99 : 10),
      rh = (h - 20) / a.length,
      nar = w < 480,
      bw = w * (nar ? 0.42 : 0.3),
      x0 = 132 + bw + 70,
      cw = (w - x0) / (a[0][2].length || D.length),
      mx = a[0][1] || 1,
      made = R.foretold
        ? "Saved before the race."
        : `Worked out ${R.live ? "from what was known before the race" : "after the race, from what was known before it"}.`,
      ring = v[2] && !S.hide && R.race,
      last = eachPlace()
        ? ring && "The ring is where they finished."
        : `The bar holds 8 of 10 races${ring ? ", the ring is where they finished" : ""}.`;
    return svg(
      w,
      h,
      a
        .map(([c, p, f, [low, mid, high]], i) => {
          const d = who(c),
            y = i * rh,
            m = c == S.sel,
            bh = Math.min(26, rh - 5),
            yy = y + (rh - bh) / 2;
          return (
            (m ? rc(0, y, w, rh - 1, "var(--i)", 7, 0.13) : "") +
            tx(10, y + rh / 2 + 5, rh > 15 ? d.sn : c, "start", "hi") +
            rc(120, yy, Math.max(3, (p / mx) * bw), bh, d.pc, 5) +
            tx(
              132 + Math.max(3, (p / mx) * bw),
              y + rh / 2 + 5,
              p < 0.01 ? "under 1%" : Math.round(p * 100) + "%",
              "start",
              "hi",
            ) +
            (nar
              ? ""
              : !f.length
                ? rc(x0 + (low - 1) * cw, yy + bh * 0.25, (high - low + 1) * cw - 2, bh * 0.5, d.pc, 4, 0.45) +
                  rc(x0 + (mid - 1) * cw, yy, cw - 2, bh, d.pc, 3)
                : f
                    .map((q, k) =>
                      rc(x0 + k * cw, yy, cw - 2, bh, k < v[0] ? d.pc : "var(--i)", 2, clamp(0.05 + q * 2.4, 0, 1)),
                    )
                    .join("")) +
            (ring && !nar && BY[c]
              ? `<circle cx="${x0 + (BY[c].fin - 0.5) * cw}" cy="${y + rh / 2}" r="${Math.min(8, rh / 2 - 2)}" fill="none" stroke="var(--a)" stroke-width="3"/>`
              : "")
          );
        })
        .join("") +
        ((nar ? w : x0) > made.length * 6.6 ? tx(0, h - 3, made) : "") +
        (nar ? "" : tx(x0, h - 3, "First") + tx(w, h - 3, last ? "Last. " + last : "Last", "end")),
      "Chances for each driver",
    );
  },
};

export const stewards: Screen = {
  n: "Stewards",
  k: [
    pick("Show", ["Everything", "Rulings", "Flags"]),
    dl(
      "Driver",
      0,
      () => D.length,
      1,
      0,
      v => (v ? D[v - 1].sn : "Everyone"),
    ),
    dl("Scroll back", 0, 40, 1, 0, v => v || "Latest"),
    null,
  ],
  say: () => {
    const n = R.msg.filter(m => m[0] <= S.t && m[2] == "lap_deleted").length,
      u = R.msg.filter(m => m[0] <= S.t && m[2] == "under_investigation").length;
    return `${plural(n, "lap")} deleted and ${plural(u, "investigation")} so far.`;
  },
  r: (w, h, v) => {
    const a = R.msg
        .filter(
          m =>
            m[0] <= S.t &&
            (v[0] == 0 || (v[0] == 1 ? m[2] != "other" : m[5] || m[2] == "black_and_white")) &&
            (!v[1] || m[4].includes(D[v[1] - 1].c)),
        )
        .reverse(),
      k = Math.min(v[2], Math.max(0, a.length - 1)),
      n = Math.max(4, Math.floor(h / 46)),
      b = a.slice(k, k + n),
      m = b[0];
    if (!m) return note("Nothing yet for this choice.");
    const fl =
        m[5] == "CHEQUERED"
          ? "c"
          : /BLACK/.test(m[5] || "")
            ? "b"
            : /penalty/.test(m[2])
              ? "p"
              : m[2] == "lap_deleted"
                ? "x"
                : m[5] == "RED"
                  ? "p"
                  : /GREEN|CLEAR/.test(m[5] || "")
                    ? "g"
                    : /YELLOW/.test(m[5] || "") || /SAFETY CAR/.test(m[6])
                      ? "y"
                      : "",
      K = kind(m);
    return `<div class="two" style="position:absolute;inset:0;grid-template-columns:${w > 540 ? "56% 1fr" : "1fr"}"><div style="display:grid;grid-auto-rows:46px;align-content:start">${b.map((q, i) => `<div class="row ${i ? "" : "me"}" style="grid-template-columns:60px 50px minmax(0,1fr)"><span class="${i ? "d" : ""}">${when(q)}</span><b>${q[4][0] || ""}</b><span>${q[2] == "other" ? cap(q[6]) : kind(q) + (q[3] ? ", " + q[3].toLowerCase() : "")}</span></div>`).join("")}</div>${w > 540 ? `<div style="display:grid;align-content:start;gap:14px">${fl == "x" ? `<svg viewBox="0 0 200 90" style="width:min(230px,70%);height:auto"><rect x="3" y="8" width="194" height="70" rx="12" fill="none" stroke="var(--i)" stroke-width="5"/><text x="100" y="54" text-anchor="middle" style="font:760 30px 'Science Gothic';fill:var(--i)">${(m[6].match(/\d:\d\d\.\d+/) || ["Lap"])[0]}</text><path d="M18 68L182 18" stroke="#ff4a3d" stroke-width="9" stroke-linecap="round"/></svg>` : !fl ? "" : `<svg viewBox="0 0 200 120" style="width:min(230px,70%);height:auto"><path d="M14 6v112" stroke="var(--i)" stroke-width="7" stroke-linecap="round"/><path d="M18 10c40-14 62 16 104 2 20-7 40-6 64 0v62c-24-6-44-7-64 0-42 14-64-16-104-2z" fill="${{ y: "#ffd000", b: "#111", c: "#fff", p: "#ff4a3d", g: "#35c46a" }[fl]}" stroke="var(--i3)" stroke-width="1.5"/>${fl == "b" ? '<path d="M18 10c40-14 62 16 104 2 20-7 40-6 64 0L18 72z" fill="#fff"/>' : ""}</svg>`}<b style="font-size:24px;line-height:1.1">${K}${m[4].length ? ": " + m[4].map(c => (BY[c] ? BY[c].sn : c)).join(" and ") : ""}</b><span style="font-size:16px;line-height:1.5">${m[3] ? cap(m[3]) : m[2] == "other" ? cap(m[6]) : "An incident" + (m[6].match(/TURN \d+/)?.[0].replace("TURN", " at turn") ?? "")}.<br><span class="d">${what[kinds[m[2]] ?? kinds.other]}</span></span></div>` : ""}</div>`;
  },
  lap: 1,
};
