import { Link } from "react-router";
import type { PlannedTask, PlannedTaskStatus, PlannedTaskType } from "../../types";
import type { PlannedTaskAction } from "../../stores/educationStore";
import { sessionUrl } from "../../utils/sessions";
import LessonLink from "../lessons/LessonLink";

const statusLabels: Record<PlannedTaskStatus, string> = {
  pending: "Ожидает",
  completed: "Выполнено",
  skipped: "Пропущено",
  cancelled: "Отменено",
};

const typeLabels: Record<PlannedTaskType, string> = {
  study: "Изучение",
  continue: "Продолжение",
  review: "Повторение",
};

interface Props {
  tasks: readonly PlannedTask[];
  past?: boolean;
  disabled?: boolean;
  onStart?: (task: PlannedTask) => void;
  onAction?: (id: string, action: PlannedTaskAction) => void;
}

function TaskCard({ task, past, disabled, onAction, onStart }: Omit<Props, "tasks"> & { task: PlannedTask }) {
  const status = past && task.status === "pending" ? "Не выполнено" : statusLabels[task.status];
  const type = task.type === "review" ? "review" : "study";

  return (
    <li className="plan-task">
      <div className="plan-task__heading">
        <div>
          <p className="plan-muted">{task.subjectTitle} · {task.courseTitle}</p>
          <h3><LessonLink lessonId={task.lessonId} title={task.lessonTitle} tab={type === "review" ? "review" : undefined} /></h3>
        </div>
        <span className={`plan-task__status plan-task__status--${task.status}`}>{status}</span>
      </div>
      <p><strong>{typeLabels[task.type]} · {task.allocatedMinutes} мин</strong></p>
      <p className="plan-muted">{task.reason}</p>
      {task.status === "pending" && onAction && (
        <div className="subject-form__actions">
          <button className="subject-button subject-button--primary" type="button" disabled={disabled} onClick={() => onStart?.(task)}>
            Начать занятие
          </button>
          {!disabled && <Link className="page-link" to={sessionUrl(task.lessonId, type, true, task.id)}>Записать вручную</Link>}
          <button className="subject-button" type="button" disabled={disabled} onClick={() => onAction(task.id, "skipped")}>
            Пропустить
          </button>
          <button className="subject-button" type="button" disabled={disabled} onClick={() => onAction(task.id, "cancelled")}>
            Отменить задание
          </button>
        </div>
      )}
    </li>
  );
}

export default function PlanTasks({ tasks, ...props }: Props) {
  if (!tasks.length) return null;
  return (
    <ul className="plan-tasks" aria-label="Задания плана">
      {tasks.map((task) => <TaskCard key={task.id} task={task} {...props} />)}
    </ul>
  );
}
