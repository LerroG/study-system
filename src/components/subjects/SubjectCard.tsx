import { Link } from "react-router";
import type { Subject, SubjectStatistics } from "../../types";
import { formatProgress, subjectPriorityLabels } from "../../utils/education";

export interface SubjectCardActions {
  onEdit: (subjectId: Subject["id"]) => void;
  onToggle: (subjectId: Subject["id"]) => void;
  onDelete: (subjectId: Subject["id"]) => void;
}

interface SubjectCardProps {
  subject: Subject;
  statistics: SubjectStatistics;
  actions?: SubjectCardActions;
}

function SubjectCard({ subject, statistics, actions }: SubjectCardProps) {
  const {
    courseCount,
    moduleCount,
    lessonCount,
    completedLessonCount,
    progress,
    estimatedMinutes,
  } = statistics;
  const toggleLabel = subject.isActive ? "Приостановить" : "Активировать";

  return (
    <article className="subject-card">
      <header className="subject-card__heading">
        {actions ? (
          <h3><Link to={`/subjects/${encodeURIComponent(subject.id)}`}>{subject.title}</Link></h3>
        ) : (
          <h2>{subject.title}</h2>
        )}
        <span className="subject-card__status">
          {subject.isActive ? "Активно" : "Неактивно"}
        </span>
      </header>

      {subject.description && (
        <p className="subject-card__description">{subject.description}</p>
      )}
      <p>
        Приоритет: <strong>{subjectPriorityLabels[subject.priority]}</strong>
      </p>

      <dl className="subject-card__counts">
        <div>
          <dt>Программы</dt>
          <dd>{courseCount}</dd>
        </div>
        <div>
          <dt>Блоки</dt>
          <dd>{moduleCount}</dd>
        </div>
        <div>
          <dt>Уроки</dt>
          <dd>{lessonCount}</dd>
        </div>
      </dl>

      <div className="subject-card__progress">
        <div className="subject-card__progress-heading">
          <span>Прогресс</span>
          <strong>{formatProgress(progress)}</strong>
        </div>
        <progress
          className="subject-card__progress-bar"
          value={progress}
          max={100}
          aria-label={`Прогресс направления «${subject.title}»`}
        />
      </div>

      <div className="subject-card__summary">
        <span>
          Завершено {completedLessonCount} из {lessonCount}
        </span>
        <span>Запланировано {estimatedMinutes} мин</span>
      </div>

      {actions && <footer className="subject-card__actions">
        <button
          className="subject-button"
          type="button"
          aria-label={`Изменить направление «${subject.title}»`}
          onClick={() => actions.onEdit(subject.id)}
        >
          <svg
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
            fill="currentColor"
            data-d-component="icon"
            style={{ fontSize: "18px" }}
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M13.2929 4.29291C15.0641 2.52167 17.9359 2.52167 19.7071 4.2929C21.4784 6.06414 21.4784 8.93588 19.7071 10.7071L18.7073 11.7069L11.6135 18.8007C10.8766 19.5376 9.92793 20.0258 8.89999 20.1971L4.16441 20.9864C3.84585 21.0395 3.52127 20.9355 3.29291 20.7071C3.06454 20.4788 2.96053 20.1542 3.01362 19.8356L3.80288 15.1C3.9742 14.0721 4.46243 13.1234 5.19932 12.3865L13.2929 4.29291ZM13 7.41422L6.61353 13.8007C6.1714 14.2428 5.87846 14.8121 5.77567 15.4288L5.21656 18.7835L8.57119 18.2244C9.18795 18.1216 9.75719 17.8286 10.1993 17.3865L16.5858 11L13 7.41422ZM18 9.5858L14.4142 6.00001L14.7071 5.70712C15.6973 4.71693 17.3027 4.71693 18.2929 5.70712C19.2831 6.69731 19.2831 8.30272 18.2929 9.29291L18 9.5858Z"
            ></path>
          </svg>
          Изменить
        </button>
        <button
          className="subject-button"
          type="button"
          aria-label={`${toggleLabel} направление «${subject.title}»`}
          onClick={() => actions.onToggle(subject.id)}
        >
          {toggleLabel}
        </button>
        <button
          className="subject-button subject-button--delete"
          type="button"
          aria-label={`Удалить направление «${subject.title}»`}
          title="Удалить"
          onClick={() => actions.onDelete(subject.id)}
        >
          <svg
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
            fill="currentColor"
            data-d-component="icon"
            style={{ fontSize: "18px" }}
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M10.5555 4C10.099 4 9.70052 4.30906 9.58693 4.75114L9.29382 5.8919H14.715L14.4219 4.75114C14.3083 4.30906 13.9098 4 13.4533 4H10.5555ZM16.7799 5.8919L16.3589 4.25342C16.0182 2.92719 14.8226 2 13.4533 2H10.5555C9.18616 2 7.99062 2.92719 7.64985 4.25342L7.22886 5.8919H4C3.44772 5.8919 3 6.33961 3 6.8919C3 7.44418 3.44772 7.8919 4 7.8919H4.10069L5.31544 19.3172C5.47763 20.8427 6.76455 22 8.29863 22H15.7014C17.2354 22 18.5224 20.8427 18.6846 19.3172L19.8993 7.8919H20C20.5523 7.8919 21 7.44418 21 6.8919C21 6.33961 20.5523 5.8919 20 5.8919H16.7799ZM17.888 7.8919H6.11196L7.30423 19.1057C7.3583 19.6142 7.78727 20 8.29863 20H15.7014C16.2127 20 16.6417 19.6142 16.6958 19.1057L17.888 7.8919ZM10 10C10.5523 10 11 10.4477 11 11V16C11 16.5523 10.5523 17 10 17C9.44772 17 9 16.5523 9 16V11C9 10.4477 9.44772 10 10 10ZM14 10C14.5523 10 15 10.4477 15 11V16C15 16.5523 14.5523 17 14 17C13.4477 17 13 16.5523 13 16V11C13 10.4477 13.4477 10 14 10Z"
            ></path>
          </svg>
        </button>
      </footer>}
    </article>
  );
}

export default SubjectCard;
