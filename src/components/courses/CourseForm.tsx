import type { Course, CourseFormData } from "../../types";
import TitleForm from "../TitleForm";

interface CourseFormProps {
  course?: Course;
  onSave: (data: CourseFormData) => string | void;
  onCancel: () => void;
}

function CourseForm({ course, onSave, onCancel }: CourseFormProps) {
  return (
    <TitleForm
      heading={course ? "Редактирование программы" : "Новая учебная программа"}
      initialValues={course}
      includeDescription
      onSave={onSave}
      onCancel={onCancel}
    />
  );
}

export default CourseForm;
