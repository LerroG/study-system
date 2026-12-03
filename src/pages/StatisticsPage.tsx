import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { usePlannerDate } from "../components/plannerDateContext";
import StudyDialog from "../components/StudyDialog";
import SubjectName from "../components/SubjectName";
import TimeEntryDialog from "../components/TimeEntryDialog";
import { calendarDate } from "../core/planner/calendar";
import { calculateStatistics } from "../core/statistics";
import type { Period } from "../core/statistics";
import { deleteTime } from "../stores/studyActions";
import { useStudyStore } from "../stores/studyStore";
import type { StudySession } from "../types";
import { formatStudyTime } from "../utils/sessions";

const periods: { value: Period; label: string }[] = [
  { value: "today", label: "Сегодня" },
  { value: "week", label: "Неделя" },
  { value: "month", label: "Месяц" },
  { value: "all", label: "Всё время" },
];
const fullDate = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDate = (date: string) => fullDate.format(calendarDate(date));
const formatShortDate = (date: string) => shortDate.format(calendarDate(date));
const formatPercent = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });

export default function StatisticsPage() {
  const today = usePlannerDate();
  const data = useStudyStore((state) => state.data);
  const [period, setPeriod] = useState<Period>("week");
  const [subjectId, setSubjectId] = useState("");
  const [date, setDate] = useState("");
  const [editing, setEditing] = useState<StudySession | null>(null);
  const [deleting, setDeleting] = useState<StudySession | null>(null);
  const [error, setError] = useState("");
  const stats = calculateStatistics(data, today, period);
  const subjectLookup = new Map(data.subjects.map((subject) => [subject.id, subject]));
  const history = stats.sessions.filter((item) => (!subjectId || item.subjectId === subjectId) && (!date || item.studyDate === date))
    .reverse().sort((first, second) => second.studyDate.localeCompare(first.studyDate));

  function remove() {
    if (!deleting) return;
    const message = deleteTime(deleting.id);
    if (message) setError(message);
    else setDeleting(null);
  }

  return (
    <div className="page-flow">
      <div className="page-heading">
        <h1>Статистика</h1>
        <div className="period-selector" role="group" aria-label="Период">
          {periods.map(({ label, value }) => <button className="subject-button" key={value} aria-pressed={period === value}
            onClick={() => { setPeriod(value); setDate(""); }}>{label}</button>)}
        </div>
      </div>
      <section className="page-panel page-flow" aria-label="Итоги выбранного периода">
        <p className="muted">{stats.from === today ? formatDate(today) : `${formatDate(stats.from)} — ${formatDate(today)}`}</p>
        <dl className="metrics">
          <div><dt>Общее время</dt><dd>{formatStudyTime(stats.actualSeconds)}</dd></div>
          <div><dt>Среднее за день</dt><dd>{formatStudyTime(stats.averageSeconds)}</dd></div>
          <div><dt>Учебных дней</dt><dd>{stats.activeDays}</dd></div>
          <div><dt>Запланировано</dt><dd>{formatStudyTime(stats.plannedSeconds)}</dd></div>
        </dl>
      </section>
      <div className="stats-grid">
        <section className="page-panel page-flow" aria-labelledby="activity-heading">
          <h2 id="activity-heading">Динамика обучения</h2>
          <ActivityChart buckets={stats.buckets} />
        </section>
        <section className="page-panel page-flow" aria-labelledby="split-heading">
          <h2 id="split-heading">Время по направлениям</h2>
          {stats.subjects.length === 0 ? <p className="muted">За этот период время ещё не записано.</p> :
            <ul className="record-list split-list">
              {stats.subjects.map(({ subject, seconds, percent }) => <li key={subject.id}>
                <div className="section-heading"><SubjectName subject={subject} />
                  <span>{formatStudyTime(seconds)} · {formatPercent.format(percent)}%</span>
                </div>
                <progress aria-label={`Доля времени, ${subject.title}`} max={100} value={percent} style={{ color: subject.color }} />
              </li>)}
            </ul>}
        </section>
      </div>
      <section className="page-panel page-flow" aria-labelledby="history-heading">
        <h2 id="history-heading">История занятий</h2>
        <div className="inline-form">
          <label className="subject-form__field">Направление
            <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
              <option value="">Все направления</option>
              {data.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.title}</option>)}
            </select>
          </label>
          <label className="subject-form__field">Дата
            <input type="date" aria-label="Дата занятия" value={date} onChange={(event) => setDate(event.target.value)} min={stats.from} max={today} />
          </label>
          {(subjectId || date) && <button className="subject-button" onClick={() => { setSubjectId(""); setDate(""); }}>Сбросить фильтры</button>}
        </div>
        {history.length === 0 ? <p className="muted">Нет записей за выбранный период.</p> :
          <ul className="record-list history-list">
            {history.map((item) => {
              const subject = subjectLookup.get(item.subjectId);
              if (!subject) return null;
              return (
                <li className="history-row" key={item.id}>
                  <div><strong><SubjectName subject={subject} /></strong>
                    <div className="muted"><time dateTime={item.studyDate}>{formatDate(item.studyDate)}</time>
                      {" · "}{item.source === "timer" ? "Таймер" : "Вручную"}
                    </div>
                  </div>
                  <strong>{formatStudyTime(item.durationSeconds)}</strong>
                  <div className="subject-form__actions">
                    <button className="subject-button subject-button--icon" aria-label={`Изменить запись, ${subject.title}`}
                      title="Изменить запись" onClick={() => setEditing(item)}><Pencil aria-hidden="true" /></button>
                    <button className="subject-button subject-button--icon danger" aria-label={`Удалить запись, ${subject.title}`}
                      title="Удалить запись" onClick={() => { setError(""); setDeleting(item); }}><Trash2 aria-hidden="true" /></button>
                  </div>
                </li>
              );
            })}
          </ul>}
      </section>
      {editing && <TimeEntryDialog record={editing} onClose={() => setEditing(null)} />}
      {deleting && <StudyDialog title="Удалить запись времени?" onCancel={() => setDeleting(null)} onConfirm={remove}>
        <p>{formatDate(deleting.studyDate)} · {formatStudyTime(deleting.durationSeconds)}</p>
        {error && <p className="subject-form__error" role="alert">{error}</p>}
      </StudyDialog>}
    </div>
  );
}

function ActivityChart({ buckets }: { buckets: ReturnType<typeof calculateStatistics>["buckets"] }) {
  const max = Math.max(...buckets.map((item) => Math.max(item.plannedSeconds, item.actualSeconds)));
  if (!max) return <p className="muted">Здесь появится сравнение плана и фактического времени.</p>;
  return (
    <>
      <div className="chart-legend"><span>План</span><span>Факт</span></div>
      <div className="activity-chart" aria-hidden="true">
        {buckets.map((item) => <div className="activity-chart__group" key={item.from}>
          <span className="activity-chart__plan" style={{ height: `${100 * item.plannedSeconds / max}%` }} />
          <span className="activity-chart__actual" style={{ height: `${100 * item.actualSeconds / max}%` }} />
        </div>)}
      </div>
      <div className="section-heading muted" aria-hidden="true">
        <span>{formatShortDate(buckets[0].from)}</span>
        {buckets.length > 1 && <span>{formatShortDate(buckets[buckets.length - 1].to)}</span>}
      </div>
      <details className="planner-options">
        <summary>Значения по датам</summary>
        <ul className="record-list chart-values">
          {buckets.map((item) => <li key={item.from}>
            <span>{item.from === item.to ? formatShortDate(item.from) : `${formatShortDate(item.from)} — ${formatShortDate(item.to)}`}</span>
            <span>План {formatStudyTime(item.plannedSeconds)} · Факт {formatStudyTime(item.actualSeconds)}</span>
          </li>)}
        </ul>
      </details>
    </>
  );
}
