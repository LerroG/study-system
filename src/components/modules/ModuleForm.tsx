import type { Module } from "../../types";
import TitleForm from "../TitleForm";

interface ModuleFormProps {
  module?: Module;
  onSave: (title: string) => string | void;
  onCancel: () => void;
}

function ModuleForm({ module, onSave, onCancel }: ModuleFormProps) {
  return (
    <TitleForm
      heading={module ? "Редактирование блока" : "Новый блок"}
      initialValues={module}
      onSave={({ title }) => onSave(title)}
      onCancel={onCancel}
    />
  );
}

export default ModuleForm;
