import { describe, expect, it } from "vitest";
import type { Note } from "../src/notes/schema";
import { callOk, rpc } from "./mcp";

type Listed = { resources: { uri: string; title?: string; mimeType?: string }[]; nextCursor?: string };
type Read = { contents: { uri: string; mimeType?: string; text?: string }[] };

const list = async (cursor?: string) => {
  const reply = await rpc("resources/list", cursor ? { cursor } : {});
  expect(reply.error).toBeUndefined();
  return reply.result as unknown as Listed;
};
const read = (uri: string) => rpc("resources/read", { uri }, uri);

describe("notes as resources", () => {
  it("lists the note:// template", async () => {
    const reply = await rpc("resources/templates/list");
    const templates = (reply.result as unknown as { resourceTemplates: { uriTemplate: string }[] }).resourceTemplates;
    expect(templates.map((t) => t.uriTemplate)).toEqual(["note://{id}"]);
  });

  it("lists a new note as a resource and reads its text back", async () => {
    const note = await callOk<Note>("create_note", { title: "Ali Traders", body: "Order 1042 ships Friday.", category: "customer" });
    const uri = `note://${note.id}`;

    const listed = await list();
    expect(listed.resources.find((r) => r.uri === uri)).toMatchObject({ title: "Ali Traders", mimeType: "text/plain" });

    const reply = await read(uri);
    expect(reply.error).toBeUndefined();
    const contents = (reply.result as unknown as Read).contents;
    expect(contents).toHaveLength(1);
    expect(contents[0]).toMatchObject({ uri, mimeType: "text/plain" });
    expect(contents[0]?.text).toContain("Ali Traders [customer]");
    expect(contents[0]?.text).toContain("Order 1042 ships Friday.");
  });

  it("drops a deleted note from the list, and reading it is an error, not empty contents", async () => {
    const note = await callOk<Note>("create_note", { title: "Temporary", body: "x" });
    await callOk("delete_note", { id: note.id });
    const uri = `note://${note.id}`;

    expect((await list()).resources.some((r) => r.uri === uri)).toBe(false);
    const reply = await read(uri);
    expect(reply.error?.code).toBe(-32602);
    expect(reply.error?.message).toMatch(/No note exists.*resources\/list/);
  });

  it("rejects a note URI whose ID isn't a note ID", async () => {
    const reply = await read("note://not-a-uuid");
    expect(reply.error?.code).toBe(-32602);
    expect(reply.error?.message).toMatch(/not a note URI/);
  });

  it("pages the list with a cursor, 50 notes at a time", async () => {
    // Start from whatever earlier tests left, then add enough for two pages.
    for (let i = 0; i < 55; i++) await callOk("create_note", { title: `Paged ${i}`, body: "x" });

    const seen = new Set<string>();
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await list(cursor);
      expect(page.resources.length).toBeLessThanOrEqual(50);
      for (const r of page.resources) {
        expect(seen.has(r.uri), "a note appears on two pages").toBe(false);
        seen.add(r.uri);
      }
      cursor = page.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBeGreaterThanOrEqual(2);
    expect([...seen].filter((u) => u.startsWith("note://")).length).toBeGreaterThanOrEqual(55);
  });

  it("never returns notes for a cursor it didn't issue", async () => {
    // Deployed KV rejects the cursor (answered as -32602, start again without
    // a cursor); the local KV used in tests returns an empty page instead.
    const reply = await rpc("resources/list", { cursor: "made-up" });
    if (reply.error) {
      expect(reply.error.code).toBe(-32602);
      expect(reply.error.message).toMatch(/without a cursor/);
    } else {
      expect((reply.result as unknown as Listed).resources).toEqual([]);
    }
  });
});
