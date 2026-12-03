import { Clock3, Play, Plus, RotateCw } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { usePlannerDate } from "../components/plannerDateContext";
import ActiveSessionBanner from "../components/sessions/ActiveSessionBanner";
import StudyDialog from "../components/StudyDialog";
import SubjectName from "../components/SubjectName";
import TimeEntryDialog from "../components/TimeEntryDialog";
import { getDailyLimit, plannedMinutes, secondsBySubject } from "../core/planner";
import { calendarDate } from "../core/planner/calendar";
import { minutesPerDay } from "../core/planner/defaults";
import { confirmPlannedTime, recalculateToday, startTimer } from "../stores/studyActions";
import { useStudyStore } from "../stores/studyStore";
import type { Subject } from "../types";
import { formatStudyTime } from "../utils/sessions";

type Modal = { kind: "manual"; subjectId?: string }
  | { kind: "confirm"; subject: Subject; seconds: number; date: string }
  | { kind: "timer" };

const fullDate = new Intl.DateTimeFormat("ru", { dateStyle: "full", timeZone: "UTC" });

export default function Dashboard() {
  const date = usePlannerDate();
  const data = useStudyStore((state) => state.data);
  const [modal, setModal] = useState<Modal | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const plan = data.dailyPlans.find((item) => item.date === date);
  const actualBySubject = secondsBySubject(data.studySessions, date);
  const actual = [...actualBySubject.values()].reduce((sum, seconds) => sum + seconds, 0);
  const configuredLimit = getDailyLimit(data, date);
  const currentLimit = plan?.limitMinutes ?? configuredLimit;
  const planned = plannedMinutes(plan) * 60;
  const subjects = new Map(data.subjects.map((subject) => [subject.id, subject]));
  const availableSubjects = data.subjects.filter((subject) => subject.archivedAt === undefined);
  const pending = plan?.allocations.reduce((sum, item) => {
    return subjects.get(item.subjectId)?.isActive
      ? sum + Math.max(0, item.plannedMinutes * 60 - (actualBySubject.get(item.subjectId) ?? 0)) : sum;
  }, 0) ?? 0;
  const remaining = Math.min(pending, Math.max(0, currentLimit * 60 - actual));

  function open(next: Modal) {
    setModalError("");
    setModal(next);
  }

  function recalculate(override?: number | null) {
    const message = recalculateToday(override);
    setError(message);
    setNotice(message ? "" : "Оставшаяся нагрузка на сегодня пересчитана.");
  }

  function saveLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    recalculate(Number(new FormData(event.currentTarget).get("limit")));
  }

  function confirm() {
    if (modal?.kind !== "confirm") return;
    const message = confirmPlannedTime(modal.subject.id, modal.date, modal.seconds);
    if (message) setModalError(message);
    else {
      setModal(null);
      setNotice("Время добавлено.");
    }
  }

  return (
    <div className="page-flow">
      <div className="page-heading">
        <div><time className="page-heading__date" dateTime={date}>{fullDate.format(calendarDate(date))}</time><h1>Сегодня</h1></div>
        {availableSubjects.length > 0 && <div className="subject-form__actions">
          <button className="subject-button" disabled={!!data.activeTimer} onClick={() => open({ kind: "timer" })}>
            <Play aria-hidden="true" /> Вне плана
          </button>
          <button className="subject-button" onClick={() => open({ kind: "manual" })}><Plus aria-hidden="true" /> Добавить время</button>
        </div>}
      </div>
      <ActiveSessionBanner />
      <section className="page-panel page-flow" aria-label="Учебная нагрузка на сегодня">
        <dl className="metrics">
          <div><dt>Доступно</dt><dd>{formatStudyTime(currentLimit * 60)}</dd></div>
          <div><dt>Запланировано</dt><dd>{formatStudyTime(planned)}</dd></div>
          <div><dt>Фактически</dt><dd>{formatStudyTime(actual)}</dd></div>
          <div><dt>Осталось по плану</dt><dd>{formatStudyTime(remaining)}</dd></div>
        </dl>
        {currentLimit !== configuredLimit && <p className="muted">Нагрузка изменилась. Пересчитайте план, чтобы применить новый лимит.</p>}
        <details className="planner-options">
          <summary>Изменить нагрузку на сегодня</summary>
          <form className="inline-form" onSubmit={saveLimit} key={`${date}:${configuredLimit}`}>
            <label className="subject-form__field">Доступно сегодня, мин
              <input type="number" required min={0} max={minutesPerDay} name="limit" defaultValue={configuredLimit} />
            </label>
            <button className="subject-button subject-button--primary">Сохранить и пересчитать</button>
            {data.todayOverride?.date === date && <button className="subject-button" type="button" onClick={() => recalculate(null)}>
              Вернуть недельный лимит
            </button>}
          </form>
        </details>
      </section>
      <section className="page-flow" aria-labelledby="plan-heading">
        <div className="section-heading">
          <h2 id="plan-heading">План дня</h2>
          {availableSubjects.length > 0 && <button className="subject-button" onClick={() => recalculate()}>
            <RotateCw aria-hidden="true" /> Пересчитать оставшуюся нагрузку
          </button>}
        </div>
        {error && <p className="subject-form__error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!availableSubjects.length ? (
          <div className="page-panel page-flow">
            <p>Добавьте первое направление, чтобы получить план.</p>
            <Link className="subject-button subject-button--primary fit-content" to="/subjects"><Plus aria-hidden="true" /> Добавить направление</Link>
          </div>
        ) : !plan?.allocations.length ? (
          <p className="page-panel muted">{currentLimit === 0 ? "Сегодня выходной." : "На сегодня нет запланированных занятий."}</p>
        ) : (
          <ul className="record-list plan-list">
            {plan.allocations.map(({ id, subjectId, plannedMinutes }) => {
              const subject = subjects.get(subjectId);
              if (!subject) return null;
              const logged = actualBySubject.get(subjectId) ?? 0;
              const needed = Math.max(0, plannedMinutes * 60 - logged);
              return (
                <li className="subject-card" key={id}>
                  <div className="section-heading">
                    <h3><SubjectName subject={subject} /></h3>
                    <div className="plan-times"><span><Clock3 aria-hidden="true" /> {plannedMinutes} мин в плане</span>
                      <span>{formatStudyTime(logged)} фактически</span></div>
                  </div>
                  <progress aria-label={`Время по плану, ${subject.title}`} max={plannedMinutes * 60} value={Math.min(logged, plannedMinutes * 60)} />
                  {subject.isActive && subject.archivedAt === undefined ? (
                    <div className="subject-form__actions">
                      <button className="subject-button subject-button--primary" disabled={!!data.activeTimer}
                        onClick={() => setError(startTimer(subjectId))}><Play aria-hidden="true" /> Начать</button>
                      <button className="subject-button" disabled={data.activeTimer?.subjectId === subjectId}
                        onClick={() => open({ kind: "manual", subjectId })}><Plus aria-hidden="true" /> Добавить время</button>
                      {needed > 0 && <button className="text-button" disabled={data.activeTimer?.subjectId === subjectId}
                        onClick={() => open({ kind: "confirm", subject, seconds: needed, date })}>Подтвердить время</button>}
                    </div>
                  ) : <p className="muted">{subject.archivedAt === undefined ? "На паузе" : "В архиве"}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {modal?.kind === "manual" && <TimeEntryDialog subjectId={modal.subjectId} onClose={() => setModal(null)} />}
      {modal?.kind === "confirm" && <StudyDialog title="Подтвердить время по плану?" confirmLabel="Подтвердить" destructive={false}
        onCancel={() => setModal(null)} onConfirm={confirm}>
        <p>В историю направления «{modal.subject.title}» будет добавлено {formatStudyTime(modal.seconds)}.</p>
        {modalError && <p className="subject-form__error" role="alert">{modalError}</p>}
      </StudyDialog>}
      {modal?.kind === "timer" && <TimerPicker subjects={availableSubjects} onClose={() => setModal(null)} />}
    </div>
  );
}

function TimerPicker({ subjects, onClose }: { subjects: Subject[]; onClose: () => void }) {
  const [id, setId] = useState(subjects[0]?.id ?? "");
  const [error, setError] = useState("");
  return (
    <StudyDialog title="Занятие вне плана" confirmLabel="Запустить таймер" destructive={false} onCancel={onClose}
      onConfirm={() => { const message = startTimer(id); if (message) setError(message); else onClose(); }}>
      <label className="subject-form__field">Направление
        <select value={id} onChange={(event) => setId(event.target.value)}>
          {subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.title}</option>)}
        </select>
      </label>
      {error && <p className="subject-form__error" role="alert">{error}</p>}
    </StudyDialog>
  );
}
