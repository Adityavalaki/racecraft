/* The start. Every lamp is one real step, and the app is already on the page behind them. */
import * as studio from "./ui/studio";
import * as world from "./draw/world";
import { R, S, calm } from "./race/engine";
import { SCR } from "./views";
import { $, $$ } from "./views/parts";
import { play } from "./ui/dock";
import { app, head, line, nav, now, sheet, toast, tower } from "./ui/dom";
import * as first from "./ui/first";
import { fit, fitNav, go, place, show, slow } from "./ui/page";
import { lists, look, newest, open } from "./ui/session";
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

async function start() {
  const began = now();
  if (SOLO) {
    document.body.classList.add("solo");
    document.title = `${SCR[SOLO].n} · Racecraft`;
  }
  restore();
  world.paint(studio.look(0), true);
  world.start();
  world.zones([
    document.body,
    ..."#studio #wall #toast #first #race #tools #tc #sc #pick .duel.l .duel.r #cam #nowl #four #go #dock #tags #dot #shelf #find #set"
      .split(" ")
      .map(s => $(s)!),
    nav,
    head,
    tower,
    sheet,
    line,
  ]);
  studio.draw();
  play(false);
  place(true);
  fitNav();
  document.body.classList.add("lit");
  words("Racecraft");
  lamp(1); // the page

  await sure(lists);
  lamp(2); // what there is
  if (!SOLO && !kept().first) {
    P.first = true; // the first start comes next, and there is only the ground behind it
    app.classList.add("away");
  }
  const wanted = new URLSearchParams(location.search).get("session") ?? "",
    id = SOLO && /^[A-Za-z0-9_]{1,40}$/.test(wanted) ? wanted : newest();
  if (id) await sure(() => open(id));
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
