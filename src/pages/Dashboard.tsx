import { courses, lessons } from "../data/mockData";
import type { Subject } from "../types";
import { formatProgress, getCompletedLessonCount, getSubjectProgress } from "../utils/education";

interface DashboardProps {
  subjects: readonly Subject[];
}

function Dashboard({ subjects }: DashboardProps) {
  const activeSubjectCount = subjects.filter((subject) => subject.isActive).length;

  return (
    <section className="page-panel dashboard" aria-labelledby="dashboard-heading">
      <h2 id="dashboard-heading">Обзор обучения</h2>
      <dl className="dashboard__metrics">
        <div><dt>Всего направлений</dt><dd>{subjects.length}</dd></div>
        <div><dt>Активных направлений</dt><dd>{activeSubjectCount}</dd></div>
        <div><dt>Учебных программ</dt><dd>{courses.length}</dd></div>
        <div><dt>Всего уроков</dt><dd>{lessons.length}</dd></div>
        <div><dt>Завершено уроков</dt><dd>{getCompletedLessonCount(lessons)}</dd></div>
        <div><dt>Общий прогресс</dt><dd>{formatProgress(getSubjectProgress(lessons))}</dd></div>
      </dl>
      <section className="dashboard__plan" aria-labelledby="plan-heading">
        <span className="dashboard__calendar" aria-hidden="true" />
        <h3 id="plan-heading">План на сегодня</h3>
        <p>Планировщик пока не реализован</p>
      </section>
    </section>
  );
}

export default Dashboard;
