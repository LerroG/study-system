import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { addManualTime, editTime } from "../stores/studyActions";
import { useStudyStore } from "../stores/studyStore";
import type { StudySession } from "../types";
import { usePlannerDate } from "./plannerDateContext";
import { readDuration } from "../utils/sessions";
import DurationFields from "./DurationFields";
import StudyDialog from "./StudyDialog";

export default function TimeEntryDialog({ subjectId, record, onClose }: {
  subjectId?: string; record?: StudySession; onClose: () => void;
}) {
  const today = usePlannerDate();
  const subjects = useStudyStore((state) => state.data.subjects);
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const subject = subjects.find((item) => item.id === subjectId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const entry = {
      subjectId: subjectId ?? String(fields.get("subjectId") ?? ""),
      studyDate: subjectId ? today : String(fields.get("date") ?? ""),
      durationSeconds: readDuration(fields),
    };
    const message = record ? editTime(record.id, entry) : addManualTime(entry.subjectId, entry.durationSeconds, entry.studyDate);
    if (message) setError(message);
    else onClose();
  }

  return (
    <StudyDialog title={record ? "Изменить запись" : "Добавить время"} confirmLabel="Сохранить" destructive={false}
      onCancel={onClose} onConfirm={() => form.current?.requestSubmit()}>
      {subject && <p>{subject.title}</p>}
      <form className="page-flow" ref={form} onSubmit={submit}>
        {!subjectId && <>
          <label className="subject-form__field">Направление
            <select name="subjectId" defaultValue={record?.subjectId} required>
              {subjects.filter((item) => item.archivedAt === undefined || record?.subjectId === item.id)
                .map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <label className="subject-form__field">Дата <input type="date" name="date" required max={today} defaultValue={record?.studyDate ?? today} /></label>
        </>}
        <DurationFields seconds={record?.durationSeconds} precise={!!record} />
        <button type="submit" hidden />
        {error && <p className="subject-form__error" role="alert">{error}</p>}
      </form>
    </StudyDialog>
  );
}
