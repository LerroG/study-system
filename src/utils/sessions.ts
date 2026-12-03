export function formatStudyTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} ч`, minutes && `${minutes} мин`, (seconds % 60 || !seconds) ? `${seconds % 60} с` : ""]
    .filter(Boolean).join(" ");
}

export function formatSessionClock(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
}

export function readDuration(form: FormData) {
  return Number(form.get("minutes")) * 60 + Number(form.get("seconds"));
}
