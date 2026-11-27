import type { Dispatch, SetStateAction } from "react";
import { Link, useParams } from "react-router";
import CourseCard from "../components/courses/CourseCard";
import ModuleList from "../components/modules/ModuleList";
import type { EducationData } from "../types";
import { getCourseStatistics } from "../utils/education";

interface CourseDetailsPageProps {
  data: EducationData;
  setData: Dispatch<SetStateAction<EducationData>>;
}

function CourseDetailsPage({ data, setData }: CourseDetailsPageProps) {
  const { subjectId, courseId } = useParams();
  const subject = data.subjects.find((item) => item.id === subjectId);
  const course = data.courses.find((item) => item.id === courseId && item.subjectId === subjectId);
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

  const courseModules = data.modules.filter((module) => module.courseId === course.id);

  return (
    <div className="page-flow">
      <nav className="course-breadcrumb" aria-label="Путь к программе">
        <Link className="page-link" to="/subjects">Направления</Link>
        <span aria-hidden="true">/</span>
        <Link className="page-link" to={`/subjects/${encodeURIComponent(subject.id)}`}>{subject.title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Учебная программа</span>
      </nav>
      <CourseCard course={course} statistics={getCourseStatistics(courseModules, data.lessons)} />
      <ModuleList key={course.id} courseId={course.id} data={data} setData={setData} />
    </div>
  );
}

export default CourseDetailsPage;
