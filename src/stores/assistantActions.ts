import { createExchange, materialSections } from "../core/assistant/exchange";
import { buildPrompt } from "../core/assistant/prompt";
import { prepareAssistantApplication } from "../core/assistant/result";
import { instructionTextSchema, resultOptionsSchema, sessionResultSchema } from "../schemas/assistantSchemas";
import { describeDataError } from "../schemas/educationSchemas";
import type { EducationData } from "../types";
import type { ContextOptions, InstructionScope, SessionResult, SessionResultImportOptions, TeachingMode } from "../types/assistant";
import { useMaterialDrafts } from "./materialDrafts";

export function createAssistantActions(
  get: () => EducationData,
  getEditingError: () => string | undefined,
  commit: (data: Partial<EducationData>) => Promise<void>,
) {
  async function run<T>(operation: (data: EducationData, now: Date) => Promise<T>) {
    const error = getEditingError();
    if (error) return { ok: false as const, error };
    try {
      return { ok: true as const, value: await operation(get(), new Date()) };
    } catch (error) {
      return { ok: false as const, error: describeDataError(error, "Не удалось выполнить операцию обмена.") };
    }
  }

  return {
    saveTeachingInstructions: (scope: InstructionScope, value: string) => run(async ({ subjects, courses, teachingInstructions }) => {
      const text = instructionTextSchema.parse(value);
      if (scope.type === "global") {
        await commit({ teachingInstructions: { ...teachingInstructions, global: text } });
        return;
      }
      const group = scope.type === "subject" ? "subjects" : "courses";
      if (!(group === "subjects" ? subjects : courses).some(({ id }) => id === scope.id)) throw new Error("Раздел недоступен.");
      const entries = teachingInstructions[group].filter(({ id }) => id !== scope.id);
      if (text.trim()) entries.push({ id: scope.id, text });
      await commit({ teachingInstructions: { ...teachingInstructions, [group]: entries } });
    }),
    prepareAssistantExchange: (lessonId: string, mode: TeachingMode, options: ContextOptions, linkTask: boolean) => run(async (data, now) => {
      const exchange = createExchange(data, lessonId, mode, crypto.randomUUID(), now, linkTask);
      const prompt = buildPrompt(data, exchange, options, now);
      await commit({ assistantExchanges: [...data.assistantExchanges, exchange] });
      return { ...prompt, exchange };
    }),
    cancelAssistantExchange: (lessonId: string, requestId: string) => run(async (data) => {
      const row = data.assistantExchanges.find((item) => item.requestId === requestId && item.lessonId === lessonId);
      if (row?.status !== "prepared") throw new Error("Активный запрос не найден.");
      await commit({
        assistantExchanges: data.assistantExchanges.map((item) => item === row ? { ...item, status: "cancelled" } : item),
      });
    }),
    applyAssistantResult: (lessonId: string, result: SessionResult, edits: SessionResultImportOptions) => run(async (data, now) => {
      const options = resultOptionsSchema.parse(edits);
      const draft = useMaterialDrafts.getState().drafts[lessonId];
      if (draft && materialSections.some((key) => draft[key] !== undefined && options.materials[key] &&
        options.materials[key].strategy !== "skip")) {
        throw new Error("В выбранном разделе есть несохранённый черновик. Сохраните или отмените его, затем обновите сравнение.");
      }
      const changes = prepareAssistantApplication(data, lessonId, sessionResultSchema.parse(result), options, now, crypto.randomUUID());
      await commit(changes);
    }),
  };
}
