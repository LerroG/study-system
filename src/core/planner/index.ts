import type {
  Course, DailyPlan, EducationMaterials, Lesson, PlannedTask, PlannerSettings, Subject,
} from "../../types";
import { getSubjectCourses } from "../../utils/education";
import { getOrderedItems } from "../../utils/order";
import { daysBetween } from "./calendar";

interface NextLesson {
  course: Course;
  lesson: Lesson;
}

export function selectNextLesson(subjectId: string, materials: EducationMaterials): NextLesson | undefined {
  let first: NextLesson | undefined;
  for (const course of getSubjectCourses(subjectId, materials.courses)) {
    const modules = getOrderedItems(materials.modules, (module) => module.courseId === course.id);
    for (const module of modules) {
      const lesson = getOrderedItems(materials.lessons, (item) => item.moduleId === module.id)
        .find((item) => item.status !== "completed");
      if (!lesson) continue;
      if (lesson.status === "in_progress") return { course, lesson };
      first ??= { course, lesson };
      break;
    }
  }
  return first;
}

export function getEligibleSubjects(materials: EducationMaterials) {
  return materials.subjects.flatMap((subject) => {
    if (!subject.isActive) return [];
    const next = selectNextLesson(subject.id, materials);
    return next ? [{ subject, ...next }] : [];
  });
}

export function getPendingLesson(task: PlannedTask, materials: EducationMaterials): Lesson | undefined {
  const lesson = materials.lessons.find((item) => item.id === task.lessonId);
  if (!lesson || lesson.status === "completed") return;
  const module = materials.modules.find((item) => item.id === lesson.moduleId);
  const course = materials.courses.find((item) => item.id === module?.courseId);
  if (course?.subjectId === task.subjectId && materials.subjects.some((subject) => subject.id === task.subjectId && subject.isActive)) {
    return lesson;
  }
}

type TaskList = { tasks: readonly PlannedTask[] };
type StudyDay = Pick<DailyPlan, "date"> & TaskList;

export function getSubjectStudyHistory(subjectId: string, plans: readonly StudyDay[], date: string) {
  let completedMinutes = 0;
  let lastStudiedOn: string | undefined;
  for (const plan of plans) {
    if (plan.date > date) continue;
    const completed = plan.tasks.filter((task) => task.subjectId === subjectId && task.status === "completed");
    if (!completed.length) continue;
    if (!lastStudiedOn || plan.date > lastStudiedOn) lastStudiedOn = plan.date;
    if (daysBetween(plan.date, date) < 7) {
      completedMinutes += completed.reduce((total, task) => total + task.allocatedMinutes, 0);
    }
  }
  return { completedMinutes, lastStudiedOn };
}

export function calculateSubjectScore(allocatedMinutes: number, priorityWeight: number): number {
  return allocatedMinutes / priorityWeight;
}

export function calculatePlanStatistics(plan: Pick<DailyPlan, "limitMinutes"> & TaskList) {
  let pendingMinutes = 0;
  let completedMinutes = 0;
  let completedCount = 0;
  let scheduledCount = 0;
  for (const task of plan.tasks) {
    if (task.status === "pending") {
      pendingMinutes += task.allocatedMinutes;
      scheduledCount += 1;
    } else if (task.status === "completed") {
      completedMinutes += task.allocatedMinutes;
      completedCount += 1;
      scheduledCount += 1;
    }
  }
  const plannedMinutes = pendingMinutes + completedMinutes;
  return {
    plannedMinutes,
    pendingMinutes,
    completedMinutes,
    completedCount,
    scheduledCount,
    remainingMinutes: Math.max(0, plan.limitMinutes - completedMinutes),
    unallocatedMinutes: Math.max(0, plan.limitMinutes - plannedMinutes),
    excessMinutes: Math.max(0, completedMinutes - plan.limitMinutes),
    progress: plannedMinutes ? completedMinutes / plannedMinutes * 100 : 0,
  };
}

interface RankedLesson extends NextLesson {
  subject: Subject;
  weight: number;
  allocatedMinutes: number;
  lastStudiedOn: string;
  score: number;
}

function compareScores(first: RankedLesson, second: RankedLesson) {
  // Compare the ratios even when both divisions overflow for very small weights.
  if (first.score === Infinity && second.score === Infinity) {
    const scale = Math.max(first.weight, second.weight);
    return Math.sign(first.allocatedMinutes * (second.weight / scale) - second.allocatedMinutes * (first.weight / scale));
  }
  return Math.sign(first.score - second.score);
}

function compareLessons(first: RankedLesson, second: RankedLesson) {
  return compareScores(first, second)
    || compareText(first.lastStudiedOn, second.lastStudiedOn)
    || Math.sign(second.weight - first.weight)
    || compareText(first.subject.id, second.subject.id);
}

function compareText(first: string, second: string) {
  if (first === second) return 0;
  return first < second ? -1 : 1;
}

function explainChoice(chosen: RankedLesson, alternative: RankedLesson | undefined, minutes: number) {
  let criterion = "Единственное направление с занятием, которое помещается в остаток дня.";
  if (alternative) {
    if (compareScores(chosen, alternative)) criterion = "Наименьшая нагрузка с учётом веса приоритета.";
    else if (chosen.lastStudiedOn !== alternative.lastStudiedOn) {
      criterion = chosen.lastStudiedOn ? "При равной нагрузке с последнего занятия прошло больше времени."
        : "При равной нагрузке у направления ещё нет выполненных занятий.";
    } else if (chosen.weight !== alternative.weight) criterion = "Более высокий приоритет при одинаковой нагрузке и давности.";
    else criterion = "При равных условиях выбран меньший идентификатор направления.";
  }
  const lesson = chosen.lesson.status === "in_progress" ? "Продолжение начатого урока." : "Следующий незавершённый урок программы.";
  const duration = minutes < chosen.lesson.estimatedMinutes ? " Выделена часть времени урока." : "";
  return `${criterion} Учтено ${chosen.allocatedMinutes} мин, вес приоритета ${chosen.weight}. ${lesson}${duration}`;
}

interface GeneratePlanInput {
  materials: EducationMaterials;
  settings: PlannerSettings;
  date: string;
  limitMinutes: number;
  dailyPlans: readonly DailyPlan[];
  retainedTasks: readonly PlannedTask[];
}

export type NewPlannedTask = Omit<PlannedTask, "id">;

export function generateDailyPlan({ materials, settings, date, limitMinutes, dailyPlans, retainedTasks }: GeneratePlanInput) {
  let remaining = calculatePlanStatistics({ limitMinutes, tasks: retainedTasks }).unallocatedMinutes;
  const occupiedSubjects = new Set(retainedTasks.map(({ subjectId }) => subjectId));
  const blockedLessons = new Set(retainedTasks.map(({ lessonId }) => lessonId));
  const newTasks: NewPlannedTask[] = [];
  if (!remaining || occupiedSubjects.size >= settings.maxSubjectsPerDay) return newTasks;

  const history = [...dailyPlans.filter((plan) => plan.date !== date), { date, tasks: retainedTasks }];
  const pendingBySubject = new Map(retainedTasks.filter(({ status }) => status === "pending")
    .map(({ subjectId, allocatedMinutes }) => [subjectId, allocatedMinutes]));
  const candidates = getEligibleSubjects(materials)
    .map<RankedLesson>((candidate) => {
      const { subject } = candidate;
      const { completedMinutes, lastStudiedOn } = getSubjectStudyHistory(subject.id, history, date);
      const allocatedMinutes = completedMinutes + (pendingBySubject.get(subject.id) ?? 0);
      const weight = settings.priorityWeights[subject.priority];
      return { ...candidate, weight, allocatedMinutes, lastStudiedOn: lastStudiedOn ?? "", score: calculateSubjectScore(allocatedMinutes, weight) };
    })
    .filter(({ subject, lesson }) => !occupiedSubjects.has(subject.id) && !blockedLessons.has(lesson.id))
    .sort(compareLessons);

  while (remaining > 0 && occupiedSubjects.size + newTasks.length < settings.maxSubjectsPerDay) {
    const fitting = candidates.filter(({ lesson }) => remaining >= Math.min(settings.minTaskMinutes, lesson.estimatedMinutes));
    const [chosen, alternative] = fitting;
    if (!chosen) break;
    const { subject, course, lesson } = chosen;
    const minutes = Math.min(remaining, lesson.estimatedMinutes);
    newTasks.push({
      subjectId: subject.id,
      lessonId: lesson.id,
      subjectTitle: subject.title,
      courseTitle: course.title,
      lessonTitle: lesson.title,
      allocatedMinutes: minutes,
      status: "pending",
      type: lesson.status === "in_progress" ? "continue" : "study",
      reason: explainChoice(chosen, alternative, minutes),
      completedAt: null,
    });
    candidates.splice(candidates.indexOf(chosen), 1);
    remaining -= minutes;
  }

  return newTasks;
}
