import { lazy, Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { usePlannerDate } from "../components/plannerDateContext";
import SessionOutcomeFields from "../components/sessions/SessionOutcomeFields";
import SessionMaterials from "../components/lessons/SessionMaterials";
import { useSessionClock } from "../components/sessions/useSessionClock";
import { isReviewDue } from "../core/sessions/reviews";
import { resolveStudyLesson } from "../core/sessions/targets";
import { useEducationStore } from "../stores/educationStore";
import type { ActiveSession, DailyPlan, StudySessionType } from "../types";
import { formatSessionClock, readSessionOutcome, sessionStatusLabels, sessionTypeLabels, sessionUrl } from "../utils/sessions";

const AssistantPanel = lazy(() => import("../components/assistant/AssistantPanel"));

function findTask(plan: DailyPlan | undefined, lessonId: string, type: StudySessionType) {
  return plan?.tasks.find((task) => task.status === "pending" && task.lessonId === lessonId
    && (task.type === "review") === (type === "review"));
}

function ActiveWorkspace({ session }: { session: ActiveSession }) {
  const state = useEducationStore.getState;
  const description = useEducationStore((store) => store.lessons.find(({ id }) => id === session.lessonId)?.description);
  const navigate = useNavigate();
  const seconds = useSessionClock(session);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState("");

  function report(result: ReturnType<ReturnType<typeof state>["pauseSession"]>) {
    setError(result.ok ? "" : result.error);
    return result.ok;
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const outcome = readSessionOutcome(new FormData(event.currentTarget));
    if (report(state().completeSession(session.id, outcome))) void navigate("/history");
  }

  const finishing = session.status === "finishing";
  return (
    <section className="page-panel planner-panel" aria-labelledby="session-workspace">
      <div>
        <p className="plan-muted">{session.subjectTitle} · {session.courseTitle} · {session.moduleTitle}</p>
        <h2 id="session-workspace">{session.lessonTitle}</h2>
      </div>
      {description && <p className="subject-card__description">{description}</p>}
      <div className="session-timer">
        <div><p>{sessionStatusLabels[session.status]}</p><time className="session-clock">{formatSessionClock(seconds)}</time></div>
        <p>{sessionTypeLabels[session.type]}{session.plannedMinutes !== undefined && ` · по плану ${session.plannedMinutes} мин`}</p>
      </div>
      {session.needsTimeReview && <p className="plan-warning">
        Проверьте фактическое время. Восстановленный интервал мог включать время вне занятия.
      </p>}
      {!finishing && <SessionMaterials session={session} />}
      <Suspense fallback={null}><AssistantPanel lessonId={session.lessonId} inWorkspace /></Suspense>
      {finishing ? (
        <form className="subject-form" onSubmit={save}>
          <h3>Итоги занятия</h3>
          <p className="plan-muted">При занятии через полночь подтверждённое время распределится по датам пропорционально активным интервалам.</p>
          <SessionOutcomeFields type={session.type} duration={seconds} notes={session.notes}
            onNotes={(notes) => report(state().updateSessionNotes(session.id, notes))} />
          <button className="subject-button subject-button--primary" type="submit">Подтвердить запись</button>
        </form>
      ) : (
        <div className="subject-form">
          <label className="subject-form__field">Заметки занятия
            <textarea rows={4} value={session.notes} onChange={(event) => report(state().updateSessionNotes(session.id, event.target.value))} />
          </label>
          <div className="subject-form__actions">
            {session.status === "running"
              ? <button className="subject-button" onClick={() => report(state().pauseSession(session.id))}>Пауза</button>
              : <button className="subject-button" onClick={() => report(state().resumeSession(session.id))}>Продолжить</button>}
            <button className="subject-button subject-button--primary" onClick={() => report(state().prepareSessionCompletion(session.id))}>
              Завершить и подвести итоги
            </button>
          </div>
        </div>
      )}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      <div className="subject-form__actions">
        {confirmDiscard ? (
          <>
            <p>Удалить текущую сессию и её заметки?</p>
            <button className="subject-button subject-button--danger" onClick={() => {
              if (report(state().discardSession(session.id, true))) void navigate("/");
            }}>Подтвердить отмену</button>
            <button className="subject-button" onClick={() => setConfirmDiscard(false)}>Назад</button>
          </>
        ) : <button className="subject-button subject-button--danger" onClick={() => setConfirmDiscard(true)}>Отменить занятие</button>}
      </div>
    </section>
  );
}

function StartWorkspace({ lessonId, type }: { lessonId: string; type: StudySessionType }) {
  const date = usePlannerDate();
  const store = useEducationStore();
  const lesson = resolveStudyLesson(store, lessonId);
  const task = findTask(store.dailyPlans.find((plan) => plan.date === date), lessonId, type);
  const [error, setError] = useState("");
  if (!lesson?.subject.isActive) return <section className="page-panel page-flow">
    <h2>Учебное занятие</h2><p>Откройте урок в программе или начните занятие из сегодняшнего плана.</p>
    <Link className="page-link" to="/session/manual">Записать занятие вручную</Link>
  </section>;
  const available = type !== "review" || (lesson.lesson.status === "completed"
    && isReviewDue(lessonId, date, store.reviewSchedules, store.reviewRecords));
  function start(link: boolean) {
    const result = store.startSession({ lessonId, type, plannedTaskId: link ? task?.id : undefined });
    if (!result.ok) setError(result.error);
  }
  return (
    <section className="page-panel planner-panel">
      <div><p className="plan-muted">{lesson.subject.title} · {lesson.course.title} · {lesson.module.title}</p><h2>{lesson.lesson.title}</h2></div>
      <p>{sessionTypeLabels[type]}</p>
      {available ? (
        <div className="subject-form__actions">
          {task && <button className="subject-button subject-button--primary" onClick={() => start(true)}>Начать и связать с планом</button>}
          <button className={`subject-button${task ? "" : " subject-button--primary"}`} onClick={() => start(false)}>
            {task ? "Начать без привязки" : "Начать занятие"}
          </button>
          <Link className="page-link" to={sessionUrl(lessonId, type, true, task?.id)}>Записать вручную</Link>
        </div>
      ) : <p>Повторение сегодня недоступно.</p>}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
    </section>
  );
}

export default function StudySessionPage() {
  const [params] = useSearchParams();
  const active = useEducationStore((state) => state.activeSession);
  const lessonId = params.get("lesson") ?? "";
  const type = params.get("type") === "review" ? "review" : "study";
  return active ? <ActiveWorkspace key={active.id} session={active} /> : <StartWorkspace key={lessonId + type} lessonId={lessonId} type={type} />;
}
