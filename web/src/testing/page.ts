import "./markup";
import { vi } from "vitest";
import { api } from "../api";
import { rank, S } from "../race/engine";
import { plain } from "../ui/dom";
import { open } from "../ui/session";
import { car, replay } from "./replay";

/** Puts a session on the page, the way the app does. */
export async function show(...given: Parameters<typeof replay>) {
  const answer = replay(...given);
  vi.spyOn(api, "replay").mockResolvedValue(answer);
  vi.spyOn(api, "liveAttach").mockResolvedValue({} as never);
  await open(answer.session_key);
}
/** Moves the clock without anything that comes with it. */
export const at = (t: number) => {
  S.t = t;
  return rank();
};
/** What makes the example session one of another kind. */
export const named = (session_name: string) => ({
  session: { ...replay([car("AAA", 1, 1, 1)]).session, session_name },
});
export { plain };
