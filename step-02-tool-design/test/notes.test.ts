import { describe, expect, it } from "vitest";
import type { Note, NoteSummary } from "../src/notes/schema";
import { callOk, callTool } from "./mcp";

describe("notes tools", () => {
  it("creates, reads, lists and deletes a note through KV", async () => {
    const created = await callOk<Note>("create_note", {
      title: "Call Ali Traders",
      body: "Ask why order 1042 is late.",
      category: "follow_up",
    });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.category).toBe("follow_up");

    const read = await callOk<Note>("get_note", { id: created.id });
    expect(read).toEqual(created);

    const listed = await callOk<{ notes: NoteSummary[] }>("list_notes", { limit: 50 });
    const summary = listed.notes.find((n) => n.id === created.id);
    expect(summary).toEqual({
      id: created.id,
      title: created.title,
      category: created.category,
      createdAt: created.createdAt,
    });

    expect(await callOk("delete_note", { id: created.id })).toEqual({ id: created.id, deleted: true });

    const after = await callTool(2, "get_note", { id: created.id });
    expect(after.result?.isError).toBe(true);
  });

  it("defaults the category to general", async () => {
    const note = await callOk<Note>("create_note", { title: "Plain note", body: "Nothing special." });
    expect(note.category).toBe("general");
  });

  it("pages through notes with a cursor", async () => {
    for (const t of ["Page A", "Page B", "Page C"]) {
      await callOk("create_note", { title: t, body: "x" });
    }
    const first = await callOk<{ notes: NoteSummary[]; nextCursor: string | null }>("list_notes", { limit: 2 });
    expect(first.notes).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();

    const second = await callOk<{ notes: NoteSummary[] }>("list_notes", { limit: 2, cursor: first.nextCursor });
    const firstIds = new Set(first.notes.map((n) => n.id));
    expect(second.notes.every((n) => !firstIds.has(n.id))).toBe(true);
  });
});
