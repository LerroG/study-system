import { Link } from "react-router";
import { useEducationStore } from "../../stores/educationStore";
import type { ActiveSession } from "../../types";
import { formatSessionClock, sessionStatusLabels } from "../../utils/sessions";
import { useSessionClock } from "./useSessionClock";

function Banner({ active }: { active: ActiveSession }) {
  const seconds = useSessionClock(active);
  return (
    <aside className="page-panel active-session-banner" aria-label="Активное занятие">
      <div><strong>{active.lessonTitle}</strong><p className="plan-muted">{sessionStatusLabels[active.status]}</p></div>
      <time className="session-clock">{formatSessionClock(seconds)}</time>
      <Link className="page-link" to="/session">Вернуться к занятию</Link>
    </aside>
  );
}

export default function ActiveSessionBanner() {
  const active = useEducationStore((state) => state.activeSession);
  return active ? <Banner key={active.id} active={active} /> : null;
}
