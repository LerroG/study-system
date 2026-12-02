import type { z } from "zod";
import type { curriculumSchema } from "../schemas/curriculumSchemas";

export type Curriculum = z.infer<typeof curriculumSchema>;
export type CurriculumSubject = Curriculum["subjects"][number];
export type CurriculumCourse = CurriculumSubject["courses"][number];

export type SubjectDestination = { kind: "new" } | { kind: "existing"; id: string };
export interface SubjectImportChoice {
  include: boolean;
  destination?: SubjectDestination;
  courses: Partial<Record<number, { include: boolean; confirmedConflict?: string }>>;
}

export interface CurriculumImportOptions {
  subjects: Partial<Record<number, SubjectImportChoice>>;
  preserveStatuses: boolean;
}
