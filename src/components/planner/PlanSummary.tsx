import { calculatePlanStatistics } from "../../core/planner";
import { calculateDailyWorkload, getWorkloadEntries } from "../../core/planner/workload";
import { useEducationStore } from "../../stores/educationStore";
import type { DailyPlan } from "../../types";
import { formatProgress } from "../../utils/education";
import { formatStudyTime } from "../../utils/sessions";

export default function PlanSummary({ plan, past = false, workload }: {
  plan: DailyPlan; past?: boolean; workload?: ReturnType<typeof calculateDailyWorkload>;
}) {
  const sessions = useEducationStore((state) => state.studySessions);
  const time = workload ?? calculateDailyWorkload(plan, getWorkloadEntries([plan], sessions));
  const stats = calculatePlanStatistics(plan);
  const taskProgress = stats.scheduledCount ? 100 * stats.completedCount / stats.scheduledCount : 0;
  const timeProgress = time.limitSeconds ? 100 * time.actualSeconds / time.limitSeconds : null;

  return (
    <div className="page-flow">
      <dl className="plan-metrics">
        <div><dt>Доступно</dt><dd>{plan.limitMinutes} мин</dd></div>
        <div><dt>Запланировано</dt><dd>{stats.plannedMinutes} мин</dd></div>
        <div><dt>Фактическое время</dt><dd>{formatStudyTime(time.actualSeconds)}</dd></div>
        <div><dt>{past ? "Не выполнено по плану" : "Осталось по плану"}</dt><dd>{formatStudyTime(time.pendingSeconds)}</dd></div>
        <div><dt>Свободно</dt><dd>{formatStudyTime(time.remainingSeconds)}</dd></div>
        <div><dt>Выполнено заданий</dt><dd>{stats.completedCount} из {stats.scheduledCount}</dd></div>
        <div><dt>Проведено занятий</dt><dd>{time.actual.length}</dd></div>
        {time.estimatedSeconds > 0 && <div><dt>Оценка по старым заданиям</dt><dd>{formatStudyTime(time.estimatedSeconds)}</dd></div>}
      </dl>
      <div className="plan-progress">
        <div><span>Выполнение заданий</span><strong>{formatProgress(taskProgress)}</strong></div>
        <progress aria-label="Выполнение заданий" value={taskProgress} max={100} />
      </div>
      {timeProgress !== null && <p>Фактическое время от дневного лимита · {formatProgress(timeProgress)}</p>}
      {time.excessSeconds > 0 && (
        <p className="plan-warning" role="status">Фактическая нагрузка превышает лимит на {formatStudyTime(time.excessSeconds)}.</p>
      )}
    </div>
  );
}
