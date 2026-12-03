import { useState } from "react";
import { downloadText } from "../../utils/download";

export default function MarkdownExport({ contents, filename }: { contents: string; filename: string }) {
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  return (
    <>
      <div className="entity-actions">
        <button type="button" className="subject-button" onClick={() => downloadText(contents, filename, "text/markdown;charset=utf-8")}>
          Скачать Markdown
        </button>
        <button type="button" className="subject-button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(contents);
            setFeedback({ message: "Markdown скопирован." });
          } catch {
            setFeedback({ message: "Не удалось скопировать Markdown.", error: true });
          }
        }}>Скопировать Markdown</button>
      </div>
      {feedback && <p className={feedback.error ? "subject-form__error" : undefined} role={feedback.error ? "alert" : "status"}>
        {feedback.message}
      </p>}
    </>
  );
}
