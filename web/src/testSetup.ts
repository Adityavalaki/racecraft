import { afterEach } from "vitest";
import { clearAnswers } from "./api";

// Each test serves its own answers.
afterEach(() => clearAnswers());

// jsdom has no media queries: a screen that moves, by day.
globalThis.matchMedia ??= (media: string) =>
  ({ matches: false, media, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
