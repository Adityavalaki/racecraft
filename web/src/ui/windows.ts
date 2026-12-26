/* More than one window. The main one has the clock, the session and the colours; every other shows one screen and follows it. All
   windows of the app share one browser profile, so they reach each other over a channel, without the server. */
import { BY, R, S } from "../race/engine";
import { $ } from "../views/parts";
import { seek, setRate } from "./dock";
import { toast } from "./dom";
import { PRESS } from "./keys";
import { figure } from "./panel";
import { followed, hide, recolour, slow, wake } from "./page";
import { open as openSession } from "./session";
import { COL, takeCol, type Colours } from "./studio";
import { SOLO } from "./view";

/** where the main window is */
interface State {
  id: string;
  t: number;
  on: boolean;
  rate: number;
  sel: string;
  riv: string;
  hide: boolean;
  mph: boolean;
  col: Omit<Colours, "kept">;
}
type Word =
  | ({ kind: "state" } & State)
  | { kind: "ask"; t: number; sel: string; riv: string }
  | { kind: "press"; code: string; shift: boolean }
  | { kind: "hello" };

const air = typeof BroadcastChannel == "undefined" ? null : new BroadcastChannel("racecraft"),
  post = (w: Word) => air?.postMessage(w),
  state = (): State => ({
    id: R.id,
    t: +S.t.toFixed(2),
    on: S.on,
    rate: S.rate,
    sel: S.sel,
    riv: S.riv,
    hide: S.hide,
    mph: S.mph,
    col: { mode: COL.mode, day: COL.day, night: COL.night, ln: COL.ln, cb: COL.cb },
  });
let others = false, // a window has said hello
  taking = false, // what changes now came from the main window
  got = false,
  said = "",
  worn = "",
  latest: State | null = null;
/** Something changed here: the main window says so, another one asks for it. */
export const tell = () => {
  if (!R) return;
  if (!SOLO) {
    if (others) post({ kind: "state", ...state() });
  } else if (got && !taking) post({ kind: "ask", t: S.t, sel: S.sel, riv: S.riv });
};
export const press = (code: string, shift: boolean) => post({ kind: "press", code, shift });

/** Both drivers are known, and one of them is new. */
const other = (m: { sel: string; riv: string }) =>
    Object.hasOwn(BY, m.sel) && Object.hasOwn(BY, m.riv) && m.sel != m.riv && (m.sel != S.sel || m.riv != S.riv),
  pair = (m: { sel: string; riv: string }) => {
    S.sel = m.sel;
    S.riv = m.riv;
    followed();
  };
let opening = false;
async function obey(m: State) {
  latest = m;
  if (opening) return;
  if (m.id != R?.id) {
    opening = true;
    await openSession(m.id).catch(() => {});
    opening = false;
    if (latest.id == R?.id) void obey(latest); // it has gone on meanwhile
    return;
  }
  taking = true;
  try {
    S.on = m.on;
    if (m.rate != S.rate) setRate(m.rate);
    if (m.hide != S.hide) hide();
    if (m.mph != S.mph) {
      S.mph = m.mph;
      slow();
      figure();
    }
    if (other(m)) pair(m);
    if (Math.abs(S.t - m.t) > (m.on ? 0.25 + 0.3 * S.rate : 0.05)) seek(m.t);
    const c = JSON.stringify(m.col);
    if (c != worn) {
      worn = c;
      takeCol(m.col);
      recolour();
    }
  } finally {
    taking = false;
    got = true;
  }
  wake();
}
if (air)
  air.onmessage = ({ data: m }: MessageEvent<Word>) => {
    if (SOLO) {
      if (m?.kind == "state") void obey(m);
      return;
    }
    if (m?.kind == "hello") {
      others = true;
      tell();
    } else if (!R || !m) return;
    else if (m.kind == "press") {
      if (Object.hasOwn(PRESS, m.code) && !$("dialog[open]")) PRESS[m.code](m.shift);
    } else if (m.kind == "ask") {
      if (other(m)) pair(m);
      if (Math.abs(m.t - S.t) > 1 + S.rate * 0.4) seek(m.t);
    }
  };
/** A window of its own says that it is there, once it can show something. */
export const hello = () => post({ kind: "hello" });
if (!SOLO)
  setInterval(() => {
    if (!others || !R) return;
    const s = JSON.stringify(state());
    if (s == said) return;
    said = s;
    tell();
  }, 200);

/** The screen that is on, in a window of its own. The app makes that window; a browser opens one itself. */
export async function openWindow() {
  const q = new URLSearchParams({ feature: S.cur, session: R.id });
  const made = await fetch(`/api/app/window?${q}`, { method: "POST" }).then(
    r => r.ok,
    () => false,
  );
  if (!made && !window.open(`${location.pathname}?${q}`, "racecraft-" + S.cur, "width=1280,height=860"))
    toast("The browser did not allow another window");
}
const own = $("#ow")!;
own.hidden = !!SOLO;
own.onclick = () => void openWindow();
