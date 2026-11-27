import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Priority, Subject, SubjectFormData } from "../../types";
import { subjectPriorityLabels } from "../../utils/education";

interface SubjectFormProps {
  subject?: Subject;
  onSubmit: (data: SubjectFormData) => string | void;
  onCancel: () => void;
}

function SubjectForm({ subject, onSubmit, onCancel }: SubjectFormProps) {
  const headingId = useId();
  const titleErrorId = useId();
  const saveErrorId = useId();
  const titleInput = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<SubjectFormData>({
    title: subject?.title ?? "",
    description: subject?.description ?? "",
    priority: subject?.priority ?? "medium",
  });
  const [titleInvalid, setTitleInvalid] = useState(false);
  const [saveError, setSaveError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = data.title.trim();

    if (!title) {
      setTitleInvalid(true);
      titleInput.current?.focus();
      return;
    }

    const error = onSubmit({ ...data, title, description: data.description.trim() });
    if (error) setSaveError(error);
  }

  return (
    <form className="subject-form" aria-labelledby={headingId} aria-describedby={saveError ? saveErrorId : undefined}
      noValidate onSubmit={handleSubmit} onChange={() => setSaveError("")}>
      <h3 id={headingId}>{subject ? "Редактирование направления" : "Новое направление"}</h3>

      <label className="subject-form__field">
        Название
        <input
          ref={titleInput}
          autoFocus
          required
          value={data.title}
          aria-invalid={titleInvalid}
          aria-describedby={titleInvalid ? titleErrorId : undefined}
          onChange={(event) => {
            setData({ ...data, title: event.target.value });
            setTitleInvalid(false);
          }}
        />
      </label>
      {titleInvalid && <p className="subject-form__error" id={titleErrorId} role="alert">Введите название направления</p>}

      <label className="subject-form__field">
        Описание
        <textarea
          rows={3}
          value={data.description}
          onChange={(event) => setData({ ...data, description: event.target.value })}
        />
      </label>

      <label className="subject-form__field">
        Приоритет
        <select
          value={data.priority}
          onChange={(event) => setData({ ...data, priority: event.target.value as Priority })}
        >
          {Object.entries(subjectPriorityLabels).map(([priority, label]) => (
            <option key={priority} value={priority}>{label}</option>
          ))}
        </select>
      </label>

      {saveError && <p className="subject-form__error" id={saveErrorId} role="alert">{saveError}</p>}
      <div className="subject-form__actions">
        <button className="subject-button subject-button--primary" type="submit">Сохранить</button>
        <button className="subject-button" type="button" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}

export default SubjectForm;
