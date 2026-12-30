/* The choice between the two views: the server is told first, then the page is opened again. */
import { beforeEach, expect, test, vi } from "vitest";
import "./testing/page";
import { switchView } from "./switchView";
import { openSet } from "./ui/settings";
import { keep } from "./ui/store";

const asked: string[] = [];
let status = 200;
beforeEach(() => {
  asked.length = 0;
  status = 200;
  localStorage.clear();
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(url);
    // a browser without the desktop app has no windows to close
    return Promise.resolve(new Response("{}", { status: url.includes("windows") ? 404 : status }));
  });
});

test("the simple view, and back to the light or dark that was on", async () => {
  const go = vi.fn();
  await switchView("simple", go);
  await switchView("aesthetic", go);
  keep({ dark: true });
  await switchView("aesthetic", go);
  expect(asked.filter(u => u.includes("look"))).toEqual(["simple", "light", "dark"].map(n => `/api/app/look?name=${n}`));
  expect(asked[1]).toBe("/api/app/windows/close");
  expect(go).toHaveBeenCalledTimes(3);
});

test("a server that refuses leaves everything as it is", async () => {
  status = 500;
  const go = vi.fn();
  await expect(switchView("simple", go)).rejects.toThrow("could not be changed");
  expect(go).not.toHaveBeenCalled();
  expect(asked).toHaveLength(1);
});

test("Settings offers both, and says which one is on", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  openSet("display");
  const button = (v: string) => document.getElementById(`sv-view${v}`)!;
  expect(button("aesthetic").getAttribute("aria-pressed")).toBe("true");
  button("aesthetic").click();
  expect(asked).toHaveLength(0);
  status = 500; // so that the test page is not sent away
  button("simple").click();
  expect(asked).toEqual(["/api/app/look?name=simple"]);
});
