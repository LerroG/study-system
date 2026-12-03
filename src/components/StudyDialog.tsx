import { useId, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

interface Props {
  title: string;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  busy?: boolean;
  destructive?: boolean;
}

export default function StudyDialog({ title, children, onCancel, onConfirm, confirmLabel = "Удалить", busy = false, destructive = true }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement;
    element.showModal();
    cancel.current?.focus();
    return () => {
      element.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
      else document.getElementById("main-content")?.focus();
    };
  }, []);

  return (
    <dialog ref={dialog} className="study-dialog" aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}>
      <div className="page-flow" aria-busy={busy}>
        <h2 id={id}>{title}</h2>
        {children}
        <div className="subject-form__actions study-dialog__actions">
          <button ref={cancel} className="subject-button" type="button" disabled={busy} onClick={onCancel}>Отмена</button>
          <button className={destructive ? "subject-button subject-button--destructive" : "subject-button subject-button--primary"} type="button" disabled={busy} onClick={onConfirm}>
            {busy ? "Сохранение…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
