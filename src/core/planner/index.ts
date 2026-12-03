import type {
  Course, DailyPlan, EducationMaterials, Lesson, PlannedTask, PlannerSettings, Subject, StudySession, ReviewRecord, ReviewSchedule,
} from "../../types";
import { getSubjectCourses } from "../../utils/education";
import { getOrderedItems } from "../../utils/order";
import { isReviewDue } from "../sessions/reviews";
import { resolveStudyLesson } from "../sessions/targets";
import { calculateDailyWorkload, getPendingSeconds, getWeightedHistory, getWorkloadEntries } from "./workload";

interface NextLesson {
  course: Course;
  lesson: Lesson;
  review?: boolean;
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

interface ReviewContext {
  date: string;
  schedules: readonly ReviewSchedule[];
  records: readonly ReviewRecord[];
  excludedLessonId?: string;
}

export function getDueReviewLessons(materials: EducationMaterials, reviews: ReviewContext) {
  return reviews.schedules.toSorted((a, b) => compareText(a.dueDate, b.dueDate) || compareText(a.lessonId, b.lessonId))
    .flatMap(({ lessonId }) => {
      if (lessonId === reviews.excludedLessonId || !isReviewDue(lessonId, reviews.date, reviews.schedules, reviews.records)) return [];
      const target = resolveStudyLesson(materials, lessonId);
      return target?.lesson.status === "completed" && target.subject.isActive ? [target] : [];
    });
}

export function getEligibleSubjects(materials: EducationMaterials, reviews?: ReviewContext) {
  const due = reviews ? getDueReviewLessons(materials, reviews) : [];
  return materials.subjects.flatMap((subject) => {
    if (!subject.isActive) return [];
    const review = due.find((target) => target.subject.id === subject.id);
    if (review) return [{ subject, course: review.course, lesson: review.lesson, review: true }];
    const next = selectNextLesson(subject.id, materials);
    return next ? [{ subject, ...next }] : [];
  });
}

export function getPendingLesson(task: PlannedTask, materials: EducationMaterials, reviews?: ReviewContext): Lesson | undefined {
  const target = resolveStudyLesson(materials, task.lessonId);
  if (!target || !target.subject.isActive || target.subject.id !== task.subjectId) return;
  const { lesson } = target;
  if (task.type === "review") {
    return lesson.status === "completed" && !!reviews && isReviewDue(lesson.id, reviews.date, reviews.schedules, reviews.records)
      ? lesson : undefined;
  }
  return lesson.status !== "completed" ? lesson : undefined;
}

type TaskList = { tasks: readonly PlannedTask[] };
type StudyDay = Pick<DailyPlan, "date"> & TaskList;

export function getSubjectStudyHistory(subjectId: string, plans: readonly StudyDay[], date: string, sessions: readonly StudySession[] = []) {
  const { seconds, lastStudiedOn } = getWeightedHistory(subjectId, date, getWorkloadEntries(plans, sessions));
  return { completedMinutes: seconds / 60, lastStudiedOn: lastStudiedOn || undefined };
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

export function getTaskDuration(candidate: NextLesson) {
  return candidate.review ? Math.min(10, candidate.lesson.estimatedMinutes) : candidate.lesson.estimatedMinutes;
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
  const lesson = chosen.review ? "Наступил срок повторения."
    : chosen.lesson.status === "in_progress" ? "Продолжение начатого урока." : "Следующий незавершённый урок программы.";
  const duration = minutes < getTaskDuration(chosen) ? " Выделена часть времени урока." : "";
  return `${criterion} Учтено ${Number(chosen.allocatedMinutes.toFixed(2))} мин, вес приоритета ${chosen.weight}. ${lesson}${duration}`;
}

interface GeneratePlanInput {
  materials: EducationMaterials;
  settings: PlannerSettings;
  date: string;
  limitMinutes: number;
  dailyPlans: readonly DailyPlan[];
  retainedTasks: readonly PlannedTask[];
  studySessions?: readonly StudySession[];
  reviews?: ReviewContext;
  excludedLessonId?: string;
}

export type NewPlannedTask = Omit<PlannedTask, "id">;

export function generateDailyPlan({
  materials, settings, date, limitMinutes, dailyPlans, retainedTasks, studySessions = [], reviews, excludedLessonId,
}: GeneratePlanInput) {
  const history = [...dailyPlans.filter((plan) => plan.date !== date), { date, tasks: retainedTasks }];
  const workload = getWorkloadEntries(history, studySessions);
  let remaining = Math.floor(calculateDailyWorkload({ date, limitMinutes, tasks: retainedTasks }, workload).remainingSeconds / 60);
  const occupiedSubjects = new Set(retainedTasks.map(({ subjectId }) => subjectId));
  const blockedLessons = new Set(retainedTasks.map(({ lessonId }) => lessonId));
  const newTasks: NewPlannedTask[] = [];
  if (!remaining || occupiedSubjects.size >= settings.maxSubjectsPerDay) return newTasks;

  const pendingBySubject = new Map(retainedTasks.filter(({ status }) => status === "pending")
    .map((task) => [task.subjectId, getPendingSeconds(date, task, workload.linkedSeconds) / 60]));
  const candidates = getEligibleSubjects(materials, reviews)
    .map<RankedLesson>((candidate) => {
      const { subject } = candidate;
      const { seconds, lastStudiedOn } = getWeightedHistory(subject.id, date, workload);
      const allocatedMinutes = seconds / 60 + (pendingBySubject.get(subject.id) ?? 0);
      const weight = settings.priorityWeights[subject.priority];
      return { ...candidate, weight, allocatedMinutes, lastStudiedOn: lastStudiedOn ?? "", score: calculateSubjectScore(allocatedMinutes, weight) };
    })
    .filter(({ subject, lesson }) => !occupiedSubjects.has(subject.id) && !blockedLessons.has(lesson.id) && lesson.id !== excludedLessonId)
    .sort(compareLessons);

  while (remaining > 0 && occupiedSubjects.size + newTasks.length < settings.maxSubjectsPerDay) {
    const fitting = candidates.filter((candidate) => remaining >= Math.min(settings.minTaskMinutes, getTaskDuration(candidate)));
    const [chosen, alternative] = fitting;
    if (!chosen) break;
    const { subject, course, lesson } = chosen;
    const minutes = Math.min(remaining, getTaskDuration(chosen));
    newTasks.push({
      subjectId: subject.id,
      lessonId: lesson.id,
      subjectTitle: subject.title,
      courseTitle: course.title,
      lessonTitle: lesson.title,
      allocatedMinutes: minutes,
      status: "pending",
      type: chosen.review ? "review" : lesson.status === "in_progress" ? "continue" : "study",
      reason: explainChoice(chosen, alternative, minutes),
      completedAt: null,
    });
    candidates.splice(candidates.indexOf(chosen), 1);
    remaining -= minutes;
  }

  return newTasks;
}
