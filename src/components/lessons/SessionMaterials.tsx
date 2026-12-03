import { useState } from "react";
import { lessonPath } from "../../core/knowledge";
import { resolveStudyLesson } from "../../core/sessions/targets";
import { useEducationStore } from "../../stores/educationStore";
import type { ActiveSession } from "../../types";
import { Link } from "react-router";
import LessonResources from "./LessonResources";
import MarkdownEditor from "./MarkdownEditor";

export default function SessionMaterials({ session }: { session: ActiveSession }) {
  const { lessonId } = session;
  const target = useEducationStore((state) => resolveStudyLesson(state, lessonId)?.lesson);
  const content = useEducationStore((state) => state.lessonContents.find((item) => item.lessonId === lessonId));
  const note = useEducationStore((state) => state.lessonNotes.find((item) => item.lessonId === lessonId));
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!target) return null;
  const review = session.type === "review";

  return (
    <section className="page-flow" aria-label="Материалы занятия">
      <h3>Материалы занятия</h3>
      {review && <p>Сначала попробуйте вспомнить материал, затем откройте раздел повторения или теорию.</p>}
      {([
        ...(review ? [{ id: "review" as const, label: "Материал для повторения", text: content?.review }] : []),
        { id: "theory", label: "Теория", text: content?.theory },
        { id: "practice", label: "Практика", text: content?.practice },
        { id: "note", label: "Личный конспект", text: note?.content },
      ] as const).map(({ id, label, text }) => (
        <details key={id} className="lesson-disclosure" onToggle={(event) => {
          const expanded = event.currentTarget.open;
          setOpen((current) => current[id] === expanded ? current : { ...current, [id]: expanded });
        }}>
          <summary>{label}</summary>
          {open[id] && <MarkdownEditor lessonId={lessonId} section={id} label={label} saved={text ?? ""} />}
        </details>
      ))}
      <details className="lesson-disclosure">
        <summary>Ресурсы</summary>
        <LessonResources lessonId={lessonId} />
      </details>
      <div className="entity-actions">
        <Link className="page-link" to={lessonPath(session.subjectId, session.courseId, lessonId, review ? "review" : "theory")}>
          Открыть страницу урока
        </Link>
      </div>
    </section>
  );
}
