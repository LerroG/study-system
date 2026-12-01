import type { FormEvent } from "react";
import { useState } from "react";
import { weekdays } from "../../core/planner/calendar";
import { minutesPerDay } from "../../core/planner/defaults";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";
import { subjectPriorityLabels } from "../../utils/education";

const dayLabels = [
  "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье",
];
const priorities = ["high", "medium", "low"] as const;

export default function PlannerSettingsForm() {
  const settings = useEducationStore((state) => state.plannerSettings);
  const updateSettings = useEducationStore((state) => state.updatePlannerSettings);
  const resetSettings = useEducationStore((state) => state.resetPlannerSettings);
  const replacing = useEducationSession((state) => state.replacing);
  const [feedback, setFeedback] = useState({ message: "", error: false });
  const [revision, setRevision] = useState(0);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const number = (key: string) => {
      const value = form.get(key);
      return typeof value === "string" && value.trim() ? Number(value) : NaN;
    };
    const result = updateSettings({
      weeklySchedule: Object.fromEntries(weekdays.map((day) => [day, number(day)])),
      maxSubjectsPerDay: number("maxSubjectsPerDay"),
      minTaskMinutes: number("minTaskMinutes"),
      priorityWeights: Object.fromEntries(priorities.map((priority) => [priority, number(priority)])),
    });
    setFeedback(result.ok ? { message: "Настройки нагрузки сохранены.", error: false } : { message: result.error, error: true });
  }

  function reset() {
    const result = resetSettings();
    if (result.ok) setRevision((current) => current + 1);
    setFeedback(result.ok
      ? { message: "Настройки нагрузки по умолчанию восстановлены.", error: false }
      : { message: result.error, error: true });
  }

  return (
    <section className="settings-section page-flow" aria-labelledby="planner-settings">
      <h3 id="planner-settings">Учебная нагрузка</h3>
      <form className="planner-settings-form subject-form" key={`${revision}:${JSON.stringify(settings)}`} onSubmit={save}>
        <fieldset disabled={replacing}>
          <legend>Недельное расписание, минуты</legend>
          <p className="plan-muted">Укажите 0 для выходного.</p>
          <div className="plan-fields">
            {weekdays.map((day, index) => (
              <label className="subject-form__field" key={day}>
                {dayLabels[index]}
                <input type="number" name={day} required min={0} max={minutesPerDay} defaultValue={settings.weeklySchedule[day]} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={replacing}>
          <legend>Ограничения на день</legend>
          <div className="plan-fields">
            <label className="subject-form__field">
              Максимум направлений
              <input type="number" name="maxSubjectsPerDay" required min={1} max={Number.MAX_SAFE_INTEGER}
                defaultValue={settings.maxSubjectsPerDay} />
            </label>
            <label className="subject-form__field">
              Минимум минут на занятие
              <input type="number" name="minTaskMinutes" required min={1} max={minutesPerDay} defaultValue={settings.minTaskMinutes} />
            </label>
          </div>
        </fieldset>
        <fieldset disabled={replacing}>
          <legend>Веса приоритетов</legend>
          <div className="plan-fields">
            {priorities.map((priority) => (
              <label className="subject-form__field" key={priority}>
                {subjectPriorityLabels[priority]}
                <input type="number" name={priority} step="any" required defaultValue={settings.priorityWeights[priority]} />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="subject-form__actions">
          <button className="subject-button subject-button--primary" disabled={replacing}>Сохранить настройки</button>
          <button className="subject-button" type="button" disabled={replacing} onClick={reset}>Восстановить значения по умолчанию</button>
        </div>
      </form>
      {feedback.message && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "subject-form__error" : undefined}>{feedback.message}</p>}
    </section>
  );
}
