import { create } from "zustand";
import { getLocalDate } from "../core/planner/calendar";
import { emptyStudyData } from "../core/planner/defaults";
import { migrateStudyData, studySchemaVersion } from "../storage/migrations";
import { acquireStorageLock, envelopeSchema, readStoredRecord, writeStudyRecord } from "../storage/indexedDbStorage";
import type { StorageRecord } from "../storage/indexedDbStorage";
import { describeDataError } from "../storage/schema";
import type { StudyData, Theme } from "../types";
import { applyTheme, getTheme } from "../utils/theme";

interface StudyState {
  data: StudyData;
  status: "loading" | "ready" | "legacy" | "error" | "blocked";
  message: string;
  busy: boolean;
  legacy: StorageRecord | null;
  hasLegacyArchive: boolean;
  theme: Theme;
}

export const useStudyStore = create<StudyState>(() => ({
  data: emptyStudyData(), status: "loading", message: "", busy: false, legacy: null,
  hasLegacyArchive: false, theme: "system",
}));

let opening: Promise<void> | undefined;
let ownsStorage = false;

export function openStorage(): Promise<void> {
  if (opening) return opening;
  const { status, busy } = useStudyStore.getState();
  if (status === "ready" || busy) return Promise.resolve();

  useStudyStore.setState({ status: "loading", message: "", theme: getTheme() });
  opening = (async () => {
    if (!ownsStorage) {
      ownsStorage = await acquireStorageLock();
      if (!ownsStorage) {
        useStudyStore.setState({ status: "blocked", message: "Study System уже открыт в другой вкладке. Закройте её и повторите загрузку." });
        return;
      }
    }

    const record = await readStoredRecord();
    const hasLegacyArchive = (await readStoredRecord(true)) !== undefined;
    if (record !== undefined) {
      const envelope = envelopeSchema.parse(record);
      if (envelope.version >= 1 && envelope.version < studySchemaVersion) {
        useStudyStore.setState({ status: "legacy", legacy: envelope, hasLegacyArchive });
        return;
      }
      useStudyStore.setState({ data: migrateStudyData(envelope.state, envelope.version), legacy: null });
    }
    useStudyStore.setState({ status: "ready", hasLegacyArchive });
  })().catch((error: unknown) => {
    useStudyStore.setState({ status: "error", message: describeDataError(error, "Не удалось открыть локальные данные.") });
  }).finally(() => { opening = undefined; });
  return opening;
}

export function changeTheme(theme: Theme) {
  useStudyStore.setState({ theme });
  return applyTheme(theme);
}

export async function upgradeStorage() {
  const { legacy, theme, busy, status } = useStudyStore.getState();
  if (!legacy || busy || status !== "legacy" || !ownsStorage) return;
  useStudyStore.setState({ busy: true, message: "" });
  try {
    const data = migrateStudyData(legacy.state, legacy.version);
    await writeStudyRecord({ state: data, version: studySchemaVersion }, { ...legacy, theme: legacy.theme ?? theme });
    useStudyStore.setState({ data, status: "ready", legacy: null, hasLegacyArchive: true });
  } catch (error) {
    useStudyStore.setState({ message: describeDataError(error, "Не удалось обновить данные.") });
  } finally {
    useStudyStore.setState({ busy: false });
  }
}

export async function replaceData(data: StudyData, theme?: Theme) {
  const { busy, status, data: current } = useStudyStore.getState();
  if (!ownsStorage || busy || (status !== "ready" && status !== "error")) {
    throw new Error("Локальное хранилище сейчас недоступно.");
  }
  if (current.activeTimer) throw new Error("Сначала завершите активное занятие.");
  useStudyStore.setState({ busy: true });
  try {
    await writeStudyRecord({ state: data, version: studySchemaVersion });
    useStudyStore.setState({ data, status: "ready", legacy: null, message: "" });
    return theme === undefined || changeTheme(theme);
  } finally {
    useStudyStore.setState({ busy: false });
  }
}

export function retrySave() {
  const { data, status, busy } = useStudyStore.getState();
  if (status !== "ready" || busy) return;
  void writeStudyRecord({ state: data, version: studySchemaVersion }).catch(() => undefined);
}

type Change = (data: StudyData, now: Date, today: string) => Partial<StudyData> | string | undefined;

export function updateStudyData(change: Change): string {
  const { data, status, busy } = useStudyStore.getState();
  if (status !== "ready" || busy) return "Подождите, пока локальные данные станут доступны.";
  const now = new Date();
  const patch = change(data, now, getLocalDate(now));
  if (typeof patch === "string") return patch;
  if (patch) {
    const next = { ...data, ...patch };
    // Publish the paired state change as one snapshot and queue writes in user action order.
    void writeStudyRecord({ state: next, version: studySchemaVersion }).catch(() => undefined);
    useStudyStore.setState({ data: next });
  }
  return "";
}
