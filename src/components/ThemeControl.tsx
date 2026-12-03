import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { changeTheme, useStudyStore } from "../stores/studyStore";
import type { Theme } from "../types";

const themes = [
  { value: "system", label: "Системная", Icon: Monitor },
  { value: "light", label: "Светлая", Icon: Sun },
  { value: "dark", label: "Тёмная", Icon: Moon },
] as const;
export default function ThemeControl() {
  const theme = useStudyStore((state) => state.theme);
  const [error, setError] = useState(false);

  function chooseTheme(value: Theme) {
    setError(!changeTheme(value));
  }

  return (
    <fieldset className="settings-section theme-control">
      <legend>Оформление</legend>
      <div className="theme-control__options">
        {themes.map(({ value, label, Icon }) => (
          <label key={value}>
            <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => chooseTheme(value)} />
            <span><Icon aria-hidden="true" />{label}</span>
          </label>
        ))}
      </div>
      {error && <p className="subject-form__error" role="alert">Не удалось сохранить оформление для следующего запуска.</p>}
    </fieldset>
  );
}
