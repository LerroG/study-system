import { getLocalDate } from "../core/planner/calendar";
import { transitionSession } from "../core/sessions";
import { activeSessionError, getTarget, prepareManualCompletion, prepareTimerCompletion } from "../core/sessions/completion";
import type { ManualSessionInput, SessionSelection } from "../core/sessions/completion";
import type { ActiveSession, EducationData, SessionOutcome, StudySessionStatus } from "../types";

type SessionResult = { ok: true } | { ok: false; error: string };
type Change = Partial<EducationData>;

export function createSessionActions(get: () => EducationData, set: (data: Change) => unknown, editingError: () => string | undefined) {
  function setStatus(id: string, status: StudySessionStatus): SessionResult {
    const error = editingError();
    if (error) return { ok: false, error };
    const { activeSession } = get();
    if (!activeSession || activeSession.id !== id) return { ok: false, error: "Активное занятие не найдено." };
    const next = transitionSession(activeSession, status, Date.now());
    if (next !== activeSession) set({ activeSession: next });
    return { ok: true };
  }

  return {
    startSession(selection: SessionSelection): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const data = get();
      if (data.activeSession) return { ok: false, error: activeSessionError };
      const now = Date.now();
      const target = getTarget(data, selection, getLocalDate(new Date(now)));
      if (!target) return { ok: false, error: "Урок, задание или повторение больше недоступно." };
      const activeSession: ActiveSession = {
        ...target, id: crypto.randomUUID(), status: "running", startedAt: now, updatedAt: now,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, segments: [{ startedAt: now, endedAt: null }],
        notes: "", needsTimeReview: false,
      };
      set({ activeSession });
      return { ok: true };
    },
    pauseSession: (id: string) => setStatus(id, "paused"),
    resumeSession: (id: string) => setStatus(id, "running"),
    prepareSessionCompletion: (id: string) => setStatus(id, "finishing"),
    updateSessionNotes(id: string, notes: string): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const { activeSession } = get();
      if (!activeSession || activeSession.id !== id) return { ok: false, error: "Активное занятие не найдено." };
      if (activeSession.notes !== notes) set({ activeSession: { ...activeSession, notes } });
      return { ok: true };
    },
    discardSession(id: string, confirmed: boolean): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const { activeSession } = get();
      if (!activeSession) return { ok: true };
      if (!confirmed || activeSession.id !== id) return { ok: false, error: "Подтвердите отмену текущего занятия." };
      set({ activeSession: null });
      return { ok: true };
    },
    completeSession(id: string, outcome: SessionOutcome): SessionResult {
      const blocked = editingError();
      if (blocked) return { ok: false, error: blocked };
      const data = get();
      if (data.studySessions.some((session) => session.id === id)) return { ok: true };
      const change = prepareTimerCompletion(data, id, outcome, new Date());
      if (typeof change === "string") return { ok: false, error: change };
      set(change);
      return { ok: true };
    },
    createManualSession(input: ManualSessionInput): SessionResult {
      const blocked = editingError();
      if (blocked) return { ok: false, error: blocked };
      const data = get();
      if (data.studySessions.some(({ id }) => id === input.id)) return { ok: true };
      const change = prepareManualCompletion(data, input, new Date());
      if (typeof change === "string") return { ok: false, error: change };
      set(change);
      return { ok: true };
    },
  };
}
