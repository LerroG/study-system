import type { CourseFormData, Lesson, LessonFormData, LessonStatus } from "../../types";
import { lessonStatusLabels } from "../../utils/education";
import TitleForm from "../TitleForm";

interface LessonFormProps {
  lesson?: Lesson;
  onSave: (data: LessonFormData) => string | void;
  onCancel: () => void;
}

function LessonForm({ lesson, onSave, onCancel }: LessonFormProps) {
  function handleSave(text: CourseFormData, fields: FormData) {
    const estimatedMinutes = Number(fields.get("estimatedMinutes"));
    if (!Number.isSafeInteger(estimatedMinutes) || estimatedMinutes < 1) {
      return "Укажите продолжительность целым числом больше нуля";
    }

    const status = fields.get("status");
    if (typeof status !== "string" || !Object.hasOwn(lessonStatusLabels, status)) {
      return "Выберите статус урока";
    }

    return onSave({ ...text, estimatedMinutes, status: status as LessonStatus });
  }

  return (
    <TitleForm
      heading={lesson ? "Редактирование урока" : "Новый урок"}
      initialValues={lesson}
      includeDescription
      onSave={handleSave}
      onCancel={onCancel}
    >
      <label className="subject-form__field">
        Продолжительность, мин
        <input name="estimatedMinutes" type="number" min={1} step={1}
          required defaultValue={lesson?.estimatedMinutes} />
      </label>
      <label className="subject-form__field">
        Статус
        <select name="status" defaultValue={lesson?.status ?? "not_started"}>
          {Object.entries(lessonStatusLabels).map(([status, label]) => (
            <option key={status} value={status}>{label}</option>
          ))}
        </select>
      </label>
    </TitleForm>
  );
}

export default LessonForm;
