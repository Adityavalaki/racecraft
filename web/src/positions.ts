import { useEffect, useRef, useState } from "react";
import { api, type Frames } from "./api";
import { HISTORY_S, mergeFrames, plan, sample, windowFor } from "./race/frames";

export { HISTORY_S, WINDOW_S, mergeFrames, plan, sample } from "./race/frames";

/**
 * Car positions for the track map, buffered ahead of the clock.
 *
 * Asking the server for every animation frame would mean dozens of requests a
 * second, so a window of positions is fetched at a fixed rate and the map
 * interpolates locally between samples.
 *
 * The fetching deliberately does not live in an effect keyed on the clock.
 * An earlier version did, and since the clock changes ~60 times a second, each
 * tick tore down the previous effect and aborted the request it had started:
 * the buffer never arrived and the cars sat still. Anything that re-rendered
 * the app — selecting a driver, for instance — froze the map the same way.
 * Instead a timer looks at the latest clock value held in a ref, and requests
 * are only aborted when the session changes or the component goes away.
 */
const CHECK_MS = 120;
export interface Positions {
  at: (t: number) => Record<number, { x: number; y: number }>;
  loading: boolean;
}

export function usePositions(sessionKey: string | null, t: number, enabled: boolean, speed = 1): Positions {
  const buffer = useRef<Frames | null>(null);
  const clock = useRef(t);
  const pace = useRef(speed);
  pace.current = speed;
  const fetching = useRef(false);
  const [, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  clock.current = t;

  useEffect(() => {
    buffer.current = null;
    if (!sessionKey || !enabled) return;

    const controller = new AbortController();
    let stopped = false;

    const maybeFetch = () => {
      if (stopped || fetching.current) return;
      const next = plan(buffer.current, clock.current);
      if (!next) return;
      const { start, replace: outside } = next;
      fetching.current = true;
      setLoading(true);
      const { seconds, hz } = windowFor(pace.current);
      api
        .frames(sessionKey, start, start + seconds, hz, controller.signal)
        .then((frames) => {
          if (stopped) return;
          const previous = buffer.current;
          buffer.current = !outside && previous
            ? mergeFrames(previous, frames, clock.current - HISTORY_S)
            : frames;
          setVersion((v) => v + 1);
        })
        .catch((error) => {
          if (error.name !== "AbortError") console.error(error);
        })
        .finally(() => {
          fetching.current = false;
          if (!stopped) setLoading(false);
        });
    };

    maybeFetch();
    const timer = setInterval(maybeFetch, CHECK_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      controller.abort();
    };
  }, [sessionKey, enabled]);

  return {
    loading,
    at: (time: number) => sample(buffer.current, time),
  };
}
