/* Which of the two looks is on, light or dark, and the button for it. The colours themselves are in ui/page.css and draw/paint.ts. */
import { make } from "../draw/paint";
import { D } from "../race/engine";
import { $ } from "../views/parts";
import { toast } from "./dom";
import { recolour } from "./page";
import { keep, kept } from "./store";
import { SOLO } from "./view";

/** cb: easier to tell apart, no red beside green */
export const LOOK = { dark: kept().dark === true, cb: kept().cb === true };
/** The colours of a look for the cars on screen. */
export const paintOf = (dark: boolean) =>
  make(
    dark,
    LOOK.cb,
    D.map(d => [d.team, d.hex]),
  );

const button = $("#bt")!,
  SUN =
    '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.300M12 19.200v2.300M2.500 12h2.300M19.200 12h2.300M5.300 5.300l1.600 1.600M17.100 17.100l1.600 1.600M5.300 18.700l1.600-1.600M17.100 6.900l1.600-1.600"/>',
  MOON = '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>';
function sign() {
  button.innerHTML = `<svg viewBox="0 0 24 24">${LOOK.dark ? SUN : MOON}</svg>`;
  button.title = (LOOK.dark ? "Light" : "Dark") + " (T)";
  button.setAttribute("aria-label", LOOK.dark ? "Switch to light" : "Switch to dark");
}
sign();
/** Changes the look and remembers it; the page takes it on. */
export function setLook(q: Partial<typeof LOOK>) {
  Object.assign(LOOK, q);
  keep(LOOK);
  if (q.dark != null && !SOLO)
    void fetch(`/api/app/look?name=${LOOK.dark ? "dark" : "light"}`, { method: "POST" }).catch(() => {}); // for the app's next start
  sign();
  recolour();
}
export const flip = () => {
  setLook({ dark: !LOOK.dark });
  toast(LOOK.dark ? "Dark" : "Light");
};
button.onclick = flip;
