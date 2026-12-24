import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { safely, ToolInputError } from "../src/errors";
import { callTool } from "./mcp";

const missingId = "00000000-0000-4000-8000-000000000000";

/** Calls a tool and expects a recoverable error: a result with isError, never a protocol error. */
async function expectToolError(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await callTool(1, tool, args);
  expect(reply.error, `${tool} should answer with a tool result, not a protocol error`).toBeUndefined();
  expect(reply.result?.isError, JSON.stringify(reply.result)).toBe(true);
  return reply.result?.content?.[0]?.text ?? "";
}

describe("errors the model can act on", () => {
  it("names list_notes as the next step when a note isn't found", async () => {
    expect(await expectToolError("get_note", { id: missingId })).toMatch(/No note has the ID .*list_notes/);
    expect(await expectToolError("delete_note", { id: missingId })).toMatch(/nothing was deleted.*list_notes/);
  });

  it("explains invalid input and how to fix it", async () => {
    const cases: [string, Record<string, unknown>, RegExp][] = [
      ["get_note", {}, /note ID is required.*list_notes/],
      ["get_note", { id: "abc" }, /UUID exactly as returned by list_notes/],
      ["delete_note", { id: 42 }, /note ID is required/],
      ["create_note", { body: "x" }, /title is required/],
      ["create_note", { title: "t" }, /body is required/],
      ["create_note", { title: "", body: "x" }, /Title must not be empty/],
      ["create_note", { title: "t".repeat(121), body: "x" }, /120 characters or fewer\. Shorten it/],
      ["create_note", { title: "t", body: "b".repeat(5001) }, /5,000 characters or fewer/],
      ["create_note", { title: "t", body: "x", category: "gossip" }, /one of: general, customer, order, supplier, follow_up/],
      ["list_notes", { limit: 500 }, /at most 50.*nextCursor/],
      ["list_notes", { limit: 0 }, /at least 1/],
      ["list_notes", { limit: 2.5 }, /whole number/],
      ["list_notes", { cursor: "" }, /Leave it out/],
      ["list_notes", { category: "gossip" }, /one of: general, customer, order, supplier, follow_up/],
    ];
    for (const [tool, args, message] of cases) {
      expect(await expectToolError(tool, args), `${tool} ${JSON.stringify(args).slice(0, 40)}`).toMatch(message);
    }
  });

  it("says how to start over when a cursor leads nowhere", async () => {
    const reply = await callTool(1, "list_notes", { cursor: "not-a-real-cursor" });
    expect(reply.result?.content?.[0]?.text).toMatch(/without a cursor/);
  });

  it("reports a damaged note without leaking the parser error, and lets it be deleted", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    await env.NOTES.put(`note:${id}`, "not json at all");

    const text = await expectToolError("get_note", { id });
    expect(text).toMatch(/damaged.*delete_note/);
    expect(text).not.toMatch(/JSON|Unexpected token/);

    const deleted = await callTool(2, "delete_note", { id });
    expect(deleted.result?.isError).not.toBe(true);
  });
});

describe("safely", () => {
  it("turns an unexpected failure into a retryable tool error without internals", async () => {
    const result = await safely("list_notes", () => Promise.reject(new Error("KV GET failed: 503 internal xyz")));
    const text = (result.content[0] as { text: string }).text;
    expect(result.isError).toBe(true);
    expect(text).toMatch(/try the same call again/);
    expect(text).not.toMatch(/503|xyz/);
  });

  it("passes a ToolInputError's message through unchanged", async () => {
    const result = await safely("get_note", () => Promise.reject(new ToolInputError("Use list_notes.")));
    expect(result).toEqual({ isError: true, content: [{ type: "text", text: "Use list_notes." }] });
  });
});
