import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DriverTiming, Insight, LapSeries, LapTrace, PitWindows, RaceControlEvent, SessionInfo } from "../api";
import { sentence, tone } from "../panels/RaceControl";
import { DEFAULT_SETTINGS, speedIn } from "../settings";
import { ScreenView, type ScreenContext } from "./ScreenView";
import { SettingsScreen } from "./SettingsScreen";
import { titleChance } from "./StandingsScreen";
import { explain } from "./StewardsScreen";
import { leftText, spacedCorners } from "./QualifyingScreen";
import { placesText, stopSentence, stopText } from "./RaceReviewScreen";
import { places, startText } from "./StartsScreen";
import { costShade } from "./StrategyScreen";
import { chartReach, gapText, niceCeiling } from "./TeammatesScreen";
import { seriesFor } from "./TraceScreen";
import { barRows, paceRows } from "./TraceViews";
import { ageAtLost, lostAt } from "./TyresScreen";

/**
 * The screens, each given a session at a moment as the main window would.
 * What they must get right is what the data says, and never more: timing
 * colours as a timing screen uses them, nothing from after the clock, and
 * every estimate saying it is one.
 */

function driver(n: number, code: string, position: number, over: Partial<DriverTiming> = {}): DriverTiming {
  return {
    driver_number: n, abbreviation: code, team_name: "Team", team_color: "3671C6", position, status: "racing",
    laps_completed: 16, gap_to_leader_s: position === 1 ? null : position * 2, gap_text: position === 1 ? "" : `+${position * 2}.000`,
    interval_s: position === 1 ? null : 2, interval_text: position === 1 ? "" : "+2.000", laps_down: 0,
    last_lap_s: 92 + position / 10, best_lap_s: 91 + position / 10, is_session_best: false, is_personal_best: false,
    compound: "MEDIUM", tyre_life: 10 + position, laps_in_stint: 10, stops: 0, sectors: [], penalties: null, ...over,
  };
}

const info = {
  session: { event_name: "Azerbaijan Grand Prix", session_name: "Race", location: "Baku", circuit_rotation_deg: 0, round: 15 },
  t_start: 1000, t_end: 7000, total_laps: 51,
  drivers: [{ driver_number: 63, abbreviation: "RUS", full_name: "George Russell", team_name: "Mercedes", team_color: "00D7B6",
              grid_position: 2, position: 1, classified_position: "1", status: "Finished" },
            { driver_number: 3, abbreviation: "VER", full_name: "Max Verstappen", team_name: "Red Bull", team_color: "4781D7",
              grid_position: 1, position: 2, classified_position: "2", status: "Finished" }],
  outline: [], bounds: {}, has_position_data: false,
  track_status: [{ t: 1000, status: "1" }, { t: 2000, status: "4" }, { t: 2300, status: "1" }, { t: 6000, status: "4" }, { t: 6200, status: "1" }],
} as unknown as SessionInfo;

const series = (n: number, code: string, gaps: number[], compounds: string[]): LapSeries => ({
  driver_number: n, abbreviation: code, team_color: "777777", laps: gaps.map((_, i) => i + 1),
  gap_to_leader_s: gaps, position: gaps.map(() => (n === 63 ? 1 : 2)), lap_time_s: gaps.map(() => 92),
  compound: compounds, pit_in: gaps.map(() => false),
});

function context(over: Partial<ScreenContext> = {}): ScreenContext {
  const drivers = [
    driver(63, "RUS", 1, { best_lap_s: 92.1, sectors: [{ sector: 1, seconds: 30.1, state: "session_best" },
                                                              { sector: 2, seconds: 40.2, state: "personal_best" },
                                                              { sector: 3, seconds: 22.3, state: "normal" }] }),
    driver(3, "VER", 2, { overtake: "eligible", best_lap_s: 90.5, is_session_best: true }),
  ];
  return {
    session: "2026_15_R", t: 3000, info,
    state: { t: 3000, leader_lap: 16, drivers, cars: {}, best_sectors: [], ideal_lap_s: null, track_status: null, weather: null } as never,
    laps: [series(63, "RUS", [0, 0, 0, 0], ["MEDIUM", "MEDIUM", "HARD", "HARD"]), series(3, "VER", [1, 1.5, 2, 2.4], ["SOFT", "SOFT", "SOFT", "SOFT"])],
    crossings: { laps: [1, 2, 3, 4], t: [1500, 2200, 2900, 3600] },
    selected: [], onSelect: vi.fn(), onSelectLap: vi.fn(), insight: null, insightError: null,
    actualStops: null, sessionBest: null, stewards: [], trackLog: [], driverCodes: { 63: "RUS", 3: "VER" },
    ...over,
  };
}

function serve(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => {
    const hit = Object.keys(routes).find((prefix) => url.includes(prefix));
    return { ok: hit !== undefined, status: hit ? 200 : 404, statusText: "x",
             json: async () => (hit ? routes[hit] : { detail: "not here" }) } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the timing tower", () => {
  it("colours times as a timing screen does, and marks the overtake window", () => {
    const { container } = render(<ScreenView id="tower" ctx={context()} />);
    const rus = container.querySelectorAll(".tower-table tbody tr")[0] as HTMLElement;
    const segs = Array.from(rus.querySelectorAll(".seg")).map((s) => s.className);
    expect(segs.some((c) => c.includes("is-purple"))).toBe(true);       // S1, fastest of everyone
    expect(segs.some((c) => c.includes("is-yellow"))).toBe(true);       // S3, slower than their best
    expect(rus.querySelector(".strong.is-green")).not.toBeNull();       // last lap, a personal best
    const ver = container.querySelectorAll(".tower-table tbody tr")[1] as HTMLElement;
    expect(ver.querySelector(".strong.is-purple")).toBeNull();          // the fastest lap of all, but laps ago
    expect(within(container.querySelectorAll(".tower-table tbody tr")[1] as HTMLElement).getByText("Overtake on")).toBeDefined();
  });

  it("measures gaps to the followed driver on request, and follows a driver on a click", () => {
    const ctx = { ...context(), selected: [3] };
    const { container } = render(<ScreenView id="tower" ctx={ctx} />);
    fireEvent.click(screen.getByRole("radio", { name: "Gap to selected" }));
    const gaps = () => Array.from(container.querySelectorAll(".tower-table tbody tr")).map((r) => r.querySelectorAll("td")[2]?.textContent);
    expect(screen.getByRole("columnheader", { name: "To VER" })).toBeDefined();
    expect(gaps()).toContain("Ref");
    fireEvent.click(screen.getByRole("button", { name: "RUS" }));
    expect(ctx.onSelect).toHaveBeenCalledWith(63);
  });
});

describe("the race trace", () => {
  it("measures intervals against whoever was a place ahead on that lap", () => {
    const values = seriesFor(context().laps, "interval");
    expect(values.get(3)!.get(4)).toBeCloseTo(2.4);
    expect(values.get(63)).toBeUndefined();                              // the leader has no one ahead
  });

  it("shades only the safety cars that have happened by the clock", () => {
    const { container } = render(<ScreenView id="trace" ctx={context({ t: 3000 })} />);
    const rects = Array.from(container.querySelectorAll(".trace-canvas rect"))
      .filter((r) => (r.getAttribute("fill") ?? "").includes("255, 162, 58"));
    expect(rects).toHaveLength(1);                                       // the lap-2 one; not the one at t=6000
  });

  it("jumps the clock to a lap clicked on the chart", () => {
    const ctx = context();
    const { container } = render(<ScreenView id="trace" ctx={ctx} />);
    const svg = container.querySelector(".trace-canvas svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({ left: 0, width: 500, top: 0, height: 440 } as DOMRect);
    fireEvent.click(svg, { clientX: 250 });
    expect(ctx.onSelectLap).toHaveBeenCalledWith(9);                     // halfway through the 16 laps run so far
  });
});

describe("the stewards", () => {
  const penalty: RaceControlEvent = { t: 2500, lap: 9, kind: "time_penalty", seconds: 5, reason: "TRACK LIMITS", cars: [3],
    incident: null, stewards: true, topic: "stewards", message: "FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 3 (VER) - TRACK LIMITS" };
  const sc: RaceControlEvent = { t: 2000, lap: 8, kind: "other", seconds: null, reason: null, cars: [], incident: null,
    stewards: false, topic: "track", message: "SAFETY CAR DEPLOYED" };

  it("explains a verdict in plain words, from what kind it is", () => {
    const what = explain(penalty, "VER");
    expect(what.title).toBe("VER, track limits");
    expect(what.body).toMatch(/5-second penalty/);
    expect(what.effect).toBe("5 s added");
    expect(explain(sc, "").effect).toMatch(/stop is cheaper/);
  });

  it("filters to incidents or the track, and explains the newest by default", () => {
    render(<ScreenView id="stewards" ctx={context({ stewards: [penalty], trackLog: [sc] })} />);
    expect(screen.getByText(/served at the next stop/)).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Track" }));
    const list = within(screen.getByRole("region", { name: "Incidents" }));
    expect(list.getByText("Safety car deployed")).toBeDefined();
    expect(list.queryByText(/track limits/i)).toBeNull();
  });
});

describe("race control's words", () => {
  it("reads capitals as a sentence, keeping acronyms and driver codes", () => {
    expect(sentence("DRS ENABLED")).toBe("DRS enabled");
    expect(sentence("INCIDENT INVOLVING CAR 55 (SAI) NOTED")).toBe("Incident involving car 55 (SAI) noted");
  });

  it("colours a message by what kind of news it is", () => {
    const track = (message: string) => ({ t: 0, lap: 1, kind: "other", seconds: null, reason: null, cars: [], incident: null,
                                          stewards: false, topic: "track" as const, message });
    expect(tone(track("RED FLAG"))).toBe("red");
    expect(tone(track("VIRTUAL SAFETY CAR DEPLOYED"))).toBe("amber");
    expect(tone(track("GREEN LIGHT - PIT EXIT OPEN"))).toBe("green");
  });
});

describe("the tyres", () => {
  const curve = { compound: "MEDIUM", observed_to_age: 20,
                  points: [0, 10, 20, 30].map((age) => ({ age, model_s: age * 0.05, model_unscaled_s: age * 0.04,
                                                          observed_s: age <= 20 ? age * 0.06 : null, laps: 5 })) };

  it("reads time lost, and the age at a second lost, off the model's curve", () => {
    expect(lostAt(curve, 15)).toBeCloseTo(0.75);
    expect(ageAtLost(curve)).toBe(20);
    expect(lostAt(undefined, 10)).toBeNull();
  });

  it("puts every car on the curve, and shows what the race did only when asked", () => {
    const insight = { degradation_curve: [curve], compound_offset_s: { MEDIUM: 0.3 }, fitted_on_count: 14,
                      compounds: null, observed_unavailable: undefined, scale: 1.5 } as unknown as Insight;
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    const { container } = render(<ScreenView id="tyres" ctx={context({ insight })} />);
    const rows = Array.from(container.querySelectorAll(".tyres-row:not(.is-head)"));
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("+0.55 s");                  // RUS, 11 laps on mediums
    expect(rows[0]!.textContent).toContain("9 laps");                    // to a second lost at age 20
    expect(screen.getByText("1 s lost by lap 20 · 2 cars on it")).toBeDefined();
    // What this race's laps did is hindsight: dots only when asked for.
    const dots = () => container.querySelectorAll(".tyres-dot").length;
    expect(dots()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "What this race did" }));
    expect(dots()).toBe(3);
  });
});

describe("the strategy", () => {
  const windows: PitWindows = {
    session_key: "2026_15_R", t: 3000, lap: 16, total_laps: 51,
    model: { degradation: {}, compound_offset_s: {}, pit_loss_s: 21, pit_spread_s: 1, fitted_on_count: 14, held_out: true },
    cars: [
      { driver_number: 63, abbreviation: "RUS", team_color: "00D7B6", position: 1, status: "racing", compound: "MEDIUM", age: 18,
        laps_completed: 16, stops: 0, used: ["MEDIUM"],
        window: { laps_until: 10, window: [20, 31], most_likely_lap: 26, next_compound: "HARD", no_stop: false,
                  costs: [[16, 6.5], [20, 2.0], [26, 0], [31, 2.0], [40, 9.1]] } },
      { driver_number: 3, abbreviation: "VER", team_color: "4781D7", position: 2, status: "racing", compound: "SOFT", age: 16,
        laps_completed: 16, stops: 0, used: ["SOFT"], window: null },
    ],
    undercuts: [{ chaser: 3, target: 63, gap_s: 0.893, gain_s: 0.885, chance: 0.498, fresh_compound: "MEDIUM" }],
    notes: ["windows", "undercut: the out-lap is not modelled"],
  };

  it("shows the selected car's window, where it rejoins, who can undercut it, and the stints with the plan", async () => {
    const fetchMock = serve({ "/pit-windows": windows });
    render(<ScreenView id="strategy" ctx={context({ selected: [63] })} />);
    expect(await screen.findByText("L20–L31")).toBeDefined();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/sessions/2026_15_R/pit-windows?t=3000.00");
    // VER, 4 s behind, can undercut: the model's chance is on the tile.
    expect(screen.getByText("VER +0.9")).toBeDefined();
    expect(screen.getByText("50% chance stopping first gets the place")).toBeDefined();
    // The leader stopping for 21 s falls behind VER (4 s back): P1 to P2.
    expect(screen.getByText("P1 → P2")).toBeDefined();
    expect(screen.getByText("RUS is P1. Pitting this lap costs 21.0 s, so RUS would rejoin P2, 17.0 s behind VER.")).toBeDefined();
    // The pit-loss choices are the model's figure and its spread either side.
    fireEvent.click(screen.getByRole("radio", { name: "20.0 s" }));
    expect(screen.getByText(/costs 20\.0 s, so RUS would rejoin P2, 16\.0 s behind VER/)).toBeDefined();
    // RUS: mediums then hards so far as bars; the rest of the race as the cost strip (D-033), the cheapest lap ticked.
    const rus = screen.getByRole("button", { name: /RUS/, pressed: true });
    expect(Array.from(rus.querySelectorAll(".strat-stint")).map((s) => s.getAttribute("title"))).toEqual(
      ["medium, laps 1–2", "hard, laps 3–4"]);
    expect(Array.from(rus.querySelectorAll(".strat-cost")).map((s) => s.getAttribute("title"))).toEqual(
      ["stop on lap 16: +6.5 s", "stop on lap 20: +2.0 s", "stop on lap 26: the cheapest", "stop on lap 31: +2.0 s", "stop on lap 40: +9.1 s"]);
    expect(rus.querySelector(".strat-best")?.getAttribute("title")).toBe("cheapest stop: lap 26, onto hard");
    // Brightest where cheapest, faint past 8 s.
    expect(costShade(0)).toBe(1);
    expect(costShade(4)).toBe(0.5);
    expect(costShade(20)).toBe(0.08);
    // VER has no window from the model: picking it says so rather than inventing one.
    fireEvent.click(screen.getByRole("button", { name: /VER/ }));
    expect(screen.getByText("out, or no wear model for this tyre")).toBeDefined();
    expect(screen.getByText(/out-lap is not modelled/)).toBeDefined();
  });

  it("asks again after a stop, not only when the leader starts a lap", async () => {
    const fetchMock = serve({ "/pit-windows": windows });
    const { rerender } = render(<ScreenView id="strategy" ctx={context()} />);
    await screen.findByText("L20–L31");
    const stopped = context();
    stopped.state!.drivers[1]!.stops = 1;
    rerender(<ScreenView id="strategy" ctx={stopped} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

describe("pedals and speed", () => {
  const lap = (n: number, code: string, braking: [number, number]): LapTrace => {
    const distance = Array.from({ length: 200 }, (_, i) => i * 5);
    const brake = distance.map((d) => d >= braking[0] && d < braking[1]);
    return {
      driver_number: n, abbreviation: code, lap: 16, lap_time_s: 60, compound: "MEDIUM", tyre_life: 10, start_t: 0,
      length_m: 1000, step_m: 5, distance, t: distance.map((d) => d / 16.6),
      speed: brake.map((b) => (b ? 120 : 280)), throttle: brake.map((b) => (b ? 0 : 100)), brake,
      gear: brake.map((b) => (b ? 3 : 8)), x: distance.map((d) => d), y: distance.map(() => 0),
      brake_zones: [{ start_m: braking[0], end_m: braking[1], duration_s: 2, entry_speed: 280, min_speed: 120 }],
      corners: [{ number: 1, letter: null, distance: 520 }],
      summary: { top_speed: 280, min_speed: 120, full_throttle_share: 0.9, braking_share: 0.1, brake_zones: 1 },
    };
  };

  it("lays two laps over each other, and lists each corner against the reference", async () => {
    serve({ "/compare": { subject: lap(63, "RUS", [500, 600]), reference: lap(3, "VER", [480, 600]),
                          delta: { distance: lap(63, "RUS", [0, 0]).distance, delta_s: Array(200).fill(-0.1), final_s: -0.1 } } });
    render(<ScreenView id="pedals" ctx={context()} />);
    const corners = within(await screen.findByRole("region", { name: "Corners" }));
    const cells = [...corners.getAllByRole("row")[1]!.querySelectorAll("th, td")].map((c) => c.textContent);
    // Turn, both slowest points, the time through it, where each began braking.
    expect(cells).toEqual(["T1", "120", "120", "±0.00", "500", "480"]);
    const rus = corners.getAllByRole("row")[1]!.querySelectorAll("td")[3]!;
    expect(rus.classList.contains("is-strong")).toBe(true);            // RUS braked 20 m later than VER: the braver entry
    expect(screen.getByText("RUS by 0.100")).toBeDefined();               // the gap, in the figures over the traces
  });

  it("moves the cursor through every trace, and swaps subject and reference", async () => {
    const fetchMock = serve({ "/compare": { subject: lap(63, "RUS", [500, 600]), reference: lap(3, "VER", [480, 600]),
                                            delta: { distance: [0], delta_s: [0], final_s: 0 } } });
    render(<ScreenView id="pedals" ctx={context()} />);
    const slider = await screen.findByRole("slider", { name: /cursor position/i });
    fireEvent.change(slider, { target: { value: "550" } });
    expect(screen.getAllByText("BRAKE")).toHaveLength(2);                // both on the brake at 550 m, one pedal row each
    fireEvent.click(screen.getByRole("button", { name: /swap subject and reference/i }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes("driver=3&ref=63"))).toBe(true));
  });
});

describe("settings", () => {
  it("changes units, density and the map, and shows them in the preview", () => {
    const update = vi.fn();
    render(<SettingsScreen settings={DEFAULT_SETTINGS} update={update} onSynced={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Imperial" }));
    expect(update).toHaveBeenCalledWith({ units: "imperial" });
    fireEvent.click(screen.getByRole("switch", { name: "Driver codes on cars" }));
    expect(update).toHaveBeenCalledWith({ names: true });
    expect(screen.getByText("312 km/h")).toBeDefined();
  });

  it("says which version this is, and where to report a mistake", () => {
    serve({});
    render(<SettingsScreen settings={DEFAULT_SETTINGS} update={vi.fn()} onSynced={vi.fn()} />);
    expect(screen.getByLabelText("About").textContent).toMatch(/Version \d+\.\d+\.\d+\./);
    expect(screen.getByRole("link", { name: "Report a mistake or an idea" }).getAttribute("href")).toContain("/issues/new/choose");
  });

  it("converts speed for imperial", () => {
    expect(speedIn(320, "imperial")).toEqual({ value: "199", unit: "mph" });
    expect(speedIn(null, "metric").value).toBe("—");
  });
});

describe("StandingsScreen", () => {
  const table = (moment: "before" | "after") => ({
    year: 2026, moment, races: moment === "before" ? 14 : 15, sprints: 5,
    last: { round: 15, event_name: "Azerbaijan Grand Prix", session: moment === "before" ? "sprint" : "Grand Prix" },
    drivers: [
      { position: 1, driver_number: 63, abbreviation: "RUS", full_name: "George Russell", team_name: "Mercedes",
        team_color: "00D7B6", points: 238, gap: 0, wins: 3, podiums: 8, sprint_wins: 1, change: 1, points_by_round: [100, 138],
        form: [{ round: 14, event_name: "Italian Grand Prix", position: 1, status: null },
               { round: 15, event_name: "Azerbaijan Grand Prix", position: null, status: "R" }] },
      { position: 2, driver_number: 3, abbreviation: "VER", full_name: "Max Verstappen", team_name: "Red Bull Racing",
        team_color: "4781D7", points: 213, gap: 25, wins: 2, podiums: 9, sprint_wins: 0, change: -1, points_by_round: [113, 100], form: [] },
    ],
    rounds: [{ round: 14, event_name: "Italian Grand Prix" }, { round: 15, event_name: "Azerbaijan Grand Prix" }],
    constructors: [
      { position: 1, team: "Mercedes", team_color: "00D7B6", points: 573, gap: 0, wins: 11, podiums: 22,
        drivers: [{ abbreviation: "ANT", points: 335 }, { abbreviation: "RUS", points: 238 }] },
      { position: 2, team: "Red Bull Racing", team_color: "4781D7", points: 324, gap: 249, wins: 2, podiums: 10,
        drivers: [{ abbreviation: "VER", points: 213 }, { abbreviation: "LAW", points: 14 }] },
    ],
    notes: ["Singapore Grand Prix sprint: the feed sent no points, so they are worked out from the classified positions"],
  });

  const odds = {
    year: 2026, moment: "before", runs: 10000,
    notes: ["pace comes from the 5 of 15 Grands Prix downloaded here, so these odds are less sure than the points",
            "Singapore Grand Prix sprint: the feed sent no points, so they are worked out from the classified positions"],
    remaining: [{ round: 16, event_name: "Bahrain Grand Prix", session: "Grand Prix" },
                { round: 17, event_name: "Singapore Grand Prix", session: "sprint" }],
    drivers: [{ abbreviation: "RUS", driver_number: 63, points: 238, title: 0.82, expected_points: 270, p10: 250, p90: 290, max_points: 271, alive: true },
              { abbreviation: "VER", driver_number: 3, points: 213, title: 0, expected_points: 230, p10: 215, p90: 245, max_points: 246, alive: true }],
    constructors: [{ team: "Mercedes", points: 573, title: 0.999, expected_points: 610, max_points: 631, alive: true },
                   { team: "Red Bull Racing", points: 324, title: 0, expected_points: 350, max_points: 382, alive: false }],
    second_opinion: { RUS: 0.74, VER: 0.03 },
  };

  it("shows both championships as they stood going into the session, and after it on request", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      ({ ok: true, json: async () => (url.includes("/title") ? { ...odds, moment: url.endsWith("moment=after") ? "after" : "before" } : table(url.endsWith("moment=after") ? "after" : "before")) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const onSelect = vi.fn();
    render(<ScreenView id="standings" ctx={context({ onSelect })} />);

    const drivers = within(await screen.findByRole("table", { name: "Drivers' standings" }));
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_15_R/standings?moment=before");
    expect(drivers.getByText("RUS")).toBeDefined();
    expect(drivers.getByText("238")).toBeDefined();
    expect(await drivers.findByText("82%")).toBeDefined();                // RUS's title chance
    expect(drivers.getByText("74%")).toBeDefined();                       // ...and the results-only second opinion
    expect(drivers.getByRole("columnheader", { name: "Results only" })).toBeDefined();
    expect(screen.getByText(/the 1 Grand Prix and 1 sprint still to run simulated 10,000 times from these standings, up to 33 points/)).toBeDefined();
    expect(drivers.getByText("−25")).toBeDefined();                       // VER's gap to the leader
    expect(drivers.getByLabelText("up 1 since the last weekend")).toBeDefined();
    expect(drivers.getByLabelText("Latest finishes: P1, retired")).toBeDefined();
    expect(screen.getByText(/after 14 Grands Prix and 5 sprints, the latest the Azerbaijan Grand Prix sprint/)).toBeDefined();
    expect(screen.getByText(/the feed sent no points/)).toBeDefined();
    // The chart beside the table: running totals, ended by a label with the total.
    const chart = within(screen.getByRole("region", { name: "Points by round" }));
    expect(chart.getByText("RUS 238")).toBeDefined();
    expect(chart.getByText("VER 213")).toBeDefined();

    fireEvent.click(drivers.getByText("VER"));
    expect(onSelect).toHaveBeenCalledWith(3);

    // Constructors are the other tab.
    fireEvent.click(screen.getByRole("radio", { name: "Constructors" }));
    const teams = within(screen.getByRole("table", { name: "Constructors' standings" }));
    expect(teams.getByText("573")).toBeDefined();
    expect(teams.getByText("out")).toBeDefined();
    expect(teams.getByText("VER 213 · LAW 14")).toBeDefined();            // who scored them
    expect(await screen.findByText(/pace comes from the 5 of 15/)).toBeDefined();   // what the odds rest on
    expect(screen.getAllByText(/Singapore Grand Prix sprint/)).toHaveLength(1);     // in both answers, said once

    fireEvent.click(screen.getByRole("radio", { name: "After it" }));
    expect(await screen.findByText(/after 15 Grands Prix/)).toBeDefined();
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_15_R/standings?moment=after");
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_15_R/title?moment=after");
  });
});

describe("the season screens' moment", () => {
  it("counts the race once the replay reaches the flag, undoes it on scrubbing back, and a choice holds", async () => {
    const fetchMock = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ drivers: [], constructors: [], moment: "x", remaining: [], runs: 0, notes: [], last: null, races: 0, sprints: 0 }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const urls = () => fetchMock.mock.calls.map((c) => c[0]);
    const racing = context();
    // A classified car that has stopped, with the race still on: 2026_16_R's RUS, five laps from the end.
    const stopped = context({ state: { ...racing.state!, drivers: [driver(63, "RUS", 20, { status: "finished" }), driver(3, "VER", 1)] } });
    const { rerender } = render(<ScreenView id="standings" ctx={racing} />);
    await waitFor(() => expect(urls()).toContain("/api/sessions/2026_15_R/standings?moment=before"));
    expect(urls()).not.toContain("/api/sessions/2026_15_R/standings?moment=after");

    rerender(<ScreenView id="standings" ctx={stopped} />);
    expect(screen.getByRole("radio", { name: "Going into this session" }).getAttribute("aria-checked")).toBe("true");
    expect(urls()).not.toContain("/api/sessions/2026_15_R/standings?moment=after");

    // First and home, but short of the distance: a red flag's timing (2023_03_R's SAR, 57 of 58). Not yet.
    const redFlag = context({ state: { ...racing.state!, drivers: [driver(2, "SAR", 1, { status: "finished", laps_completed: 50 }), driver(3, "VER", 2)] } });
    rerender(<ScreenView id="standings" ctx={redFlag} />);
    expect(screen.getByRole("radio", { name: "Going into this session" }).getAttribute("aria-checked")).toBe("true");

    // The winner home with the full 51 laps, the rest still on their last lap: it counts at once (BUG-017).
    const over = context({ state: { ...racing.state!, drivers: [driver(63, "RUS", 1, { status: "finished", laps_completed: 51 }), driver(3, "VER", 2)] } });
    rerender(<ScreenView id="standings" ctx={over} />);
    await waitFor(() => expect(urls()).toContain("/api/sessions/2026_15_R/standings?moment=after"));
    expect(urls()).toContain("/api/sessions/2026_15_R/title?moment=after");
    expect(screen.getByRole("radio", { name: "After it" }).getAttribute("aria-checked")).toBe("true");

    rerender(<ScreenView id="standings" ctx={racing} />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "Going into this session" }).getAttribute("aria-checked")).toBe("true"));

    fireEvent.click(screen.getByRole("radio", { name: "After it" }));          // the reader's choice beats the clock
    rerender(<ScreenView id="standings" ctx={racing} />);
    expect(screen.getByRole("radio", { name: "After it" }).getAttribute("aria-checked")).toBe("true");

    // Another race starts afresh, with neither that choice nor the last race's flag.
    fetchMock.mockClear();
    rerender(<ScreenView id="standings" ctx={{ ...racing, session: "2026_16_R" }} />);
    await waitFor(() => expect(urls()).toContain("/api/sessions/2026_16_R/standings?moment=before"));
    expect(urls()).not.toContain("/api/sessions/2026_16_R/standings?moment=after");
  });
});

it("calls a title certain only once nobody else can reach the leader", () => {
  expect(titleChance(0.999, false)).toBe(">99%");
  expect(titleChance(1, false)).toBe(">99%");
  expect(titleChance(1, true)).toBe("100%");
  expect(titleChance(0.42, false)).toBe("42%");
});

describe("CrewsScreen", () => {
  const crews = {
    year: 2026, moment: "before", stops: 312, races: 20, notes: [],
    excluded: { "safety car": 321, "red flag": 57, penalty: 29 },
    teams: [
      { position: 1, team: "Mercedes", team_color: "00D7B6", stops: 30, typical_s: -0.61, spread_s: 1.1, q1_s: -1.0, q3_s: 0.1, slow_share: 0.11, thin: false },
      { position: 2, team: "Cadillac", team_color: "909090", stops: 31, typical_s: 1.14, spread_s: 2.7, q1_s: 0.2, q3_s: 2.9, slow_share: 0.38, thin: false },
    ],
    session_stops: [
      { t: 2000, lap: 18, driver_number: 63, abbreviation: "RUS", team: "Mercedes", team_color: "00D7B6", lane_s: 23.6, vs_typical_s: -0.4, excluded: null },
      { t: 2500, lap: 22, driver_number: 11, abbreviation: "PER", team: "Cadillac", team_color: "909090", lane_s: 21.0, vs_typical_s: -3.0, excluded: "safety car" },
      { t: 9000, lap: 40, driver_number: 3, abbreviation: "VER", team: "Red Bull Racing", team_color: "4781D7", lane_s: 24.0, vs_typical_s: 0.0, excluded: null },
    ],
  };

  it("ranks the crews and lists this session's stops up to the clock", async () => {
    const fetchMock = vi.fn(async (_url: string) => ({ ok: true, json: async () => crews }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    render(<ScreenView id="crews" ctx={context({ t: 3000 })} />);

    const ranking = within(await screen.findByRole("table", { name: "Pit crew ranking" }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/sessions/2026_15_R/pit-crews?moment=before");
    expect(ranking.getByText("−0.61 s")).toBeDefined();
    expect(ranking.getByText("+1.14 s")).toBeDefined();
    expect(screen.getByText(/312 green-flag stops in 20 races and sprints; left out: 321 under a safety car or VSC, 57 in red flags, 29 serving penalties/)).toBeDefined();

    const stops = within(screen.getByRole("table", { name: "Stops in this session" }));
    expect(screen.getByText(/This session's stops so far: 2 of 3/)).toBeDefined();   // VER's, at t=9000, not yet
    expect(stops.queryByText("VER")).toBeNull();
    expect(stops.getByText(/not counted: under a safety car or VSC/)).toBeDefined();
  });
});

describe("Teammates", () => {
  afterEach(() => vi.unstubAllGlobals());

  const finishes = { ahead: [0, 0], races: 0, retired: [0, 0] };
  const pair = {
    team: "Mercedes", team_color: "00D7B6", rounds_together: 2,
    drivers: [{ abbreviation: "ANT", driver_number: 12, full_name: "Kimi Antonelli" },
              { abbreviation: "RUS", driver_number: 63, full_name: "George Russell" }],
    qualifying: { ahead: [1, 1], sessions: 2, gap_s: -0.231, pct: -0.248 },
    race_pace: { faster: [2, 0], sessions: 2, gap_s: -0.304 },
    practice: { faster: [3, 2], sessions: 5, gap_s: 0.11 },
    results: { ahead: [1, 0], races: 2, retired: [0, 1], points: [43, 0] },
    sprint: { ...finishes, qualifying: { ahead: [0, 0], sessions: 0, gap_s: null, pct: null }, pace: { faster: [0, 0], sessions: 0, gap_s: null } },
    rounds: [
      { round: 1, event_name: "Australian Grand Prix", quali_gap_s: -0.4, quali_pct: -0.5, race_gap_s: -0.2, sprint_gap_s: null, practice_gap_s: null },
      { round: 2, event_name: "Chinese Grand Prix", quali_gap_s: 0.1, quali_pct: 0.11, race_gap_s: null, sprint_gap_s: null, practice_gap_s: 0.11 },
    ],
  };

  it("shows each pair head to head and charts the gap the reader picks", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      ({ ok: true, json: async () => ({ year: 2026, moment: url.endsWith("after") ? "after" : "before", rounds: 2, notes: ["a note"], pairs: [pair] }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    render(<ScreenView id="teammates" ctx={context()} />);

    const card = within(await screen.findByRole("region", { name: "Mercedes: ANT against RUS" }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/sessions/2026_15_R/teammates?moment=before");
    expect(card.getByText("Kimi Antonelli")).toBeDefined();
    expect(card.getByText("2 rounds · 43 pts")).toBeDefined();
    expect(card.getByText("ANT 0.231 s quicker")).toBeDefined();           // the gap the bars show
    expect(card.getByTitle("ANT 0.231 s quicker (0.25%)")).toBeDefined();  // the score says how much on hover
    expect(card.getByTitle(/retirements: ANT 0, RUS 1/)).toBeDefined();
    expect(card.queryByText("Sprints")).toBeNull();                        // no sprint run yet
    expect(screen.getByText("a note")).toBeDefined();
    expect(screen.getByText("ANT v RUS, 1–1")).toBeDefined();              // the closest pair

    // Qualifying first: one round each way.
    expect(screen.getByRole("img", { name: "Qualifying gap by round: ANT quicker in 1, RUS in 1" })).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Race pace" }));
    expect(screen.getByRole("img", { name: "Race pace gap by round: ANT quicker in 1, RUS in 0" })).toBeDefined();
    expect(screen.getByTitle("Round 2, Chinese Grand Prix: nothing to compare")).toBeDefined();
    expect(card.getByText("ANT 0.304 s a lap quicker")).toBeDefined();
    expect(card.getByTitle("ANT 0.304 s a lap quicker · 2 sessions")).toBeDefined();

    fireEvent.click(screen.getByRole("radio", { name: "After it" }));
    await waitFor(() => expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_15_R/teammates?moment=after"));
  });

  it("words a gap by who was quicker, and rounds the chart's reach up", () => {
    expect(gapText(-0.2314, "ANT", "RUS")).toBe("ANT 0.231 s quicker");
    expect(gapText(0.0004, "ANT", "RUS")).toBe("level");
    expect(gapText(0.5, "ANT", "RUS", "a lap")).toBe("RUS 0.500 s a lap quicker");
    expect([0.03, 0.31, 0.5, 1.2, 7].map(niceCeiling)).toEqual([0.05, 0.5, 0.5, 2, 10]);
    // One 1.6 s round among 0.1-0.3 s ones: the scale stops at three times the median (0.2), not 2 s.
    expect(chartReach([-0.1, 0.2, -0.3, 0.2, -1.6])).toBe(1);
    expect(chartReach([-0.2, 0.3])).toBe(0.5);                           // nothing to clip
  });
});

describe("Starts", () => {
  it("signs places gained and keeps a level start plain", () => {
    expect(places(1.294)).toBe("+1.29");
    expect(places(-0.4)).toBe("−0.40");
    expect(places(0.001)).toBe("0.00");
    expect(places(null)).toBe("—");
  });

  it("names a start by its grid slot, lap-1 place and event", () => {
    expect(startText({ event_name: "Chinese Grand Prix", grid: 14, lap1: 7, gain: 7 })).toBe("P14 → P7, Chinese");
    expect(startText({ event_name: "Miami Grand Prix sprint", grid: 3, lap1: 5, gain: -2 })).toBe("P3 → P5, Miami sprint");
    expect(startText(null)).toBe("—");
  });
});

describe("Qualifying laps", () => {
  afterEach(() => vi.unstubAllGlobals());

  const driver = (abbreviation: string, position: number, left: number, split: number[]) => ({
    abbreviation, full_name: null, team: "Mercedes", team_color: "00D7B6", position, best_s: 94.035,
    ideal_s: 94.035 - left, left_s: left, sectors_left: split, season_left_s: 0.049, season_sessions: 18,
    driver_number: position === 1 ? 12 : 6, best_lap: position === 1 ? 7 : 9, q1_s: 91, q2_s: 90.5, q3_s: position === 1 ? 90.1 : null,
    sectors: position === 1 ? [30, 30, 34] : [30.2, 29.9, 34] });

  it("shows each driver's best lap against their perfect lap, and asks for sprint qualifying", async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      ({ ok: true, json: async () => ({ year: 2026, moment: "before", session_key: "2026_18_Q", event_name: "United States Grand Prix",
                                         sessions: 18, notes: [], drivers: [driver("ANT", 1, 0.13, [0.018, 0.112, 0]), driver("HAD", 3, 0, [0, 0, 0])] }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    render(<ScreenView id="qualifying" ctx={context()} />);

    const table = within(await screen.findByRole("table", { name: "Qualifying classification" }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/sessions/2026_15_R/qualifying?moment=before&kind=Q");
    expect(table.getByText("+0.130")).toBeDefined();
    expect(table.getByText("perfect")).toBeDefined();
    expect(table.getByText("1:30.100")).toBeDefined();                   // ANT's Q3
    expect(table.getByText("Pole")).toBeDefined();
    expect(table.getByRole("row", { name: /HAD/ }).getAttribute("title")).toMatch(/Best lap 1:34\.035, perfect lap 1:34\.035/);
    expect(screen.getByText("United States Grand Prix, qualifying")).toBeDefined();
    // Pole against the first rival: each best lap asked for by number, never the route's "last lap".
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_18_Q/compare?driver=6&ref=12&lap=9&ref_lap=7");
    const gap = within(await screen.findByRole("region", { name: "Where the gap comes from" }));
    expect(gap.getByText("+0.200")).toBeDefined();                       // S1
    expect(gap.getByText("−0.100")).toBeDefined();                       // S2: the rival was quicker

    fireEvent.click(screen.getByRole("radio", { name: "Sprint qualifying" }));
    await waitFor(() => expect(fetchMock.mock.calls.map((c) => c[0])).toContain("/api/sessions/2026_15_R/qualifying?moment=before&kind=SQ"));
  });

  it("words the time left", () => {
    expect(leftText(0.1304)).toBe("+0.130");
    expect(leftText(0.0002)).toBe("perfect");
    expect(leftText(null)).toBe("—");
    // A tight complex keeps one label: 3% of a 1000 m lap is 30 m.
    expect(spacedCorners([{ distance: 100 }, { distance: 110 }, { distance: 125 }, { distance: 140 }], 1000).map((c) => c.distance)).toEqual([100, 140]);
  });
});

describe("Race review", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows overtakes and what each stop cost, marking the cheap ones", async () => {
    const drivers = [
      { abbreviation: "BOR", full_name: null, team: "Audi", team_color: "ff0000", position: "13", status: null, passes_made: 4, passes_lost: 0,
        stops: [{ lap: 26, kind: "green", places: 5 }, { lap: 50, kind: "VSC", places: 2 }], pit_places: 7 },
      { abbreviation: "BOT", full_name: null, team: "Cadillac", team_color: null, position: null, status: "R", passes_made: 0, passes_lost: 4,
        stops: [], pit_places: 0 },
    ];
    const fetchMock = vi.fn(async (_url: string) =>
      ({ ok: true, json: async () => ({ year: 2026, moment: "before", session_key: "2026_18_R", event_name: "United States Grand Prix",
                                         green_stop_places: 4, notes: [], drivers }) }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    render(<ScreenView id="review" ctx={context()} />);

    const table = within(await screen.findByRole("table", { name: "Overtakes and pit stops" }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/sessions/2026_15_R/race-review?moment=before");
    expect(table.getByTitle("Lap 50 under the VSC: cost 2 places.").className).toContain("is-cheap");   // the VSC stop, green
    expect(table.getByTitle("Lap 26: cost 5 places.").className).not.toContain("is-cheap");
    expect(table.getByText("DNF")).toBeDefined();
    expect(screen.getByText("4 places")).toBeDefined();                                                 // a normal stop's cost

    // The stop filter keeps only the drivers with a stop of that kind.
    fireEvent.click(screen.getByRole("radio", { name: "Under SC / VSC" }));
    expect(table.queryByText("BOT")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "All stops" }));

    // A driver opens in the inspector: the stop as a sentence, against a normal one.
    fireEvent.click(screen.getByRole("button", { name: "Inspect BOR" }));
    const inspector = within(screen.getByRole("complementary", { name: "BOR in detail" }));
    expect(inspector.getByText("Lap 50 under the VSC: cost 2 places, against about 4 places for a normal stop.")).toBeDefined();
    expect(inspector.getByText("Lap 26: cost 5 places.")).toBeDefined();
  });

  it("words a stop", () => {
    expect(stopText({ lap: 24, kind: "green", places: 2 })).toBe("L24 −2");
    expect(stopText({ lap: 31, kind: "safety car", places: 0 })).toBe("L31 SC ±0");
    expect(placesText(1)).toBe("1 place");
    expect(stopSentence({ lap: 31, kind: "safety car", places: 0 }, 3)).toBe("Lap 31 under the safety car: cost no places, against about 3 places for a normal stop.");
    expect(placesText(3)).toBe("3 places");
  });
});

describe("the race trace's measures (D-033)", () => {
  const s = { driver_number: 4, abbreviation: "NOR", team_color: "FF8000", laps: [1, 2, 3, 4, 5],
    gap_to_leader_s: [1, 2, 25, 24, 3], position: [2, 2, 9, 7, 3], lap_time_s: [90, 90, 110, 95, 90],
    compound: ["SOFT", "SOFT", "SOFT", "HARD", "HARD"], pit_in: [false, false, true, false, false] } as LapSeries;

  it("positions: every lap, a stop included", () => {
    expect([...seriesFor([s], "position").get(4)!]).toEqual([[1, 2], [2, 2], [3, 9], [4, 7], [5, 3]]);
  });

});

describe("the race trace's bars and pace boxes (D-035)", () => {
  const car = (n: number, code: string, gaps: number[], positions: number[], times: number[], pits: number[] = []) => ({
    driver_number: n, abbreviation: code, team_color: "FF8000", laps: gaps.map((_, i) => i + 1), gap_to_leader_s: gaps,
    position: positions, lap_time_s: times, compound: gaps.map(() => "SOFT"), pit_in: gaps.map((_, i) => pits.includes(i + 1)),
  }) as LapSeries;
  const lead = car(1, "AAA", [0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1], [95, 90, 90.2, 90.1, 90.4, 90.3]);
  const next = car(2, "BBB", [1, 1.5, 1.2, 20.5, 19, 18.6], [2, 2, 2, 3, 2, 2], [96, 90.5, 89.7, 110, 92, 89.6], [3]);
  const third = car(3, "CCC", [2, 3, 4, 5, 25, 26], [3, 3, 3, 2, 3, 3], [97, 91, 91, 91, 91, 91]);

  it("gap bars: the lap's order, seconds behind the leader, the change on the lap, and the stop flagged", () => {
    const rows = barRows([third, next, lead], "gap", 4, [1, 2, 3], seriesFor([third, next, lead], "interval"));
    expect(rows.map((r) => [r.code, r.value, r.change, r.pit])).toEqual([
      ["AAA", 0, null, false], ["CCC", 5, 1, false], ["BBB", 20.5, 19.3, true]]);   // BBB's out lap
    expect(rows[2]!.change).toBeCloseTo(19.3);
  });

  it("interval bars: the gap to the car a place ahead, none for the leader, ten laps of history", () => {
    const rows = barRows([lead, next, third], "interval", 6, [1, 2, 3], seriesFor([lead, next, third], "interval"));
    expect(rows.map((r) => r.code)).toEqual(["AAA", "BBB", "CCC"]);
    expect(rows[0]!.value).toBeNull();
    expect(rows[1]!.value).toBeCloseTo(18.6);
    expect(rows[2]!.value).toBeCloseTo(26 - 18.6);
    expect(rows[1]!.spark).toHaveLength(10);
    expect(rows[1]!.spark.slice(0, 4)).toEqual([null, null, null, null]);  // laps -3..0 do not exist
  });

  it("pace boxes: green-flag laps only, quickest typical first, too few laps left out", () => {
    // Lap 1 out (standing start), BBB's stop laps 3 and 4 out, lap 5 a safety car for everyone.
    const rows = paceRows([lead, next, third], 6, new Set([5]), [1, 2, 3]);
    expect(rows.map((r) => [r.code, r.laps])).toEqual([["AAA", 4], ["CCC", 4]]);   // BBB has only laps 2 and 6: two
    expect(rows[0]!.typical).toBeCloseTo((90.1 + 90.2) / 2);
    expect(paceRows([lead], 3, new Set(), [1])).toEqual([]);                      // laps 2 and 3 only
  });
});
