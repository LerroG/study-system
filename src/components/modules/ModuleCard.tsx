import { useId, useState } from "react";
import type { ReactNode } from "react";
import type { LessonStatistics, Module } from "../../types";
import { formatProgress } from "../../utils/education";
import type { MoveDirection } from "../../utils/order";
import OrderButtons from "../OrderButtons";

interface ModuleCardProps {
  module: Module;
  statistics: LessonStatistics;
  index: number;
  count: number;
  children: ReactNode;
  onMove: (direction: MoveDirection) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function ModuleCard({ module, statistics, index, count, children, onMove, onEdit, onDelete }: ModuleCardProps) {
  const [expanded, setExpanded] = useState(index === 0);
  const contentId = useId();
  const { completedLessonCount, lessonCount, estimatedMinutes, progress } = statistics;

  return (
    <article className="subject-card module-card">
      <div className="subjects-page__header">
        <h4>
          <button className="module-card__toggle" type="button" aria-expanded={expanded} aria-controls={contentId}
            onClick={() => setExpanded((current) => !current)}>
            <span className="module-card__chevron" aria-hidden="true" />
            <span>{index + 1}. {module.title}</span>
          </button>
        </h4>
        <OrderButtons label={`блок «${module.title}»`} index={index} count={count} onMove={onMove} />
      </div>
      <div className="subject-card__summary">
        <span>{completedLessonCount} из {lessonCount} · {formatProgress(progress)}</span>
        <span>Запланировано {estimatedMinutes} мин</span>
      </div>
      <progress className="subject-card__progress-bar" value={progress} max={100}
        aria-label={`Прогресс блока «${module.title}»`} />
      <div className="entity-actions">
        <button className="subject-button" type="button" onClick={onEdit}
          aria-label={`Изменить блок «${module.title}»`}>Изменить</button>
        <button className="subject-button subject-button--danger" type="button" onClick={onDelete}
          aria-label={`Удалить блок «${module.title}»`}>Удалить</button>
      </div>
      <div className="module-card__lessons" id={contentId} hidden={!expanded}>{children}</div>
    </article>
  );
}

export default ModuleCard;
