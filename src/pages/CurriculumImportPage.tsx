import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import CurriculumPreview from "../components/curriculum/CurriculumPreview";
import { curriculumAiInstruction } from "../core/curriculum/aiInstruction";
import { detectConflicts } from "../core/curriculum/detectConflicts";
import { checkCurriculumSize, parseCurriculum } from "../core/curriculum/parseCurriculum";
import { describeDataError } from "../schemas/educationSchemas";
import { useEducationSession, useEducationStore } from "../stores/educationStore";
import type { Curriculum, CurriculumImportOptions } from "../types/curriculum";
import "./Curriculum.css";

type ImportAction = ReturnType<typeof useEducationStore.getState>["importCurriculum"];
type ImportReceipt = Extract<Awaited<ReturnType<ImportAction>>, { ok: true }>;

function CurriculumImportForm({ preferredSubject }: { preferredSubject: string | null }) {
  const subjects = useEducationStore((state) => state.subjects);
  const courses = useEducationStore((state) => state.courses);
  const busy = useEducationSession((state) => state.replacing);
  const [contents, setContents] = useState("");
  const [document, setDocument] = useState<Curriculum>();
  const [options, setOptions] = useState<CurriculumImportOptions>({ subjects: {}, preserveStatuses: false });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [receipt, setReceipt] = useState<ImportReceipt>();
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const rows = document ? detectConflicts(document, { subjects, courses }, options) : [];
  const canImport = rows.some((row) => row.include &&
    (row.destination?.kind === "new" || row.courses.some(({ importCourse }) => importCourse))) &&
    !rows.some((row) => row.include && (!row.destination || row.missingDestination));

  function replaceContents(value: string) {
    setContents(value);
    setDocument(undefined);
    setReceipt(undefined);
    setError("");
    setNotice("");
  }

  async function readFile(file: File) {
    replaceContents("");
    setReading(true);
    try {
      checkCurriculumSize(file.size);
      setContents(await file.text());
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось прочитать JSON-файл."));
    } finally {
      setReading(false);
    }
  }

  function preview() {
    setError("");
    setNotice("");
    setReceipt(undefined);
    setDocument(undefined);
    try {
      const parsed = parseCurriculum(contents);
      const destination = parsed.subjects.length === 1 ? subjects.find(({ id }) => id === preferredSubject) : undefined;
      setOptions((current) => ({
        ...current,
        subjects: destination ? { 0: {
          include: true, destination: { kind: "existing", id: destination.id }, courses: {},
        } } : {},
      }));
      setDocument(parsed);
    } catch (failure) {
      setError(describeDataError(failure, "Не удалось проверить документ."));
    }
  }

  async function applyImport() {
    if (!document || !canImport) return;
    setError("");
    setNotice("");
    const result = await useEducationStore.getState().importCurriculum(document, options, JSON.stringify(rows));
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDocument(undefined);
    setReceipt(result);
  }

  async function copyInstructions() {
    setError("");
    setNotice("");
    try {
      await navigator.clipboard.writeText(curriculumAiInstruction);
      setNotice("Инструкция скопирована.");
    } catch {
      setError("Не удалось скопировать инструкцию. Проверьте разрешение браузера на доступ к буферу обмена.");
    }
  }

  return (
    <section className="page-panel page-flow curriculum-page" aria-labelledby="curriculum-import-heading">
      <nav className="entity-actions" aria-label="Навигация по обмену программами">
        <Link className="page-link" to="/subjects">← К направлениям</Link>
        <Link className="page-link" to="/curriculum/export">Экспорт программ</Link>
      </nav>
      <h2 id="curriculum-import-heading">Импорт учебных программ</h2>
      <fieldset className="curriculum-form page-flow" disabled={busy || reading}>
        <div className="entity-actions">
          <label className="subject-form__field">
            <span>Загрузить JSON-файл</span>
            <input type="file" accept=".json,application/json" ref={fileInput} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void readFile(file);
            }} />
          </label>
          <button className="subject-button" type="button" onClick={copyInstructions}>Скопировать инструкцию для ИИ</button>
        </div>
        <label className="subject-form__field">
          <span>JSON для импорта</span>
          <textarea className="curriculum-json" rows={8} spellCheck={false} value={contents}
            onChange={(event) => replaceContents(event.target.value)} />
        </label>
        <div className="entity-actions">
          <button className="subject-button subject-button--primary" type="button" disabled={!contents.trim()}
            onClick={preview}>Проверить и показать</button>
          <button className="subject-button" type="button" onClick={() => {
            replaceContents("");
            if (fileInput.current) fileInput.current.value = "";
          }}>Очистить</button>
        </div>

        {document && (
          <>
            <CurriculumPreview curriculum={document} subjects={subjects} options={options} rows={rows}
              onChange={(index, choice) => setOptions((current) => ({
                ...current, subjects: { ...current.subjects, [index]: choice },
              }))} />
            <label className="curriculum-check">
              <input type="checkbox" checked={options.preserveStatuses} onChange={(event) =>
                setOptions({ ...options, preserveStatuses: event.target.checked })} />
              Сохранить статусы прохождения
            </label>
            <div className="entity-actions">
              <button className="subject-button subject-button--primary" type="button" disabled={!canImport}
                onClick={applyImport}>Подтвердить импорт</button>
              <button className="subject-button" type="button" onClick={() => {
                setDocument(undefined);
                setError("");
                setNotice("Импорт отменён.");
              }}>Отменить импорт</button>
            </div>
          </>
        )}
      </fieldset>
      {reading && <p role="status">Чтение файла…</p>}
      {busy && <p role="status">Сохранение учебных данных…</p>}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {receipt && (
        <section className="page-flow" aria-labelledby="curriculum-result-heading">
          <h3 id="curriculum-result-heading" role="status">Импорт сохранён</h3>
          <p>Новые направления: {receipt.counts.subjects} · Программы: {receipt.counts.courses} · Блоки: {receipt.counts.modules} · Уроки: {receipt.counts.lessons}</p>
          {receipt.completedLessonIds.length > 0 && <p>Завершённых уроков без истории занятий: {receipt.completedLessonIds.length}.</p>}
          <div className="entity-actions">
            {receipt.completedLessonIds.length > 0 && (
              <button className="subject-button" type="button" disabled={busy} onClick={async () => {
                setError("");
                setNotice("");
                const result = await useEducationStore.getState().scheduleCompletedLessons(receipt.completedLessonIds);
                if (result.ok) {
                  setReceipt({ ...receipt, completedLessonIds: [] });
                  setNotice("Расписания повторений сохранены.");
                } else setError(result.error);
              }}>Подключить завершённые уроки к повторениям</button>
            )}
            <button className="subject-button" type="button" disabled={busy} onClick={() => {
              setError("");
              setNotice("");
              const result = useEducationStore.getState().recalculateTodayPlan(true);
              if (result.ok) setNotice("Оставшаяся нагрузка на сегодня пересчитана.");
              else setError(result.error);
            }}>Пересчитать оставшуюся нагрузку на сегодня</button>
          </div>
        </section>
      )}
    </section>
  );
}

export default function CurriculumImportPage() {
  const [params] = useSearchParams();
  const preferredSubject = params.get("subject");
  return <CurriculumImportForm key={preferredSubject} preferredSubject={preferredSubject} />;
}
