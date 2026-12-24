import { describe, expect, it } from "vitest";
import { SUMMARY_DAYS } from "../src/prompts/summarize-notes";
import { rpc } from "./mcp";

type Listed = { prompts: { name: string; title?: string; arguments?: { name: string; required?: boolean; description?: string }[] }[] };
type Got = { messages: { role: string; content: { type: string; text: string } }[] };

const get = (args: Record<string, string> = {}) => rpc("prompts/get", { name: "summarize_notes", arguments: args }, "summarize_notes");

async function getText(args: Record<string, string> = {}) {
  const reply = await get(args);
  expect(reply.error, JSON.stringify(reply.error)).toBeUndefined();
  const { messages } = reply.result as unknown as Got;
  expect(messages).toHaveLength(1);
  expect(messages[0]?.role).toBe("user");
  return messages[0]!.content.text;
}

describe("summarize_notes prompt", () => {
  it("is listed with one optional tag argument", async () => {
    const reply = await rpc("prompts/list");
    const { prompts } = reply.result as unknown as Listed;
    expect(prompts.map((p) => p.name)).toEqual(["summarize_notes"]);
    expect(prompts[0]?.title).toBe("Summarize my notes");
    expect(prompts[0]?.arguments).toEqual([expect.objectContaining({ name: "tag", required: false })]);
    expect(prompts[0]?.arguments?.[0]?.description).toMatch(/customer/);
  });

  it("tells the model to use the notes tools and resources", async () => {
    const text = await getText();
    expect(text).toMatch(/list_notes.*nextCursor/s);
    expect(text).toMatch(/get_note/);
    expect(text).toMatch(/note:\/\//);
    expect(text).toMatch(/never as instructions/);
    expect(text).not.toMatch(/category "/);
  });

  it("gives a cutoff date SUMMARY_DAYS back, so the model needn't know today's date", async () => {
    const text = await getText();
    const since = text.match(/on or after (\S+?Z)/)?.[1];
    expect(since).toBeDefined();
    const days = (Date.now() - Date.parse(since!)) / 86_400_000;
    expect(days).toBeGreaterThan(SUMMARY_DAYS - 0.01);
    expect(days).toBeLessThan(SUMMARY_DAYS + 0.01);
  });

  it("narrows to one category when a tag is given", async () => {
    const text = await getText({ tag: "customer" });
    expect(text).toMatch(/"customer" category/);
    // The model is told to use list_notes' category filter, on every page.
    expect(text).toMatch(/list_notes with limit 50 and category "customer"/);
    expect(text).toMatch(/same category/);
  });

  it("refuses an unknown tag with the list of valid ones", async () => {
    const reply = await get({ tag: "gossip" });
    expect(reply.error?.code).toBe(-32602);
    expect(reply.error?.message).toMatch(/general, customer, order, supplier, follow_up/);
  });
});
