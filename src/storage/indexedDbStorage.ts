import { createStore, del, get, set } from "idb-keyval";
import { create } from "zustand";
import type { PersistStorage } from "zustand/middleware";
import { z } from "zod";

export const educationStorageKey = "education";

const db = createStore("study-system", "education-snapshots");
const envelopeSchema = z.object({ version: z.number().int(), state: z.unknown() })
  .refine(({ state }) => state !== undefined, "В сохранённой записи нет снимка учебных данных");

type SaveStatus = "idle" | "saving" | "saved" | "error";
export const useEducationSaveStatus = create<{ status: SaveStatus }>()(() => ({ status: "idle" }));

let writeQueue = Promise.resolve();
let latestWrite = 0;

function enqueueWrite(write: () => Promise<void>): Promise<void> {
  const revision = ++latestWrite;
  const pending = writeQueue.then(write);
  writeQueue = pending.catch(() => undefined);
  useEducationSaveStatus.setState({ status: "saving" });

  function updateStatus(status: SaveStatus) {
    if (revision === latestWrite) useEducationSaveStatus.setState({ status });
  }

  void pending.then(() => updateStatus("saved"), () => updateStatus("error"));
  return pending;
}

export async function readStoredEducationRecord(name = educationStorageKey): Promise<unknown> {
  await writeQueue;
  try {
    return await get<unknown>(name, db);
  } catch {
    throw new Error("Не удалось прочитать данные из IndexedDB.");
  }
}

export const indexedDbStorage: PersistStorage<unknown, Promise<void>> = {
  async getItem(name) {
    const record = await readStoredEducationRecord(name);
    if (record === undefined) return null;

    return envelopeSchema.parse(record);
  },
  setItem(name, value) {
    return enqueueWrite(async () => {
      try {
        await set(name, value, db);
      } catch {
        throw new Error("Не удалось записать данные в IndexedDB.");
      }
    });
  },
  removeItem(name) {
    return enqueueWrite(async () => {
      try {
        await del(name, db);
      } catch {
        throw new Error("Не удалось удалить запись из IndexedDB.");
      }
    });
  },
};

export function acquireEducationStorageLock(): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);

  return new Promise((resolve, reject) => {
    void navigator.locks.request("study-system-education", { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      // Keep the lock until the document closes so a second tab cannot restore a stale snapshot.
      if (lock) return new Promise<void>(() => {});
    }).catch(reject);
  });
}
