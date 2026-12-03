import type { studyEntries } from "../../core/sessions";
import { formatStudyTime, sessionResultLabels, sessionTypeLabels } from "../../utils/sessions";
import { formatPlanDate } from "../../utils/planner";
import LessonLink from "../lessons/LessonLink";

const reflectionSections = { coveredTopics: "Изученные темы", mistakes: "Ошибки", nextSteps: "Дальнейшие шаги" } as const;

export default function StudySessionList({ entries, linkLessons = true }: {
  entries: ReturnType<typeof studyEntries>; linkLessons?: boolean;
}) {
  return (
    <ul className="plan-tasks" aria-label="Учебные занятия">
      {entries.toSorted((a, b) => b.session.createdAt - a.session.createdAt).map(({ session, date, seconds }) => (
        <li className="plan-task" key={`${session.id}:${date}`}>
          <div className="plan-task__heading">
            <div>
              <p className="plan-muted">{session.subjectTitle} · {session.courseTitle} · {session.moduleTitle}</p>
              <h4>{linkLessons ? <LessonLink lessonId={session.lessonId} title={session.lessonTitle} tab="history" /> : session.lessonTitle}</h4>
              {!linkLessons && <time dateTime={date}>{formatPlanDate(date)}</time>}
            </div>
            <strong>{formatStudyTime(seconds)}</strong>
          </div>
          <p>{sessionTypeLabels[session.type]} · {sessionResultLabels[session.result]} · {session.source === "timer" ? "Таймер" : "Вручную"}</p>
          {session.difficulty && <p>Сложность {session.difficulty} из 5</p>}
          {session.notes && <p className="subject-card__description">{session.notes}</p>}
          {session.summary && <p className="subject-card__description"><strong>Итоги · </strong>{session.summary}</p>}
          {(Object.keys(reflectionSections) as (keyof typeof reflectionSections)[]).map((section) => {
            const items = session[section];
            return items?.length ? <div key={section}>
              <strong>{reflectionSections[section]}</strong>
              <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
            </div> : null;
          })}
        </li>
      ))}
    </ul>
  );
}
