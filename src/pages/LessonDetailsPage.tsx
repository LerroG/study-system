import { lazy, Suspense } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import LessonResources from "../components/lessons/LessonResources";
import MarkdownEditor from "../components/lessons/MarkdownEditor";
import MarkdownExport from "../components/lessons/MarkdownExport";
import { usePlannerDate } from "../components/plannerDateContext";
import StudySessionList from "../components/sessions/StudySessionList";
import type { LessonTab } from "../core/knowledge";
import { lessonPath } from "../core/knowledge";
import { lessonMarkdownHeader, markdownSectionLabels, materialMarkdown } from "../core/lessonMaterials";
import { isReviewDue } from "../core/sessions/reviews";
import { resolveStudyLesson } from "../core/sessions/targets";
import { useEducationStore } from "../stores/educationStore";
import { lessonStatusLabels } from "../utils/education";
import { formatPlanDate } from "../utils/planner";
import { formatStudyTime, sessionResultLabels, sessionUrl } from "../utils/sessions";

const AssistantPanel = lazy(() => import("../components/assistant/AssistantPanel"));

const tabs: Record<LessonTab, string> = {
  ...markdownSectionLabels, resources: "Ресурсы", history: "История",
};

export default function LessonDetailsPage() {
  const { subjectId, courseId, lessonId } = useParams();
  const [params] = useSearchParams();
  const date = usePlannerDate();
  const data = useEducationStore();
  const target = lessonId && resolveStudyLesson(data, lessonId);
  if (!target || target.subject.id !== subjectId || target.course.id !== courseId) {
    return <section className="page-panel page-flow">
      <h2>Урок не найден</h2>
      <Link className="page-link" to="/subjects">← К направлениям</Link>
    </section>;
  }
  const { subject, course, module, lesson } = target;
  const { id } = lesson;
  const selected = params.get("tab") ?? "";
  const tab = Object.hasOwn(tabs, selected) ? selected as LessonTab : "theory";
  const subjectPath = `/subjects/${encodeURIComponent(subject.id)}`;
  const coursePath = `${subjectPath}/courses/${encodeURIComponent(course.id)}`;
  const content = data.lessonContents.find((item) => item.lessonId === id);
  const note = data.lessonNotes.find((item) => item.lessonId === id)?.content ?? "";
  const resources = data.learningResources.filter((item) => item.lessonId === id);
  const sessions = data.studySessions.filter((item) => item.lessonId === id);
  const records = data.reviewRecords.filter((item) => item.lessonId === id).toSorted((a, b) => b.date.localeCompare(a.date));
  const due = data.reviewSchedules.find((item) => item.lessonId === id);
  const canReview = lesson.status === "completed" && isReviewDue(id, date, data.reviewSchedules, data.reviewRecords);
  const exported = materialMarkdown(content, resources, 4);

  return (
    <section className="page-panel page-flow" aria-labelledby="lesson-title">
      <nav className="course-breadcrumb" aria-label="Путь к уроку">
        <Link className="page-link" to="/subjects">Направления</Link><span aria-hidden="true">/</span>
        <Link className="page-link" to={subjectPath}>{subject.title}</Link><span aria-hidden="true">/</span>
        <Link className="page-link" to={coursePath}>{course.title}</Link><span aria-hidden="true">/</span>
        <span>{module.title}</span><span aria-hidden="true">/</span>
        <span aria-current="page">{lesson.title}</span>
      </nav>
      <h2 id="lesson-title">{lesson.title}</h2>
      {lesson.description && <p className="subject-card__description">{lesson.description}</p>}
      <dl className="lesson-facts">
        <div><dt>Статус</dt><dd>{lessonStatusLabels[lesson.status]}</dd></div>
        <div><dt>По плану</dt><dd>{lesson.estimatedMinutes} мин</dd></div>
        <div><dt>Потрачено</dt><dd>{formatStudyTime(sessions.reduce((sum, session) => sum + session.durationSeconds, 0))}</dd></div>
        <div><dt>Следующее повторение</dt><dd>{due ? formatPlanDate(due.dueDate) : canReview ? "Доступно сегодня" : "Не назначено"}</dd></div>
      </dl>
      <div className="entity-actions">
        {subject.isActive && !data.activeSession && <>
          <Link className="page-link" to={sessionUrl(id, "study")}>Начать занятие</Link>
          <Link className="page-link" to={sessionUrl(id, "study", true)}>Записать вручную</Link>
          {canReview && <Link className="page-link" to={sessionUrl(id, "review")}>Повторить урок</Link>}
        </>}
        {data.activeSession?.lessonId === id && <Link className="page-link" to="/session">К текущему занятию</Link>}
      </div>
      <nav className="lesson-tabs" aria-label="Разделы урока">
        {(Object.entries(tabs) as [LessonTab, string][]).map(([key, title]) => (
          <Link key={key} to={lessonPath(subject.id, course.id, id, key)} preventScrollReset
            aria-current={tab === key ? "page" : undefined} className="subject-button">{title}</Link>
        ))}
      </nav>
      <section className="page-flow" aria-label={tabs[tab]}>
        {tab === "history" ? <>
          {sessions.length ? <StudySessionList linkLessons={false} entries={sessions.map((session) =>
            ({ session, date: session.studyDate, seconds: session.durationSeconds }))} /> : <p>Занятий пока нет.</p>}
          {records.length > 0 && <>
            <h3>Оценки повторений</h3>
            <ul>{records.map((record) => <li key={record.id}>{formatPlanDate(record.date)} · {sessionResultLabels[record.grade]}</li>)}</ul>
          </>}
        </> : tab === "resources" ? <LessonResources key={id} lessonId={id} editable /> : <>
          <MarkdownEditor key={JSON.stringify([id, tab])} lessonId={id} section={tab} label={tabs[tab]}
            saved={tab === "note" ? note : content?.[tab] ?? ""} />
          {tab === "note" && note.trim() && <MarkdownExport key={id} contents={`${lessonMarkdownHeader(target)}\n\n#### Конспект\n\n${note}\n`}
            filename="lesson-note.md" />}
        </>}
      </section>
      {tab !== "note" && !!exported && <details className="lesson-disclosure">
        <summary>Экспорт материалов урока</summary>
        <MarkdownExport key={id} contents={`${lessonMarkdownHeader(target)}\n\n${exported}\n`} filename="lesson-materials.md" />
      </details>}
      <Suspense fallback={null}><AssistantPanel key={id} lessonId={id} /></Suspense>
    </section>
  );
}
