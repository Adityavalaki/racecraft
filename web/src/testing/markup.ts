/* The markup of the real page, for tests. It has to be there before a module of the page loads: they look for their places in it. */
import page from "../../index.html?raw";

document.body.innerHTML = page.replace(/^[^]*<body>|<\/body>[^]*$|<script[^]*?<\/script>/g, "");
HTMLCanvasElement.prototype.getContext = () => null; // no graphics card, and nothing to draw a figure on
// jsdom has neither dialogs nor popovers nor fonts: just enough of them to see what is open
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event("close"));
  },
});
HTMLElement.prototype.togglePopover = function (on) {
  this.dataset.shown = String(!!on);
  return !!on;
};
Object.assign(document, {
  fonts: Object.assign(new EventTarget(), { ready: Promise.resolve(), check: () => true, load: async () => [] }),
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
