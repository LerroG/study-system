import { beforeEach, describe, expect, it, vi } from "vitest";
import { del, get, set } from "idb-keyval";
import { educationStorageKey, indexedDbStorage, useEducationSaveStatus } from "./indexedDbStorage";

vi.mock("idb-keyval", () => ({
  createStore: vi.fn(),
  del: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
}));

describe("IndexedDB adapter", () => {
  const name = educationStorageKey;

  beforeEach(() => {
    vi.resetAllMocks();
    useEducationSaveStatus.setState({ status: "idle" });
  });

  it("distinguishes a missing record, an empty snapshot and a broken envelope", async () => {
    const snapshot = { state: { subjects: [], courses: [], modules: [], lessons: [] }, version: 1 };
    vi.mocked(get).mockResolvedValueOnce(undefined).mockResolvedValueOnce(snapshot).mockResolvedValueOnce({ version: 1 });
    await expect(indexedDbStorage.getItem(name)).resolves.toBeNull();
    await expect(indexedDbStorage.getItem(name)).resolves.toEqual(snapshot);
    await expect(indexedDbStorage.getItem(name)).rejects.toMatchObject({
      issues: [expect.objectContaining({ path: ["state"] })],
    });
    expect(set).not.toHaveBeenCalled();
  });

  it("reports read failures and retries", async () => {
    vi.mocked(get).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
    await expect(indexedDbStorage.getItem(name)).rejects.toThrow("прочитать данные из IndexedDB");
    await expect(indexedDbStorage.getItem(name)).resolves.toBeNull();
  });

  it("runs all writes in order and recovers the queue when a write fails", async () => {
    let finishFirstWrite: () => void = () => {};
    vi.mocked(set)
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirstWrite = resolve; }))
      .mockRejectedValueOnce(new Error("quota"))
      .mockResolvedValueOnce(undefined);
    vi.mocked(del).mockResolvedValueOnce(undefined);
    const first = indexedDbStorage.setItem(name, { version: 1, state: "first" });
    const failed = indexedDbStorage.setItem(name, { version: 1, state: "failed" });
    const second = indexedDbStorage.setItem(name, { version: 1, state: "second" });
    const deleted = indexedDbStorage.removeItem(name);

    expect(useEducationSaveStatus.getState().status).toBe("saving");
    await Promise.resolve();
    expect(set).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
    finishFirstWrite();
    await first;
    expect(useEducationSaveStatus.getState().status).toBe("saving");
    await expect(failed).rejects.toThrow("записать данные в IndexedDB");
    await second;
    await deleted;
    expect(vi.mocked(set).mock.calls.map(([, value]) => value.state)).toEqual(["first", "failed", "second"]);
    expect(vi.mocked(del).mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(set).mock.invocationCallOrder[2]);
    expect(useEducationSaveStatus.getState().status).toBe("saved");
  });

  it("reports save success only after the transaction finishes", async () => {
    vi.mocked(set).mockRejectedValueOnce(new Error("quota")).mockResolvedValueOnce(undefined);
    const value = { version: 1, state: {} };
    await expect(indexedDbStorage.setItem(name, value)).rejects.toThrow();
    expect(useEducationSaveStatus.getState().status).toBe("error");
    const retry = indexedDbStorage.setItem(name, value);
    expect(useEducationSaveStatus.getState().status).toBe("saving");
    await retry;
    expect(useEducationSaveStatus.getState().status).toBe("saved");
  });
});
