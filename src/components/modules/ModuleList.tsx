import { useState } from "react";
import { getModuleDeletionError, useEducationStore } from "../../stores/educationStore";
import type { Module } from "../../types";
import { getLessonStatistics } from "../../utils/education";
import { getOrderedItems } from "../../utils/order";
import type { MoveDirection } from "../../utils/order";
import LessonList from "../lessons/LessonList";
import ModuleCard from "./ModuleCard";
import ModuleForm from "./ModuleForm";

interface ModuleListProps {
  courseId: string;
  modules: Module[];
}

function ModuleList({ courseId, modules }: ModuleListProps) {
  const lessons = useEducationStore((state) => state.lessons);
  const createModule = useEducationStore((state) => state.createModule);
  const updateModule = useEducationStore((state) => state.updateModule);
  const deleteModule = useEducationStore((state) => state.deleteModule);
  const moveModule = useEducationStore((state) => state.moveModule);
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const editingModuleId = form && form !== "create" ? form.id : undefined;

  function handleSave(title: string) {
    const result = editingModuleId ? updateModule(editingModuleId, title) : createModule(courseId, title);
    if (result.ok === false) return result.error;
    setForm(null);
  }

  function handleDelete(module: Module) {
    const error = getModuleDeletionError(module, lessons);
    if (error) {
      window.alert(error);
      return;
    }
    if (!window.confirm(`Удалить блок «${module.title}»?`)) return;

    const result = deleteModule(module.id);
    if (result.ok === false) {
      window.alert(result.error);
      return;
    }
    if (editingModuleId === module.id) setForm(null);
  }

  function handleMove(id: Module["id"], direction: MoveDirection) {
    const result = moveModule(id, direction);
    if (result.ok === false) window.alert(result.error);
  }

  return (
    <section className="page-flow" aria-labelledby="modules-heading">
      <header className="subjects-page__header">
        <h3 id="modules-heading">Блоки программы</h3>
        <button className="subject-button subject-button--primary" type="button" onClick={() => setForm("create")}>
          <span className="subject-button__plus" aria-hidden="true">+</span> Добавить блок
        </button>
      </header>
      {form === "create" && <ModuleForm onSave={handleSave} onCancel={() => setForm(null)} />}
      {modules.length === 0 ? (
        <p className="subject-list__empty">Нет блоков</p>
      ) : (
        <ol className="subject-list" role="list">
          {modules.map((module, index) => {
            const moduleLessons = getOrderedItems(lessons, (lesson) => lesson.moduleId === module.id);

            return (
              <li key={module.id}>
                <ModuleCard module={module} statistics={getLessonStatistics(moduleLessons)} index={index} count={modules.length}
                  onMove={(direction) => handleMove(module.id, direction)}
                  onEdit={() => setForm({ id: module.id })} onDelete={() => handleDelete(module)}>
                  <LessonList moduleId={module.id} lessons={moduleLessons} />
                </ModuleCard>
                {editingModuleId === module.id && (
                  <ModuleForm module={module} onSave={handleSave} onCancel={() => setForm(null)} />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default ModuleList;
