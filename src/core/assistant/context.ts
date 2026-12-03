import { getOrderedItems } from "../../utils/order";
import { getSessionDuration } from "../sessions";
import { resolveStudyLesson } from "../sessions/targets";
import type { EducationData } from "../../types";
import type { AssistantExchange, ContextOptions, LessonContext } from "../../types/assistant";
import { lessonStatusLabels } from "../../utils/education";

export const defaultContextOptions: ContextOptions = {
  topics: true, materials: true, note: false, history: false, mistakes: false, nextSteps: false, reviews: false,
};

export const contextOptionLabels: Record<keyof ContextOptions, string> = {
  topics: "Связанные и ранее изученные темы", materials: "Теория, практика и материалы повторения",
  note: "Личный конспект", history: "Последние результаты занятий", mistakes: "Ошибки и трудности",
  nextSteps: "Рекомендации о продолжении", reviews: "Оценки повторений",
};

const maxContextBytes = 20_000;
const textSize = (value: string) => new TextEncoder().encode(value).length;

export function availableMinutes(data: EducationData, exchange: Pick<AssistantExchange, "lessonId" | "plannedDate" | "plannedTaskId" | "sessionId">, elapsedSeconds: number) {
  const active = exchange.sessionId && data.activeSession?.id === exchange.sessionId ? data.activeSession : null;
  const planned = data.dailyPlans.find(({ date }) => date === exchange.plannedDate)?.tasks
    .find(({ id }) => id === exchange.plannedTaskId)?.allocatedMinutes;
  const estimate = active?.plannedMinutes ?? planned ?? data.lessons.find(({ id }) => id === exchange.lessonId)?.estimatedMinutes ?? 0;
  return Math.max(0, Math.ceil((estimate * 60 - elapsedSeconds) / 60));
}

export function collectContext(data: EducationData, exchange: AssistantExchange, options: ContextOptions, now: Date) {
  const target = resolveStudyLesson(data, exchange.lessonId);
  if (!target) throw new Error("Урок не найден.");
  const { subject, course, module, lesson } = target;
  const active = data.activeSession?.id === exchange.sessionId ? data.activeSession : null;
  const omitted = new Set<string>();
  function shorten(text: string | undefined, max: number, label: string) {
    if (!text || text.length <= max) return text;
    omitted.add(`${label} — текст сокращён.`);
    return `${text.slice(0, max)}…`;
  }
  for (const [key, label] of Object.entries(contextOptionLabels)) {
    if (!options[key as keyof ContextOptions]) omitted.add(`${label} — выключено.`);
  }
  const context: LessonContext = {
    subject: shorten(subject.title, 160, "Название направления") ?? "",
    course: { title: shorten(course.title, 160, "Название программы") ?? "", description: shorten(course.description, 600, "Описание программы") },
    module: shorten(module.title, 160, "Название блока") ?? "",
    lesson: {
      title: shorten(lesson.title, 160, "Название урока") ?? "",
      description: shorten(lesson.description, 600, "Описание урока"),
      status: lessonStatusLabels[lesson.status],
    },
    mode: exchange.mode,
    availableMinutes: availableMinutes(data, exchange, active ? getSessionDuration(active.segments, now.getTime()) : 0),
  };
  function add<K extends keyof LessonContext>(key: K, value: LessonContext[K], label: string) {
    if (textSize(JSON.stringify({ ...context, [key]: value }, null, 2)) <= maxContextBytes) context[key] = value;
    else omitted.add(`${label} — превышен общий лимит запроса.`);
  }

  if (options.topics) {
    const sequence = getOrderedItems(data.modules, (item) => item.courseId === course.id)
      .flatMap((item) => getOrderedItems(data.lessons, (row) => row.moduleId === item.id));
    const index = sequence.findIndex(({ id }) => id === lesson.id);
    const adjacent = sequence.slice(Math.max(0, index - 3), index + 4);
    const earlier = sequence.slice(0, index).filter(({ status }) => status === "completed");
    if (adjacent.length < sequence.length) omitted.add("Последовательность тем ограничена ближайшими уроками.");
    if (earlier.length > 4) omitted.add("Включены только 4 ближайшие пройденные темы.");
    add("relatedTopics", adjacent.map(({ id, title }) =>
      `${id === lesson.id ? "Текущий урок — " : ""}${shorten(title, 160, "Связанные темы")}`), "Связанные темы");
    add("prerequisites", earlier.slice(-4).map(({ title }) => shorten(title, 160, "Ранее изученные темы") ?? ""), "Ранее изученные темы");
  }
  if (options.materials) {
    const content = data.lessonContents.find((item) => item.lessonId === lesson.id);
    if (content) add("materials", {
      theory: shorten(content.theory, 1400, "Теория") ?? "",
      practice: shorten(content.practice, 1400, "Практика") ?? "",
      review: shorten(content.review, 1400, "Материал повторения") ?? "",
    }, "Учебные материалы");
  }
  if (options.note) {
    const note = data.lessonNotes.find((item) => item.lessonId === lesson.id);
    if (note) add("note", shorten(note.content, 1400, "Личный конспект"), "Личный конспект");
  }

  const history = data.studySessions.filter((item) => item.lessonId === lesson.id).slice(-3).reverse();
  const rowItems = (values: string[], label: string, limit: number) => {
    if (values.length > limit) omitted.add(`${label} — включены первые ${limit} пунктов.`);
    return values.slice(0, limit).map((item) => shorten(item, 180, label) ?? "");
  };
  if (options.history) add("recentSessions", history.map((session) => ({
    date: session.studyDate, result: session.result, difficulty: session.difficulty,
    summary: shorten(session.summary ?? session.notes, 300, "Итоги занятий"),
    coveredTopics: session.coveredTopics && rowItems(session.coveredTopics, "Изученные на занятии темы", 4),
  })), "История занятий");
  if (options.mistakes) add("mistakes", rowItems([...new Set(history.flatMap((session) => session.mistakes ?? []))], "Ошибки и трудности", 8), "Ошибки и трудности");
  if (options.nextSteps) add("nextSteps", rowItems([...new Set(history.flatMap((session) => session.nextSteps ?? []))], "Дальнейшие рекомендации", 8), "Дальнейшие рекомендации");
  if (options.reviews) {
    const records = data.reviewRecords.filter((item) => item.lessonId === lesson.id).toSorted((a, b) => b.date.localeCompare(a.date));
    if (records.length > 3) omitted.add("Включены только 3 последние оценки повторения.");
    add("reviewGrades", records.slice(0, 3).map(({ date, grade }) => ({ date, grade })), "Оценки повторений");
  }
  if ((options.history || options.mistakes || options.nextSteps) && data.studySessions.filter((item) => item.lessonId === lesson.id).length > 3) {
    omitted.add("История ограничена тремя последними занятиями по этому уроку.");
  }
  return { context, omitted: [...omitted] };
}

export function collectInstructions(data: EducationData, { subjectId, courseId }: AssistantExchange) {
  const scopes = [
    ["Общие требования", data.teachingInstructions.global],
    ["Уточнения направления", data.teachingInstructions.subjects.find(({ id }) => id === subjectId)?.text],
    ["Уточнения программы", data.teachingInstructions.courses.find(({ id }) => id === courseId)?.text],
  ] as const;
  const omitted: string[] = [];
  const instructions = scopes.flatMap(([level, text]) => {
    if (!text?.trim()) return [];
    let bounded = "";
    let bytes = 0;
    for (const character of text) {
      const length = textSize(JSON.stringify(character)) - 2;
      if (bounded.length + character.length > 1200 || bytes + length > 3000) break;
      bounded += character;
      bytes += length;
    }
    if (bounded !== text) omitted.push(`${level} — текст сокращён по лимиту запроса.`);
    return [{ level, text: bounded !== text ? `${bounded}…` : text }];
  });
  return { instructions, omitted };
}
