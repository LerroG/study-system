import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import LessonLink from "../components/lessons/LessonLink";
import PlanSummary from "../components/planner/PlanSummary";
import PlanTasks from "../components/planner/PlanTasks";
import { usePlannerDate } from "../components/plannerDateContext";
import StudySessionList from "../components/sessions/StudySessionList";
import { getDueReviewLessons, getEligibleSubjects, getTaskDuration } from "../core/planner";
import { getWeekday } from "../core/planner/calendar";
import { minutesPerDay } from "../core/planner/defaults";
import { calculateDailyWorkload, getWorkloadEntries } from "../core/planner/workload";
import { useEducationSession, useEducationStore } from "../stores/educationStore";
import type { PlannedTaskAction } from "../stores/educationStore";
import { getReviewContext } from "../stores/plannerState";
import type { DailyPlan, EducationData, PlannedTask } from "../types";
import { formatProgress, getLessonStatistics, getSubjectCourses, getSubjectLessons, getSubjectModules } from "../utils/education";
import { formatPlanDate } from "../utils/planner";
import { sessionUrl } from "../utils/sessions";

function emptyPlanMessage(plan: DailyPlan, materials: EducationData, remainingSeconds: number) {
  if (plan.tasks.some(({ status }) => status === "pending")) return;
  if (!plan.limitMinutes && !plan.tasks.some(({ status }) => status === "completed")) return "Сегодня выходной";
  if (plan.tasks.length && plan.tasks.every(({ status }) => status === "completed")) return "План выполнен";
  const active = materials.subjects.filter(({ isActive }) => isActive);
  if (!active.length) return "Нет активных направлений";
  const eligible = getEligibleSubjects(materials, getReviewContext(materials, plan.date));
  if (!eligible.length) {
    const courses = active.flatMap(({ id }) => getSubjectCourses(id, materials.courses));
    const lessons = getSubjectLessons(getSubjectModules(courses, materials.modules), materials.lessons);
    return lessons.length ? "Все доступные уроки завершены" : "В активных направлениях пока нет уроков";
  }
  const used = new Set(plan.tasks.map(({ subjectId }) => subjectId));
  const available = eligible.filter(({ subject }) => !used.has(subject.id));
  if (available.length && available.every((candidate) =>
    remainingSeconds < 60 * Math.min(getTaskDuration(candidate), materials.plannerSettings.minTaskMinutes))) {
    return "Недостаточно времени для занятия";
  }
  if (plan.tasks.length) return "На сегодня не осталось ожидающих занятий";
  return "Есть доступные уроки. Пересчитайте план, чтобы добавить занятия.";
}

function TodayPlan({ plan }: { plan: DailyPlan }) {
  const replacing = useEducationSession((state) => state.replacing);
  const data = useEducationStore();
  const hasOverride = Object.hasOwn(data.dailyOverrides, plan.date);
  const configuredLimit = data.dailyOverrides[plan.date] ?? data.plannerSettings.weeklySchedule[getWeekday(plan.date)];
  const { setTodayLimit, activeSession, recalculateTodayPlan, updatePlannedTask, startSession } = data;
  const reviewQueue = getDueReviewLessons(data, getReviewContext(data, plan.date));
  const workload = calculateDailyWorkload(plan, getWorkloadEntries([plan], data.studySessions));
  const emptyMessage = emptyPlanMessage(plan, data, workload.remainingSeconds);
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState({ message: "", error: false });

  function report(result: ReturnType<typeof setTodayLimit>, message = "") {
    setFeedback(result.ok ? { message, error: false } : { message: result.error, error: true });
  }

  function saveLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    report(setTodayLimit(Number(form.get("minutes"))),
      activeSession ? "Лимит обновлён в настройках. Пересчитайте план после занятия." : "Лимит на сегодня обновлён.");
  }

  function taskAction(id: string, action: PlannedTaskAction) {
    report(updatePlannedTask(plan.date, id, action));
  }

  function startTask(task: PlannedTask) {
    const result = startSession({ lessonId: task.lessonId, type: task.type === "review" ? "review" : "study", plannedTaskId: task.id });
    report(result);
    if (result.ok) void navigate("/session");
  }

  return (
    <section className="page-panel planner-panel" aria-labelledby="plan-heading">
      <div className="planner-heading">
        <div>
          <time className="plan-muted" dateTime={plan.date}>{formatPlanDate(plan.date)}</time>
          <h2 id="plan-heading">План на сегодня</h2>
        </div>
        <div className="subject-form__actions">
          <Link className="page-link" to="/schedule">История планов</Link>
          {!activeSession && <Link className="page-link" to="/session/manual">Записать занятие вручную</Link>}
        </div>
      </div>
      <PlanSummary plan={plan} workload={workload} />
      <div className="today-controls">
        <form className="today-limit" key={configuredLimit} onSubmit={saveLimit}>
          <label className="subject-form__field">
            Лимит на сегодня, мин
            <input type="number" name="minutes" required min={0} max={minutesPerDay} defaultValue={configuredLimit} disabled={replacing} />
          </label>
          <button className="subject-button" disabled={replacing}>Применить</button>
        </form>
        <button className="subject-button" type="button" disabled={replacing || !!activeSession}
          onClick={() => report(recalculateTodayPlan(), "План пересчитан.")}>
          Пересчитать план
        </button>
        {hasOverride && (
          <button className="subject-button" type="button" disabled={replacing}
            onClick={() => report(setTodayLimit(null), activeSession
              ? "В настройках восстановлен лимит из расписания. Пересчитайте план после занятия."
              : "Восстановлен лимит из недельного расписания.")}>
            Вернуть лимит из расписания
          </button>
        )}
      </div>
      {activeSession && <p className="plan-muted">Оставшуюся часть плана можно пересчитать после занятия.</p>}
      {configuredLimit !== plan.limitMinutes && <p className="plan-muted">Новый лимит {configuredLimit} мин применится при пересчёте.</p>}
      {feedback.message && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "subject-form__error" : undefined}>{feedback.message}</p>}
      {emptyMessage && <p className="plan-empty">{emptyMessage}</p>}
      <PlanTasks tasks={plan.tasks} onAction={taskAction} onStart={startTask} disabled={replacing || !!activeSession} />
      {reviewQueue.length > 0 && <details className="lesson-disclosure">
        <summary>Очередь повторений · {reviewQueue.length}</summary>
        <ul className="plan-tasks">
          {reviewQueue.map(({ lesson, course }) => (
            <li className="plan-task" key={lesson.id}>
              <h3><LessonLink lessonId={lesson.id} title={lesson.title} tab="review" /></h3>
              <p className="plan-muted">{course.title}</p>
              {!activeSession && !replacing && <Link className="page-link" to={sessionUrl(lesson.id, "review")}>Повторить</Link>}
            </li>
          ))}
        </ul>
      </details>}
      {!!workload.actual.length && (
        <section className="page-flow" aria-label="Сегодняшние занятия">
          <div className="planner-heading"><h3>Сегодняшние занятия</h3><Link className="page-link" to="/history">Вся история</Link></div>
          <StudySessionList entries={workload.actual} />
        </section>
      )}
    </section>
  );
}

function Dashboard() {
  const date = usePlannerDate();
  const plan = useEducationStore((state) => state.dailyPlans.find((item) => item.date === date));
  const subjects = useEducationStore((state) => state.subjects);
  const courses = useEducationStore((state) => state.courses);
  const lessons = useEducationStore((state) => state.lessons);
  const activeSubjectCount = subjects.filter((subject) => subject.isActive).length;
  const { completedLessonCount, estimatedMinutes, lessonCount, progress } = getLessonStatistics(lessons);

  return (
    <div className="page-flow">
      {plan ? <TodayPlan key={date} plan={plan} />
        : <p className="page-panel" role="status">Подготовка плана на сегодня…</p>}

      <details className="page-panel study-overview">
        <summary>Обзор обучения</summary>
        <dl className="plan-metrics">
          <div><dt>Всего направлений</dt><dd>{subjects.length}</dd></div>
          <div><dt>Активных направлений</dt><dd>{activeSubjectCount}</dd></div>
          <div><dt>Учебных программ</dt><dd>{courses.length}</dd></div>
          <div><dt>Всего уроков</dt><dd>{lessonCount}</dd></div>
          <div><dt>Завершено уроков</dt><dd>{completedLessonCount}</dd></div>
          <div><dt>Общий прогресс</dt><dd>{formatProgress(progress)}</dd></div>
          <div><dt>Оценка времени на уроки</dt><dd>{estimatedMinutes} мин</dd></div>
        </dl>
      </details>
    </div>
  );
}

export default Dashboard;
