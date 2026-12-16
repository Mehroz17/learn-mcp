# Bad tool vs good tool: `save` vs `create_note`

Both tools save a note to the same Workers KV namespace. The bad one is in `src/tools/bad/save.ts` and is never registered. The good one is `src/tools/create-note.ts`.

The model never sees the code. It sees only what `tools/list` sends: the name, title, description, input schema, output schema and annotations. So everything that decides whether a tool gets called correctly lives in those fields.

## Side by side

| | Bad: `save` | Good: `create_note` |
|---|---|---|
| Name | `save`: save what? | `create_note`: the action and the thing |
| Title | none | "Create a note" |
| Description | none | What it does, what it returns (including the ID), when to use it ("write down, save, record or remember"), and what it can't do (change an existing note) |
| Input | `data`, `type`, `x`: all optional strings, no limits, no descriptions | `title` 1–120 characters, `body` 1–5,000, `category` one of 5 values (default `general`), each described with an example |
| Output | the text "ok" | the whole new note as typed `structuredContent`, plus "Created note "…" (id …)." |
| Annotations | none, so hosts assume it may destroy data and reach the internet | not read-only, not destructive, not idempotent, closed world |
| Errors | an exception, or a bad note saved without complaint | a clear message saying what to fix, through `safely()` and the schema |

## Why the good version gets called correctly more often

1. **It gets found.** Some clients, claude.ai among them, load a connector's tools on demand by searching their names and descriptions for the user's words. "Remember to call Ali Traders" matches *remember* in `create_note`'s description and *note* in its name. `save`, with no description, matches almost nothing. A tool the model never sees can't be called.
2. **It gets chosen over the wrong tool.** With no description, `save` could be a note, a file, a setting or an order, so the model guesses. It might call `save` when the user wanted something else, or skip it when they wanted a note. `create_note` says when to use it and what it can't do.
3. **The arguments come out right the first time.**
   - With `save`, the model has to invent what `data`, `type` and `x` mean. It might put the title in `type`, leave `data` out because it's optional, or make up a type like "reminder".
   - With `create_note`, the schema says which fields are required, how long they can be and which categories exist. A wrong call fails at once with a message saying how to fix it, and the next attempt succeeds.
4. **The next step works.** `save` returns "ok" with no ID, so when the user says "actually, delete that", the model has nothing to pass to `delete_note`. `create_note` returns the ID and the whole note.
5. **The host prompts at the right moments.** Without annotations, a host must treat `save` as the worst case: possibly destructive and reaching the outside world. Users then get warnings that don't fit, or start clicking "Allow" without reading. `create_note`'s hints tell the host it only adds data and stays inside this server.
6. **Bad data can't get in.** `save` accepts an empty or huge note and stores it under the same `note:` keys the good tools read. Because it doesn't match the note shape, `get_note` would then report it as damaged. The good schema stops that at the door.

## The rule behind it

Tool definitions are prompts. The name and description decide whether the model finds and picks the tool, and the schema decides whether its arguments are right. The output decides whether the next call can follow, and the annotations decide how the host asks the user. Each missing piece is a place where the model has to guess, and every guess is a chance to call the wrong tool or the right tool with the wrong input.
