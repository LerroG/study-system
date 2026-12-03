import { Link } from "react-router";
import { lessonPath } from "../../core/knowledge";
import type { LessonTab } from "../../core/knowledge";
import { resolveStudyLesson } from "../../core/sessions/targets";
import { useEducationStore } from "../../stores/educationStore";

export default function LessonLink({ lessonId, title, tab }: { lessonId: string; title: string; tab?: LessonTab }) {
  const url = useEducationStore((state) => {
    const target = resolveStudyLesson(state, lessonId);
    return target && lessonPath(target.subject.id, target.course.id, lessonId, tab);
  });
  return url ? <Link className="page-link" to={url}>{title}</Link> : <>{title}</>;
}
