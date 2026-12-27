import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearAnswers, harmless, LIVE_KEY } from "./api";

afterEach(() => vi.unstubAllGlobals());

function serve(body: unknown = { drivers: [] }, ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, status: ok ? 200 : 500, statusText: "x", json: async () => body }) as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("the season screens' shared answers", () => {
  it("fetches once however many ask, until new data clears them", async () => {
    const fetchMock = serve();
    await Promise.all([api.standings("2026_19_R", "before"), api.standings("2026_19_R", "before")]);
    await api.standings("2026_19_R", "before");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await api.standings("2026_19_R", "after");
    expect(fetchMock).toHaveBeenCalledTimes(2);                  // another moment is another answer
    clearAnswers();
    await api.standings("2026_19_R", "before");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not keep a failure", async () => {
    const fetchMock = serve({ detail: "no" }, false);
    await expect(api.pitCrews("2026_19_R", "before")).rejects.toThrow();
    await expect(api.pitCrews("2026_19_R", "before")).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("lets one screen stop listening without cancelling it for the next", async () => {
    const fetchMock = serve({ pairs: [] });
    const leaving = new AbortController();
    const first = api.teammates("2026_19_R", "before", leaving.signal);
    leaving.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await expect(api.teammates("2026_19_R", "before")).resolves.toEqual({ pairs: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never keeps a live session's", async () => {
    const fetchMock = serve();
    await api.tyreSets(LIVE_KEY);
    await api.tyreSets(LIVE_KEY);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("words from outside", () => {
  it("can never become part of the page", async () => {
    const nasty = { event_name: `<img src=x onerror=alert('1')>`, "<b>": [{ text: `" onclick="go()` }, 4, null, true] };
    serve(nasty);
    const got = await api.replay("2026_19_R");
    const box = document.createElement("div");
    box.innerHTML = `<p title="${JSON.stringify(got).replaceAll('"', "")}">${(got as unknown as typeof nasty).event_name}</p>`;
    expect(box.querySelectorAll("*").length).toBe(1);
    expect(box.firstElementChild!.getAttributeNames()).toEqual(["title"]);
    expect(harmless(nasty)["<b>"]).toBeUndefined();
    expect(harmless([4, null, true, "São Paulo & D'Ambrosio"])).toEqual([4, null, true, "São Paulo & D’Ambrosio"]);
  });
});
