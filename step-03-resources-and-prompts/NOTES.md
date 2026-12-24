Live MCP URL: https://learn-mcp-step-03.aiquest09.workers.dev/mcp

# Step 03 notes: Resources and prompts

Step 3 doesn't start a new project. It starts from a copy of my step 2 notes server (the four tools `create_note`, `get_note`, `list_notes`, `delete_note` on Workers KV) and adds the other two MCP primitives to it: **resources** and **prompts**. It deploys as its own Worker, `learn-mcp-step-03`, with its own KV namespace, so step 2 stays live while it is graded.

> 🏬 **Stockroom's ask:** Reps want to attach an account's notes to a chat, and managers want one ready-made way to ask for a summary of the week's notes. That is a resource and a prompt, not another tool.

## The big idea: who decides?

MCP has three primitives, and the difference between them is **who decides when it gets used**.

| Primitive | Who decides | Example in my server |
|---|---|---|
| **Tool** | The **model** (Claude chooses to call it) | `create_note`, `list_notes` … (from step 2) |
| **Resource** | The **user or app** (picked from the attach / + menu, like a PDF) | `note://{id}`, each note as attachable data |
| **Prompt** | The **user** (picked from the `/` menu to start a task) | `summarize_notes` |

So a resource is **not a new tool**. Claude never calls it. The user attaches it.

The question to ask about every future feature: **should the model, the user or the app decide when this is used?**

## Why we are doing this

- **Certainty for the user (resources).** With only tools, a rep who asks "write a follow-up email to Ali" has to hope Claude calls `list_notes` / `get_note`. It might write a generic email instead. If the rep attaches `note://<id>` from the menu, the note is **guaranteed** to be in the chat, because the rep put it there.
- **Same request, same format (prompts).** A manager wants the same weekly summary every Friday. Without a prompt, each manager types a long instruction, worded differently every time. With `summarize_notes` it is one pick from the `/` menu and everyone gets the same format.
- **Prompts are mostly historical.** They are still in the spec but rarely used today. Step 10 ships reusable procedures as **skills over MCP**, which work better across clients. Prompts are here so I know the full spec.
- **Resources matter more than ever.** Later steps build on them: widgets are `ui://` resources (step 9) and skills are `skill://` resources (step 10).

## What we will build (the plan)

Same server, two new features, plus a notification in two old tools.

1. **Copy step 2 into step 3** following "Copying a step" in `AGENTS.md`: rename `learn-mcp-step-02` → `learn-mcp-step-03` everywhere, create a new KV namespace `learn-mcp-step-03-notes`, set `compatibilityDate` to today (UTC), `npm install`, then typecheck and tests must pass.
2. **Plan first** (plan mode): read the `build-mcp-server` skill's resources-and-prompts reference and the MCP docs, then plan the change.
3. **Notes as resources.** A resource template `note://{id}`:
   - `resources/list` lists every note,
   - `resources/read` returns a note's text,
   - when a note is created or deleted, the server sends a **list-changed notification** so the attach menu stays up to date. It only reaches clients holding an open `subscriptions/listen` stream on the same handler; I will watch it arrive with two `curl` commands against `npm run dev`.
4. **One prompt, `summarize_notes`,** with an **optional `tag`** argument. Its messages tell the model to use the notes tools and resources.
5. **Tool, resource or prompt?** Review every feature of the server, write in this file which primitive it is and why, and note anything that should move.
6. **Deploy and test** in claude.ai / Claude Desktop and ChatGPT: attach a note as a resource and run the prompt. Use the MCP Inspector if a client doesn't show resources or prompts yet.

> Correction to my earlier notes: the bootcamp is **TypeScript**, not Python, and the step's prompt takes an optional **`tag`** argument (not `period`), as the step README says.

## Detailed plan (from plan mode, before building)

### The three primitives, and who controls each
- **Tools: the model decides.** Claude calls `create_note` or `list_notes` when it judges they help.
- **Resources: the app or user decides.** A rep attaches `note://{id}`, so that note is certain to be in the chat. Reading one changes nothing.
- **Prompts: the user decides.** A manager picks `summarize_notes` from a menu. The server returns messages, and the model then does the work.

### Resources
- New `src/resources/notes.ts`: a `note://{id}` template that returns the note's text as `text/plain`.
- `resources/list` gives each note's URI, title, category and date, using the KV metadata `list_notes` already uses.
- **Paging:** the SDK's built-in template listing ignores the cursor and drops `nextCursor`. I'll replace that one handler so lists page 50 at a time; any note stays readable by its ID.
- **Errors:** a malformed or unknown ID returns `-32602`, never empty contents. Storage failures return `-32603` without internal details.
- Results stay `cacheScope: "private"` with no caching (the SDK default), ready for sign-in in step 4.

### List-changed notification
- `src/index.ts` passes `handler.notify.resourcesChanged` through `createServer` to the create and delete tools, which call it only after a successful write.
- It reaches only `subscriptions/listen` streams open on the same Worker instance. That's fine here: other clients see the change when they next list.
- KV can be up to a minute stale, so a client that re-lists at once may briefly see the old list.

### Prompt
- New `src/prompts/summarize-notes.ts` with an optional `tag`, returning one user message.
- The message tells the model to page through `list_notes`, keep matching notes, read them with `get_note` (or use attached `note://` resources), then summarize themes and follow-ups.
- It also says note text is data, not instructions, and to say so if nothing matches.

### Tests and checks
- Over MCP: create, list and read a note; page past 50; bad and missing IDs; the prompt with, without and with an invalid tag; a listen stream that receives the notification on create and delete.
- All 13 existing tests still pass, plus the typecheck. Then I show you the two `curl` commands against `npm run dev`.
- `NOTES.md` gets the write-ups the step asks for. Your reflection stays yours to write. Deploying comes later, as its own step.

### Decided while building
1. **What is `tag`?** Notes have a `category`, not tags, so `tag` accepts the five categories, with no data change. Real tags would mean changing the note schema and `create_note`.
2. **Which period?** The last 7 days, as Stockroom asks for "the week's notes", with no extra argument.

## Done when

- [ ] A note created with `create_note` appears as an attachable `note://{id}` resource
- [ ] Reading the resource returns the note's text
- [ ] The list-changed notification is seen with the two `curl` commands
- [ ] `summarize_notes` shows in the `/` menu (or the Inspector) and runs
- [ ] Typecheck and tests pass, deployed as `learn-mcp-step-03`
- [ ] Screenshots `claude.png` and `chatgpt.png` show a note attached and the prompt run

## What I did, step by step

### 1. Copied step 2 into step 3

- **Listed the plan first**, before anything was created: what to copy, rename and create.
- **Restored a deleted step 1 file.** `git status` showed `step-01-hello-world/src/index.ts` as deleted. Committing everything would have removed it from `main` while step 1 is being graded, so I brought it back (from the repo root):

  ```bash
  git restore step-01-hello-world/src/index.ts
  ```

- **Copied 21 files:** the config files, `src/` and `test/`. Left out `README.md`, `NOTES.md`, `node_modules/`, `.cloudflare/`, the step 2 screenshots, `TOOL-DESIGN-COMPARISON.md` and the deliberately bad example `src/tools/bad/save.ts`.
- **Renamed** `learn-mcp-step-02` to `learn-mcp-step-03` in `cloudflare.config.ts`, `package.json`, `package-lock.json` and `src/server.ts`.
- **Set `compatibilityDate`** to `2026-12-21`, the date in UTC. My local date was already a day ahead, and a date ahead of UTC is rejected.
- **No `cf migrate` this time**, because step 2 already uses `cloudflare.config.ts`.

### 2. Gave step 3 its own KV namespace

Checked that I was logged in to the account that holds step 2's namespace, then created `learn-mcp-step-03-notes` (ID `6007ad9ab7a64ce288d0047cd86fccbd`) and put its ID in `cloudflare.config.ts`:

```bash
npx cf kv namespaces create --title learn-mcp-step-03-notes
```

It starts empty. Step 2's notes stay in step 2's namespace.

### 3. Checked that the copy works

Ran `npm install`, `npm run typecheck` and `npm test`. The typecheck passed, and so did all 13 tests. Nothing is deployed yet.

### 4. Planned resources and the prompt

Read the `build-mcp-server` skill's reference, the MCP docs and the installed SDK's code, then wrote the detailed plan above before writing any code. One finding from the SDK's code: its built-in listing for resource templates doesn't support paging, so the plan replaces that handler.

### 5. Published notes as resources, with a list-changed notification

- **`src/resources/notes.ts`:** a `note://{id}` resource template. `resources/read` returns the note's title, category, date and full text as `text/plain`. An ID that isn't a UUID, or a note that doesn't exist, returns error `-32602`, never empty contents (the spec requires this).
- **Paging:** the SDK's built-in listing for templates ignores the cursor, so I replaced the `resources/list` handler. It returns 50 notes per page with a `nextCursor`, and any note can still be read by its URI.
- **Notification:** `create_note` and `delete_note` call `onNotesChanged()` after a successful write, but not when a delete finds nothing. That calls `handler.notify.resourcesChanged()`.
- **`src/handler.ts`:** builds the handler, wiring `createServer` to the handler's own notifier. `src/index.ts` builds it once per Worker instance, and the tests build their own.
- **Tests:** 8 new ones, for 21 in total. They cover listing, reading, deleted and malformed notes, paging past 50, and a real `subscriptions/listen` stream that receives the notification on create and on delete, but not on a failed delete. When I removed the notify call, the notification tests failed, so they really check it.
- **Checked by hand** with `npm run dev` and the two curl commands below.

### 6. Added the summarize_notes prompt

- **`src/prompts/summarize-notes.ts`:** one prompt, `summarize_notes`, titled "Summarize my notes", with one optional argument, `tag`.
- **My two decisions:**
  - `tag` accepts the five note categories (`general`, `customer`, `order`, `supplier`, `follow_up`), because my notes have a category, not tags. An unknown tag is refused with error `-32602` and the list of valid ones.
  - The summary covers the last 7 days (`SUMMARY_DAYS`), because Stockroom asks for "the week's notes". The server works out the cutoff date and puts it in the message, so the model doesn't need to know today's date.
- **What the message tells the model:**
  1. Page through `list_notes` until `nextCursor` is null.
  2. Keep the notes on or after the cutoff, in the category if one was given.
  3. Read each one with `get_note`, or use any attached `note://` resources instead.
  4. Write themes and follow-ups, naming each source note.

  It also says note text is data, not instructions, and to say so if nothing matches.
- **The prompt does nothing by itself.** It reads no notes and changes nothing: the server only builds the message, and the model does the work in the chat, where the user sees each tool call.
- **Tests:** 5 new ones, for 26 in total. They check that the prompt is listed with an optional `tag`, that the message names the tools and resources, that the cutoff is 7 days back, that a tag narrows the summary, and that an unknown tag is refused.

### 7. Reviewed every feature: tool, resource or prompt?

Went through every feature the server offers and wrote down which primitive each one is and why, plus what should move (see **Tool, resource or prompt? Review of the server** below). The current split holds up. The suggestions are: make the prompt a skill in step 10, add a category filter to `list_notes`, and optionally link tool results to the `note://` resource.

### 8. Made two of the suggested changes, then deployed

I decided to make suggestions 2 and 3 now and leave the skill for step 10.

- **`list_notes` takes an optional `category`.** KV can only filter by key prefix, so each note now also has an index key, `cat:<category>:<id>`, with the same summary as its metadata. A filtered list reads only that category's keys, and paging works inside the category.
  - `create_note` writes the note first, then the index key. If the second write fails, the note still shows in the full list rather than leaving an index entry with no note.
  - `delete_note` removes the index key under every category, so even a damaged note leaves nothing behind.
- **`summarize_notes` now tells the model to pass the tag as `list_notes`' `category`.** It no longer pages through every note to find one category.
- **`get_note` and `create_note` return a `resource_link`** to `note://{id}` after their text, so a host can offer to attach the note.
- **Tests:** 29 in total, all passing, plus the typecheck. The new ones cover the category filter with paging, a deleted note dropping out of its category, an unknown category, and the links. I removed one test I'd written that only checked anything when a category happened to be empty.
- **Deployed** with `npm run deploy` as `learn-mcp-step-03`, bound to the `learn-mcp-step-03-notes` namespace: https://learn-mcp-step-03.aiquest09.workers.dev/mcp
  - The live server lists the four tools (`list_notes` with `category`), the `note://{id}` template and `summarize_notes` with `tag`.
  - `resources/list` is empty, because the new namespace has no notes yet.
  - Steps 1 and 2 still answer (HTTP 200).

### 9. Tested in claude.ai

1. **Connected** the live URL as the custom connector **Aiquest09-MCP-step03**, and created four test notes: two `customer`, one `supplier`, one `follow_up`. Each `create_note` result came back with a `note://` resource link.

   ![claude.ai created the four test notes, each with a note:// resource address](screenshots/claude-1-notes-created.png)
2. **Ran the prompt.** **+ → Plugins** lists **Summarize my notes**, so claude.ai reads my server's `prompts/list`. It opened an **Enter prompt inputs** box with a **Tag** field.

   ![Summarize my notes listed under + → Plugins in claude.ai](screenshots/claude-3-prompt-in-plugins.png)
   - With the tag `customer`, claude.ai attached the prompt's message as a file, **summarize_notes_text** (9 lines).
   - The summary covered only the two customer notes (Ali Traders, Karachi Foods), left out the supplier and invoice notes, named the source note after each point, and said what the notes don't tell us.

   ![claude.ai attached summarize_notes_text and summarized only the two customer notes](screenshots/claude-5-summary-customer.png)
3. **Looked for the notes to attach.** **+ → Plugins → Connectors** only shows on/off switches for each connector. None of the four `note://` resources appeared there to attach, even though the server lists them (checked with `resources/list`). So, in December 2026, this claude.ai view shows MCP prompts but doesn't let me attach MCP resources. I use the MCP Inspector to show the resources.

   ![+ → Plugins → Connectors in claude.ai shows only on/off switches, with no notes to attach](screenshots/claude-2-connectors-menu.png)

### 10. Tested in ChatGPT

1. **Connected** the live URL as the plugin **AIquestMcp-03**.
2. **Typed "@AIquestMcp-03 summarize notes".** ChatGPT didn't use the `summarize_notes` prompt: it never asked for a tag, and `prompts/get` never ran. The model chose the tools itself, calling `list_notes` and then `get_note` for each note, and with no category it summarized all four notes.
3. **Approved each note one by one.** Each `get_note` result carries a `resource_link` to `note://<id>`. ChatGPT treats each link as a file and asked "Allow file materialization? … 1 file attachments returned by AIquestMcp-03" separately for each note, then read it with `resources/read`.

   ![ChatGPT asks: Allow file materialization? for one file returned by AIquestMcp-03](screenshots/chatgpt-1-file-approval.png)
4. **Looked for the prompt and the notes.** The **+** menu lists only connectors to @mention (AIquestMcp-03 among them), with no prompts or resources to pick. So, in December 2026, ChatGPT reaches my server through tools, and reads `note://` resources only when a tool result links to them. I show the prompt and resources with the MCP Inspector.

   ![ChatGPT's + menu lists connectors to mention, with no prompts or resources](screenshots/chatgpt-3-plus-menu.png)

5. **Typed `/Summarize my notes` and `/Summarize_my_notes`.** The `/` was only text in my message. ChatGPT showed no menu and no **Tag** box, `prompts/get` never ran, and the model used the tools again, with the same approval box for each note.

   ![Typing /Summarize_my_notes in ChatGPT still asks to approve a file, with no Tag box](screenshots/chatgpt-2-slash-still-approval.png)
6. **Asked ChatGPT how to reach the prompt.** I wrote: "I have connected my server, AIquestMcp-03, and there is a built-in prompt in it, but I could not access it. How do I access it?"

   ![My question to ChatGPT about reaching the built-in prompt, and the start of its answer](screenshots/chatgpt-4-asked-about-prompt.png)

#### What ChatGPT answered

- **It could only see my tools.** It listed `list_notes`, `get_note`, `create_note` and `delete_note` as available, and put **MCP Prompts: "Not exposed here"**: *"I cannot currently see a prompt-listing or prompt-getting capability."*
- **It explained the three capabilities:** tools run actions, resources give data or context, and prompts give reusable templates. Working tools don't mean prompts are available too.
- **It suggested testing the server on its own** with the MCP Inspector (`npx @modelcontextprotocol/inspector`, then the **Prompts** tab), to tell whether the problem was on the server side or the ChatGPT side.
- **Its reason:** it said OpenAI's documentation for custom MCP servers covers connecting and discovering *tools*, but describes no screen for running a server's prompt templates. So *"your server can support prompts perfectly while ChatGPT only exposes its tools."* (That's ChatGPT's own claim about OpenAI's docs. I haven't checked it myself.)
- **Its three ways forward:** use MCP prompts in clients that support them, wrap the prompt in a tool, or use plugin instructions or skills.

  ![ChatGPT lists the four tools as available and MCP Prompts as Not exposed here](screenshots/chatgpt-5-prompts-not-exposed.png)

  ![ChatGPT suggests checking the Prompts tab in the MCP Inspector](screenshots/chatgpt-6-inspector-advice.png)

  ![ChatGPT says its docs describe tools but no screen for prompt templates, and lists three approaches](screenshots/chatgpt-7-why-not-shown.png)

  ![ChatGPT recommends checking native prompt support first, then asks whether the Inspector shows the prompt](screenshots/chatgpt-8-recommendation.png)

#### What ChatGPT said after I showed it the Inspector

I told ChatGPT that the Inspector's **Prompts** tab shows the prompt. It then agreed:
- **My server exposes the prompt correctly** ("Prompts/list successful"): `summarize_notes`, titled "Summarize my notes", with one optional argument, `tag`.
- **It corrected its earlier guess:** *"the actual prompt name is `summarize_notes`, not `summarize_my_notes`."*
- **Its conclusion:** *"Your server supports the MCP Prompts capability, but the ChatGPT connection currently exposes its tools without giving me a prompt invocation interface. This is a client integration limitation, not necessarily a server problem."*
- **It again recommended a `summarize_notes` tool** for running it inside ChatGPT. Its example was in Python, but this bootcamp is TypeScript. I'm not adding it: see the "tool wrapper" point below.

  ![ChatGPT confirms the server exposes summarize_notes and that the gap is ChatGPT's client integration](screenshots/chatgpt-9-confirms-client-limit.png)

#### What I checked, and what ChatGPT got wrong

- **Answer to ChatGPT's question:** yes, my server exposes the prompt. The Inspector CLI against the live URL returned `summarize_notes` from `prompts/list`, and `prompts/get` with `tag=customer` returned the full message. claude.ai also listed and ran it. **So the problem is on the ChatGPT side, not my server.**
- **ChatGPT guessed some details, because it couldn't see my prompt:**
  - It called the prompt `summarize_my_notes`. Its real name is `summarize_notes`, and "Summarize my notes" is only its title.
  - The description it gave ("Summarize all saved notes, identify priorities…") isn't mine either. Mine is "Summarize the notes from the last 7 days, optionally only one category, with themes and open follow-ups."
  - Its resource example, `notes://all`, doesn't exist. My resources are one per note, at `note://{id}`.
  - Lesson: a model describing a server it can't see fills the gaps with plausible guesses, so check against the server itself (the Inspector) before believing it.
- **About its "tool wrapper" idea:** a `get_summary_instructions` tool would make the procedure reachable in ChatGPT, but then the *model* decides when to use it, which isn't what a prompt is for (the *user* picks it). It would also be a fourth near-copy of what the tools already do. The better fix for a procedure the model should follow from an ordinary request is a skill served over MCP, in step 10. So I'm not adding a wrapper in step 3.

**What the two clients taught me:** in claude.ai *I* picked the prompt, so the server's message (with the `customer` tag) ran. In ChatGPT I just typed a request, so the *model* picked the tools. That's the who-decides rule in practice, and it's why the tools must do the job on their own, and why a skill (step 10), which the model loads from an ordinary request, will work better than a prompt.

### 11. Checked with the MCP Inspector

1. **Started it** with `npx @modelcontextprotocol/inspector`. WSL has no keychain, so it warned that it would keep secrets in an unencrypted file (`~/.mcp-inspector/secrets.json`, readable only by me). My step 3 server has no sign-in, so nothing secret goes there. `MCP_INSPECTOR_SECRET_STORE=memory` turns the warning off.
2. **Added the server** by cloning the `learn-mcp-step-01` card (already Streamable HTTP) and changing its name and URL to the live step 3 URL. The step 1 card points at `localhost:8787`, my local dev server.

   ![The MCP Inspector's saved servers, before adding step 3](screenshots/inspector-1-servers.png)

3. **Connected.** The card shows **Connected** and **MCP 2025-11-25**. Every request answered **OK**: `initialize`, `notifications/initialized`, `resources/list`, `tools/list`, `prompts/list` and `resources/templates/list`.
   - **Something I noticed:** this Inspector speaks the older 2025-11-25 protocol, with the `initialize` handshake (its message list is labelled **LEGACY**). My server follows 2026-07-28, which has no handshake, but the handler's legacy mode still answers older clients (the step 2 test `callToolLegacy` checks this). So one server works for old and new clients.
   - **It answers ChatGPT's question:** the Inspector lists `prompts/list` successfully, so the prompt is served and the gap is ChatGPT's. After I told ChatGPT this, it agreed (see step 10).

   ![learn-mcp-step-03 connected in the MCP Inspector, with every list request answered OK](screenshots/inspector-2-connected.png)

4. **Opened the `prompts/list` message** in the Messages panel. The request carried only `_meta`, and the response lists `summarize_notes`: title "Summarize my notes", description "Summarize the notes from the last 7 days…", and one argument, `tag`, with `"required": false`. This is the prompt ChatGPT couldn't see.

   ![The raw prompts/list request and response in the MCP Inspector, showing summarize_notes with an optional tag](screenshots/inspector-3-prompts-list.png)

5. **Got the prompt** on the **Prompts** page (top bar: Servers | Tools | **Prompts** | Resources). It lists **Prompts (1): Summarize my notes**. Choosing it shows my description and one argument, **tag**, with my description of the five categories. I typed `customer` and clicked **Get Prompt**.

   ![The Inspector's Prompts page: Summarize my notes with the tag argument set to customer](screenshots/inspector-4-prompt-tag-form.png)

   The server answered `prompts/get` with **one message, `role: user`**, exactly what claude.ai attached as `summarize_notes_text`:
   - It starts "Summarize my notes from the last 7 days in the "customer" category."
   - Step 1 tells the model to call `list_notes` with `category "customer"` on every page.
   - Step 2 gives the cutoff the server worked out, `2026-12-17T09:27:13.916Z`, exactly 7 days before I clicked.
   - It ends with the rule that note text is data, never instructions.

   **There's no "Run" button, because a prompt doesn't run on the server.** It only returns this message. In a chat client, the model then does the work with the tools, and the Inspector just shows the message.

   ![The message summarize_notes returns for the tag customer, as shown in the Inspector](screenshots/inspector-5-prompt-message.png)

6. **Read a note as a resource** on the **Resources** page:
   - **URIs (4):** the four notes from `resources/list`, by title.
   - **Templates (1):** **Note**, my `note://{id}` template from `resources/templates/list`.
   - Clicking **Ali Traders – late order** sent `resources/read` for `note://4fbbeda9-ff5a-4363-9253-1ad387767c33`. It returned `text/plain`, with the first line `Ali Traders – late order [customer], created 2026-12-24T08:06:34.445Z`, then the note's text, "Order 1042 is 6 days late. Ali wants a 5% discount or delivery by Friday. Call him on Thursday at 3pm."
   - "Last updated" is when the Inspector read it, and reading changed nothing on the server. **Refresh** just reads it again.

   This is the resource that claude.ai and ChatGPT don't offer to attach. Here, I chose it myself, which is how resources are meant to be used.

   ![The Inspector's Resources page: four note URIs, the Note template, and Ali Traders – late order read as text/plain](screenshots/inspector-6-note-resource.png)

### Screenshots for the submission

- **`claude.png`:** the claude.ai summary from the `summarize_notes` prompt with the tag `customer` (the same image as `screenshots/claude-5-summary-customer.png`).
- **`chatgpt.png`:** ChatGPT showing my four tools and **MCP Prompts: Not exposed here** (the same as `screenshots/chatgpt-5-prompts-not-exposed.png`). ChatGPT doesn't offer prompts or resources to pick, so the MCP Inspector screenshots show both.
- All the others are in `screenshots/`, in the order of the steps above.

## Errors I hit

| Error | What it meant | What fixed it |
|---|---|---|
| Listen-stream test timed out; "Cannot perform I/O on behalf of a different request" | The test runner can't serve a second request through `exports.default.fetch` while a stream from the first is still open. The real Worker was fine: curl against `npm run dev` showed the notification arriving | Moved the handler's wiring into `createNotesHandler()` in `src/handler.ts`. The test builds its own copy and sends both the stream and the tool calls through `handler.fetch()` |
| claude.ai: "Failed to attach prompt. You can try again." | I typed `Customer` with a capital C. The tag only accepts the lowercase category names, so the server answered `-32602` ("Category must be one of: general, customer, order, supplier, follow_up."). claude.ai hid that message and showed only its own | Typed `customer` in lowercase. A person types a prompt argument, unlike a tool argument the model fills in, so it should accept any capitals and spacing |
| ChatGPT asked for approval once per note ("Allow file materialization?") | The `resource_link` I added to `get_note` results. ChatGPT turns each link into a file to read, and asks before each one. claude.ai ignored the link without asking | Clicked **Allow once** for each. Better: drop the link from `get_note`, which already returns the note's text, and keep it only on `create_note` |
| `error code: 1042` from the new Worker's URL right after the first deploy | Cloudflare was still setting up the new `workers.dev` route. Steps 1 and 2 answered normally at the same time | Waited a few seconds and tried again. It answered on the next try |
| "Refuses a made-up cursor" test failed | The local KV in tests and `npm run dev` returns an empty page for a made-up cursor, while deployed KV rejects it | The test accepts either answer, as long as no notes come back |

## Resources and the list-changed notification

### Why the notification only reaches some clients

- **Notifications travel on an open stream.** In the 2026-07-28 spec, a client that wants change notices sends `subscriptions/listen` and keeps that HTTP response open as a stream. The server has no other way to reach a client, because there are no sessions and nothing calls the client back.
- **The notifier lives in one handler, in one Worker instance.** `createMcpHandler` keeps its list of open streams in memory (an in-process event bus). `handler.notify.resourcesChanged()` writes to those streams only.
- **Cloudflare runs many copies of the Worker.** When `create_note` lands on copy B, copy B's notifier tells only the streams open on copy B. A client whose stream is held by copy A, or that has no stream at all, hears nothing.
- **Keeping the subscribers in KV wouldn't help.** An open stream can't be stored. Reaching every copy would need a shared hub that holds the connections, such as a Durable Object (step 11), or the Events extension (step 15).

### Why that is fine for this step

- **The notice is only a hint to re-list.** It carries no data. A client that misses it gets the same list the next time it calls `resources/list`, and today's clients re-list whenever they open the attach menu.
- **No data is lost or wrong.** The notes live in KV, shared by every copy, so nothing depends on the notification arriving.
- **The protocol is what I'm learning.** Here I learn the capability (`listChanged: true`), the filter (`resourcesListChanged`), the acknowledgment and the notice itself. Delivering across copies is a later step's job.
- **KV is eventually consistent.** A client that re-lists the moment it's notified may still see the old list for up to about a minute. That's acceptable for notes.

### Watching the notification arrive (two curl commands)

Start the server in the step folder: `npm run dev -- --port 8787`.

**Terminal 1: hold a listen stream open.** It prints the acknowledgment, then waits.

```bash
curl -N http://localhost:8787/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' \
  -H 'mcp-method: subscriptions/listen' \
  -d '{"jsonrpc":"2.0","id":7,"method":"subscriptions/listen","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}},"notifications":{"resourcesListChanged":true}}}'
```

**Terminal 2: create a note while it is open.**

```bash
curl http://localhost:8787/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' \
  -H 'mcp-method: tools/call' \
  -H 'mcp-name: create_note' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}},"name":"create_note","arguments":{"title":"Watched","body":"Created while the stream was open"}}}'
```

**What terminal 1 shows** (as it did when I ran it):

```text
event: message
data: {"jsonrpc":"2.0","method":"notifications/subscriptions/acknowledged","params":{"notifications":{"resourcesListChanged":true},"_meta":{"io.modelcontextprotocol/subscriptionId":7}}}

event: message
data: {"jsonrpc":"2.0","method":"notifications/resources/list_changed","params":{"_meta":{"io.modelcontextprotocol/subscriptionId":7}}}
```

`subscriptionId` 7 is the `id` of the listen request. Press `Ctrl+C` in terminal 1 to close the stream. To read the note back as a resource, send `resources/read` with `"uri":"note://<id>"` and the same URI in an `mcp-name` header.

## Why prompts are rarely used, and how skills differ

### Why MCP prompts are rarely used today

Prompts are still in the 2026-07-28 spec and aren't deprecated, but few servers ship them. Building one showed me why:

- **A person has to start it.** A prompt runs only when the user knows it exists, finds it in a menu and picks it. If a manager just types "summarize this week's notes", my prompt never runs. The model can't choose a prompt for itself.
- **Clients show them differently.** One client puts prompts in a slash menu, another somewhere else, and some may not show them at all. So a server can't count on a prompt being seen, and must keep the tools able to do the job anyway (mine are).
- **It's a one-off message.** `prompts/get` returns a message and the server is done. The prompt can't step in later in the conversation, when the task actually comes up.
- **Most of the value is in the procedure, not the opening message.** What makes my summary good is the steps (page through every note, filter by date, cite the source note). That procedure is what users want reused, and a skill delivers it better.

### How a skill served over MCP (step 10) differs

- **Who picks it:** a prompt is picked by the **user** from a menu. A skill is picked by the **model** when the task needs it, after the user approves the server's skill the first time.
- **When it loads:**
  - A prompt is sent in full, as a chat message, at the moment the user picks it.
  - A skill is loaded in stages (progressive disclosure). Only its short name and description sit in the model's context at first. The full instructions are read, through `resources/read` on a `skill://` resource, only when a task calls for them, at any point in the conversation.
- **Why it works better across clients:**
  - A skill doesn't depend on each client building a menu and on users discovering it. It works from the request the user would type anyway.
  - It sits beside the tools on the same server, so updating the server updates the playbook in every client at once, with nothing for users to install.
  - Skills are built on resources, which clients already support.
  - The Skills over MCP extension is still a Beta (Claude has public beta support, ChatGPT partial support), so the tools must keep working without it. Mine do.

**For my server:** `summarize_notes` is fine as a small demo of the third primitive. If Stockroom wants the weekly summary to be reliable for everyone, the steps in its message should become a `weekly-notes-summary` skill in step 10.

## Tool, resource or prompt? Review of the server

The question for every feature: **who should decide when it's used?** The model picks tools, the app or user picks resources, and the user picks prompts. Two more checks help:
- **Does it change anything?** Then it must be a tool, with annotations the host can see. Reading a resource or getting a prompt must change nothing.
- **Does the model need to pass a value it chooses?** Then it's a tool.

### What the server offers today

**Tools (the model decides)**
- **`create_note`: tool.** It writes to KV and makes a new ID on every call, so it has to be a tool, marked not read-only and not idempotent. It can't be a resource, because reading a resource must never change anything. It can't be a prompt, because a prompt only builds a message and does nothing.
- **`delete_note`: tool.** It removes data for good, so it must be a tool, with `destructiveHint: true` so the host can ask the user first. As a resource, a client could delete notes just by reading or pre-loading a URI.
- **`list_notes`: tool.** The model needs it mid-task, with values it chooses (`limit` and `cursor`): to find an ID, or to answer "what notes do I have?". If it were only a resource, the model would have to hope the user attached the right one.
- **`get_note`: tool, and correctly kept beside the resource.** It returns the same note as `note://{id}`, but the deciders differ. `get_note` is for when the model decides it needs a note (the prompt's step 3 relies on it). The resource is for when the user decides a note must be in the chat. Keeping both also means clients that don't show resources still reach the data.

**Resources (the app or user decides)**
- **`note://{id}` template, `resources/list` and `resources/read`: resource.** A note is fixed data at a stable address, which a rep attaches on purpose ("use this account's note"). Reading changes nothing, and the list pages with a cursor, so 500 notes are fine: the template still reads any one by its ID.

**Prompts (the user decides)**
- **`summarize_notes`: prompt.** A manager starts it on purpose, from a menu, with an optional category. It returns a message, and the model does the work with the tools.

**Neither: a protocol notice**
- **List-changed notification.** Not a primitive. It's a notice on an open `subscriptions/listen` stream that tells clients to list resources again. It's sent from the tools that change the list (create and delete), never from a read.

### What should move, or change

1. **`summarize_notes` should become a skill in step 10.** Its value is the procedure (page through, filter by date, cite the source notes), and a procedure is best loaded by the model when the task comes up, not picked from a menu. Until then, it stays as a small demo of the third primitive.
2. **Give `list_notes` an optional `category` filter.** *(Done in step 8 of "What I did".)* This is a tool improvement, not a move. Today the prompt has the model page through every note to find one category. Storing the category in the KV key or metadata and filtering on the server would cut the number of tool calls and the context used. Tags or search by word would also be tool arguments, not resource templates such as `note://search/{word}`.
3. **Let `get_note` and `create_note` return a `resource_link` to `note://{id}`.** *(Done in step 8 of "What I did".)* This is optional. The result would point at the resource, so a host can offer to attach the note, and the tool and resource stay connected.
4. **Nothing should move the other way.**
   - Some features stay tools: no tool is just static data the user wants to attach, so none should become a resource.
   - No new static resource: a "recent notes" resource is tempting, but it changes all the time, and "recent" depends on when you ask, which is a tool's job.
5. **Check again in step 4, when users sign in.** The tools, the list and every `note://` read must then return only the caller's own notes. A note owned by someone else must look exactly like a note that doesn't exist. Results are already `cacheScope: "private"`, so no shared cache mixes users.

I made changes 2 and 3. Change 1 waits for step 10.

## Practise Questions
1. A
2. B
3. B
4. D
5. D
6. A
7. B
8. C
9. D
10. B
11. C
12. B
13. A
14. D
15. A

## Reflection

- **What I learned:** An MCP server can offer more than tools. A prompt lets a user start a whole task with one click: when I picked "Summarize my notes" in claude.ai, my server's message ran the full cycle of listing, reading and summarizing. The real difference between tools, resources and prompts is who decides. In claude.ai I picked the prompt, but in ChatGPT I just typed "summarize notes" and the model picked the tools itself.
- **What was hard and how I got past it:** The concepts were clear, but the clients behaved differently from what I expected. claude.ai said "Failed to attach prompt" because I typed `Customer` with a capital C. ChatGPT never showed my prompt, and asked me to approve every note one by one. I got past it by checking the server with the MCP Inspector, which showed the prompt and the notes working, so I knew the gaps were in the clients and not in my code.
- **What I will learn next on my own:** How sign-in works for a remote MCP server (OAuth and Better Auth, for step 4), so each user sees only their own notes, and how skills over MCP (step 10) can replace prompts, since they also work when a user just types a request.
