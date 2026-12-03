import EducationDataControls from "../components/EducationDataControls";
import TeachingInstructionsForm from "../components/assistant/TeachingInstructionsForm";
import CurriculumLinks from "../components/curriculum/CurriculumLinks";
import PlannerSettingsForm from "../components/planner/PlannerSettingsForm";
import { useEducationSaveStatus } from "../storage/indexedDbStorage";
import { educationSchemaVersion } from "../storage/migrations";
import { useEducationStore } from "../stores/educationStore";
import "./SettingsPage.css";

const saveLabels = {
  idle: "Без изменений",
  saving: "Сохранение…",
  saved: "Сохранено",
  error: "Ошибка сохранения",
};

function SettingsPage() {
  const subjects = useEducationStore((state) => state.subjects.length);
  const courses = useEducationStore((state) => state.courses.length);
  const modules = useEducationStore((state) => state.modules.length);
  const lessons = useEducationStore((state) => state.lessons.length);
  const saveStatus = useEducationSaveStatus((state) => state.status);

  return (
    <section className="settings-page" aria-labelledby="settings-heading">
      <h2 id="settings-heading">Настройки</h2>

      <PlannerSettingsForm />
      <TeachingInstructionsForm scope={{ type: "global" }} />

      <section className="settings-section" aria-labelledby="settings-curriculum-heading">
        <h3 id="settings-curriculum-heading">Обмен учебными программами</h3>
        <CurriculumLinks />
      </section>

      <section className="settings-section" aria-labelledby="settings-storage-heading">
        <h3 id="settings-storage-heading">Локальное хранилище</h3>
        <div className="settings-storage">
          <div className="settings-storage__details">
            <span className="settings-storage__icon" aria-hidden="true" />
            <div>
              <p><strong>IndexedDB</strong></p>
              <p className="settings-description">Версия структуры данных {educationSchemaVersion}</p>
            </div>
          </div>
          <p className={`settings-save-status settings-save-status--${saveStatus}`} role="status">
            {saveLabels[saveStatus]}
          </p>
        </div>
        <dl className="settings-counts">
          <div><dt>Направления</dt><dd>{subjects}</dd></div>
          <div><dt>Программы</dt><dd>{courses}</dd></div>
          <div><dt>Блоки</dt><dd>{modules}</dd></div>
          <div><dt>Уроки</dt><dd>{lessons}</dd></div>
        </dl>
      </section>

      <EducationDataControls />
    </section>
  );
}

export default SettingsPage;
