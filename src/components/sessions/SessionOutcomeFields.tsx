import type { StudySessionResult, StudySessionType } from "../../types";
import { sessionResultLabels } from "../../utils/sessions";

const results: Record<StudySessionType, StudySessionResult[]> = {
  study: ["studied", "lesson_completed", "interrupted"],
  review: ["again", "hard", "good", "easy", "interrupted"],
};

export default function SessionOutcomeFields({ type, duration, notes, onNotes }: {
  type: StudySessionType; duration?: number; notes?: string; onNotes?: (notes: string) => void;
}) {
  return (
    <>
      <fieldset className="session-fieldset">
        <legend>Фактическая продолжительность</legend>
        <div className="plan-fields">
          <label className="subject-form__field">Минуты
            <input type="number" name="minutes" min={0} step={1} required defaultValue={duration === undefined ? undefined : Math.floor(duration / 60)} />
          </label>
          <label className="subject-form__field">Секунды
            <input type="number" name="seconds" min={0} max={59} step={1} required defaultValue={(duration ?? 0) % 60} />
          </label>
        </div>
      </fieldset>
      <label className="subject-form__field">{type === "review" ? "Оценка повторения" : "Результат"}
        <select name="result" required defaultValue="">
          <option value="" disabled>Выберите результат</option>
          {results[type].map((result) => <option key={result} value={result}>{sessionResultLabels[result]}</option>)}
        </select>
      </label>
      <label className="subject-form__field">Сложность, от 1 до 5 (необязательно)
        <input type="number" name="difficulty" min={1} max={5} step={1} />
      </label>
      <label className="subject-form__field">Заметки
        <textarea name="notes" rows={4} defaultValue={notes} onChange={(event) => onNotes?.(event.target.value)} />
      </label>
    </>
  );
}
