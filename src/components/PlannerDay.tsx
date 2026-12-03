import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getLocalDate } from "../core/planner/calendar";
import { useStudyStore } from "../stores/studyStore";
import { ensureDailyPlan } from "../stores/studyActions";
import { PlannerDateContext } from "./plannerDateContext";

export default function PlannerDay({ children }: { children: ReactNode }) {
  const [date, setDate] = useState(() => getLocalDate(new Date()));
  const busy = useStudyStore((state) => state.busy);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setDate(getLocalDate(now));
      if (!busy) ensureDailyPlan();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, Math.min(midnight.getTime() - now.getTime(), 60_000));
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [busy]);

  return <PlannerDateContext.Provider value={date}>{children}</PlannerDateContext.Provider>;
}
