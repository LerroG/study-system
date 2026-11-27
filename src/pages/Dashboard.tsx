import { useEducationStore } from "../stores/educationStore";
import { formatProgress, getLessonStatistics } from "../utils/education";

function Dashboard() {
  const subjects = useEducationStore((state) => state.subjects);
  const courseCount = useEducationStore((state) => state.courses.length);
  const lessons = useEducationStore((state) => state.lessons);
  const activeSubjectCount = subjects.filter((subject) => subject.isActive).length;
  const { completedLessonCount, estimatedMinutes, lessonCount, progress } = getLessonStatistics(lessons);

  return (
    <section className="page-panel dashboard" aria-labelledby="dashboard-heading">
      <h2 id="dashboard-heading">Обзор обучения</h2>
      <dl className="dashboard__metrics">
        <div><dt>Всего направлений</dt><dd>{subjects.length}</dd></div>
        <div><dt>Активных направлений</dt><dd>{activeSubjectCount}</dd></div>
        <div><dt>Учебных программ</dt><dd>{courseCount}</dd></div>
        <div><dt>Всего уроков</dt><dd>{lessonCount}</dd></div>
        <div><dt>Завершено уроков</dt><dd>{completedLessonCount}</dd></div>
        <div><dt>Общий прогресс</dt><dd>{formatProgress(progress)}</dd></div>
        <div><dt>Запланировано</dt><dd>{estimatedMinutes} мин</dd></div>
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
