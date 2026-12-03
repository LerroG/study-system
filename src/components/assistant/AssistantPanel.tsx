import { useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate } from "react-router";
import { availableMinutes, contextOptionLabels, defaultContextOptions } from "../../core/assistant/context";
import { findExchangeTask, teachingModeLabels } from "../../core/assistant/exchange";
import { finishInstruction } from "../../core/assistant/prompt";
import { checkResultSize, parseAssistantResult, previewAssistantResult } from "../../core/assistant/result";
import { assistantMaxBytes } from "../../schemas/assistantSchemas";
import { safeWebUrl } from "../../schemas/lessonMaterialSchemas";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";
import type { SessionResult, TeachingMode } from "../../types/assistant";
import { usePlannerDate } from "../plannerDateContext";
import { useSessionClock } from "../sessions/useSessionClock";
import AssistantResultReview from "./AssistantResultReview";
import AssistantText from "./AssistantText";

type PreparedPrompt = Extract<Awaited<ReturnType<ReturnType<typeof useEducationStore.getState>["prepareAssistantExchange"]>>, { ok: true }>["value"];
type ResultPreview = ReturnType<typeof previewAssistantResult>;

export default function AssistantPanel({ lessonId, inWorkspace = false }: { lessonId: string; inWorkspace?: boolean }) {
  const data = useEducationStore();
  const busy = useEducationSession((state) => state.replacing);
  const navigate = useNavigate();
  const lesson = data.lessons.find(({ id }) => id === lessonId);
  const active = data.activeSession?.lessonId === lessonId ? data.activeSession : null;
  const lockedReview = active?.type === "review";
  const [choice, setChoice] = useState<TeachingMode>(lockedReview ? "review" : lesson?.status === "in_progress" ? "continue" : "study");
  const mode = lockedReview ? "review" : active && choice === "review" ? "study" : choice;
  const [options, setOptions] = useState(defaultContextOptions);
  const [linkTask, setLinkTask] = useState(true);
  const [request, setRequest] = useState<PreparedPrompt>();
  const [selectedId, setSelectedId] = useState("");
  const [source, setSource] = useState("");
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<{ document: SessionResult; info: ResultPreview }>();
  const [previewVersion, setPreviewVersion] = useState(0);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const today = usePlannerDate();
  const elapsed = useSessionClock(active);
  const task = findExchangeTask(data, lessonId, mode, today);
  const remaining = availableMinutes(data, {
    lessonId, sessionId: active?.id, plannedTaskId: active ? active.plannedTaskId : linkTask ? task?.id : undefined,
    plannedDate: active?.plannedDate ?? today,
  }, elapsed);
  const pending = data.assistantExchanges.filter((item) => item.lessonId === lessonId && item.status === "prepared").toReversed();
  const selected = pending.find(({ requestId }) => requestId === selectedId) ?? pending[0];
  const chats = data.learningResources.filter((resource) => resource.lessonId === lessonId && resource.type === "chat");

  const reportError = (error: unknown) => setFeedback({
    message: error instanceof Error ? error.message : "Не удалось прочитать результат.",
    error: true,
  });

  async function prepare() {
    setFeedback(undefined);
    const result = await useEducationStore.getState().prepareAssistantExchange(lessonId, mode, options, linkTask);
    if (!result.ok) return setFeedback({ message: result.error, error: true });
    setRequest(result.value);
    setSelectedId(result.value.exchange.requestId);
    setFeedback({ message: "Запрос подготовлен. Проверьте его перед копированием." });
  }

  async function cancelRequest() {
    if (!selected) return;
    const result = await useEducationStore.getState().cancelAssistantExchange(lessonId, selected.requestId);
    if (result.ok) {
      if (request?.exchange.requestId === selected.requestId) setRequest(undefined);
      if (preview?.document.requestId === selected.requestId) setPreview(undefined);
      setFeedback({ message: "Запрос отменён." });
    } else setFeedback({ message: result.error, error: true });
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReading(true);
    setFeedback(undefined);
    setPreview(undefined);
    try {
      checkResultSize(file.size);
      setSource(await file.text());
    } catch (error) {
      setSource("");
      reportError(error);
    } finally {
      setReading(false);
    }
  }

  function inspect() {
    setFeedback(undefined);
    try {
      const document = parseAssistantResult(source);
      setPreview({ document, info: previewAssistantResult(useEducationStore.getState(), lessonId, document, new Date()) });
      setPreviewVersion((version) => version + 1);
    } catch (error) {
      setPreview(undefined);
      reportError(error);
    }
  }

  return (
    <details className="lesson-disclosure assistant-panel">
      <summary>Учебный помощник</summary>
      <div className="page-flow">
        <p className="plan-muted">Проверьте запрос, перенесите его в ChatGPT и вставьте сюда JSON после занятия. Обмен выполняется вручную.</p>
        <div className="entity-actions">
          <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" className="page-link">Открыть ChatGPT</a>
          {chats.map(({ id, title, url }) => <a key={id} href={safeWebUrl(url)} target="_blank" rel="noopener noreferrer" className="page-link">
            Учебный чат · {title}
          </a>)}
        </div>
        <fieldset className="session-fieldset" disabled={busy || Boolean(data.activeSession && !active)}>
          <legend>Подготовка запроса</legend>
          <div className="plan-fields">
            <label className="subject-form__field">Режим преподавания
              <select value={mode} onChange={(event) => { setChoice(event.target.value as TeachingMode); setRequest(undefined); }}>
                {(Object.entries(teachingModeLabels) as [TeachingMode, string][]).filter(([id]) =>
                  !active || (lockedReview ? id === "review" : id !== "review")).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <p>Доступное время · <strong>{remaining} мин</strong></p>
          </div>
          {!active && task && <label className="session-checkbox">
            <input type="checkbox" checked={linkTask} onChange={(event) => { setLinkTask(event.target.checked); setRequest(undefined); }} />
            Связать с сегодняшним заданием в плане ({task.allocatedMinutes} мин)
          </label>}
          <div className="assistant-choices" role="group" aria-label="Данные для запроса">
            {(Object.entries(contextOptionLabels) as [keyof typeof options, string][]).map(([key, label]) => (
              <label className="session-checkbox" key={key}>
                <input type="checkbox" checked={options[key]} onChange={(event) => {
                  setOptions({ ...options, [key]: event.target.checked });
                  setRequest(undefined);
                }} />
                {label}
              </label>
            ))}
          </div>
          <button className="subject-button subject-button--primary" type="button" onClick={prepare}>Подготовить запрос</button>
        </fieldset>
        {data.activeSession && !active && <p className="plan-warning">Сначала завершите активное занятие по другому уроку.</p>}
        {request && pending.some(({ requestId }) => requestId === request.exchange.requestId) && <>
          <AssistantText key={request.exchange.requestId} label="Предпросмотр запроса" text={request.prompt} filename="study-system-request.txt" />
          {!!request.omitted.length && <details className="lesson-disclosure">
            <summary>Что не включено полностью · {request.omitted.length}</summary>
            <ul>{request.omitted.map((item) => <li key={item}>{item}</li>)}</ul>
          </details>}
        </>}
        {selected && <details className="lesson-disclosure">
          <summary>Подготовленные запросы и инструкция для завершения</summary>
          <div className="page-flow">
            <label className="subject-form__field">Запрос
              <select value={selected.requestId} onChange={(event) => setSelectedId(event.target.value)}>
                {pending.map(({ requestId, mode, createdAt }) => <option key={requestId} value={requestId}>
                  {teachingModeLabels[mode]} · {new Date(createdAt).toLocaleString("ru")} · {requestId}
                </option>)}
              </select>
            </label>
            <AssistantText key={selected.requestId} label="Инструкция для завершения занятия" text={finishInstruction(selected)} />
            <div className="entity-actions"><button className="subject-button" type="button" disabled={busy} onClick={cancelRequest}>Отменить запрос</button></div>
          </div>
        </details>}
        <section className="page-flow" aria-label="Импорт результата занятия">
          <h4>Импорт результата занятия</h4>
          <label className="subject-form__field">Файл результата
            <input type="file" accept=".json,application/json" disabled={busy || reading} onChange={readFile} />
          </label>
          <label className="subject-form__field">JSON из ChatGPT
            <textarea rows={6} value={source} maxLength={assistantMaxBytes} disabled={busy || reading}
              onChange={(event) => { setSource(event.target.value); setPreview(undefined); setFeedback(undefined); }} />
          </label>
          <div className="entity-actions">
            <button className="subject-button" type="button" disabled={busy || reading || !source.trim()} onClick={inspect}>Проверить результат</button>
          </div>
          {preview && <AssistantResultReview key={previewVersion} lessonId={lessonId} document={preview.document} initial={preview.info}
            onCancel={() => setPreview(undefined)} onSaved={() => {
              setPreview(undefined);
              setSource("");
              if (inWorkspace) void navigate("/history", { state: { assistantSaved: true } });
              else setFeedback({ message: "Результат и выбранные материалы сохранены." });
            }} />}
        </section>
        {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "subject-form__error" : undefined}>{feedback.message}</p>}
      </div>
    </details>
  );
}
