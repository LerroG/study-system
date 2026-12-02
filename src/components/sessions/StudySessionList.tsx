import type { studyEntries } from "../../core/sessions";
import { formatStudyTime, sessionResultLabels, sessionTypeLabels } from "../../utils/sessions";

export default function StudySessionList({ entries }: { entries: ReturnType<typeof studyEntries> }) {
  return (
    <ul className="plan-tasks" aria-label="Учебные занятия">
      {entries.toSorted((a, b) => b.session.createdAt - a.session.createdAt).map(({ session, date, seconds }) => (
        <li className="plan-task" key={`${session.id}:${date}`}>
          <div className="plan-task__heading">
            <div>
              <p className="plan-muted">{session.subjectTitle} · {session.courseTitle} · {session.moduleTitle}</p>
              <h4>{session.lessonTitle}</h4>
            </div>
            <strong>{formatStudyTime(seconds)}</strong>
          </div>
          <p>{sessionTypeLabels[session.type]} · {sessionResultLabels[session.result]} · {session.source === "timer" ? "Таймер" : "Вручную"}</p>
          {session.difficulty && <p>Сложность {session.difficulty} из 5</p>}
          {session.notes && <p className="subject-card__description">{session.notes}</p>}
        </li>
      ))}
    </ul>
  );
}
