/* The screens about the season: the championship, the pit crews, teammates, the starts, and what was left in qualifying. */
import { BY, D, R, S, clamp, cum, fate, mss, nth, plural, roundN, secret, share_, sprinted } from "../race/engine";
import { champ, dl, drvDial, ln, nm, note, pcOf, pick, rc, spread, svg, teamN, tx, who, type Screen } from "./parts";

const rounds = () => R.rounds.length || 1;
export const standings: Screen = {
  n: "Standings",
  k: [
    dl(
      v => (sprinted(v) ? "After the sprint" : "After race " + v),
      1,
      rounds,
      1,
      rounds,
      v => R.rounds[v - 1] ?? "",
    ),
    pick("Show", ["Drivers", "Teams", "Title chances"]),
    pick("Lines", ["Points", "Behind the leader"]),
    null,
  ],
  res: 1,
  needs: v => [v[1] == 2 ? "title" : "standings"],
  say: v => {
    const c = S.sel;
    if (v[1] == 2) {
      const p = R.title.find(q => q[0] == c)?.[1] || 0;
      return `${nm(c)} is champion in ${p >= 1 ? "every one" : share_(p)} of ${R.sims.season.toLocaleString("en")} simulated seasons.`;
    }
    const a = champ(v),
      t = v[1] == 1,
      i = a.findIndex(q => (t ? q.s == teamN(BY[c].team) : q.c == c)),
      q = a[i];
    if (!q) return `${nm(c)} has no points yet.`;
    const x = nm(c, q.s),
      d = plural(Math.abs(q.p - a[i ? 0 : 1].p), "point"),
      r = `${R.rounds[v[0] - 1]} ${sprinted(v[0]) ? "sprint" : "GP"}`;
    return i
      ? `${x} is ${nth(i + 1)}, ${d} behind ${a[0].s} after the ${r}.`
      : `${x} leads by ${d} after the ${r}.`;
  },
  r: (w, h, v) => {
    if (v[1] == 2 && !R.title.length) return note("The title is decided.");
    if (v[1] == 2) {
      const rh = Math.min(64, (h - 54) / R.title.length),
        bw = w - 330;
      return svg(
        w,
        h,
        tx(0, 14, `${R.sims.season.toLocaleString("en")} simulated seasons, from before ${R.place}`) +
          R.title
            .map((q, i) => {
              const y = 40 + i * rh,
                d = who(q[0]),
                p = q[1] * 100;
              return (
                tx(0, y + rh / 2 + 5, d.sn, "start", "hi") +
                rc(110, y + rh * 0.2, bw, rh * 0.6, "var(--i)", 6, 0.08) +
                rc(110, y + rh * 0.2, Math.max(4, bw * q[1]), rh * 0.6, d.pc, 6) +
                tx(
                  120 + bw,
                  y + rh / 2 + 5,
                  p >= 100
                    ? "100%"
                    : p > 99.9
                      ? "over 99.9%"
                      : !p
                        ? "none"
                        : p < 0.1
                          ? "under 0.1%"
                          : p.toFixed(1) + "%",
                  "start",
                  "hi",
                ) +
                tx(w, y + rh / 2 + 5, `about ${q[2]} points`, "end")
              );
            })
            .join(""),
        "Chances to win the title",
      );
    }
    const a = champ(v);
    if (!a.length || !R.rounds.length) return note("Nobody has points yet. The table starts with the first race.");
    const t = a.slice(0, Math.max(6, Math.min(v[1] ? 11 : 12, Math.floor(h / 34)))),
      mx = t[0].p || 1,
      W = w > 540 ? w * 0.46 : w,
      rh = h / t.length,
      gw = w - W - 34,
      n = R.rounds.length - +secret(),
      X = (r: number) => 30 + ((r - 1) / (n - 1 || 1)) * (gw - (v[1] ? 112 : 84)),
      all = a.map(q => q.b.slice(0, n).map((_, i) => cum(q.b, i + 1))),
      top = all[0].map((_, i) => Math.max(...all.map(q => q[i]))),
      hi = v[2]
        ? Math.max(1, ...all.slice(0, 6).map(q => Math.max(...q.map((p, i) => top[i] - p))))
        : Math.max(...all.flat()),
      Y = (p: number, i: number) => (v[2] ? 12 + ((top[i] - p) / hi) * (h - 44) : h - 28 - (p / hi) * (h - 44));
    return (
      `<div class="two" style="position:absolute;inset:0;gap:34px;grid-template-columns:${w > 540 ? "46% 1fr" : "1fr"}"><div>` +
      svg(
        W,
        h,
        t
          .map((q, i) => {
            const y = i * rh,
              bh = Math.min(24, rh - 8);
            return (
              tx(0, y + rh / 2 + 5, i + 1) +
              tx(26, y + rh / 2 + 5, q.s, "start", "hi") +
              rc(136, y + (rh - bh) / 2, Math.max(4, (q.p / mx) * (W - 190)), bh, q.h, 5) +
              tx(144 + Math.max(4, (q.p / mx) * (W - 190)), y + rh / 2 + 5, q.p, "start", "hi")
            );
          })
          .join(""),
        "Championship table",
      ) +
      "</div>" +
      (w > 540
        ? "<div>" +
          svg(
            gw,
            h,
            a
              .slice(0, 10)
              .map((q, k) =>
                ln(
                  all[k].map((p, i) => [X(i + 1), Y(p, i)]),
                  q.h,
                  k < 3 ? 5 : 2.5,
                  k < 6 ? 1 : 0.5,
                ),
              )
              .join("") +
              spread(a.slice(0, 6).map((_, k) => Y(all[k][n - 1], n - 1) + 4))
                .map((y, k) => tx(X(n) + 9, y, a[k].c, "start", "hi"))
                .join("") +
              `<path d="M${X(v[0])} 0V${h - 24}" stroke="var(--a)" stroke-width="3"/>` +
              tx(clamp(X(v[0]), 26, gw - 70), h - 6, roundN(v[0]), "middle", "hi"),
            "Points through the season",
          ) +
          "</div>"
        : "") +
      "</div>"
    );
  },
};

const short = (team: string) => team.replace(" F1 Team", "");
export const crews: Screen = {
  n: "Pit crews",
  k: [
    dl(
      "Team",
      0,
      () => R.crews.length,
      1,
      0,
      v => (v ? short(R.crews[v - 1][0]) : "All"),
    ),
    dl("Hide stops over", 1, 12, 1, 6, v => "+" + v + " s"),
    null,
    null,
  ],
  needs: () => ["crews"],
  say: v => {
    const c = S.sel,
      q = v[0] ? R.crews[v[0] - 1] : (R.crews.find(t => t[0] == BY[c].team) ?? R.crews[0]);
    if (!q) return "No stops to compare yet this season.";
    return `${nm(c, short(q[0]))} ${Math.abs(q[2]) < 0.005 ? "is as quick as" : q[2] < 0 ? `is usually ${(-q[2]).toFixed(2)} s quicker than` : `usually takes ${q[2].toFixed(2)} s longer than`} the typical stop.`;
  },
  r: (w, h, v) => {
    if (!R.crews.length) return note("No stops to compare yet this season.");
    const rh = (h - 22) / R.crews.length,
      hi = v[1],
      X = (q: number) => 150 + ((q + 2.2) / (hi + 2.2)) * (w - 170);
    return svg(
      w,
      h,
      `<path d="M${X(0)} 0V${h - 22}" stroke="var(--i3)" stroke-dasharray="4 5"/>` +
        R.crews
          .map((t, i) => {
            const y = i * rh + rh / 2,
              on = !v[0] || v[0] - 1 == i;
            return (
              `<g opacity="${on ? 1 : 0.22}">` +
              tx(0, y + 5, short(t[0]).replace(" Racing", ""), "start", "hi") +
              rc(X(t[3]), y - rh * 0.3, X(t[4]) - X(t[3]), rh * 0.6, pcOf(t[1]), 6, 0.3) +
              t[5]
                .filter(q => q <= hi)
                .map(
                  (q, k) =>
                    `<circle cx="${X(Math.max(-2.1, q))}" cy="${y + Math.sin(k * 2.4) * rh * 0.2}" r="4.5" fill="${pcOf(t[1])}" stroke="var(--s)" stroke-width="1"/>`,
                )
                .join("") +
              rc(X(t[2]) - 2.5, y - rh * 0.38, 5, rh * 0.76, "var(--i)", 2.5) +
              "</g>"
            );
          })
          .join("") +
        tx(X(0), h - 4, "Typical stop", "middle") +
        tx(150, h - 4, "2 s quicker") +
        tx(w, h - 4, `${hi} s slower`, "end"),
      "Every stop this season, by crew",
    );
  },
};

export const mates: Screen = {
  n: "Teammates",
  res: 1,
  needs: () => ["mates"],
  k: [
    dl(
      "Team",
      0,
      () => Math.max(0, R.mates.length - 1),
      1,
      () =>
        Math.max(
          0,
          R.mates.findIndex(m => m[2].includes(S.sel)),
        ),
      v => (R.mates[v] ? short(R.mates[v][0]).replace(" Racing", "") : ""),
    ),
    pick("Judge by", ["Qualifying", "Race pace", "Results", "Points"]),
    null,
    null,
  ],
  say: v => {
    const m = R.mates[v[0]];
    if (!m) return "No teammates to compare yet this season.";
    const a = [m[3], m[5], m[7], m[8]][v[1]],
      i = a[1] > a[0] ? 1 : 0;
    return a[0] == a[1]
      ? `Nothing between ${nm(m[2][0], 0, 0)} and ${nm(m[2][1], 0, 0)}.`
      : `${nm(m[2][i], 0, 0)} leads ${nm(m[2][1 - i], 0, 0)} ${a[i]} to ${a[1 - i]} ${["in qualifying", "on race pace", "in race results", "on points"][v[1]]}.`;
  },
  r: (w, h, v) => {
    const m = R.mates[v[0]];
    if (!m) return note("No teammates to compare yet this season.");
    const a = [m[3], m[5], m[7], m[8]][v[1]],
      t = a[0] + a[1] || 1,
      col = pcOf(m[1]),
      q = m[9],
      bw = w / q.length,
      y = h * 0.72,
      mx = Math.max(0.3, ...q.map(x => Math.abs(x ?? 0)));
    return svg(
      w,
      h,
      `<text x="0" y="${h * 0.27}" class="big" style="font-size:${Math.min(120, h * 0.3)}px;fill:var(--i)">${a[0]}</text><text x="${w}" y="${h * 0.27}" text-anchor="end" class="big" style="font-size:${Math.min(120, h * 0.3)}px;fill:var(--i2)">${a[1]}</text>` +
        rc(0, h * 0.33, (w * a[0]) / t - 3, 20, col, 6) +
        rc((w * a[0]) / t + 3, h * 0.33, (w * a[1]) / t - 3, 20, "var(--i3)", 6) +
        `<text x="0" y="${h * 0.33 + 44}" class="hi" style="font-size:17px">${who(m[2][0]).name}</text><text x="${w}" y="${h * 0.33 + 44}" text-anchor="end" style="font-size:17px">${who(m[2][1]).name}</text>` +
        `<path d="M0 ${y}H${w}" stroke="var(--i3)"/>` +
        q
          .map((x, i) =>
            x == null
              ? ""
              : rc(
                  i * bw + 2,
                  x < 0 ? y - (Math.abs(x) / mx) * h * 0.17 : y,
                  bw - 4,
                  Math.max(2, (Math.abs(x) / mx) * h * 0.17),
                  x < 0 ? col : "var(--i3)",
                  3,
                ),
          )
          .join("") +
        tx(0, h - 4, "Qualifying gap, round by round. Up is " + who(m[2][0]).sn + ".") +
        tx(w, h - 4, "Biggest " + mx.toFixed(2) + " s", "end"),
      "Teammates compared",
    );
  },
};

/** the starts of the season so far, and where nobody races there are no others */
const all = (v: number[]) => !!v[0] || !R.race;
export const starts: Screen = {
  n: "Starts",
  k: [
    Object.assign(pick("Show", ["This race", "The season"]), { race: 1 as const }),
    pick("Season figure", ["Gained", "Against usual"]),
    null,
    null,
  ],
  needs: v => (all(v) ? ["starts"] : []),
  say: v => {
    const x = nm(S.sel);
    if (!all(v)) {
      const d = BY[S.sel],
        p = d.pos[0];
      if (p == null) return d.run ? `Nobody noted where ${x} was after lap 1.` : `${x} ${fate(d)}.`;
      const g = d.grid - p;
      return g
        ? `${x} ${g > 0 ? "made up" : "lost"} ${plural(Math.abs(g), "place")} on the first lap.`
        : `${x} kept ${nth(p)} place on the first lap.`;
    }
    const g = R.starts.find(q => q[0] == S.sel)?.[v[1] ? 3 : 2] ?? 0,
      n = Math.abs(g).toFixed(1);
    return Math.abs(g) < 0.05
      ? `${x} ${v[1] ? "starts as well as is usual from those slots" : "usually keeps the grid place at the start"}.`
      : v[1]
        ? `${x} gains ${n} ${g < 0 ? "fewer" : "more"} places a start than is usual from those slots.`
        : `${x} ${g < 0 ? "loses" : "gains"} ${n} places a start this season.`;
  },
  r: (w, h, v) => {
    if (!all(v)) {
      const a = D.flatMap(d => (d.pos[0] ? [{ d, p: d.pos[0] }] : [])).sort((x, y) => x.d.grid - y.d.grid),
        cw = w / a.length,
        two = cw < 32 ? 15 : 0, // the names stand in two rows where they would touch in one
        Y = (p: number) => 34 + ((p - 1) / (D.length - 1 || 1)) * (h - 62 - two);
      return svg(
        w,
        h,
        a
          .map(({ d, p }, i) => {
            const x = i * cw + cw / 2,
              b = Y(p),
              f = d.c == S.sel;
            return (
              `<path d="M${x} ${Y(d.grid)}V${b}" stroke="${d.pc}" stroke-width="${f ? 13 : 9}" stroke-linecap="round" stroke-opacity="${d.grid == p ? 0.5 : 0.95}"/><circle cx="${x}" cy="${b}" r="${f ? 9 : 6.5}" fill="${d.grid == p ? d.pc : "var(--i)"}" stroke="var(--s)" stroke-width="2"/>` +
              tx(x, h - 4 - (i % 2 ? two : 0), d.c, "middle", f ? "hi" : "")
            );
          })
          .join("") + tx(w, 14, "Top is first. The white end is the place after lap 1.", "end"),
        "From grid slot to place after lap 1",
      );
    }
    if (!R.starts.length) return note("No starts to compare yet this season.");
    const k = v[1] ? 3 : 2,
      a = [...R.starts].sort((x, y) => y[k] - x[k]).slice(0, 22),
      rh = h / 11,
      W = w / 2 - 16,
      mx = Math.max(...a.map(q => Math.abs(q[k]))) || 1;
    return svg(
      w,
      h,
      a
        .map((q, i) => {
          const X = i < 11 ? 0 : w / 2 + 16,
            y = (i % 11) * rh,
            g = q[k],
            c = X + W * 0.55,
            l = (Math.abs(g) / mx) * W * 0.36;
          return (
            tx(X, y + rh / 2 + 5, who(q[0]).sn, "start", "hi") +
            rc(g >= 0 ? c : c - l, y + rh * 0.2, Math.max(3, l), rh * 0.6, pcOf(q[1]), 5) +
            tx(g >= 0 ? c + l + 8 : c + 8, y + rh / 2 + 5, (g > 0 ? "+" : g < 0 ? "−" : "") + Math.abs(g).toFixed(1))
          );
        })
        .join(""),
      "Places gained at the start this season",
    );
  },
};

export const quali: Screen = {
  n: "Qualifying",
  k: [drvDial("Driver", "sel"), pick("Order by", ["Grid", "Time left"]), null, null],
  needs: () => ["quali"],
  say: () => {
    const q = R.quali.find(x => x[0] == S.sel),
      at = R.qualiAt && ` in ${R.qualiAt}`; // before this weekend's qualifying the last one is shown
    return !q || q[5] == null || !q[7]
      ? `No complete lap for ${nm(S.sel)}${at}.`
      : q[5] < 0.005
        ? `${nm(S.sel)} set all three best sectors on one lap${at}: no time left.`
        : `${nm(S.sel)} left ${q[5].toFixed(2)} s on the table${at}, ${q[5] - Math.max(...q[7]) < 0.005 ? "all" : "most"} of it in sector ${q[7].indexOf(Math.max(...q[7])) + 1}.`;
  },
  r: (w, h, v) => {
    const a = R.quali
        .filter(q => q[5] != null)
        .sort((x, y) => (v[1] ? (y[5] ?? 0) - (x[5] ?? 0) : (x[2] ?? 99) - (y[2] ?? 99))),
      half = Math.max(1, Math.ceil(a.length / 2)),
      rh = h / half,
      W = w / 2 - 20,
      left = a.map(q => q[5] ?? 0).sort((x, y) => x - y),
      mx = Math.max(0.9, left[Math.floor(a.length * 0.8)] ?? 0); // one lap thrown away must not squeeze the others
    if (!a.length) return note("Nobody set a complete lap.");
    return svg(
      w,
      h,
      a
        .map((q, i) => {
          const X = i < half ? 0 : w / 2 + 20,
            y = (i % half) * rh,
            f = q[0] == S.sel,
            rest = q[5] ?? 0,
            bw = W - 272,
            cs = ["var(--i)", "var(--i2)", "var(--i3)"];
          let x = X + 150;
          return (
            (f ? rc(X - 8, y, W + 16, rh - 2, "var(--i)", 7, 0.13) : "") +
            tx(X, y + rh / 2 + 5, q[2] ?? "") +
            tx(X + 26, y + rh / 2 + 5, who(q[0]).sn, "start", "hi") +
            (q[7] ?? [])
              .map((s, k) => {
                const l = Math.min(((s || 0) / mx) * bw, Math.max(0, X + 150 + bw - x)),
                  g = rc(
                    x,
                    y + rh * 0.22,
                    l,
                    rh * 0.56,
                    f
                      ? [
                          "var(--a)",
                          "color-mix(in oklab,var(--a),var(--i) 38%)",
                          "color-mix(in oklab,var(--a),var(--i) 70%)",
                        ][k]
                      : cs[k],
                    3,
                  );
                x += l + (l > 0 ? 1 : 0);
                return g;
              })
              .join("") +
            tx(x + 8, y + rh / 2 + 5, rest < 0.005 ? "perfect" : rest.toFixed(rest > mx ? 1 : 2) + " s") +
            tx(X + W, y + rh / 2 + 5, mss(q[3]), "end")
          );
        })
        .join(""),
      "Time left on the table in qualifying",
    );
  },
};
