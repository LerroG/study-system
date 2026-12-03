import {
  assistantMaxBytes, assistantVersion, resultOptionsSchema, sessionResultSchema,
} from "../../schemas/assistantSchemas";
import { lessonContentSchema, lessonNoteSchema } from "../../schemas/lessonMaterialSchemas";
import type { EducationData, SessionOutcome, StudySessionResult } from "../../types";
import type { AssistantExchange, SessionResult, SessionResultImportOptions } from "../../types/assistant";
import { getSessionDuration, transitionSession } from "../sessions";
import { prepareManualCompletion, prepareTimerCompletion } from "../sessions/completion";
import { getMaterialTexts, getOpenExchange, materialRevision, materialSections, reconcileExchanges, sessionTypeForMode } from "./exchange";

export function checkResultSize(bytes: number) {
  if (bytes > assistantMaxBytes) throw new Error("Размер результата превышает 512 КБ.");
}

export function parseAssistantResult(source: string): SessionResult {
  checkResultSize(source.length);
  checkResultSize(new TextEncoder().encode(source).length);
  const text = source.trim();
  const fenced = /^(`{3,}|~{3,})[ \t]*(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\1[ \t]*$/i.exec(text);
  let value: unknown;
  try {
    value = JSON.parse(fenced?.[2] ?? text);
  } catch {
    throw new Error("Вставьте один корректный JSON-объект результата.");
  }
  if (value && typeof value === "object" && "schemaVersion" in value && value.schemaVersion !== assistantVersion) {
    throw new Error(`Поле schemaVersion: поддерживается версия ${assistantVersion}.`);
  }
  const parsed = sessionResultSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const path = issue.code === "unrecognized_keys" ? [...issue.path, issue.keys[0]] : issue.path;
  throw new Error(`Поле ${path.join(".") || "корень документа"}: ${issue.code === "unrecognized_keys"
    ? "поле не поддерживается." : "проверьте тип, значение или длину."}`);
}

function resultForMode(
  mode: AssistantExchange["mode"], outcome: SessionResultImportOptions["lessonOutcome"], rating: SessionResultImportOptions["reviewRating"],
): StudySessionResult {
  if (mode === "review") {
    if (outcome === "completed" && rating) return rating;
    if (outcome === "interrupted" && !rating) return "interrupted";
    throw new Error(outcome === "completed" ? "Поле result.suggestedReviewRating: выберите оценку повторения."
      : "Для повторения выберите завершённое занятие с оценкой или прерванное занятие без оценки.");
  }
  if (rating) throw new Error("Поле result.suggestedReviewRating допустимо только для завершённого повторения.");
  if (outcome === "completed") return "lesson_completed";
  return outcome === "in_progress" ? "studied" : "interrupted";
}

export function previewAssistantResult(data: EducationData, lessonId: string, document: SessionResult, now: Date) {
  const exchange = getOpenExchange(data, document.requestId, lessonId, now);
  resultForMode(exchange.mode, document.result.lessonOutcome, document.result.suggestedReviewRating);
  const revision = materialRevision(data, lessonId);
  const active = exchange.sessionId ? data.activeSession : null;
  const current = getMaterialTexts(data, lessonId);
  return {
    exchange, revision, materialConflict: revision !== exchange.materialRevision, current,
    duration: active ? getSessionDuration(active.segments, now.getTime()) : undefined,
  };
}

function prepareMaterials(data: EducationData, lessonId: string, options: SessionResultImportOptions, document: SessionResult, now: Date) {
  const current = getMaterialTexts(data, lessonId);
  const next = { ...current };
  for (const key of materialSections) {
    const edit = options.materials[key];
    if (!edit || edit.strategy === "skip") continue;
    if (document.result.materials?.[key] === undefined) throw new Error(`В результате отсутствует поле materials.${key}.`);
    if (edit.strategy === "replace" && current[key].trim() && !edit.confirmReplacement) {
      throw new Error(`Подтвердите замену материалов раздела ${key}.`);
    }
    const proposed = edit.text.trim();
    const existing = current[key];
    const separator = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
    next[key] = edit.strategy === "replace" ? (proposed ? edit.text : "")
      : !proposed ? existing : existing.trim() ? existing + separator + edit.text : edit.text;
  }
  let { lessonContents, lessonNotes } = data;
  const updatedAt = now.toISOString();
  if (next.theory !== current.theory || next.practice !== current.practice || next.review !== current.review) {
    const previous = lessonContents.find((item) => item.lessonId === lessonId);
    const { theory, practice, review } = next;
    const parsed = lessonContentSchema.safeParse({ lessonId, theory, practice, review, updatedAt, createdAt: previous?.createdAt ?? updatedAt });
    if (!parsed.success) throw new Error(`Раздел ${parsed.error.issues[0].path.join(".")} превышает допустимую длину. Сократите материал.`);
    lessonContents = lessonContents.filter((item) => item.lessonId !== lessonId);
    if ([theory, practice, review].some((text) => text.trim())) lessonContents.push(parsed.data);
  }
  if (next.note !== current.note) {
    const previous = lessonNotes.find((item) => item.lessonId === lessonId);
    const parsed = lessonNoteSchema.safeParse({ lessonId, content: next.note, updatedAt, createdAt: previous?.createdAt ?? updatedAt });
    if (!parsed.success) throw new Error("После объединения конспект превышает допустимую длину. Сократите текст.");
    lessonNotes = lessonNotes.filter((item) => item.lessonId !== lessonId);
    if (next.note.trim()) lessonNotes.push(parsed.data);
  }
  return { lessonContents, lessonNotes };
}

export function prepareAssistantApplication(
  data: EducationData, lessonId: string, document: SessionResult, edits: unknown, now: Date, manualId: string,
): Partial<EducationData> {
  const { exchange, revision, materialConflict } = previewAssistantResult(data, lessonId, document, now);
  const options = resultOptionsSchema.parse(edits);
  if ((exchange.sessionId ?? null) !== options.expectedSessionId) {
    throw new Error("Привязка к таймеру изменилась. Проверьте результат ещё раз.");
  }
  const changesMaterials = Object.values(options.materials).some((edit) => edit && edit.strategy !== "skip");
  if (changesMaterials && revision !== options.expectedMaterialRevision) {
    throw new Error("Материалы изменились после предпросмотра. Обновите сравнение перед сохранением.");
  }
  if (changesMaterials && materialConflict && !options.confirmMaterialConflict) {
    throw new Error("Подтвердите применение к актуальным материалам урока.");
  }
  const outcome: SessionOutcome = {
    ...options.reflection, durationSeconds: options.durationSeconds, difficulty: options.difficulty,
    result: resultForMode(exchange.mode, options.lessonOutcome, options.reviewRating),
  };
  const sessionId = exchange.sessionId ?? manualId;
  if (data.studySessions.some(({ id }) => id === sessionId)) throw new Error("Это занятие уже записано.");
  let sessionChange: Partial<EducationData> | string;
  if (exchange.sessionId && data.activeSession) {
    const activeSession = transitionSession(data.activeSession, "finishing", now.getTime());
    sessionChange = prepareTimerCompletion({ ...data, activeSession }, sessionId, { ...outcome, notes: activeSession.notes }, now);
  } else {
    if (!options.studyDate) throw new Error("Укажите фактическую дату занятия.");
    sessionChange = prepareManualCompletion(data, {
      ...outcome, id: sessionId, lessonId, studyDate: options.studyDate, plannedTaskId: exchange.plannedTaskId,
      type: sessionTypeForMode(exchange.mode),
    }, now);
  }
  if (typeof sessionChange === "string") throw new Error(sessionChange);
  const materials = prepareMaterials(data, lessonId, options, document, now);
  const applied = data.assistantExchanges.map((row): AssistantExchange => row === exchange
    ? { ...row, appliedSessionId: sessionId, status: "applied" } : row);
  const assistantExchanges = reconcileExchanges({ ...data, ...sessionChange, assistantExchanges: applied }, now);
  return { ...sessionChange, ...materials, assistantExchanges };
}
