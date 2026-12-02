import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { usePlannerDate } from "../components/plannerDateContext";
import SessionOutcomeFields from "../components/sessions/SessionOutcomeFields";
import { resolveStudyLesson } from "../core/sessions/targets";
import { useEducationStore } from "../stores/educationStore";
import type { StudySessionType } from "../types";
import { readSessionOutcome } from "../utils/sessions";

function ManualForm({ today }: { today: string }) {
  const [params] = useSearchParams();
  const [id] = useState(() => crypto.randomUUID());
  const [date, setDate] = useState(today);
  const [lessonId, setLessonId] = useState(params.get("lesson") ?? "");
  const [type, setType] = useState<StudySessionType>(params.get("type") === "review" ? "review" : "study");
  const [error, setError] = useState("");
  const store = useEducationStore();
  const navigate = useNavigate();
  const targets = store.lessons.flatMap((lesson) => {
    const target = resolveStudyLesson(store, lesson.id);
    return target?.subject.isActive && (type === "study" || lesson.status === "completed") ? [target] : [];
  });
  const task = date === today ? store.dailyPlans.find((plan) => plan.date === today)?.tasks
    .find((item) => item.lessonId === lessonId && item.status === "pending" && (item.type === "review") === (type === "review"))
    : undefined;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = store.createManualSession({
      id, lessonId, type, studyDate: date, plannedTaskId: data.has("linkTask") ? task?.id : undefined,
      ...readSessionOutcome(data),
    });
    if (result.ok) void navigate("/history");
    else setError(result.error);
  }
  return (
    <section className="page-panel planner-panel" aria-labelledby="manual-session-heading">
      <h2 id="manual-session-heading">Записать занятие вручную</h2>
      {store.activeSession ? <Link className="page-link" to="/session">Сначала завершите или отмените активное занятие</Link>
        : store.lessons.length === 0 ? <p>Добавьте урок в активное направление.</p> : (
          <form className="subject-form" onSubmit={save}>
            <label className="subject-form__field">Урок
              <select value={lessonId} required onChange={(event) => setLessonId(event.target.value)}>
                <option value="">Выберите урок</option>
                {targets.map(({ subject, course, module, lesson }) => (
                  <option key={lesson.id} value={lesson.id}>{subject.title} · {course.title} · {module.title} · {lesson.title}</option>
                ))}
              </select>
            </label>
            <div className="plan-fields">
              <label className="subject-form__field">Дата занятия
                <input type="date" required max={today} value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="subject-form__field">Тип занятия
                <select value={type} onChange={(event) => setType(event.target.value === "review" ? "review" : "study")}>
                  <option value="study">Изучение</option><option value="review">Повторение</option>
                </select>
              </label>
            </div>
            {task && (
              <label className="session-checkbox" key={task.id}>
                <input type="checkbox" name="linkTask" defaultChecked={params.get("task") === task.id} />
                Связать с заданием на сегодня ({task.allocatedMinutes} мин по плану)
              </label>
            )}
            <SessionOutcomeFields key={type} type={type} />
            {error && <p className="subject-form__error" role="alert">{error}</p>}
            <button className="subject-button subject-button--primary" type="submit">Подтвердить запись</button>
          </form>
        )}
    </section>
  );
}

export default function ManualSessionPage() {
  const today = usePlannerDate();
  return today ? <ManualForm today={today} /> : null;
}
