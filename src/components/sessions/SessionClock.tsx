import type { ActiveTimer } from "../../types";
import { formatSessionClock } from "../../utils/sessions";
import { useSessionClock } from "./useSessionClock";

export default function SessionClock({ session }: { session: ActiveTimer }) {
  const seconds = useSessionClock(session);
  return <time className="session-clock" aria-label="Длительность занятия" dateTime={`PT${seconds}S`}>{formatSessionClock(seconds)}</time>;
}
