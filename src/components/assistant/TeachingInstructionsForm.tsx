import { useState } from "react";
import type { FormEvent } from "react";
import { instructionMaxLength } from "../../schemas/assistantSchemas";
import { useEducationSession, useEducationStore } from "../../stores/educationStore";
import type { InstructionScope } from "../../types/assistant";

export default function TeachingInstructionsForm({ scope }: { scope: InstructionScope }) {
  const saved = useEducationStore(({ teachingInstructions }) => scope.type === "global" ? teachingInstructions.global
    : (scope.type === "subject" ? teachingInstructions.subjects : teachingInstructions.courses).find(({ id }) => id === scope.id)?.text ?? "");
  const busy = useEducationSession((state) => state.replacing);
  const [draft, setDraft] = useState<string>();
  const [status, setStatus] = useState<{ message: string; error?: boolean }>();
  const value = draft ?? saved;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await useEducationStore.getState().saveTeachingInstructions(scope, value);
    setStatus(result.ok ? { message: "Инструкции сохранены." } : { message: result.error, error: true });
    if (result.ok) setDraft(undefined);
  }

  return (
    <details className="page-panel lesson-disclosure">
      <summary>Индивидуальные инструкции преподавателю</summary>
      <form className="subject-form" onSubmit={save}>
        <p className="plan-muted">Укажите предпочтения по объяснениям, языку, темпу или проверке заданий. Текст появится в предпросмотре запроса.</p>
        <label className="subject-form__field">Инструкции преподавателю
          <textarea rows={5} disabled={busy} maxLength={instructionMaxLength} value={value}
            onChange={(event) => { setDraft(event.target.value); setStatus(undefined); }} />
        </label>
        <div className="entity-actions">
          <button type="submit" className="subject-button subject-button--primary" disabled={busy || value === saved}>Сохранить инструкции</button>
          {value !== saved && <button type="button" className="subject-button" disabled={busy} onClick={() => { setDraft(undefined); setStatus(undefined); }}>
            Отменить правки
          </button>}
        </div>
        {status && <p className={status.error ? "subject-form__error" : undefined} role={status.error ? "alert" : "status"}>{status.message}</p>}
      </form>
    </details>
  );
}
