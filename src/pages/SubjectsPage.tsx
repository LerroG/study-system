import { Plus } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { usePlannerDate } from "../components/plannerDateContext";
import StudyDialog from "../components/StudyDialog";
import SubjectName from "../components/SubjectName";
import { secondsBySubject } from "../core/planner";
import { startOfWeek } from "../core/planner/calendar";
import { addSubject, deleteSubject, editSubject, hasSubjectHistory, toggleSubject } from "../stores/studyActions";
import { useStudyStore } from "../stores/studyStore";
import type { Priority, Subject } from "../types";
import { formatStudyTime } from "../utils/sessions";
import { priorityLabels } from "../utils/labels";

const priorities = ["low", "medium", "high"] as const;

export default function SubjectsPage() {
  const data = useStudyStore((state) => state.data);
  const today = usePlannerDate();
  const weekly = secondsBySubject(data.studySessions, startOfWeek(today), today);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Subject | null>(null);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const subjects = data.subjects.filter((subject) => subject.archivedAt === undefined);
  const archived = data.subjects.filter((subject) => subject.archivedAt !== undefined);
  const archiveOnDelete = removing && hasSubjectHistory(removing.id, data.studySessions, data.dailyPlans);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = addSubject(String(new FormData(form).get("title") ?? ""));
    setError(result);
    if (!result) form.reset();
  }

  function remove() {
    if (!removing) return;
    const message = deleteSubject(removing.id);
    if (message) setDialogError(message);
    else setRemoving(null);
  }

  return (
    <div className="page-flow">
      <h1>Направления</h1>
      <form className="page-panel inline-form" onSubmit={add}>
        <label className="subject-form__field grow">Название направления
          <input name="title" required placeholder="Например, математика" />
        </label>
        <button className="subject-button subject-button--primary"><Plus aria-hidden="true" /> Добавить</button>
      </form>
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {!subjects.length && <p className="page-panel muted">Здесь появятся ваши направления.</p>}
      <ul className="record-list">
        {subjects.map((subject) => (
          <li key={subject.id} className="subject-card">
            <div className="section-heading">
              <h2><SubjectName subject={subject} /></h2>
              <span className="status-pill" data-active={subject.isActive}>{subject.isActive ? "Активно" : "На паузе"}</span>
            </div>
            <div className="subject-card__meta">
              <span>{priorityLabels[subject.priority]} приоритет</span>
              <span>{formatStudyTime(weekly.get(subject.id) ?? 0)} за неделю</span>
            </div>
            {editing === subject.id ? <SubjectEditor subject={subject} onClose={() => setEditing(null)} /> :
              <div className="subject-form__actions">
                <button className="subject-button" onClick={() => setEditing(subject.id)}>Изменить</button>
                <button className="subject-button" onClick={() => setError(toggleSubject(subject.id))}>
                  {subject.isActive ? "Приостановить" : "Активировать"}
                </button>
                <button className="text-button danger" onClick={() => { setDialogError(""); setRemoving(subject); }}>Удалить</button>
              </div>}
          </li>
        ))}
      </ul>
      {archived.length > 0 && <details className="page-panel planner-options">
        <summary>Архив направлений</summary>
        <ul className="record-list">
          {archived.map((subject) => <li className="section-heading archived-row" key={subject.id}>
            <SubjectName subject={subject} /> <span className="muted">{formatStudyTime(weekly.get(subject.id) ?? 0)} за неделю</span>
            <button className="subject-button" onClick={() => setError(toggleSubject(subject.id))}>Вернуть из архива</button>
          </li>)}
        </ul>
      </details>}
      {removing && <StudyDialog title={archiveOnDelete ? "Перенести направление в архив?" : "Удалить направление?"}
        confirmLabel={archiveOnDelete ? "Архивировать" : "Удалить"} onCancel={() => setRemoving(null)} onConfirm={remove}>
        <p>{archiveOnDelete ? `«${removing.title}» исчезнет из списка. История и статистика сохранятся.` : `«${removing.title}» будет удалено.`}</p>
        {dialogError && <p className="subject-form__error" role="alert">{dialogError}</p>}
      </StudyDialog>}
    </div>
  );
}

function SubjectEditor({ subject, onClose }: { subject: Subject; onClose: () => void }) {
  const [error, setError] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const message = editSubject(subject.id, {
      title: String(form.get("title")), color: String(form.get("color")), priority: form.get("priority") as Priority,
    });
    if (message) setError(message);
    else onClose();
  }
  return (
    <form className="page-flow inline-editor" onSubmit={save}>
      <div className="inline-form">
        <label className="subject-form__field grow">Название <input name="title" defaultValue={subject.title} required /></label>
        <label className="subject-form__field">Приоритет
          <select name="priority" defaultValue={subject.priority}>{priorities.map((priority) =>
            <option value={priority} key={priority}>{priorityLabels[priority]}</option>)}</select>
        </label>
        <label className="subject-form__field">Цвет <input type="color" name="color" defaultValue={subject.color} /></label>
      </div>
      <div className="subject-form__actions">
        <button className="subject-button subject-button--primary">Сохранить</button>
        <button className="subject-button" type="button" onClick={onClose}>Отмена</button>
      </div>
      {error && <p className="subject-form__error" role="alert">{error}</p>}
    </form>
  );
}
