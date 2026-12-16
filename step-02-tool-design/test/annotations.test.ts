import { describe, expect, it } from "vitest";
import { callTool, listTools } from "./mcp";

// What a host sees in tools/list decides whether it asks the user before a call.
const expected = {
  list_notes: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  get_note: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  create_note: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  delete_note: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
};

describe("tool annotations and structured output", () => {
  it("lists exactly the four notes tools, each with a title, output schema and all four hints", async () => {
    const tools = await listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(expected).sort());
    for (const tool of tools) {
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.outputSchema?.type, tool.name).toBe("object");
      expect(tool.annotations, tool.name).toMatchObject(expected[tool.name as keyof typeof expected]);
    }
  });

  it("returns a short text summary beside the structured result", async () => {
    const created = await callTool(1, "create_note", { title: "Summary check", body: "x" });
    const text = created.result?.content?.[0]?.text ?? "";
    expect(created.result?.structuredContent?.title).toBe("Summary check");
    expect(text).toContain("Summary check");
    expect(text.length).toBeLessThan(200);
  });
});
