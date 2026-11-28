import { useEffect, useRef } from "react";
import { saveLessonProgress } from "../academy";

/** Count active, visible time. The API caps each increment by elapsed server time. */
export function useLessonProgress(
  sessionId: string, enabled: boolean, sample: () => number | { percent: number; playing: boolean } | null, onError?: (message: string) => void,
) {
  const current = useRef({ sample, onError });
  current.current = { sample, onError };
  useEffect(() => {
    if (!enabled) return;
    let seconds = 0;
    let waiting = false;
    let sentPercent: number | undefined;
    let previousTick = performance.now();
    let active = true;
    let lastPercent: number | null = null;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = Math.min(1, Math.round((now - previousTick) / 1000));
      previousTick = now;
      if (document.hidden) return;
      const value = current.current.sample();
      if (value === null) return;
      const { percent, playing } = typeof value === "number" ? { percent: value, playing: true } : value;
      lastPercent = percent;
      if (playing) seconds += elapsed;
      const complete = percent === 100 && sentPercent !== 100;
      if (waiting || (!complete && sentPercent !== undefined && seconds < 5)) return;
      waiting = true;
      const counted = Math.min(30, seconds);
      void saveLessonProgress(sessionId, percent, counted).then(() => {
        sentPercent = percent;
        seconds = Math.max(0, seconds - counted);
      }).catch((err: unknown) => {
        if (active) current.current.onError?.(err instanceof Error ? err.message : "ثبت پیشرفت ناموفق بود");
      }).finally(() => { waiting = false; });
    }, 1000);
    return () => {
      active = false;
      clearInterval(timer);
      if (!waiting && lastPercent !== null && seconds > 0) {
        void saveLessonProgress(sessionId, lastPercent, Math.min(30, seconds)).catch(() => {});
      }
    };
  }, [sessionId, enabled]);
}

export function sampleMedia(media: HTMLMediaElement | null): { percent: number; playing: boolean } | null {
  if (!media || !Number.isFinite(media.duration) || media.duration <= 0 || media.seeking || (media.paused && !media.ended)) return null;
  let played = 0;
  for (let index = 0; index < media.played.length; index++) {
    played += media.played.end(index) - media.played.start(index);
  }
  return { percent: Math.min(100, Math.floor((played + 0.2) * 100 / media.duration)), playing: !media.paused && !media.ended };
}
