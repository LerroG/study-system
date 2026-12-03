import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { exportCurriculum, serializeCurriculum } from "../core/curriculum/exportCurriculum";
import type { CurriculumExportFormat } from "../core/curriculum/exportCurriculum";
import { describeDataError } from "../schemas/educationSchemas";
import { useEducationStore } from "../stores/educationStore";
import { downloadText } from "../utils/download";
import "./Curriculum.css";

const formats = {
  json: { label: "JSON", mime: "application/json" },
  md: { label: "Markdown", mime: "text/markdown;charset=utf-8" },
  txt: { label: "Обычный текст", mime: "text/plain;charset=utf-8" },
};

function CurriculumExportForm({ subjectId, courseId }: { subjectId: string | null; courseId: string | null }) {
  const subjects = useEducationStore((state) => state.subjects);
  const course = useEducationStore((state) => state.courses.find(({ id }) => id === courseId));
  const [scope, setScope] = useState(courseId !== null ? "course" : subjectId !== null ? "subjects" : "all");
  const [selection, setSelection] = useState(() => new Set(subjectId === null ? [] : [subjectId]));
  const [format, setFormat] = useState<CurriculumExportFormat>("json");
  const [includeStatuses, setIncludeStatuses] = useState(false);
  const [includeMaterials, setIncludeMaterials] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const canExport = scope === "course" ? !!course : subjects.some(({ id }) => scope === "all" || selection.has(id));

  async function deliver(copy: boolean) {
    setError("");
    setNotice("");
    try {
      const curriculum = exportCurriculum(useEducationStore.getState(), {
        courseId: scope === "course" ? courseId ?? undefined : undefined,
        subjectIds: scope === "subjects" ? selection : undefined,
      }, includeStatuses, format === "md" || (format === "json" && includeMaterials));
      const contents = serializeCurriculum(curriculum, format, format === "md");
      if (copy) await navigator.clipboard.writeText(contents);
      else downloadText(contents, `study-system-curriculum.${format}`, formats[format].mime);
      setNotice(copy ? "Экспорт скопирован." : "Скачивание файла началось.");
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось подготовить экспорт."));
    }
  }

  return (
    <section className="page-panel page-flow curriculum-page" aria-labelledby="curriculum-export-heading">
      <nav className="entity-actions" aria-label="Навигация по обмену программами">
        <Link className="page-link" to="/subjects">← К направлениям</Link>
        <Link className="page-link" to="/curriculum/import">Импорт программ</Link>
      </nav>
      <h2 id="curriculum-export-heading">Экспорт учебных программ</h2>
      <label className="subject-form__field">
        <span>Что экспортировать</span>
        <select value={scope} onChange={(event) => setScope(event.target.value)}>
          {courseId !== null && <option value="course">{course ? `Программа «${course.title}»` : "Программа недоступна"}</option>}
          <option value="all">Все направления и программы</option>
          <option value="subjects">Выбранные направления</option>
        </select>
      </label>
      {scope === "subjects" && (
        <fieldset className="curriculum-subject">
          <legend>Направления</legend>
          {subjects.map(({ id, title }) => (
            <label key={id} className="curriculum-check">
              <input type="checkbox" checked={selection.has(id)} onChange={(event) => {
                const checked = event.target.checked;
                setSelection((previous) => {
                  const next = new Set(previous);
                  if (checked) next.add(id);
                  else next.delete(id);
                  return next;
                });
              }} />
              {title}
            </label>
          ))}
        </fieldset>
      )}
      <label className="subject-form__field">
        <span>Формат</span>
        <select value={format} onChange={(event) => setFormat(event.target.value as CurriculumExportFormat)}>
          {Object.entries(formats).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="curriculum-check">
        <input type="checkbox" checked={includeStatuses} onChange={(event) => setIncludeStatuses(event.target.checked)} />
        Включить статусы прохождения
      </label>
      {format === "json" && (
        <label className="curriculum-check">
          <input type="checkbox" checked={includeMaterials} onChange={(event) => setIncludeMaterials(event.target.checked)} />
          Включить учебное содержимое и публичные ресурсы
        </label>
      )}
      <div className="entity-actions">
        <button className="subject-button subject-button--primary" type="button" disabled={!canExport}
          onClick={() => deliver(false)}>Сохранить файл</button>
        <button className="subject-button" type="button" disabled={!canExport}
          onClick={() => deliver(true)}>Скопировать содержимое</button>
      </div>
      {!subjects.length && <p>В хранилище пока нет направлений.</p>}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}

export default function CurriculumExportPage() {
  const [params] = useSearchParams();
  const subjectId = params.get("subject");
  const courseId = params.get("course");
  return <CurriculumExportForm key={JSON.stringify([subjectId, courseId])} subjectId={subjectId} courseId={courseId} />;
}
