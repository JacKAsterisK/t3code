# Outside agents

Connect external agents (Claude Code or Codex in your terminal, ChatGPT, or any OAuth-capable MCP client) to your T3 Code environment over MCP to read projects/threads, launch and message threads, and monitor events.

For direct access, register each machine's MCP URL with the agent. Its standard
T3 tools act on that machine, and `t3_environment_links` lists your other linked
machines: the agent passes a listed `environmentId` to the same tools to work
there, within the access that link carries. That is the route for ordinary work
on your machines, projects and threads.

For one entry point across an approved LAN fleet, an administrator can instead
set up a scoped fleet task client on the gateway environment: its `t3_lan_*`
tools select the destination machine. Fleet credentials keep their machine,
project and task limits; they do not become general-access credentials. An
agent that has no such client sees those tools report no environments or that
LAN routing is disabled. That means only that this optional route is not set
up, not that a machine is unreachable, and it is no reason to add a task client
or credentials.

## Add T3 Code to an assistant app

Open the command palette (`Cmd/Ctrl+K`) and run **Use T3 Code in another app (MCP)** (or open **Settings → Sharing & access**), pick your app, and follow the prompts.

- Cloud assistants (like ChatGPT or Claude) require **T3 Connect** enabled on the environment.
- To also reach other machines through the same connection, enable **Settings → Labs → Linked environments** and [link them](./remote-access.md#link-another-environment).
- To copy the raw MCP endpoint (`https://<environment-address>/mcp`) of the machine you are on, use **MCP URL** in **Settings → Sharing & access**: it is the T3 Connect address when the tunnel is on, otherwise a `localhost` or `https://` address. For a saved remote environment, open its menu in **Settings → Environments → Copy MCP URL**. OAuth requires `https://` or `localhost` (plain `http://` LAN/Tailscale addresses cannot complete OAuth).

### CLI clients and ChatGPT

- **Claude Code**:
  ```sh
  claude mcp add --transport http t3 https://<environment-address>/mcp
  claude mcp login t3   # add --no-browser on headless hosts
  ```
- **Codex**:
  ```sh
  codex mcp add t3 --url https://<environment-address>/mcp
  codex mcp login t3    # add --no-browser on headless hosts
  ```
- **ChatGPT / other OAuth MCP clients**: Add a custom remote MCP server pointing to `https://<environment-address>/mcp` with **OAuth** authentication (no client ID or secret needed).

## Approve access and permissions

The first time an outside agent connects, approve its sign-in page (via your T3 Connect account, an already-authorized browser, or a one-time pairing code from **Settings → Sharing & access** / `t3 auth pairing create`).

- **Read only**: Inspect projects, threads, providers, and models.
- **Supervised → Full access**: Also launch, message, and stop threads up to the granted permission mode. Managing [workflow runs](./workflows.md) or using approval-skipping agent modes requires **Full access** (or your policy's maximum mode).
- Sign-ins last **30 days**; revoke anytime in **Settings → Sharing & access**.

## Available tools and limits

Tools that act as a running T3 thread (`delegate_task`, `create_threads`, `request_secret`, `html_render`, `preview_*`, `device_*`, `t3_worktree_handoff`) only work for agents running **inside** T3 Code.

- Use `t3_thread_launch` + `t3_thread_wait` / `t3_thread_read` to run and follow work.
- Pass `projectId` or `threadId` explicitly (or `allProjects: true` on `t3_thread_list`).
- **MCP Events (`io.modelcontextprotocol/events`)**: Bots can poll, stream, or subscribe via HTTPS webhooks (up to 1-hour leases; latest 1,000 milestones buffered in memory) for turn, approval, guest, PR watch, and workflow events. For local webhook testing, set `T3CODE_MCP_WEBHOOK_ALLOWED_HOSTS=localhost,127.0.0.1` on the server.

## Host scripts (`t3 thread`)

On the server machine itself, drive threads directly without OAuth:

```sh
id=$(t3 thread start . "Find why the tests are slow")
t3 thread send "$id" "Now fix it" --wait
t3 thread show "$id"
t3 thread list
```

`.` means the project that contains the current folder, or a git worktree of
its repository; a project id also works. A new thread uses the project's
default model and permission mode, and runs in the project folder unless you
pass `--worktree <base-branch>`. Its title is the message's first line, or
`--title`; add `--generate-title` to have it named from the message, as threads
started in the app are. `send` never interrupts: a busy thread gets the message
as its next turn. Pass `-` as the message to read it from stdin.

Use `--provider <id> --model <slug>` to select a model and `--option id=value` to set provider options. `--wait` prints the reply and exits 1 on failure or stop, or 2 when waiting for input. Add `--json` for structured output with the thread ID.

To choose the model, pass `--provider <instance-id> --model <slug>`. Add
`--option id=value` for each model option. For reasoning effort, Codex uses
`--option reasoningEffort=high`, while Claude uses `--option effort=high`.
Option ids and allowed values depend on the provider and model; use those
reported by `orchestrator_capabilities`. `true` and `false` set on/off options.

`--wait` prints the agent's reply. It exits 1 when the run fails or stops, and
2 when the agent waits for an answer you give in the app. Add `--json` for a
result that always includes the thread id.

## Remove an agent

Approved agents appear under **Settings → Sharing & access** like other clients.
Revoke one there to cut off its access immediately. A sign-in lasts 30 days;
after that the agent asks you to approve it again.

A gateway may instead request renewable task access. The sign-in page identifies
that request and limits it to Auto or a lower mode, within the machine and project
policy configured for that gateway. It can renew for up to 90 days before you
approve it again. Revoking its connection stops both access and renewal.

### Answer provider permission requests

Permission responses need the separate, unchecked approval option when signing
in. Full access and ordinary pairing codes do not include it. To use a code,
create an approval-capable agent code in **Settings → Sharing & access**, then
select the approval option on the agent sign-in page too.

An agent can read a request with `t3_approval_request`, show its complete
permission and lifetime, and respond only after your consent. Initial support
is local Codex 0.159.0 permissions requests with a verified native profile.
Accept grants the requested permissions for the whole provider turn. Commands,
file approvals, Chrome requests and other providers remain in the app.

A committed response is still pending delivery. A written response confirms the
native transport write; it does not confirm tool execution. An uncertain response
needs inspection before another attempt. Remove approval permission for a session
or this application's sign-ins in **Settings → Sharing & access**. Signing in
without approval permission removes earlier approval rights in the same consent
family, while other access remains available.

### Approvals through a linked environment

In the destination's **Sharing & access → Linked approval access** (or the
mobile environment's settings), create an approval link identity for the exact
source environment. On the source, request approval permission while linking
and paste a deliberately approval-capable pairing code from the destination.
This creates a new sign-in; existing link credentials keep their original rights.
Back at the destination, select that exact new peer sign-in, bind it to the
chosen link identity, and enable its approval policy. Fleet links also need
this destination's current signed fleet approval policy. Full access alone
never enables approvals.

For an existing thread, select its exact ID, the stable link identity and the
source agent's opaque client ID, then create a thread delegation. Find that
client ID in the source's agent sign-ins; matching app names are insufficient.
You can inspect and revoke delegations and bindings in the same settings.

A fresh sign-in gets a fresh client ID. To retain an earlier identity, explicitly
select the old and new source sign-ins under **Continue a source client identity**.
Choose sign-ins for the same app with unchanged permission limits; changed
authority needs a fresh identity and destination delegation.
To renew a peer binding, pair again, then select both the new sign-in and the
previous binding. These operations invalidate the old sign-in. Replacing a link
identity ends its delegations and starts without approval permission. Original
approval and creation records remain unchanged.
