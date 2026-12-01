import { calculatePlanStatistics } from "../../core/planner";
import type { DailyPlan } from "../../types";
import { formatProgress } from "../../utils/education";

export default function PlanSummary({ plan, past = false }: { plan: DailyPlan; past?: boolean }) {
  const stats = calculatePlanStatistics(plan);

  return (
    <div className="page-flow">
      <dl className="plan-metrics">
        <div><dt>Доступно</dt><dd>{plan.limitMinutes} мин</dd></div>
        <div><dt>Запланировано</dt><dd>{stats.plannedMinutes} мин</dd></div>
        <div><dt>Выполнено по плану</dt><dd>{stats.completedMinutes} мин</dd></div>
        <div><dt>{past ? "Не выполнено по плану" : "Осталось по плану"}</dt><dd>{stats.pendingMinutes} мин</dd></div>
        <div><dt>Свободно</dt><dd>{stats.unallocatedMinutes} мин</dd></div>
        <div><dt>Выполнено заданий</dt><dd>{stats.completedCount} из {stats.scheduledCount}</dd></div>
      </dl>
      <div className="plan-progress">
        <div><span>Прогресс учебного дня</span><strong>{formatProgress(stats.progress)}</strong></div>
        <progress aria-label="Прогресс учебного дня" value={stats.progress} max={100} />
      </div>
      {stats.excessMinutes > 0 && (
        <p className="plan-warning" role="status">Выполненная нагрузка превышает лимит на {stats.excessMinutes} мин.</p>
      )}
    </div>
  );
}
