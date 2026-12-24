import { exports } from "cloudflare:workers";
import { expect } from "vitest";

export const PROTOCOL_VERSION = "2026-07-28";

export type ToolResult = {
  isError?: boolean;
  content?: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
};
export type Reply = { id: number; result?: ToolResult; error?: { code: number; message: string } };

/**
 * Sends one tools/call to the Worker exactly as a 2026-07-28 client would:
 * no session and no initialize handshake. The protocol version and the
 * client's capabilities travel in every request's _meta, and the Mcp-Method
 * and Mcp-Name headers must agree with the body.
 */
export function callTool(id: number, name: string, args: Record<string, unknown>) {
  return postMcp(
    { "mcp-protocol-version": PROTOCOL_VERSION, "mcp-method": "tools/call", "mcp-name": name },
    {
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name,
        arguments: args,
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
export function callToolLegacy(id: number, name: string, args: Record<string, unknown>) {
  return postMcp({}, { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
}

export type ListedTool = {
  name: string;
  title?: string;
  description?: string;
  outputSchema?: { type: string };
  annotations?: Record<string, boolean>;
};

/** Asks the Worker for its tool list, as a client does before showing tools to the model. */
export async function listTools(): Promise<ListedTool[]> {
  const reply = await postMcp(
    { "mcp-protocol-version": PROTOCOL_VERSION, "mcp-method": "tools/list" },
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    },
  );
  expect(reply.error).toBeUndefined();
  return (reply.result as unknown as { tools: ListedTool[] }).tools;
}

/** Calls a tool and checks it succeeded, returning its structured result. */
export async function callOk<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const reply = await callTool(1, name, args);
  expect(reply.error).toBeUndefined();
  expect(reply.result?.isError, JSON.stringify(reply.result)).not.toBe(true);
  return reply.result?.structuredContent as T;
}

/**
 * Sends any 2026-07-28 request (resources/list, resources/read, ...). `name`
 * fills the Mcp-Name header, which the spec requires for methods that name
 * their target: params.uri for resources/read, params.name for prompts/get.
 */
export function rpc(method: string, params: Record<string, unknown> = {}, name?: string): Promise<Reply> {
  return postMcp(
    { "mcp-protocol-version": PROTOCOL_VERSION, "mcp-method": method, ...(name ? { "mcp-name": name } : {}) },
    { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta() } },
  );
}

/** The _meta every 2026-07-28 request carries in place of the old initialize handshake. */
export function meta() {
  return {
    "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
    "io.modelcontextprotocol/clientCapabilities": {},
  };
}

async function postMcp(extraHeaders: Record<string, string>, body: unknown): Promise<Reply> {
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
async function parseJsonRpc(response: Response): Promise<Reply> {
  const text = await response.text();
  const json = (response.headers.get("content-type") ?? "").includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice("data: ".length))
        .join("")
    : text;
  return JSON.parse(json) as Reply;
}
