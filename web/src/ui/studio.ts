/* The colours: what is picked, the panel to pick it in, and the wall, which shows the screen you are on in every background at once.
   How one background and one highlight become a whole set of colours is in draw/paint.ts. */
import * as PAINT from "../draw/paint";
import * as world from "../draw/world";
import { BY, D, S, clamp, lap } from "../race/engine";
import { $ } from "../views/parts";
import { CROSS, app, stage, toast } from "./dom";
import { fit, layout, recolour, wake } from "./page";
import { keep as store, kept } from "./store";
import { P, form, part as here_ } from "./view";

/** The ground of the race, plan and season screens, the highlight ("ink": none, "team": your driver's), and the kind of panel. */
export interface Look {
  bg: string[];
  ac: string;
  pan: string;
}
export interface Colours {
  /** light, dark or auto; ln: how the lines are coloured; cb: no red beside green */
  mode: string;
  ln: string;
  cb: number;
  kept: Look[];
  day: Look;
  night: Look;
}
const sys = matchMedia("(prefers-color-scheme: dark)"),
  look_ = ([a, b, c, ac, pan]: PAINT.Side): Look => ({ bg: [a, b, c], ac, pan }),
  pair = (s: (typeof PAINT.SETS)[number]) => ({ day: look_(s[1]), night: look_(s[2]) });
export const setOf = (n: number) => pair(PAINT.SETS[n]);
export const COL: Colours = { mode: "light", ln: "auto", cb: 0, kept: [], ...setOf(0) };

/* what was kept from the last visit is checked before it is used */
const isHex = (h: unknown): h is string => typeof h == "string" && /^#[0-9a-f]{6}$/.test(h),
  okSide = (s: unknown): s is Look => {
    const q = s as Look | null;
    return (
      !!q &&
      Array.isArray(q.bg) &&
      q.bg.length == 3 &&
      q.bg.every(isHex) &&
      (isHex(q.ac) || q.ac == "ink" || q.ac == "team") &&
      PAINT.PAN.some(p => p[0] == q.pan)
    );
  };
/** Takes colours from outside: the last visit, or the main window. */
export function takeCol(q: Partial<Colours> | undefined) {
  if (!q || !okSide(q.day) || !okSide(q.night)) return;
  COL.day = q.day;
  COL.night = q.night;
  COL.mode = /^(light|dark|auto)$/.test(q.mode ?? "") ? q.mode! : "light";
  COL.ln = PAINT.LN.some(l => l[0] == q.ln) ? q.ln! : "auto";
  COL.cb = q.cb ? 1 : 0;
  if (Array.isArray(q.kept)) COL.kept = q.kept.filter(okSide).slice(0, 12);
}
takeCol(kept().col);

export const sysDark = () => sys.matches;
export const isDark = () => (COL.mode == "auto" ? sys.matches : COL.mode == "dark");
export const side = () => COL[isDark() ? "night" : "day"];
const teamC = () => BY[S.sel]?.hex ?? "#b8e62e", // before there is a race nobody is followed
  cars = (): PAINT.Car[] => D.map(d => [d.team, d.hex]);
export const paintOf = (g: string, ac: string, pan: string) =>
  PAINT.make(g, ac == "team" ? teamC() : ac, { pan, ln: COL.ln, cb: COL.cb }, cars());
/** The paint of a part: 0 the race, 1 the plan, 2 the season. -1 is the race shelf, which is dark at any time. */
export const look = (i: number) => {
  const q = i < 0 ? COL.night : side();
  return paintOf(q.bg[Math.max(0, i)], q.ac, q.pan);
};

const el = $("#studio")!,
  wall = $<HTMLDialogElement>("#wall")!,
  HEART =
    '<svg viewBox="0 0 24 24"><path d="M12 20S3.500 14.500 3.500 8.800A4.700 4.700 0 0 1 12 6.200a4.700 4.700 0 0 1 8.500 2.600C20.500 14.500 12 20 12 20z"/></svg>';
let part = -1, // which part a new background is for, -1 all of them
  past: string[] = [],
  held = false;
const here = () => (part < 0 ? here_() : part),
  state = () => JSON.stringify({ mode: COL.mode, day: COL.day, night: COL.night, ln: COL.ln, cb: COL.cb }),
  save = () => store({ col: COL, ground: look(0).g });
/** Every change goes through here: it can be taken back, it is remembered, and the page takes it on. live: a colour is being dragged,
    which counts as one change. */
export function change(f: () => void, live = false) {
  if (!held) {
    past.push(state());
    if (past.length > 60) past.shift();
  }
  held = live;
  f();
  save();
  recolour(live);
  live ? read() : draw();
}
const same = (a: Look, b: Look) => a.ac == b.ac && a.pan == b.pan && a.bg.join() == b.bg.join(),
  night = (h: string) => PAINT.lch(h)[0] < 0.34;
/* a night ground picked by day turns the lights off, and the other way round. The highlight comes along */
function wear(g: string[], ac?: string, pan?: string) {
  if (part < 0) {
    const was = side();
    if (night(g[0]) && !isDark()) COL.mode = "dark";
    else if (PAINT.lch(g[0])[0] > 0.86 && isDark()) COL.mode = "light";
    const q = side();
    q.bg = [...g];
    q.ac = ac ?? was.ac;
    if (pan) q.pan = pan;
  } else {
    const q = side();
    q.bg = q.bg.map((v, i) => (i == part ? g[i] : v));
    if (ac) q.ac = ac;
    if (pan) q.pan = pan;
  }
}
export const flip = () => {
  change(() => (COL.mode = isDark() ? "light" : "dark"));
  toast(isDark() ? "Dark" : "Light");
};
export const setMode = (m: string) => change(() => (COL.mode = m));
export const tellApart = () => change(() => (COL.cb = COL.cb ? 0 : 1));
export const wearSet = (n: number) => change(() => Object.assign(COL, setOf(n)));
/** The colours of the first day; those that were kept stay. */
export const startLook = () => change(() => takeCol({ mode: "light", ln: "auto", cb: 0, ...setOf(0) }));

const any = () =>
  change(() => {
    const pool = isDark() ? PAINT.BG.Dark : [...PAINT.BG.Light, ...PAINT.BG.Bold],
      one = (a: PAINT.Named[]) => a[(Math.random() * a.length) | 0],
      g = one(pool)[1],
      ok = PAINT.AC.filter(a => a[1] != "ink" && PAINT.con(a[1], g) > 2 && PAINT.far(a[1], g) > 0.25),
      q = side();
    q.bg = part < 0 ? [g, g, g] : q.bg.map((v, i) => (i == part ? g : v));
    q.ac = one(ok.length ? ok : PAINT.AC)[1];
    q.pan = isDark() ? "same" : one(PAINT.PAN)[0];
  });
const undo = () => {
  const p = past.pop();
  if (!p) return;
  Object.assign(COL, JSON.parse(p));
  held = false;
  save();
  recolour();
  draw();
};
const isKept = (q: Look) => COL.kept.findIndex(k => same(k, q)),
  keep = (q: Look) => {
    const i = isKept(q);
    if (i < 0) {
      if (COL.kept.length > 11) return toast("Twelve are kept already. Take one out first");
      COL.kept.push({ bg: [...q.bg], ac: q.ac, pan: q.pan });
    } else COL.kept.splice(i, 1);
    save();
    draw();
    toast(i < 0 ? "Kept" : "Taken out");
  };
/* the picks in words, to send to somebody */
const words = (q: Look) => {
  const n = (h: string) => `${PAINT.nameOf(h)} ${h}`,
    [a, b, c] = q.bg;
  return `background ${a == b && b == c ? n(a) : `race ${n(a)}, plan ${n(b)}, season ${n(c)}`}; highlight ${PAINT.acName(q.ac)}${q.ac[0] == "#" ? " " + q.ac : ""}; panels ${q.pan == "same" ? "like the background" : q.pan}`;
};
const copy = async () => {
  const t = [
    "My Racecraft colours",
    ...COL.kept.map((k, i) => `Kept ${i + 1}: ${words(k)}`),
    `By day: ${words(COL.day)}`,
    `By night: ${words(COL.night)}`,
    `On now: ${COL.mode == "auto" ? "like Windows" : COL.mode}. Driver lines: ${PAINT.LN.find(l => l[0] == COL.ln)![1].toLowerCase()}${COL.cb ? ". Easier to tell apart: on" : ""}`,
  ].join("\n");
  try {
    await navigator.clipboard.writeText(t);
    toast("Copied. Paste it into a message");
  } catch {
    const b = $<HTMLTextAreaElement>("#cp", el)!; // where copying is not allowed, the text is there to be copied by hand
    b.hidden = false;
    b.value = t;
    b.focus();
    b.select();
    toast("Copying is not allowed here. Press Ctrl C");
  }
};

/* ---------- the panel */
const sq = (n: string, h: string, label: string, on: boolean, dot = "") =>
  `<label class="sq${h == "ink" ? " no" : ""}" title="${label}" style="--c:${h == "ink" ? "var(--i)" : h == "team" ? teamC() : h};--d:${dot || "#0000"}"><input type="radio" name="${n}" value="${h}" id="${n}-${h.replace("#", "")}" aria-label="${label}"${on ? " checked" : ""}></label>`;
const seg = (label: string, k: string, o: [string | number, string][], v: string | number) =>
  `<div class="seg" role="group" aria-label="${label}">${o.map(([a, t]) => `<button data-co="${k}" data-v="${a}" id="co-${k}${a}" aria-pressed="${a == v}">${t}</button>`).join("")}</div>`;
/** A set as one round picture: three grounds and the highlight in the middle. */
export const disc = (q: Look) => {
  const a = q.ac == "team" ? teamC() : q.ac == "ink" ? paintOf(q.bg[0], "ink", q.pan).k : q.ac;
  return `background:radial-gradient(circle,${a} 0 29%,#0000 32%),conic-gradient(${q.bg[0]} 0 33.3%,${q.bg[1]} 0 66.6%,${q.bg[2]} 0)`;
};
const own = (k: string, h: string, label: string) =>
  `<label class="own" title="Any colour" style="--c:${h}"><input type="color" data-own="${k}" id="own-${k}" value="${h}" aria-label="${label}, any colour"></label><input type="text" class="hx" data-hex="${k}" id="hex-${k}" value="${h}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${label} as a code">`;
function read() {
  const q = side(),
    r = paintOf(q.bg[here()], q.ac, q.pan).read,
    e = $(".ok", el);
  if (e)
    e.innerHTML = `<b>${r.text >= 7 && r.mark >= 3 ? "Easy to read" : r.mark >= 3 ? "Readable" : "Readable, but the highlight is weak here"}.</b> Contrast ${r.text.toFixed(1)}, highlight ${r.mark.toFixed(1)}`;
}
/** The button for day and night, and the panel if it is open. */
export function draw() {
  const b = $("#bt")!;
  b.innerHTML = isDark()
    ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.300M12 19.200v2.300M2.500 12h2.300M19.200 12h2.300M5.300 5.300l1.600 1.600M17.100 17.100l1.600 1.600M5.300 18.700l1.600-1.600M17.100 6.900l1.600-1.600"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/></svg>';
  b.setAttribute("aria-label", isDark() ? "Switch to light" : "Switch to dark");
  b.title = (isDark() ? "Light" : "Dark") + " (T)";
  if (el.hidden) return;
  const q = side(),
    g = q.bg[here()],
    f = document.activeElement?.id,
    y = el.scrollTop,
    k = isDark() ? "night" : "day",
    ac = q.ac == "team" ? teamC() : q.ac == "ink" ? "#888888" : q.ac;
  el.innerHTML = `<header><h2>Colours</h2><button class="tb" data-co="undo" id="co-undo"${past.length ? "" : " disabled"}>Undo</button><button class="tb" data-co="any" id="co-any">Surprise me</button><button class="ib" data-co="shut" id="co-shut" aria-label="Close the colours" title="Close (C)">${CROSS}</button></header>
 ${seg(
   "Light or dark",
   "mode",
   [
     ["light", "Light"],
     ["dark", "Dark"],
     ["auto", "Like Windows"],
   ],
   COL.mode,
 )}
 <h3>Ready-made</h3><div class="sets">${PAINT.SETS.map((s, n) => {
   const p = pair(s)[k];
   return `<button class="dc" data-co="set" data-v="${n}" id="co-set${n}" title="${s[0]}" aria-label="${s[0]}" aria-pressed="${same(p, q)}" style="${disc(p)}"></button>`;
 }).join("")}</div>
 ${COL.kept.length ? `<h3>Kept</h3><div class="sets">${COL.kept.map((c, n) => `<button class="dc" data-co="use" data-v="${n}" id="co-use${n}" title="Kept ${n + 1}: ${words(c)}" aria-label="Kept ${n + 1}: ${words(c)}" aria-pressed="${same(c, q)}" style="${disc(c)}"></button>`).join("")}</div>` : ""}
 <h3>Background <small>${PAINT.nameOf(g)}</small></h3>${seg(
   "Change it for",
   "part",
   [
     [-1, "All screens"],
     [0, "Race"],
     [1, "Plan"],
     [2, "Season"],
   ],
   part,
 )}
 ${Object.entries(PAINT.BG)
   .map(
     ([n, a]) =>
       `<div class="rw" role="radiogroup" aria-label="${n} backgrounds"><span>${n}</span>${a.map(([m, h]) => sq("bg", h, m, h == g, paintOf(h, q.ac, q.pan).s)).join("")}</div>`,
   )
   .join("")}<div class="rw"><span>Yours</span>${own("bg", g, "Background")}</div>
 <h3>Highlight <small>${PAINT.acName(q.ac)}</small></h3><div class="rw" role="radiogroup" aria-label="Highlight"><span></span>${PAINT.AC.map(([m, h]) => sq("ac", h, m, h == q.ac)).join("")}</div><div class="rw"><span>Yours</span>${own("ac", ac, "Highlight")}<label class="tm_"><input type="radio" name="ac" value="team" id="ac-team"${q.ac == "team" ? " checked" : ""}><i style="background:${teamC()}"></i>My driver's team</label></div>
 <p class="ok" aria-live="polite"></p>
 <h3>Panels</h3>${seg("Panels", "pan", PAINT.PAN, q.pan)}<h3>Driver lines</h3>${seg("Driver lines", "ln", PAINT.LN, COL.ln)}
 <div class="swr"><span><b>Easier to tell apart</b>No red beside green, on the track too</span><button class="sw" role="switch" data-co="cb" id="co-cb" aria-checked="${!!COL.cb}" aria-label="Easier to tell apart"></button></div>
 <textarea id="cp" readonly hidden rows="4" aria-label="Your colours in words"></textarea>
 <footer><button class="btn" data-co="wall" id="co-wall">See them all</button><button class="tb" data-co="keep" id="co-keep" aria-pressed="${isKept(q) >= 0}">${isKept(q) < 0 ? "Keep" : "Take out"}</button><button class="tb" data-co="copy" id="co-copy">Copy my picks</button></footer>`;
  read();
  el.scrollTop = y;
  if (f) document.getElementById(f)?.focus({ preventScroll: true });
}
export const isOpen = () => !el.hidden;
/** Opens the panel, or closes it. */
export const open = (v = el.hidden) => {
  if (v == !el.hidden) return;
  el.hidden = !v;
  v ? (app.dataset.studio = "") : delete app.dataset.studio;
  $("#bc")!.setAttribute("aria-pressed", String(v));
  $("#bc")!.setAttribute("aria-expanded", String(v));
  draw();
  fit();
  if (v) el.scrollTop = 0;
  else if (el.contains(document.activeElement)) $("#bc")!.focus();
};
const ACT: Record<string, (v: string) => void> = {
  undo,
  any,
  shut: () => open(false),
  wall: () => openWall(),
  keep: () => keep(side()),
  copy,
  mode: setMode,
  part: v => {
    part = +v;
    draw();
  },
  pan: v => change(() => (side().pan = v)),
  ln: v => change(() => (COL.ln = v)),
  cb: tellApart,
  set: v => wearSet(+v),
  use: v =>
    change(() => {
      const k = COL.kept[+v],
        p = part;
      part = -1;
      wear(k.bg, k.ac, k.pan);
      part = p;
    }),
};
el.addEventListener("click", e => {
  const b = (e.target as Element).closest<HTMLElement>("[data-co]");
  if (b) ACT[b.dataset.co!](b.dataset.v ?? "");
});
el.addEventListener("change", e => {
  const t = e.target as HTMLInputElement;
  if (t.name == "bg") change(() => wear([t.value, t.value, t.value]));
  else if (t.name == "ac") change(() => (side().ac = t.value));
  else if (t.dataset.own) drag(t, false);
  else if (t.dataset.hex) {
    let h = t.value.trim().toLowerCase();
    if (h[0] != "#") h = "#" + h;
    if (/^#[0-9a-f]{3}$/.test(h)) h = "#" + [...h.slice(1)].map(c => c + c).join("");
    isHex(h) ? change(() => (t.dataset.hex == "bg" ? wear([h, h, h]) : (side().ac = h))) : draw();
  }
});
const drag = (t: HTMLInputElement, live: boolean) =>
  change(() => {
    const h = t.value,
      q = side();
    if (t.dataset.own == "ac") q.ac = h;
    else q.bg = part < 0 ? [h, h, h] : q.bg.map((v, i) => (i == part ? h : v));
  }, live); // while dragging, day stays day: the lights do not flicker as the colour passes the border
el.addEventListener("input", e => {
  const t = e.target as HTMLInputElement;
  if (!t.dataset.own) return;
  t.parentElement!.style.setProperty("--c", t.value);
  drag(t, true);
});

/* ---------- the wall */
const TABS = ["Backgrounds", "Highlights", "Ready-made", "Kept"];
interface Tile {
  t: PAINT.Paint;
  n: string;
  q: Look;
}
let tab = 0,
  wac: string | null = null, // the highlight on the whole wall, if another one was picked there
  LIST: Tile[] = [],
  todo: [PAINT.Paint, HTMLCanvasElement][] = [];
function entries(): [string, Tile[]][] {
  const q = side(),
    i = here(),
    g = q.bg[i],
    ac = wac ?? q.ac,
    panFor = (h: string) => (night(h) == isDark() ? q.pan : COL[night(h) ? "night" : "day"].pan),
    mk = (h: string, a: string, p: string, n: string, bg = [h, h, h]): Tile => ({
      t: paintOf(h, a, p),
      n,
      q: { bg, ac: a, pan: p },
    });
  if (!tab) return Object.entries(PAINT.BG).map(([n, a]) => [n, a.map(([m, h]) => mk(h, ac, panFor(h), m))]);
  if (tab == 1)
    return [
      [
        `On ${PAINT.nameOf(g)}`,
        [...PAINT.AC.map(([m, h]) => mk(g, h, q.pan, m)), mk(g, "team", q.pan, "My driver's team")],
      ],
    ];
  const of = (s: (typeof PAINT.SETS)[number], k: "day" | "night") => {
    const p = pair(s)[k];
    return mk(p.bg[i], p.ac, p.pan, s[0], p.bg);
  };
  return tab == 2
    ? [
        ["By day", PAINT.SETS.map(s => of(s, "day"))],
        ["By night", PAINT.SETS.map(s => of(s, "night"))],
      ]
    : [
        [
          "The ones you kept",
          COL.kept.map((k, n) => mk(k.bg[i], k.ac, k.pan, `${n + 1}. ${PAINT.nameOf(k.bg[i])}`, k.bg)),
        ],
      ];
}
function hang() {
  const q = side(),
    ac = wac ?? q.ac,
    E = entries(),
    say = $("#head span:not(.pr):not(.out)")?.textContent || "Every dot is a lap",
    l = lap();
  LIST = E.flatMap(e => e[1]);
  for (const e of LIST) world.rule(e.t);
  let n = 0;
  const r = stage.getBoundingClientRect(),
    ratio = form() == "track" ? 1.95 : clamp((r.width || 16) / (r.height || 9), 1.3, 2.3);
  $("#wt")!.innerHTML = TABS.map((t, i) => `<button data-t="${i}" aria-pressed="${i == tab}">${t}</button>`).join("");
  $("#wa_")!.innerHTML = tab
    ? ""
    : `<span>Highlight on all of them</span>${PAINT.AC.map(([m, h]) => sq("wac", h, m, h == ac)).join("")}${sq("wac", "team", "My driver's team", ac == "team")}`;
  $("#tl")!.innerHTML = E.map(
    ([t, a]) =>
      `<h3>${t}</h3>${
        a.length
          ? `<div class="tiles">${a
              .map(e => {
                const i = n++,
                  on = same(e.q, q);
                return `<div class="tile"><button class="tw" data-w="${i}" data-p="${e.t.n}" aria-label="Use ${e.n}"${on ? ' aria-current="true"' : ""}><span class="ts">${say}</span><canvas style="aspect-ratio:${ratio.toFixed(3)}"></canvas><span class="tp"><em>Lap ${l}</em>${[0, 4, 8, 12].map(c => `<i style="background:${e.t.tp[c]}"></i>`).join("")}<u>Play</u></span></button><p><b>${e.n}</b><span>contrast ${e.t.read.text.toFixed(0)}</span><button class="hb" data-hb="${i}" aria-pressed="${isKept(e.q) >= 0}" aria-label="Keep ${e.n}" title="Keep">${HEART}</button></p></div>`;
              })
              .join("")}</div>`
          : '<p class="none">Nothing yet. Press the heart under a picture to keep it here.</p>'
      }`,
  ).join("");
  todo =
    world.ok && !/four|figures/.test(app.dataset.mode!)
      ? LIST.map((e, i) => [e.t, $<HTMLCanvasElement>(`[data-w="${i}"] canvas`, wall)!])
      : [];
  requestAnimationFrame(shoot);
}
/* two pictures a frame, so that the wall fills while it can already be used. The app behind it stands still meanwhile, unless it has
   something to finish first */
function shoot() {
  if (!wall.open || !todo.length || !world.ok || !P.box) return;
  const a = todo.slice(0, 2),
    r = stage.getBoundingClientRect(),
    b = P.box,
    k = world.stats().DPR,
    z = Math.min(2, devicePixelRatio || 1),
    done = world.snap(
      a.map(q => q[0]),
      (cv, i) => {
        const c = a[i][1],
          w = c.clientWidth,
          h = c.clientHeight;
        if (!w) return;
        c.width = w * z;
        c.height = h * z;
        const s = Math.min(r.width / w, r.height / h),
          x = b.left + (b.width - w * s) / 2,
          y = b.top + (b.height - h * s) / 2;
        c.getContext("2d")!.drawImage(cv, x * k, y * k, w * s * k, h * s * k, 0, 0, c.width, c.height);
      },
    );
  P.hold = done;
  if (done) todo.splice(0, 2);
  else wake();
  requestAnimationFrame(shoot);
}
export function openWall() {
  if (/four|figures/.test(app.dataset.mode!) && world.ok) layout("model");
  wac = null;
  wall.showModal();
  wall.scrollTop = 0;
  hang();
}
wall.addEventListener("close", () => {
  todo = [];
  LIST = [];
  $("#tl")!.innerHTML = "";
  P.hold = false;
  world.dirty();
  wake();
  draw();
});
wall.addEventListener("change", e => {
  const t = e.target as HTMLInputElement;
  if (t.name != "wac") return;
  wac = t.value;
  const y = wall.scrollTop;
  hang();
  wall.scrollTop = y;
  $("#wac-" + wac.replace("#", ""), wall)?.focus({ preventScroll: true });
});
wall.addEventListener("click", e => {
  const q = (s: string) => (e.target as Element).closest<HTMLElement>(s);
  let b: HTMLElement | null;
  if ((b = q("[data-t]"))) {
    tab = +b.dataset.t!;
    hang();
    $(`[data-t="${tab}"]`, wall)!.focus();
  } else if ((b = q("[data-hb]"))) {
    const { q: it } = LIST[+b.dataset.hb!];
    keep(it);
    b.setAttribute("aria-pressed", String(isKept(it) >= 0));
  } else if ((b = q("[data-w]"))) {
    const { q: it } = LIST[+b.dataset.w!];
    wall.close();
    change(() => (tab == 1 ? (side().ac = it.ac) : wear(it.bg, it.ac, it.pan)));
  } else if (q(".x")) wall.close();
});
sys.addEventListener("change", () => {
  if (COL.mode != "auto") return;
  recolour();
  draw();
});
