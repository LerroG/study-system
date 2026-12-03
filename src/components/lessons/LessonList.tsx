import { useState } from "react";
import { useEducationStore } from "../../stores/educationStore";
import type { Lesson, LessonFormData, LessonStatus } from "../../types";
import type { MoveDirection } from "../../utils/order";
import LessonCard from "./LessonCard";
import LessonForm from "./LessonForm";
import { useMaterialDrafts } from "../../stores/materialDrafts";

interface LessonListProps {
  moduleId: string;
  lessons: Lesson[];
}

function LessonList({ moduleId, lessons }: LessonListProps) {
  const createLesson = useEducationStore((state) => state.createLesson);
  const updateLesson = useEducationStore((state) => state.updateLesson);
  const deleteLesson = useEducationStore((state) => state.deleteLesson);
  const moveLesson = useEducationStore((state) => state.moveLesson);
  const updateLessonStatus = useEducationStore((state) => state.updateLessonStatus);
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const editingLessonId = form && form !== "create" ? form.id : undefined;

  function handleSave(values: LessonFormData) {
    const result = editingLessonId ? updateLesson(editingLessonId, values) : createLesson(moduleId, values);
    if (result.ok === false) return result.error;
    setForm(null);
  }

  function handleDelete(lesson: Lesson) {
    const { lessonNotes, lessonContents, learningResources } = useEducationStore.getState();
    const own = (item: { lessonId: string }) => item.lessonId === lesson.id;
    const materials = [
      lessonContents.some(own) && "теория, практика или материалы повторения",
      lessonNotes.some(own) && "личный конспект",
      learningResources.some(own) && "ресурсы",
      !!useMaterialDrafts.getState().drafts[lesson.id] && "несохранённые черновики",
    ].filter(Boolean);
    const warning = materials.length ? `\n\nВместе с уроком будут удалены ${materials.join(", ")}.` : "";
    if (!window.confirm(`Удалить урок «${lesson.title}»?${warning}`)) return;
    const result = deleteLesson(lesson.id, materials.length > 0);
    if (result.ok === false) {
      window.alert(result.error);
      return;
    }
    if (editingLessonId === lesson.id) setForm(null);
  }

  function handleMove(id: Lesson["id"], direction: MoveDirection) {
    const result = moveLesson(id, direction);
    if (result.ok === false) window.alert(result.error);
  }

  function handleStatusChange(id: Lesson["id"], status: LessonStatus) {
    const result = updateLessonStatus(id, status);
    if (result.ok === false) window.alert(result.error);
  }

  return (
    <div className="page-flow">
      {lessons.length === 0 ? (
        <p className="subject-list__empty">Нет уроков</p>
      ) : (
        <ol className="lesson-list" role="list">
          {lessons.map((lesson, index) => (
            <li key={lesson.id}>
              <LessonCard lesson={lesson} index={index} count={lessons.length}
                onMove={(direction) => handleMove(lesson.id, direction)}
                onStatusChange={(status) => handleStatusChange(lesson.id, status)}
                onEdit={() => setForm({ id: lesson.id })}
                onDelete={() => handleDelete(lesson)} />
              {editingLessonId === lesson.id && (
                <LessonForm lesson={lesson} onSave={handleSave} onCancel={() => setForm(null)} />
              )}
            </li>
          ))}
        </ol>
      )}
      {form === "create" ? (
        <LessonForm onSave={handleSave} onCancel={() => setForm(null)} />
      ) : (
        <button className="subject-button" type="button" onClick={() => setForm("create")}>
          <span className="subject-button__plus" aria-hidden="true">+</span> Добавить урок
        </button>
      )}
    </div>
  );
}

export default LessonList;
