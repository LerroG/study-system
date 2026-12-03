import { Pause, Play, SquareCheck, Timer } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { elapsedMs } from "../../core/sessions";
import { discardTimer, finishTimer, toggleTimer } from "../../stores/studyActions";
import { useStudyStore } from "../../stores/studyStore";
import type { ActiveTimer, Subject } from "../../types";
import StudyDialog from "../StudyDialog";
import SubjectName from "../SubjectName";
import { readDuration } from "../../utils/sessions";
import DurationFields from "../DurationFields";
import SessionClock from "./SessionClock";

function TimerControls({ timer, subject }: { timer: ActiveTimer; subject: Subject }) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [discarding, setDiscarding] = useState(false);
  const [correction, setCorrection] = useState<number | null>(null);
  const paused = timer.runningSince === null;

  function saveCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = finishTimer(timer.id, readDuration(new FormData(event.currentTarget)));
    if (message) setModalError(message);
    else setCorrection(null);
  }

  return (
    <section className="page-panel timer-panel" aria-label="Активный таймер">
      <div className="page-flow timer-panel__identity">
        <span className="timer-panel__label"><Timer aria-hidden="true" /> {paused ? "Таймер на паузе" : "Активный таймер"}</span>
        <h2><SubjectName subject={subject} /></h2>
      </div>
      <SessionClock session={timer} />
      <div className="subject-form__actions">
        <button className="subject-button" onClick={() => setError(toggleTimer(timer.id))}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />} {paused ? "Продолжить" : "Пауза"}
        </button>
        <button className="subject-button subject-button--primary" onClick={() => setError(finishTimer(timer.id))}>
          <SquareCheck aria-hidden="true" /> Завершить
        </button>
      </div>
      <div className="subject-form__actions timer-panel__secondary">
        <button className="text-button" onClick={() => { setModalError(""); setCorrection(Math.floor(elapsedMs(timer, Date.now()) / 1000)); }}>
          Уточнить время
        </button>
        <button className="text-button" onClick={() => setDiscarding(true)}>Отменить таймер</button>
      </div>
      {error && <p className="subject-form__error" role="alert">{error}</p>}
      {discarding && <StudyDialog title="Отменить таймер?" confirmLabel="Отменить таймер"
        onCancel={() => setDiscarding(false)} onConfirm={() => setError(discardTimer(timer.id))}>
        <p>Время текущего занятия будет сброшено.</p>
      </StudyDialog>}
      {correction !== null && <StudyDialog title="Уточнить время таймера" confirmLabel="Сохранить занятие" destructive={false}
        onCancel={() => setCorrection(null)} onConfirm={() => form.current?.requestSubmit()}>
        <form className="page-flow" ref={form} onSubmit={saveCorrection}>
          <DurationFields precise seconds={correction} />
          <button type="submit" hidden />
          {modalError && <p className="subject-form__error" role="alert">{modalError}</p>}
        </form>
      </StudyDialog>}
    </section>
  );
}

export default function ActiveSessionBanner() {
  const timer = useStudyStore((state) => state.data.activeTimer);
  const subjects = useStudyStore((state) => state.data.subjects);
  const subject = subjects.find((item) => item.id === timer?.subjectId);
  return timer && subject ? <TimerControls key={timer.id} timer={timer} subject={subject} /> : null;
}
