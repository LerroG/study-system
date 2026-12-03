export default function DurationFields({ seconds = 0, precise = false }: { seconds?: number; precise?: boolean }) {
  return (
    <div className="compact-fields">
      <label className="subject-form__field">Минуты
        <input type="number" name="minutes" min={precise ? 0 : 1} step={1} required defaultValue={precise ? Math.floor(seconds / 60) : ""} />
      </label>
      {precise && <label className="subject-form__field">Секунды
        <input type="number" name="seconds" min={0} max={59} step={1} required defaultValue={seconds % 60} />
      </label>}
    </div>
  );
}
