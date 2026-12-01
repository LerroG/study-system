import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import PlanSummary from "../components/planner/PlanSummary";
import PlanTasks from "../components/planner/PlanTasks";
import { usePlannerDate } from "../components/plannerDateContext";
import { calculatePlanStatistics, getEligibleSubjects } from "../core/planner";
import { minutesPerDay } from "../core/planner/defaults";
import { useEducationSession, useEducationStore } from "../stores/educationStore";
import type { PlannedTaskAction } from "../stores/educationStore";
import type { DailyPlan, EducationMaterials } from "../types";
import { formatProgress, getLessonStatistics, getSubjectCourses, getSubjectLessons, getSubjectModules } from "../utils/education";
import { formatPlanDate } from "../utils/planner";

function emptyPlanMessage(plan: DailyPlan, materials: EducationMaterials, minTaskMinutes: number) {
  if (plan.tasks.some(({ status }) => status === "pending")) return;
  if (!plan.limitMinutes && !plan.tasks.some(({ status }) => status === "completed")) return "Сегодня выходной";
  if (plan.tasks.length && plan.tasks.every(({ status }) => status === "completed")) return "План выполнен";
  const active = materials.subjects.filter(({ isActive }) => isActive);
  if (!active.length) return "Нет активных направлений";
  const eligible = getEligibleSubjects(materials);
  if (!eligible.length) {
    const courses = active.flatMap(({ id }) => getSubjectCourses(id, materials.courses));
    const lessons = getSubjectLessons(getSubjectModules(courses, materials.modules), materials.lessons);
    return lessons.length ? "Все доступные уроки завершены" : "В активных направлениях пока нет уроков";
  }
  const { unallocatedMinutes } = calculatePlanStatistics(plan);
  const used = new Set(plan.tasks.map(({ subjectId }) => subjectId));
  const available = eligible.filter(({ subject }) => !used.has(subject.id));
  if (available.length && available.every(({ lesson }) => unallocatedMinutes < Math.min(lesson.estimatedMinutes, minTaskMinutes))) {
    return "Недостаточно времени для занятия";
  }
  if (plan.tasks.length) return "На сегодня не осталось ожидающих занятий";
  return "Есть доступные уроки. Пересчитайте план, чтобы добавить занятия.";
}

function TodayPlan({ plan, emptyMessage }: { plan: DailyPlan; emptyMessage?: string }) {
  const replacing = useEducationSession((state) => state.replacing);
  const hasOverride = useEducationStore((state) => Object.hasOwn(state.dailyOverrides, plan.date));
  const setTodayLimit = useEducationStore((state) => state.setTodayLimit);
  const recalculate = useEducationStore((state) => state.recalculateTodayPlan);
  const updateTask = useEducationStore((state) => state.updatePlannedTask);
  const [feedback, setFeedback] = useState({ message: "", error: false });

  function report(result: ReturnType<typeof setTodayLimit>, message = "") {
    setFeedback(result.ok ? { message, error: false } : { message: result.error, error: true });
  }

  function saveLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    report(setTodayLimit(Number(form.get("minutes"))), "Лимит на сегодня обновлён.");
  }

  function taskAction(id: string, action: PlannedTaskAction) {
    report(updateTask(plan.date, id, action));
  }

  return (
    <section className="page-panel planner-panel" aria-labelledby="plan-heading">
      <div className="planner-heading">
        <div>
          <time className="plan-muted" dateTime={plan.date}>{formatPlanDate(plan.date)}</time>
          <h2 id="plan-heading">План на сегодня</h2>
        </div>
        <Link className="page-link" to="/schedule">История планов</Link>
      </div>
      <PlanSummary plan={plan} />
      <div className="today-controls">
        <form className="today-limit" key={plan.limitMinutes} onSubmit={saveLimit}>
          <label className="subject-form__field">
            Лимит на сегодня, мин
            <input type="number" name="minutes" required min={0} max={minutesPerDay} defaultValue={plan.limitMinutes} disabled={replacing} />
          </label>
          <button className="subject-button" disabled={replacing}>Применить</button>
        </form>
        <button className="subject-button" type="button" disabled={replacing} onClick={() => report(recalculate(), "План пересчитан.")}>
          Пересчитать план
        </button>
        {hasOverride && (
          <button className="subject-button" type="button" disabled={replacing}
            onClick={() => report(setTodayLimit(null), "Восстановлен лимит из недельного расписания.")}>
            Вернуть лимит из расписания
          </button>
        )}
      </div>
      {feedback.message && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "subject-form__error" : undefined}>{feedback.message}</p>}
      {emptyMessage && <p className="plan-empty">{emptyMessage}</p>}
      <PlanTasks tasks={plan.tasks} onAction={taskAction} disabled={replacing} />
    </section>
  );
}

function Dashboard() {
  const date = usePlannerDate();
  const plan = useEducationStore((state) => state.dailyPlans.find((item) => item.date === date));
  const minTaskMinutes = useEducationStore((state) => state.plannerSettings.minTaskMinutes);
  const subjects = useEducationStore((state) => state.subjects);
  const courses = useEducationStore((state) => state.courses);
  const modules = useEducationStore((state) => state.modules);
  const lessons = useEducationStore((state) => state.lessons);
  const activeSubjectCount = subjects.filter((subject) => subject.isActive).length;
  const { completedLessonCount, estimatedMinutes, lessonCount, progress } = getLessonStatistics(lessons);

  return (
    <div className="page-flow">
      {plan ? <TodayPlan key={date} plan={plan} emptyMessage={emptyPlanMessage(plan, { subjects, courses, modules, lessons }, minTaskMinutes)} />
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
