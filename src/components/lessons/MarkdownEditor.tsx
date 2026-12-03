import { lazy, Suspense, useId, useRef, useState } from "react";
import type { MarkdownSection } from "../../schemas/lessonMaterialSchemas";
import { markdownMaxLength } from "../../schemas/lessonMaterialSchemas";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";
import { updateMaterialDraft, useMaterialDrafts } from "../../stores/materialDrafts";

const Markdown = lazy(() => import("./Markdown"));

type Mode = "source" | "preview" | "split";

const formats = [
  ["Заголовок", "\n## ", "", "Заголовок"],
  ["Жирный", "**", "**", "текст"],
  ["Курсив", "*", "*", "текст"],
  ["Список", "\n- ", "", "пункт"],
  ["Ссылка", "[", "](https://example.org)", "название"],
  ["Код", "\n```\n", "\n```\n", "код"],
  ["Формула", "$", "$", "x^2"],
] as const;

export default function MarkdownEditor({ lessonId, section, saved, label }: {
  lessonId: string; section: MarkdownSection; saved: string; label: string;
}) {
  const draft = useMaterialDrafts((state) => state.drafts[lessonId]?.[section]);
  const busy = useEducationSession((state) => state.replacing);
  const [editing, setEditing] = useState(draft !== undefined);
  const [mode, setMode] = useState<Mode>("source");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const field = useId();
  const value = draft ?? saved;
  const dirty = value !== saved;

  function change(next: string) {
    setMessage("");
    setError("");
    updateMaterialDraft(lessonId, section, next === saved ? undefined : next);
  }

  function format(prefix: string, suffix: string, example: string) {
    const element = input.current;
    if (!element) return;
    const { selectionStart, selectionEnd } = element;
    const selected = value.slice(selectionStart, selectionEnd) || example;
    const next = value.slice(0, selectionStart) + prefix + selected + suffix + value.slice(selectionEnd);
    if (next.length > markdownMaxLength) {
      setError(`Максимальная длина материала — ${markdownMaxLength.toLocaleString("ru")} символов.`);
      return;
    }
    change(next);
    requestAnimationFrame(() => {
      element.focus();
      const start = selectionStart + prefix.length;
      element.setSelectionRange(start, start + selected.length);
    });
  }

  async function save() {
    const result = await useEducationStore.getState().saveLessonMarkdown(lessonId, section, value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    updateMaterialDraft(lessonId, section);
    setEditing(false);
    setError("");
    setMessage("Материал сохранён.");
  }

  return (
    <div className="page-flow">
      {editing ? <>
        <div className="entity-actions" role="group" aria-label="Режим редактора">
          {([["source", "Исходный текст"], ["preview", "Предпросмотр"], ["split", "Текст и предпросмотр"]] as const)
            .map(([id, title]) => <button key={id} type="button" className="subject-button" aria-pressed={mode === id}
              onClick={() => setMode(id)}>{title}</button>)}
        </div>
        <div className={mode === "split" ? "markdown-editor__split" : undefined}>
          {mode !== "preview" && <div className="page-flow">
            <div className="entity-actions" role="group" aria-label="Форматирование Markdown">
              {formats.map(([title, prefix, suffix, example]) => <button key={title} type="button" className="subject-button"
                disabled={busy} onClick={() => format(prefix, suffix, example)}>{title}</button>)}
            </div>
            <label className="subject-form__field" htmlFor={field}>{label} · Markdown
              <textarea ref={input} id={field} rows={14} value={value} maxLength={markdownMaxLength} spellCheck={false}
                disabled={busy} onChange={(event) => change(event.target.value)} />
            </label>
          </div>}
          {mode !== "source" && <Suspense fallback={<p role="status">Загрузка предпросмотра…</p>}>
            <Markdown source={value} />
          </Suspense>}
        </div>
        <div className="entity-actions">
          <button className="subject-button subject-button--primary" type="button" disabled={!dirty || busy} onClick={save}>Сохранить</button>
          <button className="subject-button" type="button" disabled={busy} onClick={() => {
            change(saved);
            setEditing(false);
          }}>Отмена</button>
          {value && <button className="subject-button" type="button" disabled={busy} onClick={() => change("")}>Очистить текст</button>}
        </div>
        {dirty && <p className="plan-muted" role="status">Есть несохранённые изменения.</p>}
      </> : <>
        {saved.trim() ? <Suspense fallback={<p role="status">Загрузка материала…</p>}>
          <Markdown source={saved} />
        </Suspense> : <p className="plan-muted">Материал пока пуст.</p>}
        <div className="entity-actions">
          <button className="subject-button" type="button" disabled={busy} onClick={() => {
            setMode("source");
            setEditing(true);
            setMessage("");
          }}>{saved ? "Редактировать" : "Добавить материал"}</button>
        </div>
      </>}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
