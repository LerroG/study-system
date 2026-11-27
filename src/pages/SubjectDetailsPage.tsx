import { Link, useParams } from "react-router";
import type { Dispatch, SetStateAction } from "react";
import CourseList from "../components/courses/CourseList";
import SubjectCard from "../components/subjects/SubjectCard";
import type { EducationData } from "../types";
import { getSubjectCourses, getSubjectStatistics } from "../utils/education";

interface SubjectDetailsPageProps {
  data: EducationData;
  setData: Dispatch<SetStateAction<EducationData>>;
}

function SubjectDetailsPage({ data, setData }: SubjectDetailsPageProps) {
  const { subjectId } = useParams();
  const { subjects, courses, modules, lessons } = data;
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
      <CourseList key={subject.id} subjectId={subject.id} data={data} setData={setData} />
    </div>
  );
}

export default SubjectDetailsPage;
