import { useEffect, useState } from "react";
import { getSessionDuration } from "../../core/sessions";
import type { ActiveSession } from "../../types";

export function useSessionClock(session: ActiveSession | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (session?.status !== "running") return;
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [session?.status]);
  return session ? getSessionDuration(session.segments, Math.max(session.updatedAt, now)) : 0;
}
