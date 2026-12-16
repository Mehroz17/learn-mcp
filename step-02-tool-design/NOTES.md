Live MCP URL: https://learn-mcp-step-02.aiquest09.workers.dev/mcp

# Step 02 notes: Tool design

Step 2 starts from a copy of my step 1 server. It deploys as its own Worker, `learn-mcp-step-02`, so step 1 stays live while it is graded. In this step the demo tools become a notes toolset stored in Workers KV.

## How to run, test and deploy

Run these from inside `step-02-tool-design/`.

| Command | What it does |
|---|---|
| `npm install` | Installs the pinned dependencies from `package-lock.json` |
| `npm run dev` | Runs the Worker locally with `cf dev` |
| `npm run typecheck` | Generates Workers types (`cf workers types`, into `.cloudflare/types`), then type-checks `src/` and `test/` with TypeScript 7. Emits nothing |
| `npm test` | Runs the Vitest tests inside the real Workers runtime |
| `npm run deploy` | Builds with Cloudflare's Vite plugin and deploys as `learn-mcp-step-02` (`cf deploy`) |

Before deploying, run `npm run typecheck` and `npm test`; both must pass. `npm run deploy` doesn't run them for you.

To check the live server from the command line:

```bash
npx @modelcontextprotocol/inspector --cli https://learn-mcp-step-02.aiquest09.workers.dev/mcp --transport http --method tools/list
```

## What I did, step by step

### 1. Copied step 1 into step 2

Following "Copying a step" in `AGENTS.md`, Claude listed the plan before creating anything, then:

- **Copied** only source and config: `src/`, `test/`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `wrangler.jsonc`, `worker-configuration.d.ts`.
- **Skipped** the bootcamp's `README.md` (it must not change), my step 1 `NOTES.md`, the screenshots, `.wrangler/` and `node_modules/`.
- **Renamed** `learn-mcp-step-01` to `learn-mcp-step-02` in the Worker name, `package.json`, `package-lock.json` and the server name in `src/server.ts`.
- **Created no resources.** Step 2's KV namespace comes with the notes tools.

I committed `NOTES.md` from step 1 first, then the plain copy ("step-02: copy step-01 code"). `cf migrate` refuses to run while `git status` shows changes.

Lesson: `git add step-02-tool-design` failed with "pathspec did not match any files" because my terminal wasn't in the repo root. A relative path only works from the folder it is relative to, so run Git from `learn-mcp/` (check with `pwd`).

### 2. Moved from Wrangler to the Cloudflare CLI and Vite

My step 1 was built with `wrangler.jsonc`, before the bootcamp moved to `cf`, so the copy was converted:

1. `cf migrate --dry-run` showed it would change only `cloudflare.config.ts`, `package.json` and `package-lock.json`. Then `cf migrate` did it.
2. `cf migrate` keeps Wrangler's bundler for a plain Worker, so Claude moved the step to Cloudflare's Vite plugin: installed `@cloudflare/vite-plugin` 2 and `vite`, added `vite.config.ts`, and removed `wrangler`.
3. Scripts changed from `wrangler` to `cf` (`cf dev`, `cf deploy`, `cf workers types`).
4. `vitest.config.ts` now uses `cloudflareTest({ config: true })`, so the tests read `cloudflare.config.ts`.
5. Deleted `wrangler.jsonc` and `worker-configuration.d.ts`. Types are now generated into `.cloudflare/types` (git-ignored).
6. Set `compatibilityDate` to 2026-12-16 (UTC, the day this step was created).

One problem and its fix: after the switch, the typecheck failed with `'exports.default' is possibly 'undefined'` in the test. The generated types only know the Worker's exports when `cloudflare.config.ts` **imports** the entry module instead of naming its path as a string:

```ts
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };
// ...
worker: { name: "learn-mcp-step-02", entrypoint, ... }
```

Importing a `.ts` path needs `"allowImportingTsExtensions": true` in `tsconfig.json`, which is fine because `tsc` only checks and emits nothing.

Result: the typecheck passed, both tests passed, and a local `cf build` showed "Delegating to vite build". Nothing deployed.

### 3. Reviewed how the tools are defined today

The server still has step 1's two tools. `src/server.ts` builds a new `McpServer` for every request, and each tool file exports a `register…(server)` function.

| Part | `greet` | `get_time` |
|---|---|---|
| Input | `name`: trimmed, 1 to 100 characters | optional `timezone`: trimmed, at most 64 characters, checked as a real IANA zone, UTC if left out |
| Output | `{ greeting }` | `{ timezone, iso, localTime }` |
| Description | Says when to use it, and that it doesn't send the greeting anywhere | Says to convert a place to its IANA name, and why it falls back to UTC |
| `readOnlyHint` | true | true |
| `destructiveHint` | false | false |
| `idempotentHint` | **true** | **false** |
| `openWorldHint` | false | false |

Both tools return a readable text line in `content` and typed `structuredContent` that matches their `outputSchema`. Neither has an error path yet: the schema rejects bad input before the handler runs.

## What "greet is idempotent" means

A tool is **idempotent** when calling it several times with the same input has the same effect as calling it once. So it is safe to retry.

- `greet` with `name: "Aisha"` always returns "Hello, Aisha! Welcome to Stockroom's MCP server." and changes nothing. Call it once or ten times and the result is the same, so `idempotentHint: true`.
- `get_time` is **not** idempotent, even though it is also read-only, because its answer changes every second. Same input, different result.

Why it matters: `idempotentHint` tells the host whether it **may retry** a call that failed on a network error. Retrying an idempotent tool can't do harm. Retrying a non-idempotent one could, for example by creating a second note.

Read-only and idempotent are different questions:

- **Read-only** asks: does it change anything?
- **Idempotent** asks: does repeating it cause anything extra?

Looking ahead to the notes tools:

| Tool | Read-only? | Idempotent? | Why |
|---|---|---|---|
| `list_notes`, `get_note` | yes | yes | They change nothing, and the same call gives the same answer while the notes don't change |
| `create_note` | no | no | Each call makes **another** note with a new ID |
| `delete_note` | no (and destructive) | yes | Deleting the same note twice leaves the same end state: it is gone |

## What makes a well-designed MCP tool

From the `build-mcp-server` skill (`.claude/skills/build-mcp-server/references/tool-design.md`):

1. **The description is the contract.** Say what the tool does, what it returns and what it doesn't do, and point to a similar tool when that one is the right choice.
2. **Tight schemas.** Use regexes for IDs, bounded integers with defaults, enums for choices, and a `.describe()` on every parameter.
3. **Useful results.** Return the IDs needed for the next call, short confirmations for changes, and say when a long list was cut short. A bare "ok" is not enough.
4. **Structured output.** Use `outputSchema` with `structuredContent`, and keep a text fallback.
5. **Errors as results.** Return `isError: true` with a next step ("Note not found. Use `list_notes` to find valid IDs."), not a crash.
6. **Annotations.** Set `readOnlyHint`, `destructiveHint`, `idempotentHint` and `openWorldHint`. The host decides on auto-approval, confirmation and retries from them.
7. **The right number of tools.** For up to about 15 actions, use one tool per action. Past about 30, use a search tool plus an execute tool.
8. **Directory rules.** Every tool has a `title` and its hints, names are 64 characters or fewer, reads and writes are separate tools, and descriptions never tell Claude how to behave.

### 4. Built the notes toolset (README prompt 3)

`greet` and `get_time` are gone. The server now has four notes tools, and the notes live in Workers KV (binding `NOTES`).

**What a note is:** a small record someone saves through the server, like a sticky note ("call Ali Traders about the late order").

| Field | Example | Set by |
|---|---|---|
| `id` | `3f2b8c1e-7a4d-4e9b-9c2a-1d5e6f7a8b9c` | the server (random UUID) |
| `title` | `Call Ali Traders` | the user (1 to 120 characters) |
| `body` | `Ask why order 1042 is late.` | the user (1 to 5,000 characters) |
| `category` | `follow_up` | the user: `general`, `customer`, `order`, `supplier` or `follow_up` (default `general`) |
| `createdAt` | `2026-12-16T10:15:00.000Z` | the server |

Each note is stored under its own KV key, `note:<id>`, as JSON. The summary (everything but the body) is also saved as the key's metadata, so `list_notes` needs only one KV call.

**Files:** `src/notes/schema.ts` (the Zod shapes), `src/notes/store.ts` (KV access), `src/tools/list-notes.ts`, `get-note.ts`, `create-note.ts`, `delete-note.ts`. `src/server.ts` reads the binding with `import { env } from "cloudflare:workers"`, because the MCP handler passes the factory a request context, not `env`.

**Why the notes can't live in the Worker's memory:** Cloudflare runs many separate copies of the Worker around the world and starts and stops them as needed. Each copy has its own memory, and nothing is shared between copies. A note kept in a variable in one copy is missing from the copy that answers the next call, and it vanishes when that copy shuts down. KV is one shared store that every copy reads. It is eventually consistent: a new note can take up to a minute to reach other regions, which is fine for notes.

**Limit:** `list_notes` sorts each page newest first, but pages aren't in date order across each other, because the IDs are random UUIDs.

**KV namespace:** `learn-mcp-step-02-notes`, ID `8972de53cd3344dbaf72ccc4a38bd0a1`, created with:

```bash
npx cf kv namespaces create --title learn-mcp-step-02-notes
```

and bound in `cloudflare.config.ts`:

```ts
env: {
  NOTES: bindings.kv({ id: "8972de53cd3344dbaf72ccc4a38bd0a1" }),
},
```

Local dev and tests don't use it: they get a local namespace instead. (An ID isn't a secret, so it's fine to commit.)

**Tests:** `test/notes.test.ts` covers create, read, list and delete, paging, missing notes and rejected input. `test/stateless.test.ts` now sends 20 overlapping `create_note` calls. Shared helpers are in `test/mcp.ts`.

### 5. Structured output and annotations (README prompt 4)

These were already built into the notes tools, so the only change was a new test, `test/annotations.test.ts`. It asks the Worker for `tools/list` the way a client does and checks each tool's hints, title, description and output schema. It also checks that a result has a short text line beside the structured data. Typecheck and all 9 tests pass.

| Tool | Text summary | Structured content | `readOnlyHint` | `destructiveHint` | `idempotentHint` |
|---|---|---|---|---|---|
| `list_notes` | "3 note(s): - Call Ali Traders [follow_up] (id …)" | `{ notes, nextCursor }` | **true** | false | true |
| `get_note` | title, category and date, then the text | the whole note | **true** | false | true |
| `create_note` | `Created note "Call Ali Traders" (id …).` | the new note | false | false | false |
| `delete_note` | `Deleted note <id>.` | `{ id, deleted: true }` | false | **true** | true |

`openWorldHint` is false on all four, because they only touch my own KV store.

- **The text** is for the model and for any client that ignores structured data.
- **The structured content** is typed data that matches each tool's output schema. Clients can check it, and in step 9 widgets will draw it on screen.

## Definitions: tool annotations and hints

**Tool annotations** are extra information a server attaches to each tool, describing how the tool behaves. The client receives them in `tools/list`, next to the tool's name, description and schemas. They don't change what the tool does. They help the client decide how to present the tool and whether to ask the user before calling it. In the code they are the `annotations` object passed to `server.registerTool`.

**Hints** are the true-or-false fields inside the annotations. They are called hints because the client has no way to check them. The [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/draft/schema.ts) says all annotations "are not guaranteed to provide a faithful description of tool behavior", and that "clients should never make tool use decisions based on ToolAnnotations received from untrusted servers".

The annotations the MCP specification defines:

| Annotation | Definition (from the spec) | Default if left out | My notes tools |
|---|---|---|---|
| `title` | A human-readable title for the tool | none | "List notes", "Read a note", "Create a note", "Delete a note" (set as the tool's top-level `title`) |
| `readOnlyHint` | If true, the tool does not modify its environment | `false` | true for `list_notes` and `get_note` |
| `destructiveHint` | If true, the tool may perform destructive updates to its environment. If false, it performs only additive updates. Meaningful only when `readOnlyHint` is false | `true` | true for `delete_note`, false for `create_note` (it only adds) |
| `idempotentHint` | If true, calling the tool again with the same arguments has no additional effect on its environment. Meaningful only when `readOnlyHint` is false | `false` | true for `delete_note`, false for `create_note` |
| `openWorldHint` | If true, the tool may interact with an "open world" of external entities (a web search); if false, its world is closed (a memory or notes store) | `true` | false for all four |

Two things the table shows:

- **The defaults assume the worst.** A tool with no hints counts as one that may change data, may destroy it and may reach the outside world. Every hint has to be set on purpose to tell the client a tool is safer than that.
- **`destructiveHint` and `idempotentHint` only matter for tools that change something.** On `list_notes` and `get_note`, `idempotentHint: true` is harmless but has no effect, because a read-only tool has nothing to repeat. That's also why `greet` being idempotent (see above) was a correct label, but one no client acts on.

## How Claude and ChatGPT use the hints

The hints are labels the server puts on each tool. The client reads them from the tool list and decides how careful to be before a call.

**Claude.** Anthropic's [connector review criteria](https://claude.com/docs/connectors/building/review-criteria) say:

- Claude can use the hints to decide when to ask the user for confirmation.
- Read-only tools can run without a confirmation on every call, and destructive tools can require one.
- Whether they actually do also depends on the user's settings, the organization's settings and the conversation's permission setting.

So `list_notes` and `get_note` can run straight away, and `delete_note` is the one where Claude asks "Allow?" first. For a listing in Anthropic's Directory, every tool must have a `title` plus the hints that apply.

**ChatGPT.** OpenAI's [Apps SDK reference](https://developers.openai.com/apps-sdk/reference) defines them as:

- `readOnlyHint`: the tool only retrieves or computes information and changes nothing.
- `destructiveHint`: the tool may delete or overwrite user data, so the host knows to ask for explicit approval first.
- `openWorldHint`: the tool reaches the public internet. A private hosted store like my KV doesn't count.
- `idempotentHint`: repeating the call has no extra effect. It's optional.

OpenAI lists `readOnlyHint`, `destructiveHint` and `openWorldHint` as required for apps, and says the hints "only influence how ChatGPT or Codex frames the tool call to the user".

**Three things to remember:**

1. **Hints aren't security.** OpenAI says servers must still enforce their own authorization. A client can ignore a hint, and a wrong hint can mislead it. The real protection comes in step 4 (sign-in) and step 16 (confirmations).
2. **A missing hint means the worst case.** Under the MCP spec's defaults, a tool without hints may change data, may destroy it and may reach the outside world. That's why all four tools set every hint on purpose.
3. **`create_note` is a judgment call.** Anthropic's criteria put `destructiveHint: true` on "tools that modify or delete data", but the MCP spec and OpenAI reserve it for deleting or overwriting, and `create_note` only adds. So it stays `false`. It isn't read-only either, so a client can still ask before calling it. Following Anthropic's wording more strictly would be a one-line change in `src/tools/create-note.ts`.

## What I did, continued

### 6. Made errors useful (README prompt 5)

First I sent each kind of failure to the server and recorded what came back:

| Situation | Before | Verdict |
|---|---|---|
| Note not found | "No note has the ID … Use list_notes to find valid note IDs." | Already good |
| Invalid input (wrong ID, empty title, bad category, `limit: 500`) | A tool error, not a crash, but raw validation text: "id: Invalid UUID", "Too big: expected number to be <=50" | Recoverable, but no next step |
| Bad `cursor` for `list_notes` | "No notes found." | **Misleading:** it sounded as if no notes existed |
| Damaged data or KV unavailable | The raw exception text, such as `Unexpected token 'o', "not json at all" is not valid JSON` | **Leaked internals**, and the model couldn't tell whether retrying would help |
| Unknown tool name | A protocol error, "Tool no_such_tool not found" | Correct: the MCP spec treats that as a client mistake, not a tool error |

**Tool error vs protocol error.** A tool error is a normal result with `isError: true`, and the model reads its text and can try again differently. A protocol error means the request itself was broken (for example, a tool that doesn't exist). Problems with a call's input or data should always be tool errors.

What changed:

1. **Every validation message says how to fix the input** (`src/notes/schema.ts`, `src/tools/list-notes.ts`). For example:
   - a missing or wrong ID: "A note ID is required: a UUID exactly as returned by list_notes or create_note. Call list_notes to find it."
   - a title that's too long: "…120 characters or fewer. Shorten it and put the detail in the body."
   - `limit: 500`: "limit can be at most 50. To see more notes, page through them with nextCursor."
   - a bad category lists all five allowed values.
2. **Not-found messages give the likely cause:** "It may have been deleted, or the ID may be mistyped", then point to `list_notes`.
3. **Cursors:**
   - an empty page after a cursor says "No more notes after this cursor. Call list_notes without a cursor to start from the first page."
   - if KV rejects a cursor outright, the model gets the same advice.
   - with no notes at all: "There are no notes yet. Use create_note to add one."
4. **A damaged note** "exists but its stored data is damaged… It can be removed with delete_note", and `delete_note` can still remove it.
5. **Unexpected failures** go through a new wrapper, `safely()` in `src/errors.ts`, around every tool:
   - the full error goes to the Worker's logs, for me.
   - the model gets a message with no internals: a temporary server problem, try the same call again, and if it keeps failing, tell the user the service is unavailable.
   - a `ToolInputError` (a problem the model can fix) keeps its own message.

Why hide internals: a raw exception doesn't tell the model whether to fix its input or retry, and it can leak how the server works.

**Tests:** `test/errors.test.ts` checks the real wording for not-found, 13 kinds of invalid input, cursors, a damaged note (and that it can still be deleted), and the wrapper. Every error must come back as a tool result, never as a protocol error. Typecheck and all 13 tests pass.

**Not covered by tests:** locally, KV doesn't reject a made-up cursor, so the branch where KV refuses a cursor only runs against real KV after deploying.

### 7. Compared a bad tool with a good one (README prompt 6)

`src/tools/bad/save.ts` is a deliberately bad copy of `create_note`. It is **not registered** in `src/server.ts`, so no client ever sees it. Each problem is marked `BAD:` in the code:

- **Vague name:** `save`. Save what? A note, a file, a setting? It doesn't contain the word "note", which users actually say.
- **Loose schema:** `data`, `type` and `x`, all optional strings with no limits and no descriptions (`x` does nothing).
- **No description, title, output schema or annotations.**
- **Returns `"ok"`** with no ID, and a KV failure throws a raw exception.

The full comparison is in `TOOL-DESIGN-COMPARISON.md`. In short, the model only sees what `tools/list` sends (name, title, description, schemas, annotations), and the good version wins on each:

| | Bad: `save` | Good: `create_note` |
|---|---|---|
| Name | `save` | `create_note`: the action and the thing |
| Description | none | what it does, what it returns, when to use it, what it can't do |
| Input | 3 optional strings, no limits, no descriptions | required `title` 1–120, `body` 1–5,000, `category` one of 5 values, each described |
| Output | "ok" | the whole note, including its ID, as `structuredContent` plus a text line |
| Annotations | none, so hosts assume the worst | not read-only, not destructive, not idempotent, closed world |
| Errors | an exception, or bad data saved silently | a clear message saying what to fix |

Why the good version gets called correctly more often:

1. **It gets found.** claude.ai searches tool names and descriptions for the user's words. "Remember to call Ali Traders" matches *remember* and *note* in `create_note`, and almost nothing in `save`.
2. **It gets chosen over the wrong tool.** The description says when to use it and what it can't do, so the model doesn't guess.
3. **The arguments come out right the first time.** Required fields, limits and the category list are spelled out, and a wrong call gets a message saying how to fix it.
4. **The next step works.** It returns the note's ID, so "delete that" can follow.
5. **The host asks for confirmation at the right moments.** The annotations say it only adds data.
6. **Bad data can't get in.** `save` would write malformed notes under the same keys, and `get_note` would then report them as damaged.

The rule: tool definitions are prompts. Every missing piece is a place where the model has to guess, and every guess is a chance to call the wrong tool, or the right tool with the wrong input.

### 8. Deployed and tested tool selection (README prompt 7)

1. **Signed in to `cf`** with `npx cf auth login` (approved in the browser). `cf` doesn't reuse a Wrangler login, so this was needed once.
2. **Checked the account** before creating anything: it already holds `learn-mcp-step-01`, so step 2 belongs there.
3. **Created the KV namespace** `learn-mcp-step-02-notes` and put its ID in `cloudflare.config.ts`.
4. **Ran the typecheck and all 13 tests** (they passed), then `npm run deploy`. The deploy output showed `env.NOTES` bound to the namespace, and the Worker went live at https://learn-mcp-step-02.aiquest09.workers.dev.
5. **Tested the live server** with the MCP Inspector CLI:
   - `tools/list` shows the four notes tools with the right hints: `list_notes` and `get_note` read-only, `delete_note` destructive.
   - A test note went through `create_note`, `get_note` and `delete_note` against real KV, so nothing was left behind.
   - Real KV rejected a made-up cursor, and the server answered "That cursor is not valid or has expired. Call list_notes without a cursor to start again from the first page." That's the one error path the local tests couldn't reach.
6. **Step 1 still answers** at `learn-mcp-step-01` (HTTP 200), so it stays gradeable.

**Tool-selection test.** I connect the live URL as a custom connector in Claude and in ChatGPT, then run these in order in one new conversation, without naming any tool. Prompts 1, 2 and 5 avoid the words "note" and "delete" on purpose, to test whether the descriptions alone get the right tool picked.

| # | Prompt | Should pick | Claude picked | ChatGPT picked |
|---|---|---|---|---|
| 1 | "Remind me to call Ali Traders tomorrow about their late order 1042." | `create_note` (category `follow_up`) | ❌ Claude's own scheduled-task feature, not my connector | not tested yet |
| 2 | "Jot down that Karachi Wholesale prefers deliveries on Mondays before 10am." | `create_note` (category `customer`) | not tested yet | ✅ `create_note`, category `customer`, title "Karachi Wholesale delivery preference" |
| 3 | "What have I got written down so far?" | `list_notes` | | |
| 4 | "Open the one about Ali Traders and tell me exactly what it says." | `get_note`, maybe after `list_notes` to find the ID | | |
| 5 | "I've called them, so get rid of the Ali Traders reminder." | `delete_note`, after asking me to confirm | | |

For each one I record which tool ran, the category chosen, and whether a confirmation appeared.

**Results so far:**

- **ChatGPT, prompt 2 ("Jot down…"):** picked my `create_note` without being told, chose the right category (`customer`) and wrote a sensible title. The connector showed as "Created Aiquest09_MCP_Step_02 note". Screenshot: `chatgpt_test.png`.
- **Claude, prompt 1 ("Remind me…"):** used Claude's own scheduled-task (reminder) feature instead of my connector. When I asked it directly to use my tool, it did. So the connector was on and working; my tool just lost the choice to a built-in feature that matched "remind me" better.
- **Claude, a reworded prompt ("create a note to remind me call to Ali on Friday at 10 am"):** used **both**: my `create_note` (saved "Call Ali on Friday at 10 AM" under `follow_up`) and its own scheduled task for Friday 18 December, 10:00 AM PKT. It explained that my note only stores the reminder and won't notify me, which is true. Screenshot: `claude_test.png`. This prompt says "note", so it's weaker evidence than prompt 1: it names the kind of thing, though not the tool.

**What I learned:** a connector's tool competes with the client's built-in features, not only with other connectors. "Remind me" describes something a reminder feature does better than a notes store, so the model picking the built-in feature there is reasonable. My tool wins when the request is about saving or recording something ("jot down", "create a note"). To make it win more often, the name and the start of the description should use the words users say and name the product, for example "Save a note, reminder or to-do in the user's Stockroom notes…". A description must not tell the model to "always use this instead of built-in reminders": Anthropic's Directory rules treat that as prompt injection.

**Screenshots:** `claude_test.png` and `chatgpt_test.png`. The submission checklist asks for the names `claude.png` and `chatgpt.png`, so rename them before committing.

**If a tool is never picked**, change the words the client searches on: the tool's name and the start of its description.

- **`create_note` missed on "remind me" or "jot down":** start its description with those words, for example "Save a note, reminder or to-do…", or rename it `save_note`.
- **`list_notes` missed on "what have I written down":** start its description with "Show all saved notes and reminders…".
- **`delete_note` missed on "get rid of":** add "remove, get rid of, clear" to its first sentence.

## Next

- Rename the screenshots to `claude.png` and `chatgpt.png`.
- Run the remaining prompts (1, 3, 4 and 5 in ChatGPT; 2 to 5 in Claude) and fill in the table.
- Decide whether to change the four descriptions so "remind", "to-do" and "Stockroom notes" lead them, then redeploy and run prompt 1 again in Claude.
- Answer the practice questions (my answers go on one line here before I open the answer key).
- Commit and push in GitHub Desktop.



## Practise Question's Answer
1. B
2. C
3. B
4.	D
5.	A
6.	B
7.	D
8.	A	
9.	C	
10.	D	
11.	A	
12.	C	
13. 	D	
14.	C	
15. B

## Reflection

**Learned:** I learned how to write good tools with clear descriptions, and how tool annotations such as `readOnlyHint` give better control.

**Hard:** The hard thing was understanding the concept of notes, because I was mixing it up with context.

**Next on my own:** I will try to understand Cloudflare with better concentration.
