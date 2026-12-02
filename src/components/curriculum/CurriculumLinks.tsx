import { Link } from "react-router";

export default function CurriculumLinks({ subjectId, courseId }: { subjectId?: string; courseId?: string }) {
  const subjectQuery = subjectId ? `?subject=${encodeURIComponent(subjectId)}` : "";
  const exportQuery = courseId ? `?course=${encodeURIComponent(courseId)}` : subjectQuery;
  return (
    <nav className="entity-actions" aria-label="Обмен учебными программами">
      <Link className="page-link" to={`/curriculum/import${subjectQuery}`}>Импорт программ</Link>
      <Link className="page-link" to={`/curriculum/export${exportQuery}`}>Экспорт программ</Link>
    </nav>
  );
}
