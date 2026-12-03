import { Link, useParams } from "react-router";
import TeachingInstructionsForm from "../components/assistant/TeachingInstructionsForm";
import CourseList from "../components/courses/CourseList";
import CurriculumLinks from "../components/curriculum/CurriculumLinks";
import SubjectCard from "../components/subjects/SubjectCard";
import { useEducationStore } from "../stores/educationStore";
import { getSubjectCourses, getSubjectStatistics } from "../utils/education";

function SubjectDetailsPage() {
  const { subjectId } = useParams();
  const subject = useEducationStore((state) => state.subjects.find((item) => item.id === subjectId));
  const courses = useEducationStore((state) => state.courses);
  const modules = useEducationStore((state) => state.modules);
  const lessons = useEducationStore((state) => state.lessons);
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
      <CurriculumLinks subjectId={subject.id} />
      <TeachingInstructionsForm key={subject.id} scope={{ type: "subject", id: subject.id }} />
      <CourseList key={subject.id} subjectId={subject.id} courses={subjectCourses} />
    </div>
  );
}

export default SubjectDetailsPage;
