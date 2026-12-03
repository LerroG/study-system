import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import StudySessionList from "../components/sessions/StudySessionList";
import { getSessionStatistics, studyEntries } from "../core/sessions";
import { useEducationSaveStatus } from "../storage/indexedDbStorage";
import { useEducationStore } from "../stores/educationStore";
import { formatPlanDate } from "../utils/planner";
import { formatStudyTime } from "../utils/sessions";

export default function StudyHistoryPage() {
  const location = useLocation();
  const sessions = useEducationStore((state) => state.studySessions);
  const saving = useEducationSaveStatus((state) => state.status === "saving");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [type, setType] = useState("");
  const [source, setSource] = useState("");
  const entries = useMemo(() => studyEntries(sessions), [sessions]);
  const filtered = entries.filter(({ session, date }) => (!periodStart || date >= periodStart) && (!periodEnd || date <= periodEnd)
    && (!subjectId || session.subjectId === subjectId) && (!type || session.type === type) && (!source || session.source === source));
  const stats = getSessionStatistics(filtered);
  const dates = [...new Set(filtered.map(({ date }) => date))].sort().reverse();
  const subjects = new Map(sessions.map((session) => [session.subjectId, session.subjectTitle]));

  return (
    <section className="page-panel planner-panel" aria-labelledby="history-heading">
      <div className="planner-heading">
        <h2 id="history-heading">История обучения</h2>
        <Link className="page-link" to="/session/manual">Записать занятие вручную</Link>
      </div>
      {saving && <p role="status">Запись в IndexedDB…</p>}
      {location.state?.assistantSaved === true && <p role="status">Результат занятия и выбранные материалы сохранены.</p>}
      <div className="subject-form session-filters">
        <label className="subject-form__field">Период с
          <input type="date" value={periodStart} max={periodEnd || undefined} onChange={(event) => setPeriodStart(event.target.value)} />
        </label>
        <label className="subject-form__field">Период по
          <input type="date" value={periodEnd} min={periodStart || undefined} onChange={(event) => setPeriodEnd(event.target.value)} />
        </label>
        <label className="subject-form__field">Направление
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
            <option value="">Все направления</option>
            {[...subjects].map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label className="subject-form__field">Тип занятия
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Все занятия</option><option value="study">Изучение</option><option value="review">Повторение</option>
          </select>
        </label>
        <label className="subject-form__field">Источник
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="">Все источники</option><option value="timer">Таймер</option><option value="manual">Вручную</option>
          </select>
        </label>
      </div>
      <dl className="plan-metrics">
        <div><dt>Фактическое время</dt><dd>{formatStudyTime(stats.totalSeconds)}</dd></div>
        <div><dt>Занятия</dt><dd>{stats.count}</dd></div>
        <div><dt>Учебные дни</dt><dd>{stats.days}</dd></div>
        <div><dt>Изучение</dt><dd>{formatStudyTime(stats.studySeconds)}</dd></div>
        <div><dt>Повторения</dt><dd>{formatStudyTime(stats.reviewSeconds)}</dd></div>
      </dl>
      {!!stats.directions.size && (
        <section className="page-flow" aria-label="Нагрузка по направлениям">
          <h3>Нагрузка по направлениям</h3>
          <dl className="plan-metrics">
            {[...stats.directions].map(([id, { title, seconds }]) => <div key={id}><dt>{title}</dt><dd>{formatStudyTime(seconds)}</dd></div>)}
          </dl>
        </section>
      )}
      {dates.length ? dates.map((date) => (
        <section className="page-flow" key={date}>
          <h3><time dateTime={date}>{formatPlanDate(date)}</time></h3>
          <StudySessionList entries={filtered.filter((entry) => entry.date === date)} />
        </section>
      )) : <p className="plan-empty">{sessions.length ? "Нет занятий за выбранный период или по этим фильтрам." : "Учебных занятий пока нет."}</p>}
    </section>
  );
}
