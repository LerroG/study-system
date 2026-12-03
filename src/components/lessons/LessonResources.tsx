import { useState } from "react";
import type { FormEvent } from "react";
import { resourceTypeLabels } from "../../core/lessonMaterials";
import { describeDataError } from "../../schemas/educationSchemas";
import { resourceInputSchema, safeWebUrl } from "../../schemas/lessonMaterialSchemas";
import type { LearningResource } from "../../schemas/lessonMaterialSchemas";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";

export default function LessonResources({ lessonId, editable = false }: { lessonId: string; editable?: boolean }) {
  const all = useEducationStore((state) => state.learningResources);
  const resources = all.filter((resource) => resource.lessonId === lessonId);
  const busy = useEducationSession((state) => state.replacing);
  const [form, setForm] = useState<LearningResource | "new">();
  const [error, setError] = useState("");
  const current = form === "new" ? undefined : form;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = resourceInputSchema.safeParse({
      title: String(data.get("title")).trim(), url: String(data.get("url")).trim(),
      type: data.get("type"), description: String(data.get("description")).trim() || undefined,
    });
    if (!parsed.success) {
      setError(describeDataError(parsed.error, "Проверьте поля ресурса."));
      return;
    }
    const result = await useEducationStore.getState().saveLearningResource(lessonId, parsed.data, current?.id);
    setError(result.ok ? "" : result.error);
    if (result.ok) setForm(undefined);
  }

  async function remove(resource: LearningResource) {
    if (!window.confirm(`Удалить ресурс «${resource.title}»?`)) return;
    const result = await useEducationStore.getState().deleteLearningResource(lessonId, resource.id);
    setError(result.ok ? "" : result.error);
    if (result.ok && current?.id === resource.id) setForm(undefined);
  }

  return (
    <div className="page-flow">
      {!resources.length ? <p className="plan-muted">Ссылок пока нет.</p> : <ul className="plan-tasks">
        {resources.map((resource) => (
          <li key={resource.id} className="plan-task">
            <a className="page-link" href={safeWebUrl(resource.url.trim())} target="_blank" rel="noopener noreferrer">{resource.title}</a>
            <p className="plan-muted">{resourceTypeLabels[resource.type]}</p>
            {resource.description && <p className="subject-card__description">{resource.description}</p>}
            {editable && <div className="entity-actions">
              <button className="subject-button" type="button" disabled={busy} onClick={() => { setError(""); setForm(resource); }}>Изменить</button>
              <button className="subject-button subject-button--danger" type="button" disabled={busy} onClick={() => remove(resource)}>Удалить</button>
            </div>}
          </li>
        ))}
      </ul>}
      {editable && (form ? (
        <form className="subject-form" key={current?.id ?? "new"} onSubmit={save}>
          <label className="subject-form__field">Название<input name="title" required disabled={busy} defaultValue={current?.title} /></label>
          <label className="subject-form__field">Ссылка<input name="url" type="url" required disabled={busy}
            defaultValue={current?.url} placeholder="https://…" /></label>
          <label className="subject-form__field">Тип
            <select name="type" disabled={busy} defaultValue={current?.type ?? "website"}>
              {Object.entries(resourceTypeLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="subject-form__field">Описание<textarea name="description" rows={3} disabled={busy} defaultValue={current?.description} /></label>
          <div className="entity-actions">
            <button className="subject-button subject-button--primary" disabled={busy} type="submit">Сохранить ссылку</button>
            <button className="subject-button" disabled={busy} type="button" onClick={() => { setError(""); setForm(undefined); }}>Отмена</button>
          </div>
        </form>
      ) : <div className="entity-actions">
        <button className="subject-button" type="button" disabled={busy} onClick={() => { setError(""); setForm("new"); }}>Добавить ссылку</button>
      </div>)}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
    </div>
  );
}
