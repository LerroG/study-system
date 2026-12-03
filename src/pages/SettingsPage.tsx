import { useState } from "react";
import type { FormEvent } from "react";
import BackupControls from "../components/BackupControls";
import ThemeControl from "../components/ThemeControl";
import { weekdays } from "../core/planner/calendar";
import { minutesPerDay } from "../core/planner/defaults";
import { savePlannerSettings } from "../stores/studyActions";
import { useStudyStore } from "../stores/studyStore";
import { priorityLabels } from "../utils/labels";

const dayLabels = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const priorities = ["high", "medium", "low"] as const;

export default function SettingsPage() {
  const settings = useStudyStore((state) => state.data.plannerSettings);
  const busy = useStudyStore((state) => state.busy);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const number = (key: string) => {
      const field = fields.get(key);
      return typeof field === "string" && field.trim() ? Number(field) : NaN;
    };
    const result = savePlannerSettings({
      weeklySchedule: Object.fromEntries(weekdays.map((day) => [day, number(day)])),
      maxSubjectsPerDay: number("maxSubjectsPerDay"),
      minTaskMinutes: number("minTaskMinutes"),
      priorityWeights: Object.fromEntries(priorities.map((priority) => [priority, number(priority)])),
    });
    setError(result);
    setNotice(result ? "" : "Расписание сохранено. Чтобы применить его сегодня, пересчитайте план.");
  }

  return (
    <div className="page-flow">
      <h1>Настройки</h1>
      <section className="settings-section page-flow" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading">Недельное расписание</h2>
        <form className="page-flow" onSubmit={save} key={JSON.stringify(settings)}>
          <fieldset className="field-group" disabled={busy}>
            <legend>Минуты в день. Укажите 0 для выходного.</legend>
            <div className="settings-fields">
              {weekdays.map((day, index) => (
                <label className="subject-form__field" key={day}>{dayLabels[index]}
                  <input type="number" name={day} required min={0} max={minutesPerDay} defaultValue={settings.weeklySchedule[day]} />
                </label>
              ))}
            </div>
          </fieldset>
          <details className="planner-options">
            <summary>Параметры планировщика</summary>
            <fieldset className="field-group" disabled={busy}>
              <legend>Ограничения</legend>
              <div className="settings-fields">
                <label className="subject-form__field">Максимум направлений
                  <input type="number" name="maxSubjectsPerDay" required min={1} defaultValue={settings.maxSubjectsPerDay} />
                </label>
                <label className="subject-form__field">Минимум минут на занятие
                  <input type="number" name="minTaskMinutes" required min={1} max={minutesPerDay} defaultValue={settings.minTaskMinutes} />
                </label>
              </div>
            </fieldset>
            <fieldset className="field-group" disabled={busy}>
              <legend>Веса приоритетов</legend>
              <div className="settings-fields">
                {priorities.map((priority) => <label className="subject-form__field" key={priority}>{priorityLabels[priority]}
                  <input type="number" name={priority} required step="any" defaultValue={settings.priorityWeights[priority]} />
                </label>)}
              </div>
            </fieldset>
          </details>
          <button className="subject-button subject-button--primary fit-content" disabled={busy}>Сохранить расписание</button>
        </form>
        {error && <p className="subject-form__error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
      <ThemeControl />
      <BackupControls />
    </div>
  );
}
