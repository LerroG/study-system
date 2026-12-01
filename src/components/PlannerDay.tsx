import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getLocalDate } from "../core/planner/calendar";
import { useEducationSession, useEducationStore } from "../stores/educationStore";
import { PlannerDateContext } from "./plannerDateContext";

export default function PlannerDay({ children }: { children: ReactNode }) {
  const [date, setDate] = useState(() => getLocalDate(new Date()));
  const replacing = useEducationSession((state) => state.replacing);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setDate(getLocalDate(now));
      if (!replacing) useEducationStore.getState().ensureDailyPlan();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      // Wake at local midnight and detect clock or time zone changes while the tab is open.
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
  }, [replacing]);

  return <PlannerDateContext.Provider value={date}>{children}</PlannerDateContext.Provider>;
}
