import { emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData } from "../core/sessions";
import { emptyAssistantData } from "../schemas/assistantSchemas";
import { emptyLessonMaterials } from "../schemas/lessonMaterialSchemas";
import type { Course, EducationData, Lesson, Module, Subject } from "../types";

export const subjects: Subject[] = [
  {
    id: "mathematics",
    title: "Математика",
    description: "Подготовка к поступлению в ТУИТ",
    priority: "high",
    isActive: true,
  },
  {
    id: "korean",
    title: "Корейский язык",
    description: "Изучение лексики и грамматики",
    priority: "medium",
    isActive: true,
  },
];

export const courses: Course[] = [
  { id: "entrance-math", subjectId: "mathematics", title: "Вступительная математика" },
  { id: "korean-basics", subjectId: "korean", title: "Основы корейского языка" },
  { id: "korean-practice", subjectId: "korean", title: "Разговорная практика" },
];

const lessonGroups = [
  {
    module: { id: "algebra", courseId: "entrance-math", title: "Алгебра", order: 0 },
    titles: ["Дроби", "Степени и корни", "Линейные уравнения", "Квадратные уравнения", "Неравенства"],
    completedCount: 5,
    minutesPerLesson: 30,
  },
  {
    module: { id: "functions", courseId: "entrance-math", title: "Функции", order: 1 },
    titles: ["Область определения", "Линейная функция", "Квадратичная функция", "Преобразование графиков", "Производная"],
    completedCount: 3,
    minutesPerLesson: 30,
  },
  {
    module: { id: "geometry", courseId: "entrance-math", title: "Геометрия", order: 2 },
    titles: ["Углы", "Треугольники", "Четырёхугольники", "Окружность", "Площади фигур"],
    completedCount: 0,
    minutesPerLesson: 30,
  },
  {
    module: { id: "trigonometry", courseId: "entrance-math", title: "Тригонометрия", order: 3 },
    titles: ["Радианы", "Единичная окружность", "Синус и косинус", "Тригонометрические формулы", "Тригонометрические уравнения"],
    completedCount: 0,
    minutesPerLesson: 30,
  },
  {
    module: { id: "hangul", courseId: "korean-basics", title: "Хангыль", order: 0 },
    titles: ["Гласные", "Согласные", "Чтение слогов"],
    completedCount: 2,
    minutesPerLesson: 20,
  },
  {
    module: { id: "vocabulary", courseId: "korean-basics", title: "Лексика", order: 1 },
    titles: ["Приветствия", "Числа", "Дни недели"],
    completedCount: 1,
    minutesPerLesson: 20,
  },
  {
    module: { id: "grammar", courseId: "korean-basics", title: "Грамматика", order: 2 },
    titles: ["Порядок слов", "Частицы", "Вежливые окончания"],
    completedCount: 0,
    minutesPerLesson: 20,
  },
  {
    module: { id: "introductions", courseId: "korean-practice", title: "Знакомство", order: 0 },
    titles: ["Как представиться", "Рассказ о себе"],
    completedCount: 0,
    minutesPerLesson: 20,
  },
  {
    module: { id: "shopping", courseId: "korean-practice", title: "Покупки", order: 1 },
    titles: ["В магазине", "Заказ в кафе"],
    completedCount: 0,
    minutesPerLesson: 20,
  },
  {
    module: { id: "travel", courseId: "korean-practice", title: "Поездки", order: 2 },
    titles: ["Как спросить дорогу", "Покупка билета"],
    completedCount: 0,
    minutesPerLesson: 20,
  },
];

export const modules: Module[] = lessonGroups.map(({ module }) => module);

export const lessons = lessonGroups.flatMap<Lesson>(
  ({ module, titles, completedCount, minutesPerLesson }) =>
    titles.map((title, order) => ({
      id: `${module.id}-${order + 1}`,
      moduleId: module.id,
      title,
      order,
      estimatedMinutes: minutesPerLesson,
      status: order < completedCount ? "completed"
        : module.id === "functions" && order === completedCount ? "in_progress" : "not_started",
    })),
);

export function createDemoEducationData(): EducationData {
  const date = "2026-01-01T00:00:00.000Z";
  return {
    subjects, courses, modules, lessons, ...emptyPlannerData(), ...emptySessionData(), ...emptyLessonMaterials(), ...emptyAssistantData(),
    lessonContents: [{
      lessonId: "algebra-1", createdAt: date, updatedAt: date,
      theory: "## Сложение дробей\n\nПриведите дроби к общему знаменателю и сложите числители.\n\n$$\n\\frac{1}{2} + \\frac{1}{3} = \\frac{5}{6}\n$$",
      practice: "1. Сложите $1/4$ и $1/6$.\n2. Сократите результат.",
      review: "Как сложить дроби с разными знаменателями?",
    }],
  };
}
