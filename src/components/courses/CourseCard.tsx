import { Link } from "react-router";
import type { Course, CourseStatistics } from "../../types";
import { formatProgress } from "../../utils/education";

interface CourseCardProps {
  course: Course;
  statistics: CourseStatistics;
  actions?: { onEdit: () => void; onDelete: () => void };
}

function CourseCard({ course, statistics, actions }: CourseCardProps) {
  const { moduleCount, lessonCount, completedLessonCount, progress, estimatedMinutes } = statistics;
  const detailsPath = `/subjects/${encodeURIComponent(course.subjectId)}/courses/${encodeURIComponent(course.id)}`;

  return (
    <article className="subject-card">
      <header className="subject-card__heading">
        {actions ? (
          <h4><Link to={detailsPath}>{course.title}</Link></h4>
        ) : (
          <h2>{course.title}</h2>
        )}
      </header>
      {course.description && <p className="subject-card__description">{course.description}</p>}
      <dl className="subject-card__counts">
        <div><dt>Блоки</dt><dd>{moduleCount}</dd></div>
        <div><dt>Уроки</dt><dd>{lessonCount}</dd></div>
        <div><dt>Прогресс</dt><dd>{formatProgress(progress)}</dd></div>
      </dl>
      <progress className="subject-card__progress-bar" value={progress} max={100}
        aria-label={`Прогресс программы «${course.title}»`} />
      <div className="subject-card__summary">
        <span>Завершено {completedLessonCount} из {lessonCount}</span>
        <span>Запланировано {estimatedMinutes} мин</span>
      </div>
      {actions && (
        <footer className="subject-card__actions">
          <button className="subject-button" type="button" onClick={actions.onEdit}
            aria-label={`Изменить программу «${course.title}»`}>Изменить</button>
          <button className="subject-button subject-button--danger" type="button" onClick={actions.onDelete}
            aria-label={`Удалить программу «${course.title}»`}>Удалить</button>
        </footer>
      )}
    </article>
  );
}

export default CourseCard;
