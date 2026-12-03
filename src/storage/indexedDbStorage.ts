import { createStore, get, set, setMany } from "idb-keyval";
import { create } from "zustand";
import { z } from "zod";
import { themeSchema } from "./schema";

const educationStorageKey = "education";
const legacyStorageKey = "education-before-v6";
const db = createStore("study-system", "education-snapshots");

export const envelopeSchema = z.object({ version: z.number().int(), state: z.unknown(), theme: themeSchema.optional() })
  .refine(({ state }) => state !== undefined, { path: ["state"], message: "В сохранённой записи нет снимка данных." });
export type StorageRecord = z.infer<typeof envelopeSchema>;

type SaveStatus = "idle" | "saving" | "saved" | "error";
export const useStudySaveStatus = create<{ status: SaveStatus }>()(() => ({ status: "idle" }));

let writeQueue = Promise.resolve();
let latestWrite = 0;

function enqueueWrite(write: () => Promise<void>): Promise<void> {
  const revision = ++latestWrite;
  const pending = writeQueue.then(write).catch(() => {
    throw new Error("Не удалось записать данные в IndexedDB.");
  });
  writeQueue = pending.catch(() => undefined);
  useStudySaveStatus.setState({ status: "saving" });

  function updateStatus(status: SaveStatus) {
    if (revision === latestWrite) useStudySaveStatus.setState({ status });
  }

  void pending.then(() => updateStatus("saved"), () => updateStatus("error"));
  return pending;
}

export async function readStoredRecord(legacy = false): Promise<unknown> {
  await writeQueue;
  try {
    return await get<unknown>(legacy ? legacyStorageKey : educationStorageKey, db);
  } catch {
    throw new Error("Не удалось прочитать данные из IndexedDB.");
  }
}

export function writeStudyRecord(record: StorageRecord, legacy?: StorageRecord): Promise<void> {
  return enqueueWrite(() => legacy
    ? setMany([[legacyStorageKey, legacy], [educationStorageKey, record]], db)
    : set(educationStorageKey, record, db));
}

export function acquireStorageLock(): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    void navigator.locks.request("study-system-education", { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      // Keep the lock until the document closes so a second tab cannot overwrite the snapshot.
      if (lock) return new Promise<void>(() => {});
    }).catch(reject);
  });
}
