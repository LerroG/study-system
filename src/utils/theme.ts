import type { Theme } from "../types";

export function getTheme(): Theme {
  const current = document.documentElement.dataset.theme;
  return current === "light" || current === "dark" ? current : "system";
}

export function applyTheme(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try {
    if (theme === "system") localStorage.removeItem("study-system-theme");
    else localStorage.setItem("study-system-theme", theme);
    return true;
  } catch {
    return false;
  }
}
