import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { EducationData, Lesson, LessonFormData } from "../../types";
import { appendOrderedItem, moveOrderedItem, removeOrderedItem } from "../../utils/order";
import LessonCard from "./LessonCard";
import LessonForm from "./LessonForm";

interface LessonListProps {
  moduleId: string;
  lessons: Lesson[];
  setData: Dispatch<SetStateAction<EducationData>>;
}

function LessonList({ moduleId, lessons, setData }: LessonListProps) {
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const editingLesson = form && form !== "create" ? lessons.find((lesson) => lesson.id === form.id) : undefined;
  const belongsToModule = (lesson: Lesson) => lesson.moduleId === moduleId;

  function updateLesson(id: string, patch: Partial<LessonFormData>) {
    setData((current) => ({
      ...current,
      lessons: current.lessons.map((lesson) => lesson.id === id && belongsToModule(lesson) ? { ...lesson, ...patch } : lesson),
    }));
  }

  function handleSave(values: LessonFormData) {
    if (editingLesson) {
      updateLesson(editingLesson.id, values);
    } else {
      const id = crypto.randomUUID();
      setData((current) => current.modules.some((module) => module.id === moduleId)
        ? { ...current, lessons: appendOrderedItem(current.lessons, belongsToModule, (order) => ({ ...values, id, moduleId, order })) }
        : current);
    }
    setForm(null);
  }

  function handleDelete(lesson: Lesson) {
    if (!window.confirm(`Удалить урок «${lesson.title}»?`)) return;
    setData((current) => ({ ...current, lessons: removeOrderedItem(current.lessons, belongsToModule, lesson.id) }));
    if (editingLesson?.id === lesson.id) setForm(null);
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
                onMove={(direction) => setData((current) => ({
                  ...current, lessons: moveOrderedItem(current.lessons, belongsToModule, lesson.id, direction),
                }))}
                onStatusChange={(status) => updateLesson(lesson.id, { status })}
                onEdit={() => setForm({ id: lesson.id })}
                onDelete={() => handleDelete(lesson)} />
              {editingLesson?.id === lesson.id && (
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
