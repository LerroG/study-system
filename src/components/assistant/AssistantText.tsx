import { useRef, useState } from "react";
import { downloadText } from "../../utils/download";

export default function AssistantText({ label, text, filename }: { label: string; text: string; filename?: string }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("Текст скопирован.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback("Текст выделен. Скопируйте его вручную.");
    }
  }

  return (
    <div className="page-flow">
      <label className="subject-form__field">{label}
        <textarea rows={filename ? 12 : 5} readOnly value={text} ref={input} />
      </label>
      <div className="entity-actions">
        <button className="subject-button" type="button" onClick={copy}>{filename ? "Скопировать запрос" : "Скопировать инструкцию"}</button>
        {filename && <button className="subject-button" type="button" onClick={() => downloadText(text, filename, "text/plain;charset=utf-8")}>
          Скачать TXT
        </button>}
      </div>
      {feedback && <p role="status">{feedback}</p>}
    </div>
  );
}
