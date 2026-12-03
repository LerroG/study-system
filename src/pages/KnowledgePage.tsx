import { useMemo, useState } from "react";
import { Link } from "react-router";
import { searchKnowledge } from "../core/knowledge";
import type { KnowledgeType } from "../core/knowledge";
import { markdownSectionLabels } from "../core/lessonMaterials";
import { useEducationStore } from "../stores/educationStore";

const types: Record<KnowledgeType, string> = {
  title: "Название урока", description: "Описание урока", ...markdownSectionLabels, resource: "Название ресурса",
};

export default function KnowledgePage() {
  const data = useEducationStore();
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(true);
  const [subjectId, setSubjectId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [type, setType] = useState<KnowledgeType | "">("");
  const results = useMemo(() => searchKnowledge(data, { query, matchCase, subjectId, courseId, type: type || undefined }),
    [data, query, matchCase, subjectId, courseId, type]);

  return (
    <section className="page-panel page-flow" aria-labelledby="knowledge-title">
      <h2 id="knowledge-title">База знаний</h2>
      <label className="subject-form__field">Поиск по урокам и материалам
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="plan-fields">
        <label className="subject-form__field">Направление
          <select value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setCourseId(""); }}>
            <option value="">Все направления</option>
            {data.subjects.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label className="subject-form__field">Программа
          <select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
            <option value="">Все программы</option>
            {data.courses.filter((course) => !subjectId || course.subjectId === subjectId)
              .map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label className="subject-form__field">Тип материала
          <select value={type} onChange={(event) => setType(event.target.value as KnowledgeType | "")}>
            <option value="">Все типы</option>
            {Object.entries(types).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <label className="session-checkbox">
        <input type="checkbox" checked={matchCase} onChange={(event) => setMatchCase(event.target.checked)} />
        Учитывать регистр
      </label>
      <p className="plan-muted" role="status">{results.length ? `Найдено · ${results.length}` : "Совпадений нет."}</p>
      {results.length > 0 && <ul className="plan-tasks">
        {results.map(({ key, url, lessonTitle, courseTitle, subjectTitle, excerpt, type }) => (
          <li className="plan-task knowledge-result" key={key}>
            <h3><Link className="page-link" to={url}>{lessonTitle}</Link></h3>
            <p className="plan-muted">{subjectTitle} · {courseTitle} · {types[type]}</p>
            <p>{excerpt}</p>
          </li>
        ))}
      </ul>}
    </section>
  );
}
