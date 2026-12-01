import { useState } from "react";
import type { PlannedTask, PlannedTaskStatus, PlannedTaskType } from "../../types";
import type { PlannedTaskAction } from "../../stores/educationStore";

const statusLabels: Record<PlannedTaskStatus, string> = {
  pending: "Ожидает",
  completed: "Выполнено",
  skipped: "Пропущено",
  cancelled: "Отменено",
};

const typeLabels: Record<PlannedTaskType, string> = {
  study: "Изучение",
  continue: "Продолжение",
};

interface Props {
  tasks: readonly PlannedTask[];
  past?: boolean;
  disabled?: boolean;
  onAction?: (id: string, action: PlannedTaskAction) => void;
}

function TaskCard({ task, past, disabled, onAction }: Omit<Props, "tasks"> & { task: PlannedTask }) {
  const [completing, setCompleting] = useState(false);
  const status = past && task.status === "pending" ? "Не выполнено" : statusLabels[task.status];

  return (
    <li className="plan-task">
      <div className="plan-task__heading">
        <div>
          <p className="plan-muted">{task.subjectTitle} · {task.courseTitle}</p>
          <h3>{task.lessonTitle}</h3>
        </div>
        <span className={`plan-task__status plan-task__status--${task.status}`}>{status}</span>
      </div>
      <p><strong>{typeLabels[task.type]} · {task.allocatedMinutes} мин</strong></p>
      <p className="plan-muted">{task.reason}</p>
      {task.status === "pending" && onAction && (
        <div className="subject-form__actions">
          {completing ? (
            <>
              <button className="subject-button" type="button" disabled={disabled} onClick={() => onAction(task.id, "complete_task")}>
                Урок ещё в процессе
              </button>
              <button className="subject-button subject-button--primary" type="button" disabled={disabled}
                onClick={() => onAction(task.id, "complete_lesson")}>
                Урок полностью завершён
              </button>
              <button className="subject-button" type="button" onClick={() => setCompleting(false)}>Назад</button>
            </>
          ) : (
            <>
              <button className="subject-button subject-button--primary" type="button" disabled={disabled} onClick={() => setCompleting(true)}>
                Отметить выполненным
              </button>
              <button className="subject-button" type="button" disabled={disabled} onClick={() => onAction(task.id, "skipped")}>
                Пропустить
              </button>
              <button className="subject-button" type="button" disabled={disabled} onClick={() => onAction(task.id, "cancelled")}>
                Отменить задание
              </button>
            </>
          )}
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
