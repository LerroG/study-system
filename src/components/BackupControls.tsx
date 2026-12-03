import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { envelopeSchema, readStoredRecord } from "../storage/indexedDbStorage";
import { studySchemaVersion } from "../storage/migrations";
import { describeDataError } from "../storage/schema";
import { replaceData, useStudyStore } from "../stores/studyStore";
import { checkBackupSize, downloadRecovery, downloadSnapshot, parseBackup } from "../utils/backup";
import StudyDialog from "./StudyDialog";

export const migrationNotice = "Программы, учебные материалы, конспекты и результаты повторений не переносятся.";

export default function BackupControls({ recovery = false }: { recovery?: boolean }) {
  const { data, theme, hasLegacyArchive, busy } = useStudyStore();
  const active = !!data.activeTimer;
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const unavailable = reading || busy;

  async function exportCopy() {
    setError("");
    try {
      if (recovery) {
        const record = await readStoredRecord();
        if (record === undefined) throw new Error("Сохранённая запись не найдена.");
        const parsed = envelopeSchema.safeParse(record);
        if (parsed.success) downloadSnapshot(parsed.data.state, parsed.data.version, parsed.data.theme ?? theme);
        else downloadRecovery(record);
      } else {
        downloadSnapshot(data, studySchemaVersion, theme);
      }
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось скачать копию."));
    }
  }

  async function exportLegacy() {
    setError("");
    try {
      const record = envelopeSchema.parse(await readStoredRecord(true));
      downloadSnapshot(record.state, record.version, record.theme ?? theme, true);
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось скачать исходную копию."));
    }
  }

  async function chooseBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || unavailable || active) return;
    setReading(true);
    setError("");
    setNotice("");
    try {
      checkBackupSize(file.size);
      setPending(parseBackup(await file.text()));
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось прочитать резервную копию."));
    } finally {
      setReading(false);
    }
  }

  async function restore() {
    if (!pending || unavailable) return;
    setError("");
    try {
      if (!recovery) downloadSnapshot(data, studySchemaVersion, theme);
      const savedAppearance = await replaceData(pending.data, pending.theme);
      setPending(null);
      setNotice(savedAppearance ? "Резервная копия восстановлена." : "Данные восстановлены. Не удалось сохранить тему для следующего запуска.");
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось восстановить резервную копию."));
    }
  }

  return (
    <section className={recovery ? "page-flow" : "settings-section page-flow"} aria-label="Резервное копирование">
      <h2>Резервное копирование</h2>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Файл резервной копии" onChange={chooseBackup} />
      <div className="subject-form__actions">
        <button className="subject-button" disabled={unavailable} onClick={exportCopy}>
          <Download aria-hidden="true" />{recovery ? "Скачать сохранённую запись" : "Скачать копию"}
        </button>
        <button className="subject-button" disabled={unavailable || active} onClick={() => input.current?.click()}>
          <Upload aria-hidden="true" /> Восстановить из файла
        </button>
        {hasLegacyArchive && !recovery && <button className="subject-button" disabled={unavailable} onClick={exportLegacy}>Скачать копию старого формата</button>}
      </div>
      {active && <p className="muted">Для восстановления завершите активное занятие.</p>}
      {reading && <p role="status">Чтение резервной копии…</p>}
      {!pending && error && <p className="subject-form__error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {pending && <StudyDialog title="Восстановить резервную копию?" confirmLabel="Восстановить" busy={busy}
        onConfirm={restore} onCancel={() => { setPending(null); setError(""); }}>
        <p>Направлений: {pending.data.subjects.length}. Записей времени: {pending.data.studySessions.length}.</p>
        <p>{recovery ? "Сохранённая запись будет заменена данными из файла."
          : "Текущие данные будут заменены. Перед заменой скачается их резервная копия."}</p>
        {pending.version < studySchemaVersion && <p>{migrationNotice}</p>}
        {pending.data.activeTimer && <p>Таймер из копии восстановится на паузе.</p>}
        {error && <p className="subject-form__error" role="alert">{error}</p>}
      </StudyDialog>}
    </section>
  );
}
