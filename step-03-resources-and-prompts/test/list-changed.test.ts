import { beforeEach, describe, expect, it } from "vitest";
import type { Note } from "../src/notes/schema";
import { createNotesHandler } from "../src/handler";
import { meta, PROTOCOL_VERSION, type Reply } from "./mcp";

// A fresh handler built exactly as src/index.ts builds the Worker's one. The
// stream and the tool calls all go through it: the test runner can't serve a
// second request through exports.default while a stream from it is open.
let handler: ReturnType<typeof createNotesHandler>;

function post(method: string, id: number, params: Record<string, unknown>, name?: string) {
  return handler.fetch(
    new Request("http://example.com/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": method,
        ...(name ? { "mcp-name": name } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta() } }),
    }),
  );
}

async function call(name: string, args: Record<string, unknown>): Promise<Reply> {
  const response = await post("tools/call", 1, { name, arguments: args }, name);
  const text = await response.text();
  const json = text.includes("data: ") ? text.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("") : text;
  return JSON.parse(json) as Reply;
}

async function callOk<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const reply = await call(name, args);
  expect(reply.result?.isError, JSON.stringify(reply)).not.toBe(true);
  return reply.result?.structuredContent as T;
}

/**
 * Opens a subscriptions/listen stream asking only for resource list changes,
 * the same request as the first curl command in NOTES.md, and returns a
 * function that waits for the next message with a given method.
 */
async function listen() {
  const response = await post("subscriptions/listen", 7, { notifications: { resourcesListChanged: true } });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const received: { method?: string; params?: Record<string, unknown> }[] = [];

  async function next(method: string) {
    const deadline = Date.now() + 2000;
    for (;;) {
      const found = received.findIndex((m) => m.method === method);
      if (found >= 0) return received.splice(0, found + 1).at(-1)!;
      if (Date.now() > deadline) throw new Error(`no ${method} within 2 seconds`);
      const { value, done } = await reader.read();
      if (done) throw new Error(`stream ended before ${method}`);
      buffer += decoder.decode(value, { stream: true });
      // SSE events end with a blank line; each data: line holds one JSON-RPC message.
      const events = buffer.split("\n\n");
      buffer = events.pop()!;
      for (const event of events) {
        const data = event.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("");
        if (data) received.push(JSON.parse(data));
      }
    }
  }
  return { next, close: () => reader.cancel() };
}

describe("resources list-changed notification", () => {
  beforeEach(() => {
    handler = createNotesHandler();
  });

  it("reaches an open listen stream when a note is created and when it is deleted", async () => {
    const stream = await listen();
    try {
      const ack = await stream.next("notifications/subscriptions/acknowledged");
      expect(ack.params?.notifications).toEqual({ resourcesListChanged: true });

      const note = await callOk<Note>("create_note", { title: "Watched", body: "x" });
      const changed = await stream.next("notifications/resources/list_changed");
      expect((changed.params?._meta as Record<string, unknown>)["io.modelcontextprotocol/subscriptionId"]).toBe(7);

      await callOk("delete_note", { id: note.id });
      await stream.next("notifications/resources/list_changed");
    } finally {
      await stream.close();
    }
  });

  it("stays quiet when a delete finds no note", async () => {
    const stream = await listen();
    try {
      await stream.next("notifications/subscriptions/acknowledged");
      const reply = await call("delete_note", { id: "00000000-0000-4000-8000-000000000000" });
      expect(reply.result?.isError).toBe(true);
      // A real change afterwards must be the first list_changed we see.
      await callOk("create_note", { title: "After the miss", body: "x" });
      await stream.next("notifications/resources/list_changed");
      // Had the failed delete notified too, a second one would be waiting now.
      await expect(Promise.race([stream.next("notifications/resources/list_changed"), new Promise((r) => setTimeout(() => r("quiet"), 300))])).resolves.toBe("quiet");
    } finally {
      await stream.close();
    }
  });
});
