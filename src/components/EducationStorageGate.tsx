import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useEducationSaveStatus } from "../storage/indexedDbStorage";
import { restoreEducationData, retryEducationSave, useEducationSession } from "../stores/educationStore";
import { useMaterialDrafts } from "../stores/materialDrafts";
import EducationDataControls from "./EducationDataControls";
import PlannerDay from "./PlannerDay";

function EducationStorageGate({ children }: { children: ReactNode }) {
  const status = useEducationSession((state) => state.status);
  const message = useEducationSession((state) => state.message);
  const replacing = useEducationSession((state) => state.replacing);
  const saveStatus = useEducationSaveStatus((state) => state.status);

  useEffect(() => {
    void restoreEducationData();
  }, []);

  useEffect(() => {
    function preventLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function watchSave() {
      const { status } = useEducationSaveStatus.getState();
      if (status === "saving" || status === "error" || Object.keys(useMaterialDrafts.getState().drafts).length) {
        window.addEventListener("beforeunload", preventLeaving);
      }
      else window.removeEventListener("beforeunload", preventLeaving);
    }

    watchSave();
    const unsubscribe = useEducationSaveStatus.subscribe(watchSave);
    const unsubscribeDrafts = useMaterialDrafts.subscribe(watchSave);
    return () => {
      unsubscribe();
      unsubscribeDrafts();
      window.removeEventListener("beforeunload", preventLeaving);
    };
  }, []);

  if (status === "loading") {
    return <section className="page-panel"><p role="status">Загрузка учебных данных…</p></section>;
  }

  if (status !== "ready") {
    return (
      <section className="page-panel page-flow" aria-labelledby="education-recovery-heading">
        <h2 id="education-recovery-heading">Не удалось открыть учебные данные</h2>
        <p className="subject-form__error" role="alert">{message}</p>
        <div className="subject-form__actions">
          <button className="subject-button" type="button" disabled={replacing} onClick={restoreEducationData}>
            Повторить загрузку
          </button>
        </div>
        {status === "error" && <EducationDataControls recovery />}
      </section>
    );
  }

  return (
    <div className="page-flow">
      {!navigator.locks && (
        <p className="page-panel">Блокировка вкладок недоступна. Откройте приложение в одной вкладке, чтобы избежать перезаписи данных.</p>
      )}
      {saveStatus === "error" && (
        <section className="page-panel page-flow" aria-label="Ошибка сохранения">
          <p className="subject-form__error" role="alert">
            Не удалось записать данные в IndexedDB. Текущие данные доступны в приложении.
          </p>
          <div className="subject-form__actions">
            <button className="subject-button" type="button" disabled={replacing} onClick={retryEducationSave}>
              Повторить сохранение
            </button>
            <Link className="page-link" to="/settings">Управление данными</Link>
          </div>
        </section>
      )}
      <PlannerDay>{children}</PlannerDay>
    </div>
  );
}

export default EducationStorageGate;
