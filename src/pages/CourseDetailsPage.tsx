import { Link, useParams } from "react-router";
import TeachingInstructionsForm from "../components/assistant/TeachingInstructionsForm";
import CourseCard from "../components/courses/CourseCard";
import CurriculumLinks from "../components/curriculum/CurriculumLinks";
import ModuleList from "../components/modules/ModuleList";
import { useEducationStore } from "../stores/educationStore";
import { getCourseStatistics } from "../utils/education";
import { getOrderedItems } from "../utils/order";

function CourseDetailsPage() {
  const { subjectId, courseId } = useParams();
  const subject = useEducationStore((state) => state.subjects.find((item) => item.id === subjectId));
  const course = useEducationStore((state) => state.courses.find((item) => item.id === courseId && item.subjectId === subjectId));
  const modules = useEducationStore((state) => state.modules);
  const lessons = useEducationStore((state) => state.lessons);
  const subjectPath = subject && `/subjects/${encodeURIComponent(subject.id)}`;

  if (!subject || !course) {
    return (
      <section className="page-panel page-flow" aria-labelledby="missing-course-heading">
        <h2 id="missing-course-heading">Учебная программа не найдена</h2>
        <Link className="page-link" to={subjectPath ?? "/subjects"}>
          {subject ? "← К направлению" : "← К направлениям"}
        </Link>
      </section>
    );
  }

  const courseModules = getOrderedItems(modules, (module) => module.courseId === course.id);

  return (
    <div className="page-flow">
      <nav className="course-breadcrumb" aria-label="Путь к программе">
        <Link className="page-link" to="/subjects">Направления</Link>
        <span aria-hidden="true">/</span>
        <Link className="page-link" to={`/subjects/${encodeURIComponent(subject.id)}`}>{subject.title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Учебная программа</span>
      </nav>
      <CourseCard course={course} statistics={getCourseStatistics(courseModules, lessons)} />
      <CurriculumLinks subjectId={subject.id} courseId={course.id} />
      <TeachingInstructionsForm key={course.id} scope={{ type: "course", id: course.id }} />
      <ModuleList key={course.id} courseId={course.id} modules={courseModules} />
    </div>
  );
}

export default CourseDetailsPage;
