import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { appendMessage, deleteMessagingDb, listMessages, openMessagingDb } from "./mstore";

// Account deletion (TASK-15) clears this browser's messaging database.

const message = {
  peerId: "peer-1",
  direction: "in" as const,
  text: "hello",
  createdAt: "2026-12-13T00:00:00.000Z",
};

describe("deleteMessagingDb", () => {
  it("removes the history: a reopened database is empty", async () => {
    const name = "katarou-messaging-delete-1";
    const db = await openMessagingDb(name);
    await appendMessage(db, message);
    expect(await listMessages(db, "peer-1")).toHaveLength(1);
    db.close();

    expect(await deleteMessagingDb(name)).toBe("deleted");

    const reopened = await openMessagingDb(name);
    expect(await listMessages(reopened, "peer-1")).toHaveLength(0);
    reopened.close();
  });

  it("is not held up by another tab's open connection", async () => {
    const name = "katarou-messaging-delete-2";
    const thisTab = await openMessagingDb(name);
    await appendMessage(thisTab, message);
    thisTab.close();
    // Another tab still has it open; openMessagingDb() makes it let go.
    const otherTab = await openMessagingDb(name);

    expect(await deleteMessagingDb(name)).toBe("deleted");

    const reopened = await openMessagingDb(name);
    expect(await listMessages(reopened, "peer-1")).toHaveLength(0);
    reopened.close();
    otherTab.close();
  });

  it("does not wait for a connection that never lets go", async () => {
    const name = "katarou-messaging-delete-3";
    const stray = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    expect(await deleteMessagingDb(name)).toBe("pending");
    stray.close();
  });
});
