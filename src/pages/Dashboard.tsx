import { useState } from "react";
import SubjectForm from "../components/SubjectForm";
import SubjectList from "../components/SubjectList";
import { courses, lessons, modules, subjects as initialSubjects } from "../data/mockData";
import type { Subject, SubjectFormData, SubjectStatistics } from "../types";
import {
  getSubjectCourses,
  getSubjectEstimatedMinutes,
  getSubjectLessons,
  getSubjectModules,
  getSubjectProgress,
} from "../utils/education";

type OpenSubjectForm = { mode: "create" } | { mode: "edit"; subjectId: Subject["id"] };

function Dashboard() {
  const [subjects, setSubjects] = useState(initialSubjects);
  const [form, setForm] = useState<OpenSubjectForm | null>(null);
  const editingSubject = form?.mode === "edit"
    ? subjects.find((subject) => subject.id === form.subjectId)
    : undefined;

  const statisticsBySubject = Object.fromEntries<SubjectStatistics>(
    subjects.map((subject) => {
      const subjectCourses = getSubjectCourses(subject.id, courses);
      const subjectModules = getSubjectModules(subjectCourses, modules);
      const subjectLessons = getSubjectLessons(subjectModules, lessons);

      return [
        subject.id,
        {
          courseCount: subjectCourses.length,
          moduleCount: subjectModules.length,
          lessonCount: subjectLessons.length,
          completedLessonCount: subjectLessons.filter((lesson) => lesson.status === "completed").length,
          progress: getSubjectProgress(subjectLessons),
          estimatedMinutes: getSubjectEstimatedMinutes(subjectLessons),
        },
      ];
    }),
  );

  function handleCreateSubject(data: SubjectFormData) {
    const subject: Subject = { ...data, id: crypto.randomUUID(), isActive: true };
    setSubjects((current) => [...current, subject]);
    setForm(null);
  }

  function handleUpdateSubject(subjectId: Subject["id"], data: SubjectFormData) {
    setSubjects((current) => current.map((subject) => (
      subject.id === subjectId ? { ...subject, ...data } : subject
    )));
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

    setSubjects((current) => current.filter((item) => item.id !== subjectId));
    if (form?.mode === "edit" && form.subjectId === subjectId) setForm(null);
  }

  function handleToggleSubject(subjectId: Subject["id"]) {
    setSubjects((current) => current.map((subject) => (
      subject.id === subjectId ? { ...subject, isActive: !subject.isActive } : subject
    )));
  }

  return (
    <section className="dashboard" aria-labelledby="dashboard-heading">
      <header className="dashboard__header">
        <h2 id="dashboard-heading">Направления обучения</h2>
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

export default Dashboard;
