import { describe, expect, it } from "vitest";
import { createDemoEducationData } from "../../data/mockData";
import { assistantFormat, assistantVersion, teachingModeSchema } from "../../schemas/assistantSchemas";
import type { SessionResult } from "../../types/assistant";
import { collectContext, defaultContextOptions } from "./context";
import { createExchange } from "./exchange";
import { buildPrompt, finishInstruction } from "./prompt";
import { parseAssistantResult } from "./result";

const now = new Date(2026, 11, 3, 10);
const requestId = "9aef6591-7f57-4aae-9d72-624d9fda1050";
const lessonId = "algebra-1";
const result: SessionResult = {
  format: assistantFormat, schemaVersion: assistantVersion, requestId,
  result: { lessonOutcome: "in_progress", summary: "Найдены общие знаменатели.", coveredTopics: ["Дроби"], mistakes: [], nextSteps: [] },
};

describe("assistant prompts", () => {
  it.each(teachingModeSchema.options)("builds the %s prompt and delayed result instruction", (mode) => {
    const data = createDemoEducationData();
    const exchange = createExchange(data, lessonId, mode, requestId, now, false);
    const { prompt } = buildPrompt(data, exchange, defaultContextOptions, now);
    expect(prompt).toContain(`"mode": "${mode}"`);
    expect(prompt).toContain("только после завершения занятия");
    expect(prompt).toContain(requestId);
    expect(prompt).toContain('"availableMinutes": 30');
    expect(finishInstruction(exchange)).toContain(requestId);
    if (mode === "review") expect(prompt).toContain("дождись попытки");
    if (mode === "practice") expect(prompt).toContain("упражнения по одному");
    if (mode === "test") expect(prompt).toContain("определи слабые места");
    if (mode === "continue") expect(prompt).toContain("места остановки");
    if (mode === "study") expect(prompt).toContain("самостоятельное задание");
  });

  it("combines instruction scope, trims long content and excludes private data by default", () => {
    const data = createDemoEducationData();
    data.teachingInstructions = {
      global: "GLOBAL", subjects: [{ id: "mathematics", text: "SUBJECT" }],
      courses: [{ id: "entrance-math", text: "COURSE" + "я".repeat(3000) }],
    };
    const at = now.toISOString();
    data.lessonContents[0].theory = "中文".repeat(2000);
    data.lessonNotes.push({ lessonId, content: "PRIVATE-NOTE", createdAt: at, updatedAt: at });
    data.learningResources.push({
      lessonId, id: "private", title: "PRIVATE-CHAT", url: "https://chatgpt.com/c/private-path", type: "chat", createdAt: at,
    });
    data.studySessions.push({
      id: "internal-session-id", lessonId, courseId: "entrance-math", subjectId: "mathematics", moduleId: "algebra",
      lessonTitle: "Дроби", moduleTitle: "Алгебра", courseTitle: "Математика", subjectTitle: "Математика",
      type: "study", source: "manual", studyDate: "2026-12-02", durationSeconds: 200, result: "studied", createdAt: now.getTime(),
      startedAt: null, endedAt: null, segments: [], timeZone: null, summary: "HISTORY",
      mistakes: ["MISTAKE"], coveredTopics: ["TOPIC"], nextSteps: ["NEXT"],
    });
    const exchange = createExchange(data, lessonId, "study", requestId, now, false);
    const { prompt, omitted } = buildPrompt(data, exchange, defaultContextOptions, now);
    expect(prompt.indexOf("GLOBAL")).toBeLessThan(prompt.indexOf("SUBJECT"));
    expect(prompt.indexOf("SUBJECT")).toBeLessThan(prompt.indexOf("COURSE"));
    expect(prompt).toContain("Порядок приоритета: программа, направление, общие требования");
    expect(prompt).not.toMatch(/PRIVATE-|internal-session-id|entrance-math|algebra-1|HISTORY|MISTAKE|NEXT|private-path/);
    expect(omitted).toEqual(expect.arrayContaining(["Теория — текст сокращён.", "Уточнения программы — текст сокращён по лимиту запроса."]));
    const { context } = collectContext(data, exchange, { ...defaultContextOptions, note: true, history: true, mistakes: true, nextSteps: true }, now);
    expect(context).toMatchObject({
      note: "PRIVATE-NOTE", availableMinutes: 30, subject: "Математика", lesson: { title: "Дроби" },
      recentSessions: [{ summary: "HISTORY", coveredTopics: ["TOPIC"] }], mistakes: ["MISTAKE"], nextSteps: ["NEXT"],
    });
    expect(context.relatedTopics?.[0]).toBe("Текущий урок — Дроби");
  });
});

describe("assistant result parsing", () => {
  it("accepts raw JSON, code fences and Unicode", () => {
    const raw = JSON.stringify({ ...result, result: { ...result.result, materials: { note: "# 한글 日本語" } } });
    expect(parseAssistantResult("\uFEFF\n```JSON\r\n" + raw + "\r\n```")).toEqual(parseAssistantResult(raw));
  });

  it.each([
    ["{", /корректный JSON/],
    [JSON.stringify({ ...result, schemaVersion: 2 }), /schemaVersion/],
    [JSON.stringify({ ...result, requestId: "not-a-request" }), /requestId/],
    [JSON.stringify({ ...result, result: { ...result.result, schedule: "2026-12-05" } }), /result.schedule/],
    [JSON.stringify({ ...result, result: { ...result.result, durationSeconds: 60 } }), /result.durationSeconds/],
    [JSON.stringify({ ...result, result: { ...result.result, suggestedDifficulty: 1.5 } }), /result.suggestedDifficulty/],
    ["я".repeat(300_000), /512 КБ/],
  ])("rejects invalid external data with a field or size error", (raw, message) => {
    expect(() => parseAssistantResult(raw)).toThrow(message);
  });
});
