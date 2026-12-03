import { Link } from "react-router";
import type { Lesson, LessonStatus } from "../../types";
import { usePlannerDate } from "../plannerDateContext";
import { isReviewDue } from "../../core/sessions/reviews";
import { useEducationStore } from "../../stores/educationStore";
import { lessonStatusLabels } from "../../utils/education";
import { formatPlanDate } from "../../utils/planner";
import { sessionUrl } from "../../utils/sessions";
import type { MoveDirection } from "../../utils/order";
import OrderButtons from "../OrderButtons";
import LessonLink from "./LessonLink";

interface LessonCardProps {
  lesson: Lesson;
  index: number;
  count: number;
  onMove: (direction: MoveDirection) => void;
  onStatusChange: (status: LessonStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function LessonCard({ lesson, index, count, onMove, onStatusChange, onEdit, onDelete }: LessonCardProps) {
  const date = usePlannerDate();
  const active = useEducationStore((state) => state.activeSession);
  const schedules = useEducationStore((state) => state.reviewSchedules);
  const records = useEducationStore((state) => state.reviewRecords);
  const schedule = schedules.find(({ lessonId }) => lessonId === lesson.id);
  const reviewAvailable = lesson.status === "completed" && isReviewDue(lesson.id, date, schedules, records);
  return (
    <article className="lesson-card">
      <div className="lesson-card__heading">
        <span className={`lesson-card__indicator lesson-card__indicator--${lesson.status}`} aria-hidden="true" />
        <strong>{index + 1}. <LessonLink lessonId={lesson.id} title={lesson.title} /></strong>
        <OrderButtons label={`урок «${lesson.title}»`} index={index} count={count} onMove={onMove} />
      </div>
      {lesson.description && <p className="subject-card__description">{lesson.description}</p>}
      <p className="subject-card__summary">Запланировано {lesson.estimatedMinutes} мин</p>
      {schedule && <p className="plan-muted">Следующее повторение · {formatPlanDate(schedule.dueDate)}</p>}
      <select className="lesson-card__status" aria-label={`Статус урока «${lesson.title}»`}
        value={lesson.status} onChange={(event) => onStatusChange(event.target.value as LessonStatus)}>
        {Object.entries(lessonStatusLabels).map(([status, label]) => (
          <option key={status} value={status}>{label}</option>
        ))}
      </select>
      <div className="entity-actions">
        {!active && <Link className="page-link" to={sessionUrl(lesson.id, "study")}>Начать занятие</Link>}
        {!active && reviewAvailable && <Link className="page-link" to={sessionUrl(lesson.id, "review")}>Повторить урок</Link>}
        <button className="subject-button" type="button" onClick={onEdit}
          aria-label={`Изменить урок «${lesson.title}»`}>Изменить</button>
        <button className="subject-button subject-button--danger" type="button" onClick={onDelete}
          aria-label={`Удалить урок «${lesson.title}»`}>Удалить</button>
      </div>
    </article>
  );
}

export default LessonCard;
