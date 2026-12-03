import { beforeEach, describe, expect, it, vi } from "vitest";
import { get, set, setMany } from "idb-keyval";
import { envelopeSchema, readStoredRecord, useStudySaveStatus, writeStudyRecord } from "./indexedDbStorage";

vi.mock("idb-keyval", () => ({
  createStore: vi.fn(), get: vi.fn(), set: vi.fn(), setMany: vi.fn(),
}));

describe("IndexedDB snapshots", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useStudySaveStatus.setState({ status: "idle" });
  });

  it("distinguishes a missing or invalid snapshot and retries a failed read", async () => {
    vi.mocked(get).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
    await expect(readStoredRecord()).rejects.toThrow("прочитать данные из IndexedDB");
    await expect(readStoredRecord()).resolves.toBeUndefined();
    expect(envelopeSchema.safeParse({ version: 5 }).success).toBe(false);
  });

  it("queues writes in order, recovers from an error and commits migration plus archive together", async () => {
    let finishFirst = () => {};
    vi.mocked(set).mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }))
      .mockRejectedValueOnce(new Error("quota"));
    vi.mocked(setMany).mockResolvedValueOnce(undefined);
    const legacy = { version: 5, state: { subjects: [], lessonNotes: ["original"] } };
    const fresh = { version: 6, state: { subjects: [] } };
    const first = writeStudyRecord(legacy);
    const failed = writeStudyRecord(fresh);
    const migrated = writeStudyRecord(fresh, legacy);
    expect(useStudySaveStatus.getState().status).toBe("saving");
    await Promise.resolve();
    expect(set).toHaveBeenCalledTimes(1);
    expect(setMany).not.toHaveBeenCalled();
    finishFirst();
    await first;
    await expect(failed).rejects.toThrow("записать данные в IndexedDB");
    await migrated;
    expect(setMany).toHaveBeenCalledWith([["education-before-v6", legacy], ["education", fresh]], undefined);
    expect(useStudySaveStatus.getState().status).toBe("saved");
  });
});
