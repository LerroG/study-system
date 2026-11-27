import { Link, useParams } from "react-router";
import SubjectCard from "../components/SubjectCard";
import { courses, lessons, modules } from "../data/mockData";
import type { Subject } from "../types";
import { getSubjectCourses, getSubjectStatistics } from "../utils/education";

interface SubjectDetailsPageProps {
  subjects: readonly Subject[];
}

function SubjectDetailsPage({ subjects }: SubjectDetailsPageProps) {
  const { subjectId } = useParams();
  const subject = subjects.find((item) => item.id === subjectId);
  const backLink = <Link className="page-link" to="/subjects">← К направлениям</Link>;

  if (!subject) {
    return (
      <section className="page-panel page-flow" aria-labelledby="missing-subject-heading">
        <h2 id="missing-subject-heading">Направление не найдено</h2>
        {backLink}
      </section>
    );
  }

  const subjectCourses = getSubjectCourses(subject.id, courses);

  return (
    <div className="page-flow">
      {backLink}
      <SubjectCard
        subject={subject}
        statistics={getSubjectStatistics(subjectCourses, modules, lessons)}
      />
      <section className="page-panel page-flow" aria-labelledby="courses-heading">
        <h3 id="courses-heading">Учебные программы</h3>
        {subjectCourses.length === 0 ? (
          <p className="subject-list__empty">Нет учебных программ</p>
        ) : (
          <ul className="course-list" role="list">
            {subjectCourses.map((course) => (
              <li key={course.id}>
                <strong>{course.title}</strong>
                {course.description && <p>{course.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default SubjectDetailsPage;
