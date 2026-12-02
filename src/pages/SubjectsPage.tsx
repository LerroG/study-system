import { useState } from "react";
import CurriculumLinks from "../components/curriculum/CurriculumLinks";
import SubjectForm from "../components/subjects/SubjectForm";
import SubjectList from "../components/subjects/SubjectList";
import { getSubjectDeletionError, useEducationStore } from "../stores/educationStore";
import type { Subject, SubjectFormData, SubjectStatistics } from "../types";
import { getSubjectCourses, getSubjectStatistics } from "../utils/education";

type OpenSubjectForm = { mode: "create" } | { mode: "edit"; subjectId: Subject["id"] };

function SubjectsPage() {
  const subjects = useEducationStore((state) => state.subjects);
  const courses = useEducationStore((state) => state.courses);
  const modules = useEducationStore((state) => state.modules);
  const lessons = useEducationStore((state) => state.lessons);
  const createSubject = useEducationStore((state) => state.createSubject);
  const updateSubject = useEducationStore((state) => state.updateSubject);
  const deleteSubject = useEducationStore((state) => state.deleteSubject);
  const toggleSubjectActive = useEducationStore((state) => state.toggleSubjectActive);
  const [form, setForm] = useState<OpenSubjectForm | null>(null);
  const editingSubject = form?.mode === "edit"
    ? subjects.find((subject) => subject.id === form.subjectId)
    : undefined;

  const statisticsBySubject = Object.fromEntries<SubjectStatistics>(
    subjects.map((subject) => {
      const subjectCourses = getSubjectCourses(subject.id, courses);
      return [subject.id, getSubjectStatistics(subjectCourses, modules, lessons)];
    }),
  );

  function handleSave(values: SubjectFormData) {
    const result = form?.mode === "edit" ? updateSubject(form.subjectId, values) : createSubject(values);
    if (result.ok === false) return result.error;
    setForm(null);
  }

  function handleDeleteSubject(subjectId: Subject["id"]) {
    const subject = subjects.find((item) => item.id === subjectId);
    if (!subject) return;

    const error = getSubjectDeletionError(subject, courses);
    if (error) {
      window.alert(error);
      return;
    }

    if (!window.confirm(`Удалить направление «${subject.title}»?`)) return;

    const result = deleteSubject(subjectId);
    if (result.ok === false) {
      window.alert(result.error);
      return;
    }
    if (form?.mode === "edit" && form.subjectId === subjectId) setForm(null);
  }

  function handleToggleSubject(subjectId: Subject["id"]) {
    const result = toggleSubjectActive(subjectId);
    if (result.ok === false) window.alert(result.error);
  }

  return (
    <section className="page-flow" aria-labelledby="subjects-heading">
      <header className="subjects-page__header">
        <h2 id="subjects-heading">Направления обучения</h2>
        <button
          className="subject-button subject-button--primary"
          type="button"
          onClick={() => setForm({ mode: "create" })}
        >
          <span className="subject-button__plus" aria-hidden="true">+</span>
          Добавить
        </button>
      </header>
      <CurriculumLinks />
      {(form?.mode === "create" || editingSubject) && (
        <SubjectForm
          key={editingSubject?.id ?? "create"}
          subject={editingSubject}
          onSubmit={handleSave}
          onCancel={() => setForm(null)}
        />
      )}
      <SubjectList
        subjects={subjects}
        statisticsBySubject={statisticsBySubject}
        actions={{
          onEdit: (subjectId) => setForm({ mode: "edit", subjectId }),
          onToggle: handleToggleSubject,
          onDelete: handleDeleteSubject,
        }}
      />
    </section>
  );
}

export default SubjectsPage;
