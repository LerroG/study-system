import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { EducationData, Module } from "../../types";
import { getLessonStatistics } from "../../utils/education";
import { appendOrderedItem, getOrderedItems, moveOrderedItem, removeOrderedItem } from "../../utils/order";
import LessonList from "../lessons/LessonList";
import ModuleCard from "./ModuleCard";
import ModuleForm from "./ModuleForm";

interface ModuleListProps {
  courseId: string;
  data: EducationData;
  setData: Dispatch<SetStateAction<EducationData>>;
}

function ModuleList({ courseId, data, setData }: ModuleListProps) {
  const [form, setForm] = useState<"create" | { id: string } | null>(null);
  const belongsToCourse = (module: Module) => module.courseId === courseId;
  const modules = getOrderedItems(data.modules, belongsToCourse);
  const editingModule = form && form !== "create" ? modules.find((module) => module.id === form.id) : undefined;

  function handleSave(title: string) {
    if (editingModule) {
      setData((current) => ({
        ...current,
        modules: current.modules.map((module) => module.id === editingModule.id ? { ...module, title } : module),
      }));
    } else {
      const id = crypto.randomUUID();
      setData((current) => current.courses.some((course) => course.id === courseId)
        ? { ...current, modules: appendOrderedItem(current.modules, belongsToCourse, (order) => ({ id, courseId, order, title })) }
        : current);
    }
    setForm(null);
  }

  function handleDelete(module: Module) {
    if (data.lessons.some((lesson) => lesson.moduleId === module.id)) {
      window.alert(`Нельзя удалить блок «${module.title}»: в нём есть уроки.`);
      return;
    }
    if (!window.confirm(`Удалить блок «${module.title}»?`)) return;

    setData((current) => current.lessons.some((lesson) => lesson.moduleId === module.id)
      ? current
      : { ...current, modules: removeOrderedItem(current.modules, belongsToCourse, module.id) });
    if (editingModule?.id === module.id) setForm(null);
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
            const lessons = getOrderedItems(data.lessons, (lesson) => lesson.moduleId === module.id);

            return (
              <li key={module.id}>
                <ModuleCard module={module} statistics={getLessonStatistics(lessons)} index={index} count={modules.length}
                  onMove={(direction) => setData((current) => ({
                    ...current, modules: moveOrderedItem(current.modules, belongsToCourse, module.id, direction),
                  }))}
                  onEdit={() => setForm({ id: module.id })} onDelete={() => handleDelete(module)}>
                  <LessonList moduleId={module.id} lessons={lessons} setData={setData} />
                </ModuleCard>
                {editingModule?.id === module.id && (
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
