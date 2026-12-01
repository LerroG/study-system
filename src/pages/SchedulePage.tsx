import { useState } from "react";
import { Link } from "react-router";
import PlanSummary from "../components/planner/PlanSummary";
import PlanTasks from "../components/planner/PlanTasks";
import { usePlannerDate } from "../components/plannerDateContext";
import { useEducationStore } from "../stores/educationStore";
import { formatPlanDate } from "../utils/planner";

export default function SchedulePage() {
  const today = usePlannerDate();
  const dailyPlans = useEducationStore((state) => state.dailyPlans);
  const [selectedDate, setSelectedDate] = useState("");
  const plans = dailyPlans.filter(({ date }) => date <= today)
    .toSorted((first, second) => second.date.localeCompare(first.date));
  const plan = plans.find(({ date }) => date === (selectedDate || today)) ?? plans[0];

  return (
    <section className="page-panel planner-panel" aria-labelledby="schedule-heading">
      <div className="planner-heading">
        <h2 id="schedule-heading">Расписание</h2>
        <Link className="page-link" to="/">Перейти к плану на сегодня</Link>
      </div>
      {plan ? (
        <>
          <label className="subject-form__field schedule-date">
            Дата плана
            <select value={plan.date === today ? "" : plan.date} onChange={(event) => setSelectedDate(event.target.value)}>
              {plans.map(({ date }) => (
                <option key={date} value={date === today ? "" : date}>
                  {date === today ? "Сегодня · " : ""}{formatPlanDate(date)}
                </option>
              ))}
            </select>
          </label>
          <PlanSummary plan={plan} past={plan.date !== today} />
          {!plan.tasks.length && <p className="plan-empty">{plan.limitMinutes ? "На эту дату нет заданий" : "Выходной"}</p>}
          <PlanTasks tasks={plan.tasks} past={plan.date !== today} />
        </>
      ) : <p role="status">Сохранённых планов пока нет.</p>}
    </section>
  );
}
