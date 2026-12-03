import { lazy, Suspense, useState } from "react";
import type { FormEvent } from "react";
import { getMaterialTexts, materialRevision, materialSections, teachingModeLabels } from "../../core/assistant/exchange";
import { previewAssistantResult } from "../../core/assistant/result";
import { markdownSectionLabels } from "../../core/lessonMaterials";
import { getSessionDuration } from "../../core/sessions";
import { markdownMaxLength } from "../../schemas/lessonMaterialSchemas";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";
import type { SessionResult, SessionResultImportOptions } from "../../types/assistant";
import { formatStudyTime, sessionResultLabels } from "../../utils/sessions";
import { usePlannerDate } from "../plannerDateContext";

const Markdown = lazy(() => import("../lessons/Markdown"));
const outcomeLabels = { in_progress: "Урок в процессе", completed: "Занятие завершено", interrupted: "Занятие прервано" };
const reflectionLabels = { coveredTopics: "Изученные темы", mistakes: "Ошибки", nextSteps: "Дальнейшие шаги" };
type Preview = ReturnType<typeof previewAssistantResult>;
type MaterialEdits = SessionResultImportOptions["materials"];

function initialEdits(document: SessionResult) {
  const edits: MaterialEdits = {};
  for (const key of materialSections) {
    const text = document.result.materials?.[key];
    if (text !== undefined) edits[key] = { strategy: text.trim() ? "append" : "skip", text, confirmReplacement: false };
  }
  return edits;
}

export default function AssistantResultReview({ lessonId, document, initial, onCancel, onSaved }: {
  lessonId: string; document: SessionResult; initial: Preview; onCancel: () => void; onSaved: () => void;
}) {
  const data = useEducationStore();
  const busy = useEducationSession((state) => state.replacing);
  const [preview, setPreview] = useState(initial);
  const [outcome, setOutcome] = useState(document.result.lessonOutcome);
  const [materials, setMaterials] = useState(() => initialEdits(document));
  const [confirmConflict, setConfirmConflict] = useState(false);
  const [confirmSession, setConfirmSession] = useState(false);
  const [duration, setDuration] = useState(preview.duration);
  const [error, setError] = useState("");
  const [submission, setSubmission] = useState(0);
  const today = usePlannerDate();
  const actualRevision = materialRevision(data, lessonId);
  const concurrentEdit = actualRevision !== preview.revision;
  const conflict = actualRevision !== preview.exchange.materialRevision;
  const changedWithoutProposal = materialSections.filter((key, index) => !materials[key]
    && actualRevision.split("/")[index] !== preview.exchange.materialRevision.split("/")[index]);
  const includesMaterials = Object.values(materials).some((item) => item && item.strategy !== "skip");
  const current = getMaterialTexts(data, lessonId);
  const review = preview.exchange.mode === "review";
  const sessionId = preview.exchange.sessionId;
  const lesson = data.lessons.find(({ id }) => id === lessonId);

  function refresh() {
    try {
      setPreview(previewAssistantResult(useEducationStore.getState(), lessonId, document, new Date()));
      setMaterials((previous) => {
        const next = { ...previous };
        for (const key of materialSections) {
          const edit = previous[key];
          if (edit) next[key] = { ...edit, confirmReplacement: false };
        }
        return next;
      });
      setConfirmConflict(false);
      setConfirmSession(false);
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось обновить сравнение.");
    }
  }

  function syncTimer() {
    const active = useEducationStore.getState().activeSession;
    if (active?.id !== sessionId || !active) return;
    setDuration(getSessionDuration(active.segments, Date.now()));
    setSubmission((value) => value + 1);
    setConfirmSession(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmSession) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "");
    const list = (name: keyof typeof reflectionLabels) => {
      const original = document.result[name];
      const value = read(name);
      return value === original.join("\n") ? original : value.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    };
    const result = await useEducationStore.getState().applyAssistantResult(lessonId, document, {
      lessonOutcome: outcome, reviewRating: (read("rating") || undefined) as SessionResultImportOptions["reviewRating"],
      durationSeconds: Number(read("minutes")) * 60 + Number(read("seconds")),
      studyDate: sessionId ? undefined : read("studyDate"), difficulty: read("difficulty") ? Number(read("difficulty")) : undefined,
      reflection: { summary: read("summary"), coveredTopics: list("coveredTopics"), mistakes: list("mistakes"), nextSteps: list("nextSteps") },
      materials, expectedMaterialRevision: preview.revision, expectedSessionId: sessionId ?? null, confirmMaterialConflict: confirmConflict,
    });
    if (result.ok) onSaved();
    else setError(result.error);
  }

  return (
    <form className="subject-form assistant-review" onSubmit={save}>
      <h4>Предпросмотр результата</h4>
      <p><strong>{lesson?.title}</strong> · {teachingModeLabels[preview.exchange.mode]}</p>
      <fieldset className="session-fieldset" disabled={busy}>
        <legend>Итоги занятия</legend>
        <label className="subject-form__field">Результат занятия
          <select value={outcome} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
            {(Object.keys(outcomeLabels) as (keyof typeof outcomeLabels)[]).filter((key) => !review || key !== "in_progress")
              .map((key) => <option key={key} value={key}>{key === "completed" && !review ? "Урок полностью освоен" : outcomeLabels[key]}</option>)}
          </select>
        </label>
        {review && outcome === "completed" && <label className="subject-form__field">Оценка повторения
          <select name="rating" required defaultValue={document.result.suggestedReviewRating ?? ""}>
            <option value="" disabled>Выберите оценку</option>
            {(["again", "hard", "good", "easy"] as const).map((key) => <option key={key} value={key}>{sessionResultLabels[key]}</option>)}
          </select>
        </label>}
        <label className="subject-form__field">Сложность от 1 до 5
          <input name="difficulty" type="number" min={1} max={5} step={1} defaultValue={document.result.suggestedDifficulty} />
        </label>
        <label className="subject-form__field">Итоги
          <textarea name="summary" rows={3} maxLength={8000} defaultValue={document.result.summary} />
        </label>
        {(Object.keys(reflectionLabels) as (keyof typeof reflectionLabels)[]).map((key) => (
          <label className="subject-form__field" key={key}>{reflectionLabels[key]} · один пункт в строке
            <textarea name={key} rows={3} maxLength={40000} defaultValue={document.result[key].join("\n")} />
          </label>
        ))}
      </fieldset>
      {(conflict || Object.keys(materials).length > 0) && <fieldset className="session-fieldset" disabled={busy}>
        <legend>Материалы урока</legend>
        {conflict && <p className="plan-warning">Материалы изменились после подготовки запроса. Сравните текущий текст с предложенным.</p>}
        {concurrentEdit && <div className="page-flow">
          <p className="plan-warning">Во время просмотра появились новые изменения.</p>
          <button type="button" className="subject-button" onClick={refresh}>Обновить сравнение</button>
        </div>}
        {materialSections.map((section) => {
          const edit = materials[section];
          if (!edit) return null;
          const change = (next: Partial<typeof edit>) => setMaterials((previous) => ({ ...previous, [section]: { ...edit, ...next } }));
          return <div className="assistant-material page-flow" key={section}>
            <h5>{markdownSectionLabels[section]}</h5>
            <label className="subject-form__field">Действие · {markdownSectionLabels[section]}
              <select value={edit.strategy} onChange={(event) => change({ strategy: event.target.value as typeof edit.strategy, confirmReplacement: false })}>
                <option value="skip">Пропустить</option><option value="append">Дополнить</option><option value="replace">Заменить</option>
              </select>
            </label>
            <label className="subject-form__field">Предложенный Markdown · {markdownSectionLabels[section]}
              <textarea rows={4} value={edit.text} maxLength={markdownMaxLength} onChange={(event) => change({ text: event.target.value })} />
            </label>
            <details className="lesson-disclosure">
              <summary>Сравнить текущий и предложенный текст</summary>
              <div className="markdown-editor__split">
                <div><h6>Текущий</h6><Suspense fallback={<p>Загрузка…</p>}><Markdown source={current[section]} /></Suspense></div>
                <div><h6>Предложенный</h6><Suspense fallback={<p>Загрузка…</p>}><Markdown source={edit.text} /></Suspense></div>
              </div>
            </details>
            {edit.strategy === "replace" && current[section].trim() && <label className="session-checkbox">
              <input type="checkbox" required checked={edit.confirmReplacement}
                onChange={(event) => change({ confirmReplacement: event.target.checked })} />
              Подтверждаю замену · {markdownSectionLabels[section]}
            </label>}
          </div>;
        })}
        {changedWithoutProposal.map((section) => <details className="lesson-disclosure" key={section}>
          <summary>Текущий текст · {markdownSectionLabels[section]}</summary>
          <Suspense fallback={<p>Загрузка…</p>}><Markdown source={current[section]} /></Suspense>
        </details>)}
        {conflict && includesMaterials && <label className="session-checkbox">
          <input type="checkbox" required checked={confirmConflict} onChange={(event) => setConfirmConflict(event.target.checked)} />
          Я сравнил тексты и подтверждаю изменения в актуальных материалах
        </label>}
      </fieldset>}
      <fieldset className="session-fieldset" disabled={busy}>
        <legend>Фактическое время занятия</legend>
        {!sessionId ? <label className="subject-form__field">Дата занятия
          <input type="date" name="studyDate" max={today} required defaultValue={preview.exchange.plannedDate ?? today}
            readOnly={!!preview.exchange.plannedDate} />
        </label> : <div className="page-flow">
          <p className="plan-muted">Время по таймеру при заполнении · {formatStudyTime(duration ?? 0)}. При подтверждении таймер завершится.</p>
          <button className="subject-button" type="button" onClick={syncTimer}>Взять текущее время таймера</button>
        </div>}
        <div className="plan-fields" key={submission}>
          <label className="subject-form__field">Минуты
            <input name="minutes" type="number" min={0} step={1} required defaultValue={duration === undefined ? undefined : Math.floor(duration / 60)} />
          </label>
          <label className="subject-form__field">Секунды
            <input name="seconds" type="number" min={0} max={59} step={1} required defaultValue={(duration ?? 0) % 60} />
          </label>
        </div>
      </fieldset>
      <label className="session-checkbox">
        <input type="checkbox" required checked={confirmSession} disabled={busy} onChange={(event) => setConfirmSession(event.target.checked)} />
        Подтверждаю фактическое время, итог занятия и связанные изменения прогресса и повторений
      </label>
      {error && <p role="alert" className="subject-form__error">{error}</p>}
      <div className="entity-actions">
        <button className="subject-button subject-button--primary" type="submit"
          disabled={busy || !confirmSession || (includesMaterials && concurrentEdit)}>Подтвердить и сохранить</button>
        <button className="subject-button" type="button" disabled={busy} onClick={onCancel}>Отменить импорт</button>
      </div>
    </form>
  );
}
