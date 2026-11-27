
import type { Subject, SubjectStatistics } from "../../types";
import SubjectCard from "./SubjectCard";
import type { SubjectCardActions } from "./SubjectCard";

interface SubjectListProps {
  subjects: Subject[];
  statisticsBySubject: Record<Subject["id"], SubjectStatistics>;
  actions: SubjectCardActions;
}

function SubjectList({ subjects, statisticsBySubject, actions }: SubjectListProps) {
  if (subjects.length === 0) {
    return <p className="subject-list__empty">Нет направлений обучения</p>;
  }

  return (
    <ul className="subject-list" role="list">
      {subjects.map((subject) => (
        <li key={subject.id}>
          <SubjectCard
            subject={subject}
            statistics={statisticsBySubject[subject.id]}
            actions={actions}
          />
        </li>
      ))}
    </ul>
  );
}

export default SubjectList;
