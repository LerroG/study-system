import { useEffect, useState } from "react";
import { elapsedMs } from "../../core/sessions";
import type { ActiveTimer } from "../../types";

export function useSessionClock(timer: ActiveTimer) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (timer.runningSince === null) return;
    const refresh = () => setNow(Date.now());
    const interval = window.setInterval(refresh, 250);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [timer.runningSince]);
  return Math.floor(elapsedMs(timer, now) / 1000);
}
