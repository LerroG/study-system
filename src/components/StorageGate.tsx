import { useEffect } from "react";
import type { ReactNode } from "react";
import { useStudySaveStatus } from "../storage/indexedDbStorage";
import { openStorage, retrySave, upgradeStorage, useStudyStore } from "../stores/studyStore";
import { downloadSnapshot } from "../utils/backup";
import BackupControls, { migrationNotice } from "./BackupControls";
import PlannerDay from "./PlannerDay";

export default function StorageGate({ children }: { children: ReactNode }) {
  const { status, message, busy, legacy, theme } = useStudyStore();
  const saveStatus = useStudySaveStatus((state) => state.status);
  useEffect(() => { void openStorage(); }, []);

  useEffect(() => {
    const preventLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
    function watchSave() {
      const { status } = useStudySaveStatus.getState();
      if (status === "saving" || status === "error") window.addEventListener("beforeunload", preventLeaving);
      else window.removeEventListener("beforeunload", preventLeaving);
    }
    watchSave();
    const unsubscribe = useStudySaveStatus.subscribe(watchSave);
    return () => {
      unsubscribe();
      window.removeEventListener("beforeunload", preventLeaving);
    };
  }, []);

  if (status === "loading") return <p className="page-panel" role="status">Загрузка…</p>;
  if (status === "legacy" && legacy) {
    return (
      <section className="page-panel page-flow">
        <h1>Обновление Study System</h1>
        <p>Направления, настройки нагрузки и подтверждённое время занятий будут перенесены.</p>
        <p>{migrationNotice} Полная копия прежних данных также останется в этом браузере.</p>
        {message && <p className="subject-form__error" role="alert">{message}</p>}
        <div className="subject-form__actions">
          <button className="subject-button" type="button" disabled={busy}
            onClick={() => downloadSnapshot(legacy.state, legacy.version, legacy.theme ?? theme, true)}>
            Скачать полную копию старого формата
          </button>
          <button className="subject-button subject-button--primary" type="button" disabled={busy} onClick={upgradeStorage}>
            {busy ? "Обновление…" : "Перенести данные"}
          </button>
        </div>
      </section>
    );
  }
  if (status !== "ready") {
    return (
      <section className="page-panel page-flow">
        <h1>Не удалось открыть данные</h1>
        <p className="subject-form__error" role="alert">{message}</p>
        <button className="subject-button fit-content" disabled={busy} onClick={openStorage}>Повторить загрузку</button>
        {status === "error" && <BackupControls recovery />}
      </section>
    );
  }
  return (
    <div className="page-flow">
      {!navigator.locks && <p className="page-panel">Используйте одну вкладку Study System, чтобы избежать перезаписи данных.</p>}
      {saveStatus === "error" && (
        <section className="page-panel page-flow" aria-label="Ошибка сохранения">
          <p className="subject-form__error" role="alert">Изменения остались в открытой вкладке. Повторите сохранение или скачайте копию в настройках.</p>
          <button className="subject-button fit-content" disabled={busy} onClick={retrySave}>Повторить сохранение</button>
        </section>
      )}
      <PlannerDay>{children}</PlannerDay>
    </div>
  );
}
