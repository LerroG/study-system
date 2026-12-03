import type { Subject } from "../types";

export default function SubjectName({ subject }: { subject: Pick<Subject, "title" | "color"> }) {
  return <span className="subject-name"><span className="subject-dot" style={{ backgroundColor: subject.color }} aria-hidden="true" />{subject.title}</span>;
}
