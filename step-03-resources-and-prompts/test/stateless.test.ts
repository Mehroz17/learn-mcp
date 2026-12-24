import { describe, expect, it } from "vitest";
import { callTool, callToolLegacy, type Reply } from "./mcp";

/** Every reply answers its own request and holds only its own note's title. */
function expectEachReplyHasItsOwnTitle(titles: string[], replies: Reply[]) {
  replies.forEach((reply, i) => {
    const ownTitle = titles[i]!;
    expect(reply.error).toBeUndefined();
    expect(reply.id).toBe(i + 1);
    expect(reply.result?.isError).not.toBe(true);

    const title = String(reply.result?.structuredContent?.title ?? "");
    expect(title).toBe(ownTitle);

    // No other caller's title may appear in this reply's text. Check with a word
    // boundary, so "Customer 1" does not match inside "Customer 12".
    const text = reply.result?.content?.[0]?.text ?? "";
    for (const other of titles) {
      if (other === ownTitle) continue;
      expect(text).not.toMatch(new RegExp(`\\b${other}\\b`));
    }
  });
}

const titles = Array.from({ length: 20 }, (_, i) => `Customer ${i + 1}`);
const args = (title: string) => ({ title, body: `Notes about ${title}.`, category: "customer" });

describe("stateless MCP server", () => {
  // Each test fires all 20 calls at once, so they overlap inside the same Worker isolate.
  it("keeps 20 concurrent create_note calls apart (2026-07-28 clients)", async () => {
    const replies = await Promise.all(titles.map((t, i) => callTool(i + 1, "create_note", args(t))));
    expectEachReplyHasItsOwnTitle(titles, replies);
  });

  it("keeps 20 concurrent create_note calls apart (older clients)", async () => {
    const replies = await Promise.all(titles.map((t, i) => callToolLegacy(i + 1, "create_note", args(t))));
    expectEachReplyHasItsOwnTitle(titles, replies);
  });
});
