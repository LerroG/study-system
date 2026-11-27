import { useState } from "react";
import { getCourseDeletionError, useEducationStore } from "../../stores/educationStore";
import type { Course, CourseFormData } from "../../types";
import { getCourseStatistics } from "../../utils/education";
import CourseCard from "./CourseCard";
import CourseForm from "./CourseForm";

interface CourseListProps {
  subjectId: string;
  courses: Course[];
}

function CourseList({ subjectId, courses }: CourseListProps) {
  const modules = useEducationStore((state) => state.modules);
  const lessons = useEducationStore((state) => state.lessons);
  const createCourse = useEducationStore((state) => state.createCourse);
  const updateCourse = useEducationStore((state) => state.updateCourse);
  const deleteCourse = useEducationStore((state) => state.deleteCourse);
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const editingCourse = form && form !== "create" ? courses.find((course) => course.id === form.id) : undefined;

  function handleSave(values: CourseFormData) {
    const result = form && form !== "create" ? updateCourse(form.id, values) : createCourse(subjectId, values);
    if (result.ok === false) return result.error;
    setForm(null);
  }

  function handleDelete(course: Course) {
    const error = getCourseDeletionError(course, modules);
    if (error) {
      window.alert(error);
      return;
    }
    if (!window.confirm(`Удалить программу «${course.title}»?`)) return;

    const result = deleteCourse(course.id);
    if (result.ok === false) {
      window.alert(result.error);
      return;
    }
    if (editingCourse?.id === course.id) setForm(null);
  }

  return (
    <section className="page-panel page-flow" aria-labelledby="courses-heading">
      <header className="subjects-page__header">
        <h3 id="courses-heading">Учебные программы</h3>
        <button className="subject-button subject-button--primary" type="button" onClick={() => setForm("create")}>
          <span className="subject-button__plus" aria-hidden="true">+</span> Добавить программу
        </button>
      </header>
      {(form === "create" || editingCourse) && <CourseForm key={editingCourse?.id ?? "create"} course={editingCourse}
        onSave={handleSave} onCancel={() => setForm(null)} />}
      {courses.length === 0 ? (
        <p className="subject-list__empty">Нет учебных программ</p>
      ) : (
        <ul className="subject-list" role="list">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course}
                statistics={getCourseStatistics(modules.filter((module) => module.courseId === course.id), lessons)}
                actions={{ onEdit: () => setForm({ id: course.id }), onDelete: () => handleDelete(course) }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default CourseList;
