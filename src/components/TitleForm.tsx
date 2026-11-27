import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { CourseFormData } from "../types";

interface TitleFormProps {
  heading: string;
  initialValues?: { title: string; description?: string };
  includeDescription?: boolean;
  children?: ReactNode;
  onSave: (text: CourseFormData, fields: FormData) => string | void;
  onCancel: () => void;
}

function TitleForm({ heading, initialValues, includeDescription, children, onSave, onCancel }: TitleFormProps) {
  const headingId = useId();
  const errorId = useId();
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    const description = String(fields.get("description") ?? "").trim();

    if (!title) {
      setError("Введите название");
      event.currentTarget.querySelector<HTMLInputElement>('input[name="title"]')?.focus();
      return;
    }

    const validationError = onSave({ title, description }, fields);
    if (validationError) setError(validationError);
  }

  return (
    <form className="subject-form" aria-labelledby={headingId} aria-describedby={error ? errorId : undefined}
      noValidate onSubmit={handleSubmit} onChange={() => setError("")}>
      <h4 id={headingId}>{heading}</h4>
      <label className="subject-form__field">
        Название
        <input name="title" defaultValue={initialValues?.title} autoFocus required />
      </label>
      {includeDescription && (
        <label className="subject-form__field">
          Описание
          <textarea name="description" rows={3} defaultValue={initialValues?.description} />
        </label>
      )}
      {children}
      {error && <p className="subject-form__error" id={errorId} role="alert">{error}</p>}
      <div className="subject-form__actions">
        <button className="subject-button subject-button--primary" type="submit">Сохранить</button>
        <button className="subject-button" type="button" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}

export default TitleForm;
