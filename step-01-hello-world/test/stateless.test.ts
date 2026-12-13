import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const PROTOCOL_VERSION = "2026-07-28";

/**
 * Sends one tools/call to the Worker exactly as a 2026-07-28 client would:
 * no session and no initialize handshake. The protocol version and the
 * client's capabilities travel in every request's _meta, and the Mcp-Method
 * and Mcp-Name headers must agree with the body.
 */
async function callGreet(id: number, name: string) {
  return postMcp(
    {
      "mcp-protocol-version": PROTOCOL_VERSION,
      "mcp-method": "tools/call",
      "mcp-name": "greet",
    },
    {
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name: "greet",
        arguments: { name },
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    },
  );
}

/**
 * The same call from an older client (before 2026-07-28), which sends no
 * _meta envelope and no Mcp-Method header. The handler's default
 * legacy: "stateless" mode answers it by connecting a server to a fresh
 * transport for this one request, so a server shared between requests fails here.
 */
async function callGreetLegacy(id: number, name: string) {
  return postMcp(
    {},
    { jsonrpc: "2.0", id, method: "tools/call", params: { name: "greet", arguments: { name } } },
  );
}

async function postMcp(extraHeaders: Record<string, string>, body: unknown) {
  const response = await exports.default.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });

  expect(response.status).toBe(200);
  return parseJsonRpc(response);
}

/** The server may answer as plain JSON or as one Server-Sent Event; accept both. */
async function parseJsonRpc(response: Response) {
  const text = await response.text();
  const json = (response.headers.get("content-type") ?? "").includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice("data: ".length))
        .join("")
    : text;
  return JSON.parse(json) as {
    id: number;
    result?: { isError?: boolean; structuredContent?: { greeting?: string } };
    error?: { message: string };
  };
}

type Reply = Awaited<ReturnType<typeof parseJsonRpc>>;

/** Every reply answers its own request and greets only its own name. */
function expectEachReplyHasItsOwnName(names: string[], replies: Reply[]) {
  replies.forEach((reply, i) => {
    const ownName = names[i]!;
    expect(reply.error).toBeUndefined();
    expect(reply.id).toBe(i + 1);
    expect(reply.result?.isError).not.toBe(true);

    const greeting = reply.result?.structuredContent?.greeting ?? "";
    expect(greeting).toContain(ownName);

    // No other caller's name may appear in this reply. Check with a word
    // boundary, so "Customer 1" does not match inside "Customer 12".
    for (const other of names) {
      if (other === ownName) continue;
      expect(greeting).not.toMatch(new RegExp(`\\b${other}\\b`));
    }
  });
}

const names = Array.from({ length: 20 }, (_, i) => `Customer ${i + 1}`);

describe("stateless MCP server", () => {
  // Each test fires all 20 calls at once, so they overlap inside the same Worker isolate.
  it("keeps 20 concurrent greet calls apart (2026-07-28 clients)", async () => {
    const replies = await Promise.all(names.map((name, i) => callGreet(i + 1, name)));
    expectEachReplyHasItsOwnName(names, replies);
  });

  it("keeps 20 concurrent greet calls apart (older clients)", async () => {
    const replies = await Promise.all(names.map((name, i) => callGreetLegacy(i + 1, name)));
    expectEachReplyHasItsOwnName(names, replies);
  });
});
