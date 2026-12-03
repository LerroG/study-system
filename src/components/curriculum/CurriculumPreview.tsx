import { defaultCurriculumPriority, defaultCurriculumStatus } from "../../schemas/curriculumSchemas";
import type { Subject } from "../../types";
import type { Curriculum, CurriculumCourse, CurriculumImportOptions, SubjectImportChoice } from "../../types/curriculum";
import { lessonStatusLabels, subjectPriorityLabels } from "../../utils/education";
import type { detectConflicts } from "../../core/curriculum/detectConflicts";

function summarize(courses: CurriculumCourse[]) {
  const counts = { modules: 0, lessons: 0, minutes: 0, not_started: 0, in_progress: 0, completed: 0, materials: 0, resources: 0 };
  for (const course of courses) {
    counts.modules += course.modules.length;
    for (const module of course.modules) {
      counts.lessons += module.lessons.length;
      for (const lesson of module.lessons) {
        counts.minutes += lesson.estimatedMinutes;
        counts[lesson.status ?? defaultCurriculumStatus]++;
        if (Object.values(lesson.content ?? {}).some((text) => text?.trim())) counts.materials++;
        counts.resources += lesson.resources?.length ?? 0;
      }
    }
  }
  return counts;
}

function Summary({ counts }: { counts: ReturnType<typeof summarize> }) {
  return (
    <p className="plan-muted">
      Блоки: {counts.modules} · Уроки: {counts.lessons} · ≈ {counts.minutes.toLocaleString("ru")} мин
      <br />
      Уроки с содержимым · {counts.materials} / {counts.lessons} · Ресурсы · {counts.resources}
      <br />
      {Object.entries(lessonStatusLabels).map(([status, label]) =>
        `${label}: ${counts[status as keyof typeof lessonStatusLabels]}`).join(" · ")}
    </p>
  );
}

interface Props {
  curriculum: Curriculum;
  subjects: Subject[];
  options: CurriculumImportOptions;
  rows: ReturnType<typeof detectConflicts>;
  onChange: (index: number, choice: SubjectImportChoice) => void;
}

export default function CurriculumPreview({ curriculum, subjects, options, rows, onChange }: Props) {
  const courses = curriculum.subjects.flatMap((subject) => subject.courses);
  const totals = summarize(courses);
  return (
    <section className="page-flow" aria-labelledby="curriculum-preview-heading">
      <header>
        <h3 id="curriculum-preview-heading">Предварительный просмотр</h3>
        <p className="plan-muted">Направления: {curriculum.subjects.length} · Программы: {courses.length}</p>
        <Summary counts={totals} />
      </header>
      {curriculum.subjects.length === 0 && <p>В документе нет направлений.</p>}
      {curriculum.subjects.map((subject, index) => {
        const row = rows[index];
        const choice: SubjectImportChoice = options.subjects[index] ?? { include: true, courses: {} };
        const destination = row.destination?.kind === "existing" ? `existing:${row.destination.id}` : row.destination?.kind ?? "";
        const matches = new Set(row.matches);
        const targets = [...subjects.filter(({ id }) => matches.has(id)), ...subjects.filter(({ id }) => !matches.has(id))];
        return (
          <fieldset className="curriculum-subject" key={index}>
            <legend>{subject.title}</legend>
            <label className="curriculum-check">
              <input type="checkbox" checked={row.include}
                onChange={(event) => onChange(index, { ...choice, include: event.target.checked })} />
              Импортировать направление «{subject.title}»
            </label>
            <p className="plan-muted">
              Приоритет в документе: {subjectPriorityLabels[subject.priority ?? defaultCurriculumPriority]}
              {subject.priority === undefined ? " (по умолчанию)" : ""}
            </p>
            {row.include && (
              <label className="subject-form__field">
                <span>Куда импортировать</span>
                <select value={row.missingDestination ? "" : destination} onChange={(event) => {
                  const value = event.target.value;
                  onChange(index, {
                    ...choice,
                    destination: value === "new" ? { kind: "new" } : { kind: "existing", id: value.slice("existing:".length) },
                  });
                }}>
                  <option value="" disabled>Выберите направление</option>
                  <option value="new">Создать новое направление</option>
                  {targets.map(({ id, title, description, isActive }, targetIndex) => (
                    <option key={id} value={`existing:${id}`}>
                      {matches.has(id) ? "Совпадение: " : "Добавить в: "}{title}
                      {description ? ` · ${description.slice(0, 80)}` : ""}{!isActive ? " · неактивно" : ""}
                      {matches.has(id) && matches.size > 1 ? ` (${targetIndex + 1})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {row.matches.length > 0 && <p className="curriculum-conflict">В хранилище есть направления с таким названием.</p>}
            {row.missingDestination && <p className="curriculum-conflict">Выбранное направление больше недоступно.</p>}
            {subject.courses.map((course, courseIndex) => {
              const item = row.courses[courseIndex];
              const setCourseChoice = (next: NonNullable<SubjectImportChoice["courses"][number]>) =>
                onChange(index, { ...choice, courses: { ...choice.courses, [courseIndex]: next } });
              return (
                <div className="curriculum-course" key={courseIndex}>
                  <label className="curriculum-check">
                    <input type="checkbox" checked={item.selected} disabled={!row.include}
                      onChange={(event) => setCourseChoice({ include: event.target.checked })} />
                    <strong>{course.title}</strong>
                  </label>
                  <Summary counts={summarize([course])} />
                  {item.conflict && item.selected && (
                    <div className="curriculum-conflict">
                      <p>Название совпадает с другой программой в целевом направлении. По умолчанию программа будет пропущена.</p>
                      <label className="curriculum-check">
                        <input type="checkbox" checked={item.importCourse}
                          onChange={(event) => setCourseChoice({
                            include: true, confirmedConflict: event.target.checked ? item.conflict : undefined,
                          })} />
                        Импортировать «{course.title}» отдельной копией
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </fieldset>
        );
      })}
    </section>
  );
}
