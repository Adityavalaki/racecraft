# Racecraft

**Understand why a Formula 1 race went the way it did, and see how it is likely to go next.**

Racecraft is a free Windows app for F1 fans. It replays every session since 2023 with
the cars on a live track map, and works out what the broadcast and the timing screens
don't show you: what each pit stop really cost, how fast each tyre wears, which driver
is quicker through which corner, and who is most likely to win on Sunday. Every
prediction it makes is scored against what then happened, and the scores are below.

**[Download for Windows](https://github.com/Adityavalaki/racecraft/releases/latest)** ·
[How accurate is it?](#how-accurate-is-it) · [Install in three steps](#install) ·
[Questions](#questions)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/replay-dark.webp">
  <img src="docs/screenshots/replay-light.webp" alt="The replay of the 2026 Las Vegas Grand Prix on lap 34: Norris is 0.5 seconds behind Verstappen, every car on the circuit, one ring under the track for each lap, and both drivers' speed, gear, throttle and brake">
</picture>

> Racecraft is an independent, non-commercial project. It is **not affiliated with
> Formula 1**, the FIA or any team. Predictions are estimates, not advice.

---

## Contents

- [Who it is for](#who-it-is-for)
- [What you can find out](#what-you-can-find-out)
- [The screens](#the-screens)
- [How accurate is it?](#how-accurate-is-it)
- [Install](#install)
- [Questions](#questions)
- [What it cannot tell you](#what-it-cannot-tell-you)
- [Privacy and security](#privacy-and-security)
- [For developers](#for-developers)
- [Data, credits and trademarks](#data-credits-and-trademarks)
- [Copyright and licence](#copyright-and-licence)

---

## Who it is for

- **Fans who want the "why".** A driver lost three places in the pit stops, or gained
  five on lap 1: Racecraft shows where, and in plain words.
- **Strategy followers.** See when each car is best off stopping and where it would come
  back out, then plan the race your own way and see what that would have cost.
- **Anyone who likes a prediction they can check.** The race and title chances come
  from simulating the race thousands of times, and the app keeps score against the
  real results.
- **People who rewatch races.** Replay any session at up to 30x, pause anywhere, and
  hide the results so that nothing gives away the end.

You don't need to code, sign up or pay. You need a Windows 10 or 11 PC and an
internet connection for the first download of race data.

---

## What you can find out

| You want to know | Open | What it shows |
|---|---|---|
| What happened at any moment of a race | **Replay** | Every car on the circuit, and two drivers' speed, gear, throttle and brake |
| How the gaps opened and closed | **Trace** | The whole race in one picture, by gap, place or lap time |
| Who gained and lost places, and why | **Review** | Each driver's passes on the track, and the places each stop cost |
| Where one driver is faster than another | **Pedals** | Two laps compared metre by metre, corner by corner |
| When a car should stop, and what it would cost | **Strategy** | The cheapest lap, the good window, and where the car would come back out |
| What another plan would have brought | **What if** | Your own tyres and stops against the best plan, in seconds |
| How fast each tyre wears | **Tyres** | A wear curve per compound with every car on it |
| Who will win on Sunday | **Prediction** | Each driver's chance of any place, from Friday and Saturday only |
| Who will win the championship | **Standings** | Both tables after any round, and the six likeliest champions, each with a chance |
| Which teammate is really quicker | **Teammates** | Qualifying, race pace, results and points, and the qualifying gap round by round |
| Who makes the best starts | **Starts** | Places won on the first lap, against what is usual from that grid slot |
| Which crews are quickest | **Pit crews** | Every team's stops across the season |
| What the stewards decided | **Stewards** | Every message explained, at the moment it came |

Catching up on a race? Switch on **Hide results**, and no screen shows you anything from
later than the moment you are watching.

---

## The screens

Every screen opens with one sentence that says what matters, and with a picture of the
whole field: a line is a driver, a dot is a lap. Point at a dot to read it, press a name
to follow that driver, and move through the race on the row of laps at the bottom. All
pictures are from one evening, the 2026 Las Vegas Grand Prix.

### Race

| | |
|---|---|
| **Replay**: every car on the circuit, where it really was. The rings under the track are the laps driven so far, each in the colour of whoever led it, and the track itself shows speed, pedals or height. Below are two drivers of your choice with speed, gear, throttle and brake. Open the numbers beside it for race control, telemetry, the order and the weather. | ![Replay](docs/screenshots/replay.webp) |
| **Timing**: the gaps, drawn: every car stands as far behind the leader as it is in time. Beside the names are the gap, the last lap, and the tyre with its age; sector times and stints are one press away. | ![Timing](docs/screenshots/timing.webp) |
| **Trace**: the whole race in one picture. It shows how far each car was behind the leader on every lap, which place it held, or how fast the lap was. | ![Trace](docs/screenshots/trace.webp) |
| **Pedals**: two laps against each other, metre by metre, in speed, throttle or gear, with the time one driver gains on the other and where each of them brakes. Look at the whole lap or at one corner. | ![Pedals](docs/screenshots/pedals.webp) |
| **Review**: where places were won and lost between the grid and the flag, with the passes made and lost on the track and what each stop cost. | ![Review](docs/screenshots/review.webp) |
| **Driver**: one driver alone, with each lap in the colour of its tyre, the gaps to the cars around, and the speed round the lap of the moment. | ![Driver](docs/screenshots/driver.webp) |

### Plan

| | |
|---|---|
| **Strategy**: what a stop would cost on every lap still to come, with the cheapest lap and the good window marked, the place where the car would come back out, and the tyre that fits best next. | ![Strategy](docs/screenshots/strategy.webp) |
| **What if**: plan a race yourself. Choose the tyres and the laps of the stops, and see how much your plan costs against the best one, with safety cars left out or counted in. A plan for which the driver has no set of tyres left says so. | ![What if](docs/screenshots/what-if.webp) |
| **Tyres**: how old every car's tyres are, lap by lap, how much time each compound loses with age, and which sets a driver had at the start. | ![Tyres](docs/screenshots/tyres.webp) |
| **Prediction**: a thousand simulated races, and how often each driver finished in each place. After the race, the result stands beside it. The screen says whether a forecast was saved before the race or worked out afterwards from what was known before it. | ![Prediction](docs/screenshots/prediction.webp) |
| **Stewards**: every message from race control in plain words, with who it is about, what it means and what became of it. | ![Stewards](docs/screenshots/stewards.webp) |

### Season

| | |
|---|---|
| **Standings**: the points of drivers and teams after any weekend, and the six likeliest champions, each with a chance. | ![Standings](docs/screenshots/standings.webp) |
| **Pit crews**: every stop of the season, measured against the usual stop at the same race. | ![Pit crews](docs/screenshots/pit-crews.webp) |
| **Teammates**: two drivers in the same car, compared in qualifying, race pace, results and points, with the gap in qualifying round by round. | ![Teammates](docs/screenshots/teammates.webp) |
| **Starts**: places won and lost on the first lap, in one race or over the season, and against what is usual from the same grid slot. | ![Starts](docs/screenshots/starts.webp) |
| **Qualifying**: the time each driver left on the table, measured against their own three best sectors put together. | ![Qualifying](docs/screenshots/qualifying.webp) |

The name of the race at the top left opens the list of all your sessions, and **Ctrl K** finds a driver, a
screen, a lap or a setting. A screen can also open in a window of its own that follows
the same clock, so the timing can stand on a second monitor, and **Four** shows four
screens at once. This look comes in light and dark. With **Hide results** no screen gives
away what comes after the moment you are watching.

### Two views

Racecraft has two views, and **Settings**, **View** switches between them at any time.
**Aesthetic** is the one in the pictures above. **Simple** shows the same races and the same
numbers in panels and tables, always dark: the timing tower, the map, telemetry and race
control side by side, with up to four drivers followed at once.

![The simple view: timing tower, track map, two drivers' live data, race control and telemetry in panels](docs/screenshots/simple.webp)

---

## How accurate is it?

Every number Racecraft shows either comes straight from the timing data or was
checked against real races before it was kept. Ideas that did not hold up were left
out, and the [full record](docs/TECHNICAL.md) includes the ones that failed.

**How the predictions are tested.** Each past race is predicted again using only what
was known before it started, then scored against what happened. Each season from 2023
to 2025 is predicted with settings measured on the other two seasons, and **2026 was
never used to tune anything**: it is the honest test. Every score is compared with a
simple rule that is hard to beat, *everyone finishes where they started*.

### Race prediction

| Measured on | Finishing order | Winner named | Podium places named | Win chances, honesty |
|---|---|---|---|---|
| 2023 to 2025, 69 races | **0.69** (grid 0.66) | **62%** (pole 58%) | **2.09 of 3** (grid 2.06) | **0.54** (grid 0.63) |
| 2026, 20 races, never tuned on | **0.69** (grid 0.64) | **70%** (pole 70%) | **1.85 of 3** (grid 1.80) | **0.48** (grid 0.50) |

How to read it:

- **Finishing order** is a rank correlation: 1 would be the exact order, 0 a random
  guess. 0.69 means the predicted order gets most drivers close to where they finish.
- **Win chances, honesty** is the Brier score, lower is better. It checks that when the
  app says 30%, that driver wins about 30% of the time. Over 2023 to 2025 the app's
  chances are clearly better than the grid's, and the gain is statistically real
  (Wilcoxon signed-rank, p < 0.001 over 69 races).
- **What it means for you**: the prediction is a small, real edge over "the grid
  decides", not a crystal ball. Saturday's grid already holds most of what can be
  known; the app adds race pace, tyre wear, pit stops, overtaking and safety cars.
  On naming the winner it ties pole position.

### Everything else

| Model | Result | Compared with |
|---|---|---|
| **Sprint prediction**, 2023 to 2025 | Win chances 0.53 (lower is better); order 0.76 | Grid 0.59; 0.75 |
| **Title odds**, every round of 2023 to 2025 | The eventual champion's average chance: **66%** | 49% from the points table alone |
| **Title odds**, the same test on 76 seasons since 1950 | **55%** for the eventual champion | 49% from the points alone |
| **Title odds**, first quarter of the 2023 to 2025 seasons | **55%** for the eventual champion | 10% from the points alone |
| **Race simulator**, 35 races of 2025 and 2026 | Each car's finish within **3.2 places** on average | 3.7 places from the grid |
| **Tyre sets left before the race**, 90 races | **97.2%** of 4,494 sets raced were tracked correctly | |
| **Pit crews** | A team's first half-season predicts its second half closely (0.80 to 0.91) | |
| **Timing data**, every race and sprint | 104 of 107 race times match the official time within 0.33 s | |

### Where it is weak, measured the same way

- **Strategy suggests stopping later than teams do**: its cheapest first stop is on
  average about 5 laps later than the field's real first stop (36 dry races). Look at
  the good window, which shows how little a few laps either way usually cost, rather
  than at one "best" lap. What if has the same weakness.
- **Late in a season, title odds are no better than the points table**: in the last
  quarter of the 2023 to 2025 seasons the points alone gave the eventual champion 87%,
  the app 86%.
- **The first race at a new circuit** has no history to learn from: tyre wear and pit
  loss borrow typical values, and the app says so.

---

## Install

1. **Download** `Racecraft-windows-x64.zip` from the
   [latest release](https://github.com/Adityavalaki/racecraft/releases/latest)
   (about 141 MB).
2. **Unzip it**: right-click the file, then **Extract All**, to any folder.
3. **Open `Racecraft.exe`** in that folder.

Windows will probably say *"Windows protected your PC"*, because the app is not yet
signed with a paid certificate. Choose **More info**, then **Run anyway**. The source
is public if you would rather check it first.

To be sure that the file is the real one, compare its SHA-256 with the one that GitHub
shows beside it on the release page. In PowerShell: `Get-FileHash Racecraft-windows-x64.zip`.

**First start.** The app comes without race data. It asks how much you want and fetches
it from free public sources, newest race first, so you can start watching while the rest
arrives. It also asks whom you follow, and whether you like it light or dark.

| Your choice | Time | Disk space |
|---|---|---|
| The last 5 races | about 1.5 hours | 100 MB |
| The latest whole season | up to 6.5 hours | 450 MB |
| Everything since 2023 | about 24 hours | 1.6 GB |

It only downloads while Racecraft is open and carries on where it stopped. After that
it fetches each new race weekend by itself. You can change your choice in Settings.

**Needs**: Windows 10 or 11, 64-bit; an internet connection for the data.

---

## Questions

**Is it free?** Yes. No sign-up, no ads, no paid tier.

**Does it work on Mac or Linux?** Not as an app. It can run in a browser on any
system from the source code: see [For developers](#for-developers).

**Where is my data kept, and how do I remove it?** Race data, caches and logs are in
`%LOCALAPPDATA%\Racecraft`. To uninstall, delete the folder you unzipped and that one.

**How do I get a newer version?** The app does not look for one and does not tell you.
**Settings**, **About** says which version you have and opens the
[release page](https://github.com/Adityavalaki/racecraft/releases/latest) with the
newest; with **Watch**, **Custom**, **Releases**, GitHub writes to you. Unzip the new
one to a new folder and delete the old folder. Your race data stays, as it is kept elsewhere.

**Why do the predictions sometimes miss badly?** First-lap crashes, rain and team
orders are not predictable from Friday and Saturday, and the app does not pretend
they are. Its percentages already include that chance.

**Can I watch a session live?** Yes, the timing. While a session is on, the app follows
F1's own free timing stream and offers it with a button: order, gaps, lap and sector
times, tyres, stops, flags and race control, usually 15 to 20 seconds behind. You can join
in the middle. F1 sends positions, speed and pedals only to F1 TV subscribers, so the
cars on the live map move by their lap times. The app has to be open, and this part has
only been tested on recordings so far. The full session, with positions, usually arrives
within a few hours of it ending.

**A number is wrong, something does not work, or I have an idea.** Please
[write it on GitHub](https://github.com/Adityavalaki/racecraft/issues/new/choose): there
is a short form for each. Everybody can read what you write there, and you need a free
GitHub account. The app has the same link in **Settings**, **About**.

---

## What it cannot tell you

- **The brake is on or off.** The public feed has no brake pressure, tyre
  temperatures, fuel or engine modes, so nothing here pretends to show them.
- **Positions are about four samples a second**, smoothed between samples. The
  safety car has no position in the feed, so it is not on the circuit; the row of
  laps and the track status say when it was out.
- **Practice fuel loads are unknown**, so practice long runs are the weakest
  prediction signal and are weighted accordingly.
- **What chance decides is left to chance**: first-lap incidents, rain and team
  orders are not modelled, and the percentages include them as uncertainty.

---

## Privacy and security

Racecraft has **no accounts, passwords or API keys**, and stores **no personal
data**: everything it keeps is public timing data, on your own disk. It sends
nothing about you anywhere.

To get its data, the app asks the public servers listed under
[Data, credits and trademarks](#data-credits-and-trademarks), and like any website they
see your IP address. FastF1 also asks three others: raw.githubusercontent.com for the
season's calendar, api.multiviewer.app for the corners of a circuit, and its own copy of
F1's archive, livetiming-mirror.fastf1.dev, when F1's does not answer. While a session is
on, the app also stays connected to F1's timing stream at livetiming.formula1.com, from
20 minutes before the start until the end.

If you pass race data on to somebody, pass on the `lake` folder only, and take one only
from a person you trust. The folder `fastf1_cache` beside it can hold code that runs when
it is read, so never take that one from anybody.

The app runs a small server that only your own computer can reach. It listens on
127.0.0.1 only, answers only to this computer's own names, refuses changes sent from
any other website, and serves strict security headers: the page loads nothing from
other sites.

**Found a vulnerability?** Please report it privately, as described in
[SECURITY.md](SECURITY.md), rather than in a public issue.

---

## For developers

<details>
<summary><b>How it works</b></summary>

```
 F1 timing feed ──► ingest ──► Parquet lake ──► DuckDB ──► models ──► FastAPI ──► interface
 (historic + live)  (checks)   data/lake/       (queries)   (Python)   (JSON API)   desktop window
                                                                                    or browser
```

- **Ingest** (`racecraft-ingest`) pulls each session through
  [FastF1](https://github.com/theOehrly/Fast-F1): laps, results, telemetry, GPS
  positions, weather, race control and track status. It checks the data and stores
  it as Parquet, one file per table per session, in `data/lake/`. Sessions F1's
  archive will not serve without a login are built from free sources instead, into
  the same tables, and the app names the sources beside each session.
- **DuckDB** reads the lake in place: no database server.
- **The models** (Python, numpy, pandas, scipy) fit tyre wear, pace and pit loss from
  earlier races, simulate races car by car, and predict results. A model never sees
  the race it is asked about.
- **The API** (FastAPI) serves any instant of a session and every model's answer.
- **The interface** draws it, in one of two views built with Vite: aesthetic (TypeScript
  and WebGL, no framework) and simple (React).
- **The desktop app** wraps it in its own window (pywebview on WebView2).

The full working record, with the measurements behind every number, is in
[docs/TECHNICAL.md](docs/TECHNICAL.md).

</details>

<details>
<summary><b>Run from source</b> (Windows, macOS or Linux)</summary>

You need Python 3.11+, Node.js 20.19+ or 22.12+, and Git.

```powershell
git clone https://github.com/Adityavalaki/racecraft.git
cd racecraft
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev,app]"     # macOS/Linux: .venv/bin/python -m pip install -e ".[dev]"
cd web; npm install; npm run build; cd ..
```

Then either open the desktop app (Windows) or serve it to a browser (any system):

```powershell
.venv\Scripts\racecraft --install-shortcuts     # adds Racecraft to the Desktop and Start menu
.venv\Scripts\racecraft-serve                   # or open http://127.0.0.1:8000
```

Fetch data from the app's first-run choice, or by hand:

```powershell
.venv\Scripts\racecraft-ingest --season 2025 --rounds 4 --sessions FP2 Q R   # one weekend
.venv\Scripts\racecraft-ingest --season 2025 --prune-cache                   # a whole season
```

A full backfill takes hours: F1's servers allow a limited number of requests an hour,
and ingest waits for its budget rather than risk being blocked. Run it again and it
resumes. Always pass `--prune-cache`, or the download cache grows by gigabytes.

| Problem | Fix |
|---|---|
| The session list is empty | No data yet: choose how much to download when asked, or run `racecraft-ingest`. |
| `racecraft` is not recognised | Use the full path, `.venv\Scripts\racecraft`. |
| The window is blank | Build the interface (`npm run build` in `web`); check `data/logs/`. |
| Ingest is "waiting" for a long time | It is respecting F1's rate limit. Leave it running. |

</details>

<details>
<summary><b>Command line</b></summary>

| Command | What it does |
|---|---|
| `racecraft` | The desktop app (`--install-shortcuts`, `--uninstall-shortcuts`). |
| `racecraft-serve` | The API and interface on `http://127.0.0.1:8000` (`--port`, `--reload`). |
| `racecraft-ingest` | Fetch sessions (`--season`, `--rounds`, `--sessions`, `--prune-cache`, `--watch`). |
| `racecraft-analyse pace` | Tyre wear and fuel effect, per season. |
| `racecraft-analyse circuits` | Pit loss and safety-car risk at every circuit. |
| `racecraft-analyse strategy Baku` | The cheapest plans, in seconds. |
| `racecraft-analyse race Baku --grid 8` | Plans for one car, raced against the field, in places. |
| `racecraft-analyse predict 2025_04_Q` | The weekend's race, predicted from before it started. |
| `racecraft-analyse predict-backtest` | Every race since 2023 predicted and scored against the grid: the table above. |
| `racecraft-analyse title-backtest` | The title odds replayed from every round. |
| `racecraft-live record` / `status` / `read` | Record F1's live timing feed, and read it back. |

Session keys look like `2025_04_R`: season, round, session (`FP1`, `FP2`, `FP3`,
`SQ`, `S`, `Q`, `R`).

Live: the app records by itself while a session is on, into `data/live`.
`racecraft-live record --name my-race` does the same without the app.

</details>

<details>
<summary><b>Tests, building the app, configuration and layout</b></summary>

```powershell
.venv\Scripts\python -m pytest -m "not network"     # Python tests, offline
cd web; npm test; cd ..                             # interface tests
```

Build the standalone app and the release zip:

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build_app.ps1     # dist\Racecraft\Racecraft.exe
Compress-Archive -Path dist\Racecraft -DestinationPath dist\release\Racecraft-windows-x64.zip
```

An MSIX installer can be made too (`packaging\build_msix.ps1`); it needs a signing
certificate, see [packaging/README.md](packaging/README.md). The download page is in
[site/](site/): plain HTML and CSS, nothing to build.

| Variable | Default | What it sets |
|---|---|---|
| `RACECRAFT_DATA_DIR` | `data/` in a checkout, `%LOCALAPPDATA%\Racecraft` when installed | Everything Racecraft writes |
| `RACECRAFT_LAKE_DIR` | `<data dir>/lake` | The race data |
| `RACECRAFT_FASTF1_CACHE` | `<data dir>/fastf1_cache` | FastF1's download cache |
| `RACECRAFT_ALLOWED_HOSTS` | none | Extra addresses the server answers to (there is no login: trusted networks only) |

```
racecraft/
├── src/racecraft/
│   ├── ingest/      fetching sessions, checking them, syncing recent weekends
│   ├── store/       the Parquet lake and DuckDB over it
│   ├── live/        recording and reading F1's live timing feed
│   ├── model/       pace, circuits, strategy, the race simulator, predictions,
│   │                standings, teammates, starts, qualifying laps, race review
│   ├── api/         the FastAPI server
│   └── app/         the desktop app: window, single instance, auto-sync, shortcuts
├── web/src/         the interface: the race and its engine, pictures, screens, the page;
│                    the simple view is in web/src/simple
├── tests/           Python tests (offline; `realdata` ones use your data)
├── packaging/       building the desktop app and the installer
├── site/            the download page
├── docs/            TECHNICAL.md and the screenshots
└── data/            (not in git) your race data, logs and caches
```

House rules: a model never sees the race it is asked about; every number shown can
be traced to the data or a check; anything estimated says so on screen.

</details>

---

## Data, credits and trademarks

Racecraft does not redistribute any data: nothing is bundled with the app or kept in
this repository, and each person's copy fetches its own.

- **Timing data**: Formula 1's public feeds, through
  [FastF1](https://github.com/theOehrly/Fast-F1) (MIT).
- **Sessions F1's archive will not serve**, with thanks:
  [OpenF1](https://openf1.org) (non-commercial, CC BY-NC-SA),
  the [Jolpica F1 API](https://github.com/jolpica/jolpica-f1) (non-commercial, data
  CC BY-NC-SA) and [TracingInsights](https://github.com/TracingInsights) (Apache-2.0).
- **Championship history** for testing the title odds:
  [f1db](https://github.com/f1db/f1db) (CC BY 4.0).
- **Weather**: [weather data by Open-Meteo.com](https://open-meteo.com) (CC BY 4.0).
- **Fonts**: Science Gothic, Google Sans Flex, Inter, Titillium Web and JetBrains Mono
  (SIL Open Font License), bundled through Fontsource.
- **Built with** FastF1, DuckDB, pandas, numpy, scipy, FastAPI, React, Vite and
  pywebview, each under its own licence.

**Trademarks.** F1, FORMULA 1, the F1 logo and related marks are trademarks of
Formula One Licensing B.V. Team and driver names are used only to identify them.
Racecraft is an independent, non-commercial project, **not affiliated with,
endorsed by or connected to** Formula 1, the FIA or any team.

---

## Copyright and licence

Copyright © 2026 Aditya Valaki. All rights reserved.

**Free for personal use.** Anyone may download, install and run Racecraft, or build
and run it from this source, for their own personal, non-commercial use. It is
**not** open source: copying, modifying, redistributing or using it commercially
needs written permission. To share it, send people to this page rather than a copy.
See [LICENSE](LICENSE) for the full terms. Third-party libraries, data and fonts stay
under their own licences: listed above, and in full in
[THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
