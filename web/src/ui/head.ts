/* The sentence at the top: always one line, always the full width; the letters take up the slack. The names in it are choices: a press
   opens the drivers under the name, in the order they are running now, and the race goes on meanwhile. */
import { O, S, clamp } from "../race/engine";
import { $, $$, teamN } from "../views/parts";
import { head, now, plain } from "./dom";
import { follow, followed, slow, wake } from "./page";

/* ---------- something has just happened: its sentence stands in for the usual one for a few seconds */
let ev: { s: string; until: number } | null = null;
export const event = (s: string, ms = 4200) => {
  ev = { s, until: now() + ms };
  slow();
  wake();
};
/** That sentence, while its time lasts; end: it is over now. */
export const spoken = (end = false) => {
  if (end || (ev && now() > ev.until)) ev = null;
  return ev?.s ?? "";
};

/* ---------- the size and the letter width that fill the line exactly */
const probe = document.createElement("span");
probe.className = "pr";
head.append(probe);
let id = "", // what the last measure was made for: the words without their figures, and the room
  was = "",
  hs: HTMLElement | null = null;
/** The line or its letters have changed: measure again. */
export const refit = () => (id = "");
export function sentence(html: string) {
  const t = plain(html).trim();
  if (/^[^.]*\.$|^[^.]*\d\.\d[^.]*\.$/.test(t)) html = html.replace(/\.\s*$/, ""); // one sentence alone needs no full stop
  const w = head.clientWidth,
    h = head.clientHeight,
    next = [plain(html).replace(/\d/g, "0"), w, h].join("|");
  if (html == was && next == id) return;
  was = html;
  if (next == id && hs) {
    // only the figures changed: the names stay the same buttons, with the pointer or the keys on them
    const q = document.createElement("span"),
      like = (a: Node, b: Node) =>
        a.nodeName == b.nodeName && (a as HTMLElement).dataset?.d == (b as HTMLElement).dataset?.d;
    q.innerHTML = html;
    const a = [...hs.childNodes],
      b = [...q.childNodes];
    if (a.length == b.length && a.every((e, i) => like(e, b[i])))
      a.forEach((e, i) => {
        if (e.nodeType == 3 && e.nodeValue != b[i].nodeValue) e.nodeValue = b[i].nodeValue;
      });
    else {
      hs.innerHTML = html;
      pressable();
    }
    return;
  }
  id = next;
  let f = h * 0.8,
    s = 100;
  probe.innerHTML = html;
  const at = (x: number) => {
    probe.style.fontStretch = x + "%";
    return probe.getBoundingClientRect().width / 100;
  };
  probe.style.fontSize = "100px";
  const W = [50, 75, 100, 125, 150].map(at),
    room = w * 0.995;
  if (W[0] * f > room) {
    f = room / W[0];
    s = 50;
  } else {
    const i = W.findIndex(q => q * f > room);
    s = i < 0 ? 150 : 50 + (i - 1 + (room / f - W[i - 1]) / (W[i] - W[i - 1])) * 25;
    f = Math.min(f, room / at(s));
  }
  const n = document.createElement("span");
  n.innerHTML = html;
  n.style.fontSize = f.toFixed(1) + "px";
  n.style.fontStretch = s.toFixed(1) + "%";
  if (hs) {
    const o = hs;
    o.className = "out";
    setTimeout(() => o.remove(), 170);
  }
  head.append(n);
  hs = n;
  pressable();
}
const names = () => $$("[data-who]", hs ?? head),
  pressable = () => {
    for (const b of names()) {
      b.tabIndex = 0;
      b.setAttribute("role", "button");
      b.setAttribute("aria-haspopup", "listbox");
      b.title = "Choose another driver";
    }
  };

/* ---------- the list under a name */
const who = $("#who")!;
let asked = 0; // 0 the driver you follow, 1 the one you compare with
function ask(b: HTMLElement) {
  asked = +b.dataset.who!;
  const r = b.getBoundingClientRect(),
    cur = b.dataset.d,
    o = [...O.filter(o => o.d.run), ...O.filter(o => !o.d.run)];
  who.style.gridTemplateRows = `repeat(${Math.ceil(o.length / 2)},33px)`;
  who.innerHTML = o
    .map(({ d, out }, i) => {
      const gone = out || !d.run;
      return `<button role="option" data-w="${d.c}" aria-selected="${d.c == cur}" class="${d.c != cur && (d.c == S.sel || d.c == S.riv) ? "vs" : ""}" style="--t:${d.pc}"><span class="r">${gone ? "" : i + 1}</span><i class="tm"></i><b>${d.sn}</b><span>${gone ? "Out" : teamN(d.team)}</span></button>`;
    })
    .join("");
  who.showPopover();
  b.setAttribute("aria-expanded", "true");
  who.style.left = clamp(r.left, 8, innerWidth - who.offsetWidth - 8) + "px";
  who.style.top = Math.min(r.bottom + 10, innerHeight - who.offsetHeight - 8) + "px";
  ($("[aria-selected=true]", who) ?? (who.firstElementChild as HTMLElement)).focus();
}
const name = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-who]");
head.onclick = e => {
  const b = name(e);
  if (b) ask(b);
};
head.onkeydown = e => {
  const b = name(e);
  if (!b || !/^(Enter|Space|ArrowDown)$/.test(e.code)) return;
  e.preventDefault();
  e.stopPropagation();
  ask(b);
};
who.onclick = e => {
  const c = (e.target as Element).closest<HTMLElement>("[data-w]")?.dataset.w;
  if (!c) return;
  who.hidePopover();
  follow(c, asked == 1);
  $(`[data-who="${asked}"]`, hs ?? head)?.focus();
};
who.onkeydown = e => {
  e.stopPropagation();
  const n = Math.ceil(who.children.length / 2),
    d = { ArrowDown: 1, ArrowUp: -1, ArrowRight: n, ArrowLeft: -n }[e.code];
  if (!d) return;
  e.preventDefault();
  const a = [...who.children] as HTMLElement[];
  a[clamp(a.indexOf(document.activeElement as HTMLElement) + d, 0, a.length - 1)].focus();
};
who.addEventListener("toggle", e => {
  if ((e as ToggleEvent).newState == "closed")
    for (const b of $$("[aria-expanded]", head)) b.removeAttribute("aria-expanded");
});
/** The first two of the race into the headline. */
export const firstTwo = () => {
  S.sel = O[0].d.c;
  S.riv = O[1].d.c;
  followed();
  names()[0]?.focus();
};
