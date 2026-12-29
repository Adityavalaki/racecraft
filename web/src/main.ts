/* The start. Every lamp is one real step. The app comes up behind them with its first session; before that nothing in it can be pressed. */
import { HttpError } from "./api";
import * as world from "./draw/world";
import { R, S, calm } from "./race/engine";
import { SCR } from "./views";
import { $, $$ } from "./views/parts";
import { play } from "./ui/dock";
import { app, head, line, nav, now, sheet, toast, tower } from "./ui/dom";
import * as first from "./ui/first";
import { LOOK, paintOf } from "./ui/look";
import { fit, fitNav, go, place, show, slow } from "./ui/page";
import { best, lists, look, open } from "./ui/session";
import { restore } from "./ui/settings";
import "./ui/shelf";
import { kept } from "./ui/store";
import { P, SOLO } from "./ui/view";
import { hello } from "./ui/windows";

const lights = $("#lights")!,
  lamp = (n: number) => $$("i", lights).forEach((e, i) => e.classList.toggle("on", i < n)),
  words = (t: string) => ($("p", lights)!.textContent = t),
  wait = (ms: number) => new Promise(r => setTimeout(r, ms)),
  drawn = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

/** Tries again until it works: the server can still be on its way up. */
async function sure<T>(f: () => Promise<T>): Promise<T> {
  for (;;)
    try {
      return await f();
    } catch (e) {
      words((e as Error).message);
      await wait(2000);
    }
}

/** The server has this session but cannot show it, a live one that is not ready or a broken one: then the next one is opened.
    A fault of the server's own (500 and up) may pass, so that one is asked for twice. */
const refused = () => {
  let faults = 0;
  return (e: Error) => {
    if (e instanceof HttpError && (e.status < 500 || faults++)) return false;
    throw e;
  };
};

async function start() {
  const began = now();
  if (SOLO) {
    document.body.classList.add("solo");
    document.title = `${SCR[SOLO].n} · Racecraft`;
  }
  restore();
  world.paint(paintOf(LOOK.dark), true);
  world.start();
  world.zones([
    document.documentElement,
    ..."#toast #first #race #tools #tc #sc #pick .duel.l .duel.r #cam #nowl #four #go #dock #tags #dot #shelf #find #set"
      .split(" ")
      .map(s => $(s)!),
    nav,
    head,
    tower,
    sheet,
    line,
  ]);
  play(false);
  place(true);
  fitNav();
  document.body.classList.add("lit");
  words("Racecraft");
  lamp(1); // the page

  await sure(lists);
  lamp(2); // what there is
  P.first = !SOLO && !kept().first; // the first start comes next, and there is only the ground behind it
  const wanted = new URLSearchParams(location.search).get("session") ?? "",
    all = SOLO && /^[A-Za-z0-9_]{1,40}$/.test(wanted) ? [wanted, ...best()] : best();
  for (const id of all.slice(0, 9)) {
    // when the server can read none of them, the app opens without a session
    const no = refused();
    if (await sure(() => open(id).catch(no))) break;
  }
  app.inert = false;
  if (!P.first) app.classList.remove("away");
  lamp(3); // the session

  await Promise.race([document.fonts.ready, wait(2500)]);
  world.fonts();
  fitNav();
  lamp(4); // the letters
  if (R) go(S.cur, true);
  await drawn();
  lamp(5); // the picture
  await wait(calm ? 0 : Math.max(120, 700 - (now() - began)));
  lamp(0);
  lights.classList.add("go");
  setTimeout(() => lights.remove(), 320);
  if (R) {
    slow();
    show();
  }
  if (SOLO) return hello();
  look();
  if (R && kept().first) play(!calm);
  else await first.open();
}

new ResizeObserver(fit).observe(app);
document.fonts.addEventListener("loadingdone", () => {
  world.fonts();
  fit();
});
void start().catch((e: Error) => toast(e.message));
