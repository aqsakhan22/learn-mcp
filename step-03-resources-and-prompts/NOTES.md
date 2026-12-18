Live /mcp URL: https://learn-mcp-step-03.aqsakhan-dev.workers.dev/mcp

## Deployment verification

- Deployed Worker: `learn-mcp-step-03`
- Deployed version: `f87323df-b333-48d7-bba9-529318306975`
- The live `/mcp` endpoint was reachable.
- `tools/list` exposed `create_note`, `get_note`, `list_notes`, and `delete_note`.
- `resources/templates/list` exposed `note://{id}`.
- `prompts/list` exposed `summarize_notes` with an optional `tag`.
- Verification was read-only; no notes were created or deleted.

## Instruction 4: `summarize_notes`

MCP prompts are rarely used today because they are user-controlled and client support varies: a client may expose them as a slash command or menu item, or may provide little prompt UI at all. Reusable procedures are increasingly served as skills instead.

A prompt is a named, parameterized message template. The user chooses it, supplies its arguments, and the client puts the messages into the conversation. A skill is reusable instructional knowledge served over MCP, commonly as a resource. The model or host loads a skill when the task needs it rather than waiting for the user to choose a named prompt.

Prompts load when the user selects them, usually before the task starts. Skills load on demand during a task when the model determines that their instructions are relevant. Prompts and tools/resources remain the portable fallback: they use standard MCP methods, while skill support is newer and still varies between clients. Claude, ChatGPT and the MCP Inspector may therefore show prompts and skills differently even when the server behavior is correct.

## Instruction 5: Tool, resource or prompt?

The server's capabilities use the MCP primitive that matches who controls the action:

- `create_note` is a **Tool**. The model initiates it when the user asks to save a note. A tool is appropriate because creating a note changes KV state.
- `get_note` is a **Tool**. The model initiates it when it needs to retrieve one note by ID. A tool is appropriate because the model chooses when to fetch a specific note during its reasoning.
- `list_notes` is a **Tool**. The model initiates it when it needs to browse or find notes. A tool is appropriate because the model chooses when to search and how to follow pagination.
- `delete_note` is a **Tool**. The model initiates it only after the user asks to remove a note. A tool is appropriate because deletion changes state and is destructive.
- `note://{id}` is a **Resource**. The host application or user chooses which note resource to attach or read. A resource is appropriate because it exposes read-only note content at a stable URI for deliberate context attachment.
- `summarize_notes` is a **Prompt**. The user chooses it, optionally supplies a tag, and receives prepared messages. A prompt is appropriate because it is a reusable, user-selected workflow rather than an operation that performs work on the server.

`get_note` and `note://{id}` both retrieve the same underlying note content for different control models. `get_note` lets the model decide to fetch a note by ID while it is answering a request. `note://{id}` lets the host application or user deliberately attach or read a note as conversation context. Keeping both also gives clients that do not expose resource controls a tool-based fallback.

Review conclusion: nothing should move to another primitive. The four stateful or model-directed operations remain Tools, deliberate read-only context remains a Resource, and the user-selected summary workflow remains a Prompt.

## Manual resource notification test

The local server ran at `http://localhost:5173/mcp`. An open `subscriptions/listen` connection requested `resourcesListChanged=true`, and the server acknowledged it with subscription ID `listen-1`. While that listener remained open, a fictional note titled **Manual resource notification** was created successfully with `create_note`, and the listener received `notifications/resources/list_changed`. This confirms that a subscribed client can be notified when a successful `create_note` changes the available resource list.

## Client-testing evidence

### Claude Free

- Successfully connected to the Step 03 MCP server.
- `create_note` worked.
- The `summarize_notes` MCP prompt was exposed in the Claude UI.
- Selecting `summarize_notes` with the exact tag `pricing` successfully summarized the matching note.
- This test does not establish whether Claude read the note through the MCP Resource; the `get_note` fallback may have been used.

### MCP Inspector

- Successfully exposed the `note://{id}` resource template.
- Successfully read the concrete resource for the fictional **Supplier pricing review** note.
- The returned resource was `text/plain` and contained the note fields and body.
- This provides independent proof that the Resource implementation works.

### ChatGPT Free

- Successfully connected to the Step 03 MCP server.
- `create_note` worked and created the fictional **ChatGPT Step 03 Test** note.
- ChatGPT did not expose or read the individual-note MCP Resource in this test.
- No selectable `summarize_notes` MCP Prompt was visible in the ChatGPT UI.
- This does not mean ChatGPT MCP support failed: tools worked, while Resources and Prompts were not surfaced in this client test.

### Conclusion

MCP server capability and client UI support are different. A server may implement a primitive correctly even when a particular client does not expose it.

Practice questions completed independently without AI or code assistance.

## Reflections

### 1. Tool vs Resource

I learned that Tools are actions that the AI can choose to perform based on the user's requirements. Resources provide read-only context. Access to a protected Resource should be checked using authentication and authorization.

### 2. Prompt

I learned that Prompts are reusable instructions or workflows that guide the AI on how to perform a task, and the user chooses when to use them.

### 3. Client support

I learned that ChatGPT and Claude can have different capabilities even when they connect to the same MCP server. In our testing, Claude exposed the Prompt, ChatGPT Free worked with Tools but did not expose the Resource or Prompt, and MCP Inspector successfully verified the Resource.

