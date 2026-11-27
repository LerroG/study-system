import type { Lesson, LessonStatus } from "../../types";
import { lessonStatusLabels } from "../../utils/education";
import type { MoveDirection } from "../../utils/order";
import OrderButtons from "../OrderButtons";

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
  return (
    <article className="lesson-card">
      <div className="lesson-card__heading">
        <span className={`lesson-card__indicator lesson-card__indicator--${lesson.status}`} aria-hidden="true" />
        <strong>{index + 1}. {lesson.title}</strong>
        <OrderButtons label={`урок «${lesson.title}»`} index={index} count={count} onMove={onMove} />
      </div>
      {lesson.description && <p className="subject-card__description">{lesson.description}</p>}
      <p className="subject-card__summary">Запланировано {lesson.estimatedMinutes} мин</p>
      <select className="lesson-card__status" aria-label={`Статус урока «${lesson.title}»`}
        value={lesson.status} onChange={(event) => onStatusChange(event.target.value as LessonStatus)}>
        {Object.entries(lessonStatusLabels).map(([status, label]) => (
          <option key={status} value={status}>{label}</option>
        ))}
      </select>
      <div className="entity-actions">
        <button className="subject-button" type="button" onClick={onEdit}
          aria-label={`Изменить урок «${lesson.title}»`}>Изменить</button>
        <button className="subject-button subject-button--danger" type="button" onClick={onDelete}
          aria-label={`Удалить урок «${lesson.title}»`}>Удалить</button>
      </div>
    </article>
  );
}

export default LessonCard;
