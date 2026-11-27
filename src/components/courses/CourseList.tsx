import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Course, CourseFormData, EducationData } from "../../types";
import { getCourseStatistics, getSubjectCourses } from "../../utils/education";
import CourseCard from "./CourseCard";
import CourseForm from "./CourseForm";

interface CourseListProps {
  subjectId: string;
  data: EducationData;
  setData: Dispatch<SetStateAction<EducationData>>;
}

function CourseList({ subjectId, data, setData }: CourseListProps) {
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const courses = getSubjectCourses(subjectId, data.courses);
  const editingCourse = form && form !== "create" ? courses.find((course) => course.id === form.id) : undefined;

  function handleSave(values: CourseFormData) {
    if (editingCourse) {
      setData((current) => ({
        ...current,
        courses: current.courses.map((course) => course.id === editingCourse.id ? { ...course, ...values } : course),
      }));
    } else {
      const course: Course = { ...values, id: crypto.randomUUID(), subjectId };
      setData((current) => current.subjects.some((subject) => subject.id === subjectId)
        ? { ...current, courses: [...current.courses, course] }
        : current);
    }
    setForm(null);
  }

  function handleDelete(course: Course) {
    if (data.modules.some((module) => module.courseId === course.id)) {
      window.alert(`Нельзя удалить программу «${course.title}»: в ней есть блоки.`);
      return;
    }
    if (!window.confirm(`Удалить программу «${course.title}»?`)) return;

    setData((current) => current.modules.some((module) => module.courseId === course.id)
      ? current
      : { ...current, courses: current.courses.filter((item) => item.id !== course.id) });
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
      {form && <CourseForm key={editingCourse?.id ?? "create"} course={editingCourse}
        onSave={handleSave} onCancel={() => setForm(null)} />}
      {courses.length === 0 ? (
        <p className="subject-list__empty">Нет учебных программ</p>
      ) : (
        <ul className="subject-list" role="list">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course}
                statistics={getCourseStatistics(data.modules.filter((module) => module.courseId === course.id), data.lessons)}
                actions={{ onEdit: () => setForm({ id: course.id }), onDelete: () => handleDelete(course) }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default CourseList;
