import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Link } from "react-router";
import { createDemoEducationData } from "../data/mockData";
import { defaultPlannerSettings } from "../core/planner/defaults";
import { describeDataError } from "../schemas/educationSchemas";
import { readStoredEducationRecord } from "../storage/indexedDbStorage";
import { emptyEducationData, useEducationSession, useEducationStore } from "../stores/educationStore";
import { useMaterialDrafts } from "../stores/materialDrafts";
import type { EducationData } from "../types";
import { downloadEducationBackup, downloadJson, getBackupFilename, parseEducationBackup } from "../utils/backup";

type Replacement =
  | { kind: "import"; data: EducationData }
  | { kind: "demo" }
  | { kind: "clear" };

const replacementLabels = {
  import: "Заменить данные из копии",
  demo: "Загрузить демонстрационные данные",
  clear: "Удалить все учебные данные",
};

interface SettingsActionProps {
  title: string;
  description: string;
  buttonLabel: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: "export" | "import";
  danger?: boolean;
}

function SettingsAction({ title, description, buttonLabel, onClick, disabled, icon, danger }: SettingsActionProps) {
  return (
    <div className={danger ? "settings-action settings-action--danger" : "settings-action"}>
      <div className="settings-action__details">
        {icon && <span className={`settings-transfer-icon settings-transfer-icon--${icon}`} aria-hidden="true" />}
        <div className="settings-action__copy">
          <h4>{title}</h4>
          <p className="settings-description">{description}</p>
        </div>
      </div>
      <button className={`subject-button settings-action__button${danger ? " subject-button--danger" : ""}`}
        type="button" disabled={disabled} onClick={onClick}>
        {buttonLabel}
      </button>
    </div>
  );
}

function EducationDataControls({ recovery = false }: { recovery?: boolean }) {
  const replacing = useEducationSession((state) => state.replacing);
  const hasDrafts = useMaterialDrafts((state) => Object.keys(state.drafts).length > 0);
  const active = useEducationStore((state) => !!state.activeSession);
  const hasData = useEducationStore(({ subjects, dailyPlans, dailyOverrides, plannerSettings, studySessions }) =>
    subjects.length > 0 || studySessions.length > 0 || dailyPlans.length > 1 || dailyPlans.some(({ tasks }) => tasks.length > 0) || Object.keys(dailyOverrides).length > 0
    || JSON.stringify(plannerSettings) !== JSON.stringify(defaultPlannerSettings()));
  const input = useRef<HTMLInputElement>(null);
  const [replacement, setReplacement] = useState<Replacement | null>(null);
  const [makeBackup, setMakeBackup] = useState(true);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = reading || replacing || (!recovery && active);

  function startReplacement(next: Replacement) {
    setError("");
    setNotice("");
    setMakeBackup(true);
    setReplacement(next);
  }

  async function readBackupFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || busy) return;
    setReplacement(null);
    setError("");
    setNotice("");
    setReading(true);
    try {
      startReplacement({ kind: "import", data: parseEducationBackup(await file.text()) });
    } catch (error) {
      setError(describeDataError(error, "Не удалось прочитать резервную копию."));
    } finally {
      setReading(false);
    }
  }

  function exportCurrent() {
    setError("");
    try {
      downloadEducationBackup(useEducationStore.getState());
    } catch {
      setError("Не удалось создать файл резервной копии.");
    }
  }

  async function exportStoredRecord() {
    setError("");
    setReading(true);
    try {
      const record = await readStoredEducationRecord();
      if (record === undefined) throw new Error("В IndexedDB нет сохранённой записи.");
      downloadJson(JSON.stringify(record, null, 2), getBackupFilename(new Date(), "study-system-recovery"));
    } catch (error) {
      setError(describeDataError(error, "Не удалось скачать сохранённую запись."));
    } finally {
      setReading(false);
    }
  }

  async function confirmReplacement() {
    if (!replacement || busy) return;
    setError("");
    const state = useEducationStore.getState();
    if (!recovery && (replacement.kind === "import" || (hasData && makeBackup))) {
      try {
        downloadEducationBackup(state);
      } catch {
        setError("Не удалось создать резервную копию текущих данных. Замена отменена.");
        return;
      }
    }

    const data = replacement.kind === "import"
      ? replacement.data
      : replacement.kind === "demo" ? createDemoEducationData() : emptyEducationData();
    const result = await state.replaceEducationData(data);
    if (result.ok === false) {
      setError(result.error);
      return;
    }

    setReplacement(null);
    setNotice({
      import: "Резервная копия импортирована.",
      demo: "Демонстрационные данные загружены.",
      clear: "Учебные данные удалены.",
    }[replacement.kind]);
  }

  const fileInput = (
    <input ref={input} type="file" accept=".json,application/json" hidden
      aria-label="Файл резервной копии" onChange={readBackupFile} />
  );

  const ConfirmationHeading = recovery ? "h3" : "h4";
  const confirmation = replacement && (
    <section className="subject-form" aria-label="Подтверждение замены данных">
      <ConfirmationHeading>{replacementLabels[replacement.kind]}</ConfirmationHeading>
      {hasDrafts && <p className="plan-warning">Замена данных удалит несохранённые черновики Markdown.</p>}
      {replacement.kind === "import" && (
        <dl className="subject-card__counts">
          <div><dt>Направления</dt><dd>{replacement.data.subjects.length}</dd></div>
          <div><dt>Программы</dt><dd>{replacement.data.courses.length}</dd></div>
          <div><dt>Блоки</dt><dd>{replacement.data.modules.length}</dd></div>
          <div><dt>Уроки</dt><dd>{replacement.data.lessons.length}</dd></div>
          <div><dt>Дневные планы</dt><dd>{replacement.data.dailyPlans.length}</dd></div>
          <div><dt>Занятия</dt><dd>{replacement.data.studySessions.length}</dd></div>
        </dl>
      )}
      {replacement.kind === "import" && replacement.data.activeSession && <p>Активное занятие восстановится на паузе.</p>}
      <p>{replacement.kind === "clear"
        ? "Учебные материалы, планы, повторения и история занятий будут удалены. Настройки нагрузки вернутся к значениям по умолчанию."
        : "Учебные материалы, история обучения и настройки нагрузки будут заменены."}</p>
      {recovery ? (
        <p>Перед подтверждением можно скачать сохранённую запись для восстановления.</p>
      ) : replacement.kind === "import" ? (
        <p>Перед заменой будет создан JSON-файл с текущими учебными данными.</p>
      ) : hasData && (
        <label>
          <input type="checkbox" checked={makeBackup} disabled={busy}
            onChange={(event) => setMakeBackup(event.target.checked)} /> Скачать резервную копию перед заменой
        </label>
      )}
      <div className="subject-form__actions">
        <button className="subject-button subject-button--primary" type="button" disabled={busy}
          onClick={confirmReplacement}>Подтвердить</button>
        <button className="subject-button" type="button" disabled={busy} onClick={() => {
          setReplacement(null);
          setError("");
        }}>Отмена</button>
      </div>
    </section>
  );

  const feedback = (reading || replacing || error || notice) && (
    <div className={recovery ? "page-flow" : "page-flow settings-feedback"}>
      {reading && <p role="status">Чтение данных…</p>}
      {replacing && <p role="status">Сохранение замены…</p>}
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  );

  if (recovery) {
    return (
      <div className="page-flow">
        {fileInput}
        <div className="subject-form__actions">
          <button className="subject-button" type="button" disabled={busy} onClick={exportStoredRecord}>
            Скачать сохранённую запись
          </button>
          <button className="subject-button" type="button" disabled={busy} onClick={() => input.current?.click()}>
            Импорт резервной копии
          </button>
          <button className="subject-button subject-button--danger" type="button" disabled={busy}
            onClick={() => startReplacement({ kind: "clear" })}>
            Сбросить сохранённые данные
          </button>
        </div>
        {confirmation}
        {feedback}
      </div>
    );
  }

  return (
    <>
      {fileInput}
      <section className="settings-section" aria-labelledby="settings-backup-heading">
        <h3 id="settings-backup-heading">Резервное копирование</h3>
        {active && <Link className="page-link" to="/session">Для импорта или замены данных завершите активное занятие</Link>}
        <SettingsAction title="Экспорт данных" description="Сохранить учебные данные в JSON-файл"
          buttonLabel="Экспорт" icon="export" onClick={exportCurrent} />
        <SettingsAction title="Импорт данных" description="Восстановить данные из резервной копии"
          buttonLabel="Импорт" icon="import" disabled={busy} onClick={() => input.current?.click()} />
        {replacement?.kind === "import" && confirmation}
      </section>
      <section className="settings-section" aria-labelledby="settings-content-heading">
        <h3 id="settings-content-heading">Управление содержимым</h3>
        <SettingsAction title="Демонстрационные данные" description="Заполнить приложение тестовыми материалами"
          buttonLabel="Загрузить" disabled={busy} onClick={() => startReplacement({ kind: "demo" })} />
        {replacement?.kind === "demo" && confirmation}
        <SettingsAction title="Удаление всех данных" description="Для восстановления понадобится резервная копия"
          buttonLabel="Очистить" danger disabled={busy} onClick={() => startReplacement({ kind: "clear" })} />
        {replacement?.kind === "clear" && confirmation}
      </section>
      {feedback}
    </>
  );
}

export default EducationDataControls;
