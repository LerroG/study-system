import { describe, expect, it } from "vitest";
import { createDemoEducationData } from "../data/mockData";
import { searchKnowledge } from "./knowledge";

const at = "2026-12-01T00:00:00.000Z";
const data = createDemoEducationData();
const lessonId = "algebra-1";
data.lessons = data.lessons.map((lesson) => lesson.id === lessonId
  ? { ...lesson, title: "Дроби Shared", description: "분수 Shared" } : lesson);
data.lessonContents = [{ lessonId, theory: "中文 Shared", practice: "日本語 Shared", review: "Équation Shared", createdAt: at, updatedAt: at }];
data.lessonNotes = [{ lessonId, content: "<img src=x> заметка Shared", createdAt: at, updatedAt: at }];
data.learningResources = [{ id: "cn", lessonId, title: "算术 Shared", url: "https://example.org", type: "website", createdAt: at }];

describe("knowledge search", () => {
  it.each([
    ["Дроби", "title", "theory"], ["분수", "description", "theory"], ["中文", "theory", "theory"],
    ["日本語", "practice", "practice"], ["заметка", "note", "note"],
    ["E\u0301quation", "review", "review"], ["算术", "resource", "resources"],
  ])("matches %s and links to the correct lesson tab", (query, type, tab) => {
    expect(searchKnowledge(data, { query })).toEqual([expect.objectContaining({
      type, courseTitle: "Вступительная математика",
      url: `/subjects/mathematics/courses/entrance-math/lessons/algebra-1?tab=${tab}`,
    })]);
  });

  it("respects letter case and combines filters by direction, course and material type", () => {
    expect(searchKnowledge(data, { query: "shared" })).toEqual([]);
    expect(searchKnowledge(data, { query: "shared", matchCase: false })).toHaveLength(7);
    expect(searchKnowledge(data, { query: "Shared", subjectId: "korean" })).toEqual([]);
    expect(searchKnowledge(data, { query: "Shared", subjectId: "mathematics", courseId: "korean-basics" })).toEqual([]);
    expect(searchKnowledge(data, { query: "Shared", subjectId: "mathematics", courseId: "entrance-math", type: "note" }))
      .toEqual([expect.objectContaining({ excerpt: "<img src=x> заметка Shared", type: "note" })]);
  });
});
