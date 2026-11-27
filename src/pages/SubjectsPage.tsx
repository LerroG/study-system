import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import SubjectForm from "../components/subjects/SubjectForm";
import SubjectList from "../components/subjects/SubjectList";
import type { EducationData, Subject, SubjectFormData, SubjectStatistics } from "../types";
import { getSubjectCourses, getSubjectStatistics } from "../utils/education";

type OpenSubjectForm = { mode: "create" } | { mode: "edit"; subjectId: Subject["id"] };

interface SubjectsPageProps {
  data: EducationData;
  setData: Dispatch<SetStateAction<EducationData>>;
}

function SubjectsPage({ data, setData }: SubjectsPageProps) {
  const { subjects, courses, modules, lessons } = data;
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

  function handleCreateSubject(data: SubjectFormData) {
    const subject: Subject = { ...data, id: crypto.randomUUID(), isActive: true };
    setData((current) => ({ ...current, subjects: [...current.subjects, subject] }));
    setForm(null);
  }

  function handleUpdateSubject(subjectId: Subject["id"], data: SubjectFormData) {
    setData((current) => ({
      ...current,
      subjects: current.subjects.map((subject) => subject.id === subjectId ? { ...subject, ...data } : subject),
    }));
    setForm(null);
  }

  function handleDeleteSubject(subjectId: Subject["id"]) {
    const subject = subjects.find((item) => item.id === subjectId);
    if (!subject) return;

    if (getSubjectCourses(subjectId, courses).length > 0) {
      window.alert(`Нельзя удалить направление «${subject.title}»: у него есть учебные программы.`);
      return;
    }

    if (!window.confirm(`Удалить направление «${subject.title}»?`)) return;

    setData((current) => current.courses.some((course) => course.subjectId === subjectId)
      ? current
      : { ...current, subjects: current.subjects.filter((item) => item.id !== subjectId) });
    if (form?.mode === "edit" && form.subjectId === subjectId) setForm(null);
  }

  function handleToggleSubject(subjectId: Subject["id"]) {
    setData((current) => ({
      ...current,
      subjects: current.subjects.map((subject) => subject.id === subjectId ? { ...subject, isActive: !subject.isActive } : subject),
    }));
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
      {form && (
        <SubjectForm
          key={editingSubject?.id ?? "create"}
          subject={editingSubject}
          onSubmit={editingSubject
            ? (data) => handleUpdateSubject(editingSubject.id, data)
            : handleCreateSubject}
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
