import type { CallToolResult } from "@modelcontextprotocol/server";

/**
 * A failure the model can act on: the message says what went wrong and what
 * to do next. It is returned as a tool result with isError, so the model reads
 * it and can recover, instead of the call failing as a protocol error.
 */
export class ToolInputError extends Error {}

/** A tool result that reports an error to the model. */
export function toolError(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/**
 * Runs a tool handler and turns anything it throws into a recoverable result.
 * A ToolInputError keeps its message. Anything else (KV unreachable, a bug) is
 * logged in full for us and reported to the model without internal details,
 * which could leak how the server works and don't help it recover.
 */
export async function safely(tool: string, run: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof ToolInputError) return toolError(err.message);
    console.error(JSON.stringify({ event: "tool_error", tool, error: err instanceof Error ? err.stack ?? err.message : String(err) }));
    return toolError(
      `${tool} failed because the notes store could not be reached. This is a temporary server problem, ` +
        "not a problem with the request: try the same call again in a moment, and if it keeps failing, " +
        "tell the user the notes service is unavailable right now.",
    );
  }
}
