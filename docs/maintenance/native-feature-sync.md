# Native feature sync

This file records, for each fork behavior that overlaps upstream T3 Code, what
upstream supplies, what the fork still needs and the decision. The policy is in
[AGENTS.md](../../AGENTS.md#prefer-native-t3-capabilities). Update the affected
rows on every upstream sync. A decision other than `keep` needs the owner's
approval before code or runtime changes.

## Baseline

- LAN 1.0.55 refresh: upstream `4d01919e67` on `lan/upstream-merge-20261126`.
  Application 0.1.13. Upstream migration 120 appends as LAN 134; home repair
  recognizes schema 134.
- LAN 1.0.55 upstream merge: upstream `6378cabd19` (933 commits after
  `15d945faef`), merged in two stages (`f29c824614`, then `6378cabd19`) on
  `lan/upstream-merge-20261126`. Upstream migrations 106 through 119 append as
  fork 120 through 133; application 0.1.12; home repair recognizes schema 133.
- LAN 1.0.44 integration in progress against upstream `15d945faef` (311 commits
  after `e6d521012d`). Upstream migrations 103 through 105 append as fork 117 through 119.
  The target schema is 119, pending the Windows gate and packaged data audits.

- Upstream sync in preparation for LAN 1.0.39: upstream `e6d521012d` (2,111 commits after `ee90bdc940`), application 0.1.11 and toolchain generation 139. Upstream migrations 083 through 102 append as fork 097 through 116. Home repair recognizes schema 116.

- Upstream sync 2026-11-12: upstream `ee90bdc940` (680 commits after `12f3244e0593`), published as LAN 1.0.38 from `d83b739562` (application 0.1.9, toolchain generation 138); previous published LAN 1.0.37 is `68a7fb629f`. Upstream migrations 081 and 082 become fork 095 (ProjectionMessageSearchText) and 096 (TurnItemConversationIndex); schema 96.

- LAN 1.0.37 preparation: upstream `12f3244e0593` (2026-11-09, Claude Fable 5.2), on `lan/upstream-sync-20261107`. Previous published LAN 1.0.36 is `6660ea19b3133a1293260bd941007c07a20b7b13`. Application version 0.1.7 and schema 94 are unchanged; upstream added no migrations.

- LAN 1.0.35 preparation: upstream `202d5b5616e3edf65706371e2b8a9c4f486d0a96` (2026-11-06), on `lan/release-1.0.35-20261106`. Previous published LAN 1.0.34 is `ceabe588958f5b1a4acb166d76fb30a711d651b8`. Application version advances to 0.1.7 and the fork schema to 94.

- LAN 1.0.33 preparation: full upstream `30654b3e91a51937d1dba18fc83af19d8003f5ca` (2026-11-01), on `lan/1.0.33-mcp-session-initialize`. Previous published LAN 1.0.32 is `a526e4ba83cba19fd1196fe95f4fccbead4bab1e`. Application version remains 0.1.6; schema advances to 91.

- LAN 1.0.32 preparation: upstream `58a407c093` (2026-11-01), on `lan/1.0.32-mcp-discovery-diagnostics`. Previous published LAN 1.0.31 is `6cd66ca721b910d39fd1fcaa58d31b91a7c6f344`. Application version 0.1.6 and schema 90 are unchanged.

- LAN 1.0.31 upstream refresh: `37d7615a91d880c3776d575e1152b9c955104de2` (2026-11-01), on `lan/1.0.31-peer-dns-fallback`. No native database migration or application-version change. Previous published release is LAN 1.0.30 at `132feb2630ed9aa586197e21b3c6f0c7193dcef1`.

- Previous sync: `pingdotgg/t3code` `main` at
  `575579d68ac4bae09f8426a345d4a3eac1e90c67` (2026-10-31), merged on
  `lan/release-1.0.30-20261031`. This adds one upstream commit after LAN 1.0.29.
  App, server, desktop and contracts remain upstream 0.1.6; the fork schema is 90.
- Earlier shipping release: T3 Code LAN 1.0.29, fork
  `b354a2d6c04350a06afd7316efdabebb235116e7`, published with its full
  authenticated download verified. LAN 1.0.30 was subsequently published and its authenticated download verified.
- Historical AnvilToad configuration observed 2026-10-28: `linkedEnvironmentsEnabled` unset
  (off); no `userdata\lan-routing.json`, so every `t3_lan_*` call is denied; no
  peer-link secrets; eight connected fleet link deliveries;
  `sidebarThreadGrouping: "machine"` and `boringSidebarEnabled: false`.

## LAN 1.0.43

- In Settings ? Sharing & access, the environment owner can enable **Allow Auto
  threads to start Full access threads**. The default is off. Local agents must
  request Full access explicitly. A linked launch or delegate requires the
  policy on both environments, a Full access link and peer support for the
  owner-policy request. The administrator's
  runtime ceiling still applies.
- Assisted Full access launches record the requesting thread, Auto and Full
  access modes, and the owner policy in the child creation event. Linked
  audits bind the caller to its authenticated peer credential and verify the
  source environment when the credential has that binding. The child
  conversation identifies the peer that reported the thread details.
- In the sidebar project filter, **Show subagents** defaults off for each user.
  Local subagents and cross-environment delegates appear when enabled. Pinned
  subagents remain in Pinned, and unpinning returns them to the selected filter.
- The trial merge from upstream `e6d521012d` to `10586f9e31` brought 301 commits,
  three migrations and 40 conflicted files. The urgent 1.0.43 changes ship from
  the 1.0.42 upstream baseline. The new upstream integration is scoped to 1.0.44.

## LAN 1.0.42 recovery build

Stopped Gen2 admission now reports the historical approval card with a matching
cancelled request and interrupted node/run even if the node's nullable
`runtime_request_id` SQL column was left empty by the projection writer. The
node payload, request, thread and run still have to agree. This exception leaves
the saved work digest unchanged and requires no migration.

The packaged native helper accepts `diagnose-stale-work --snapshot ABSOLUTE_T3_HOME`.
It takes a local online SQLite backup while T3 runs and reports counts and
approval-link checks. Treat the report as diagnostic evidence. Hub takes fresh
stopped admission for activation and rollback.

## LAN 1.0.40 hotfix

Native activation now excludes the derived `inline_work_output` turn-item field
from the stopped-work fingerprint. This lets Hub verify an update from schema 96
when completed runs retain display-only plan rows. The schema-109 backfill still
runs, and the fingerprint continues to cover the durable row payloads.

The admission follow-up reports a waiting approval card as stale after 24 hours
when its thread has no active or queued run, its linked or latest run is terminal
and no pending request or unsettled approval receipt remains. Gen2 activation
can carry the card without changing its durable work digest. Hub opts into
this admission only when it supports rollback with stale cards. A running
version still owns its guarded-close
decision and may need a normal close before this update.

## 2026-11-29 sync decisions

- Keep decision 17 and LAN-owned MCP events. The upstream tool exposure and
  forge lookup changes retain fork admission and incoming launch provenance.
- Apply the native reachability fix (rows 1, 4 and 13). Link lists probe live;
  older persisted reachability errors are cleared by migration 134 (row 12).
  Peer calls, thread reads and unlink keep the fleet pin, and tool sends keep the
  live write ceiling. Fleet pickup retains labels supplied by their saved routes.
- Adopt native configurable sidebar rows and keep machine grouping, machine-scoped
  task creation and owner badges. Rows under machine headings omit the machine.
- Use native thread links for LAN copies, including linked thread chips. Existing
  telemetry and cloud conditions cover the upstream analytics and relay changes.
- Regenerate the production stage locks from the root lock with the fleet keyring
  dependency and the updated Cursor and Effect patches (row 11).
- Upstream #44015 added `epub-preview.html` as a second Vite entry. Scope LAN
  HTML branding and its three-anchor check to the main entry, `index.html`.

## 2026-11-26 sync decisions

- Keep (decision 17, owner-approved): the fork owns MCP `events/*`. Upstream now
  always serves MCP `2026-07-28` with native milestone events (SEP-3415) and
  sessionless requests. LAN serves `2026-07-28` only while agent events were on
  at startup, and then `McpEventsEndpoint` answers `events/*`. Upstream's
  milestone events and sessionless approval are therefore unavailable in LAN;
  their tests carry a documented skip (`036f9bccfc`). Revisit when the fork's
  events move onto the native implementation (row 16).
- Keep the fork's graceful desktop stop over stdin; other launches use
  upstream's `stopOnLauncherLoss` grace-period exit.
- Adopt upstream's revoke-at-peer on unlink and its RFC 7009 revoke endpoint.
  A `client_id` still selects the fork's task-grant revoke, and revocation by
  token covers fork-attributed `mcp-client:<approver>` sessions.
- Adopt upstream's install-id-only telemetry identity behind the LAN guard.
- Upstream's workflows reach linked environments through the peer client; the
  fleet write ceiling caps their writes like every other link use.
- Sidebar rows follow upstream's environment line; a row under a machine
  heading does not repeat the machine.
- Upstream replaced the render-scenario project with `scripts/metrics`. The
  fork's machine-activity renders scenario is removed; porting it to the
  metrics probes is a follow-up.

## 2026-11-20 sync decisions

- Keep the LAN OAuth approval bindings, fleet access caps, and fixed peer
  credential expiry. The upstream peer transport still forwards the sender and
  interaction limit, and the destination checks those against the approved link.
- Keep direct LAN thread links, Hub-owned updates, machine grouping, task owners,
  and the `usage_report` registration. Usage notices use upstream's shared
  presentation copy.

- Auto threads can send, queue or steer messages to Full access threads.
  Restart and fresh-context sends keep the existing ceiling.
- Auto threads can explicitly launch or delegate Full access threads. An omitted
  or inherited runtime mode keeps its existing behavior. Auto threads can also
  configure the model and organize existing Full access threads. This includes
  Antigravity Gemini 4 Neon via both launch and delegation.
- Linked calls require Full access approval for the destination. Both changes
  retain the sender's interaction-mode ceiling and managed runtime caps. Lower
  modes and ordinary OAuth clients use their existing limits. The tool
  authorization and dispatch checks share the fixed rule.
- The web and desktop sidebar lists cross-environment delegated threads on the
  machine where they run when Group by machine is on. Local subagents and side
  chats continue to appear under their parent.
- Antigravity offers upstream Auto when the ACP session advertises native
  `auto`. Requests the provider still sends go through the permission UI.
  Managed runtimes that lack native Auto keep their existing modes.

## 2026-11-12 sync decisions

- Row 12: upstream migrations append as 095–096, registered in `home-repair.ts` `supportedMigrationIds`.
- Rows 2–6 and 13: adopt upstream's sender-thread forwarding (`T3-Sender-Thread`), `tool_search` with deferred tool listing, the loopback refusal and the address guard for existing peer links. The fork's `writes` flag, owner stamp, admission checks and approvals mint gate stay. Deferred listing also hides the LAN tools and `usage_report` until a client loads them through `tool_search`. Upstream's hosted agent-approval redirect is gated on `isLanDistribution`, so LAN builds keep the local `/connect-agent` page. OAuth HTTP now reads `CloudLink`; fork tests provide an unlinked stub (`lan/cloudUnlinked.testkit.ts`).
- Rows 9 and 11: adopt upstream's Windows `t3 service` launcher options and launcher protocol. The LAN client stays unmanaged (`protocol: undefined`), and `nativeUpdatesEnabled` still guards both launchers and the Electron updater, which adds upstream's AppImage relaunch inside the gate.
- Row 11: staging locks refreshed (playwright-core 1.64.1, patched `@cursor/sdk` 1.2.0). `prepare-stage-locks.ts` now reads patch files up to 16 MiB, like its other inputs. Upstream's Cursor SDK patch is 5.1 MiB, because it diffs minified bundles. The cap only bounds build-time input reads.
- Windows-only upstream test failures, also failing on upstream itself on Windows and not reached by LAN builds: `pinnedRuntime` (6) and `serviceLauncherClient` (5) need symlink privilege; `serviceSelectionLock` (1) and `bootService` "serializes a local install…" (1) hit EPERM when renaming a directory onto an existing one.
- Scheduler: adopt upstream's missed-slot and run-failure recording. Run-failure recording forks outside native admission, so it never holds off updates while it waits for a run's outcome. `cancelDelegatedTask` is admitted like the other delegated writes.

## LAN 1.0.37 sync decisions

- Rows 4, 6 and 13: keep the LAN approval and fleet RPC guards beside upstream's new provider-auth guard, and adopt upstream's ceiling-resolved MCP access default (`auto`) with the LAN approvals toggle.
- Row 2: keep the `t3_lan_*` task-client route; its descriptions now send general-access callers to `t3_environment_links` ([LAN task routing](../operations/lan-task-routing.md#when-an-agent-should-use-these-tools)).
- Row 12: migrations 001–094 unchanged.
- Second merge to `12f3244e0593` for Claude Fable 5.2. Rows 4–6: upstream level-bound approval codes (`AUTO-…`, subject names the level) coexist with LAN approval-capable codes; a code is never both, and the sign-in page hides the approvals option for a level-bound code. Upstream's "Use T3 Code in another app" wizard needs T3 Connect, so LAN builds show it as unavailable. Rows 1 and 9: peer-link describe adopts upstream's rejected-certificate error over the LAN probe diagnostics; the desktop first-launch `t3` install keeps the LAN command name. Plan mode is removed upstream, with the fork's owner stamp on its implement-in-new-thread path. The LAN empty state never shows the public `t3` installers. Production staging locks refreshed (Clerk, Expo and React Native minor updates).
- Hosted-link callers stay pinned by the `distributionPolicy.test.ts` guard; upstream added none. Usage limits adopt upstream's pooled cross-environment page; the fork adds only a stale-reading notice for kept readings older than 30 minutes.

## LAN 1.0.35 sync decisions

- Rows 2–6 and 13: adopt upstream's scoped MCP registrations, in-process middleware, hosted thread links, crypto services and authenticated HTTP access management. Keep stateless events admission and discovery diagnostics, per-call launch provenance, explicit approval consent, revocation and fleet access ceilings. LAN-origin links retain their direct web origin; upstream hosted links remain available for upstream clients.
- Rows 1, 7 and 9: keep signed encrypted fleet transport, DNS fallback and the independent LAN identity. Adopt upstream desktop environment handling and graceful quit changes while retaining the guarded shutdown handshake, disabled cloud/telemetry and Hub-owned update path.
- Rows 3, 8 and 14: adopt upstream mobile workspace layout, queued-thread visibility and scheduler fresh-session binding while retaining machine grouping, task ownership, per-machine task creation and native update admission. The mobile grouping control moves into the shared workspace menu with the native layout.
- Row 12: preserve migrations 001–091 unchanged and append upstream's index removal, delegated recovery indexes and scheduled-task thread mode as **092 DropOrchestrationEventCorrelationIndex**, **093 DelegatedRecoveryIndexes** and **094 ScheduledTaskThreadMode**. Home-repair inspection and packaged audit targets advance to 94. Adopt upstream projection pruning and its snapshot/recovery checks while retaining fork-owned metadata.
- Rows 10–11: keep the gateway deferred and use one local Windows candidate with refreshed production staging locks, offline dependencies and toolchain inventory. Publication uses the existing Portal channel; this synchronization does not install or restart a running environment.

## LAN 1.0.33 sync decisions

- Rows 4–6 and 13: retain strict MCP Events stateless admission, authenticated per-call identity, explicit approval consent and revocation gates. Header-only session initialization follows Effect's stateful adapter, preserving events advertisement; explicit protocol claims still use strict validation. Sanitized discovery logging stays in place. This fixes a reproduced source defect; actual ChatGPT discovery and wake remain unverified.
- Rows 2–3, 8 and 14: combine upstream thread tags, hidden-thread filtering and mobile list memoization with machine grouping, task owners, owner assignment and per-machine new-task targets. ACP and OpenCode prompts retain owner attribution alongside upstream prompt/steer changes.
- Rows 6–7 and 9: adopt upstream machine-wide managed policy, provider/runtime ceilings and case-insensitive bearer parsing. Policy locks apply after derived fleet settings; the encrypted fleet listener also refuses remote access when policy disallows it. Policy-driven session revocation uses the fork's guarded authority/grant removal. Independent LAN telemetry remains disabled and stock updates stay inert. No live policy or network setting is changed by this source integration.
- Row 12: append upstream's boolean settled-override repair as fork migration **091 RepairBooleanSettledOverride**. Preserve identities 001–090, add home-repair support and target schema 91 in the packaged audits.
- Row 11: adopt upstream's pinned ffi-rs dependency and matching runtime externals. Refresh production staging locks and a new offline toolchain inventory; retain the one-build Windows packaging path and data-preservation audits. No deployment or restart is part of this preparation.

## LAN 1.0.32 sync decisions

- Keep independent LAN identity/cache directories and the single-build Hub packaging path while adopting upstream prepared server bytecode. Package the new helper and run the existing native artifact checks.
- Keep renderer registration and guarded update admission while adopting non-blocking remote-open discovery. The combined config-stream test retains pending/cached discovery, buffered settings, ACK ordering and same-session window-disconnect checks.
- Adopt upstream child-approval presentation, sidebar focus/spacing, release-note highlights and startup profiling. Keep task owners, machine grouping, approval authority and the signed-IP DNS fallback.
- Add sanitized discovery metadata in the existing rotating trace/log path. This observes admission and capability injection; it does not change discovery, request a rescan or certify platform event registration.

## LAN 1.0.31 sync decisions

- Keep task owners and machine grouping alongside upstream sidebar disconnected-state handling, scheduler interruption cleanup and one-time schedules. Keep native update admission around scheduler work.
- Keep the command-bound acknowledged Codex writer while adopting upstream output-stream failure handling. Preserve approval receipts, authority and delivery boundaries.
- Adopt upstream desktop host focus, composer, preview-port and provider fixes. Keep the independent LAN identity and single-build release path.
- Fleet routes retain working IPv6. Only a hostname-resolution error permits the signed numeric origin as a socket-lookup fallback; certificate and key verification are unchanged. Connection errors report the hostname, underlying DNS/socket code and timeout where available. No POST replay, DNS configuration or permission change.

## LAN 1.0.30 sync decisions

- Rows 2 and 6: Windows ACP shell launches keep piped input rather than creating
  a detached console. Preserve the requested process-tree ownership and teardown;
  direct executables and POSIX groups keep their existing detachment. Persistent
  provider probe fixtures use real clocks so transport deadlines are observable.

- Row 8: adopt the native model/effort picker layout fix, additive reasoning-role
  metadata and ordered Grok effort choices. Keep machine grouping, task owners
  and stored model/agent choices unchanged. Existing browser and provider cases
  cover the native controls; the user-skipped manual Chrome check stays skipped.

- Rows 6 and 12: retain the native runtime and access contracts. Correct the
  Windows verification fixtures to use native launcher shims, real directory
  junctions, shell-quoted Git command paths, portable Git input/config files,
  valid trim-sensitive filenames and Git's emitted path separators. The alias
  replacement cases now run without elevated symlink privileges. Keep the
  POSIX-specific cases on POSIX; no new skip or timeout allowance is added.
- Rows 9 and 11: keep the single-build Hub/Portal path. Reuse the immutable
  129 toolchain generation, including its official public registry metadata
  correction; production locks, package versions and migration IDs are unchanged.
  The fleet-startup and bounded update-query fixes from 1.0.29 remain in place.

## LAN 1.0.29 sync decisions

- Rows 4–7 and 14: enrollment constructs the shared encrypted transport before
  any approval/core service captures it. This restores fleet sync, owner-directory
  refresh and the path that populates pinned peer trust. Saved identities, access
  choices and the separate approval opt-in are preserved. Live two-machine
  verification follows installation; publishing alone does not certify it.
- Row 12: maintenance and live update-readiness compute child-result transfer
  keys once with a materialized anti-join. NULL and mismatched target semantics,
  carried work and v1/v2 work generations remain identical to the old query.
  The regression checks outcomes and rejects correlated full transfer scans.
  Generation v2 already uses bounded DB/WAL header reads; no v3 or Hub protocol
  change is introduced.
- Rows 2–3 and 8: adopt upstream project pinning/archiving, stable picker order
  and scratch-project reconnect handling. Keep machine-specific new-task targets,
  machine grouping, owner badges, assignment and owner filters on all clients.
- Rows 6 and 13: retain the intersection of bearer scopes and current stored
  scopes. A retained bearer cannot acquire newly widened rights; current scope
  removal still applies. Native fleet address discovery supplies the host platform
  to upstream's Windows host-only-adapter filtering.
- Schema: upstream migration 076 ProjectPinArchive is appended as fork **090
  ProjectionProjectsPinArchive**. Existing 001–089 identities stay unchanged;
  home repair and packaged audits support 90. No gateway cutover or live-home
  mutation is part of this release.
- Rows 9 and 11: retain Hub-managed distribution and inert stock update paths.
  Refresh production staging-lock input evidence. The measured MCP tool budget
  is 52,949 bytes (102 more for upstream project-update schema fields); provider
  instruction budgets stay unchanged. Use one fresh local build and its packaged
  functional audits. Chrome remains skipped; native mobile inspection and paid
  model replay remain unrun.

## LAN 1.0.28 sync decisions

- Rows 2–3: keep authenticated native links and adopt upstream side-chat
  lifecycle locks and listed-lineage filtering. Preserve per-call provenance,
  mode ceilings, guarded transport and cancellation-safe MCP session reuse.
- Rows 4–5: guarded approvals, the authoritative event log, origin-only fleet
  relay and compatible observe/ACK consolidation are implemented. Initial
  approval support is verified local Codex 0.159.0 permissions with exact turn
  scope; other native profiles stay app-only. Explicit consent, destination
  authority, current delivery admission and durable receipts remain required.
  Agent events remain off by default. Real ChatGPT wake and live fleet delivery
  are not certified by local transport or harness success.
- Row 7: upstream `t3 up --lan` reachability selection does not replace signed,
  encrypted fleet trust. Adopt upstream OAuth secret redaction and retain the
  fork's public-origin URL handling.
- Row 8: machine grouping, owner metadata and compact accessible rows remain;
  adopt upstream title-regeneration announcements and side-chat header rules.
- Rows 9 and 11: keep Hub-managed updates. The new npm release metadata RPC is
  inert in LAN builds, as are stock self-update and track switching. Refresh
  staging locks and offline toolchain inventory for upstream dependency changes.
- Windows integration: reject ambiguous drive-relative Markdown schemes before
  file-URL rewriting; preserve the visible row across large-preview scroll-scale
  changes. Native path, subprocess and link fixtures exercise host boundaries
  without requiring elevated symlink privileges.
- Schema: no new upstream migration in this sync. The fork head is 89; retain
  additive 81–89 and matching home-repair support. Compatibility cutover remains
  an explicit guarded maintenance operation, not a publication side effect.
  Fresh-home bootstrap accepts only migration 86's exact inert compatibility
  row; changed metadata, captured facts, grants and unknown data remain refused.
- Validation: run affected source and mandatory release tests plus one fresh
  Windows build and packaged functional audits. Chrome is skipped by user
  instruction; native mobile inspection and paid model replay remain unrun.

## Data constraints

- **Migration IDs diverge.** The fork puts LAN migrations at 68–71
  (`McpOAuthGrants`, `LanRouting`, `LanTaskMutations`,
  `LanObservationGenerations`) and moves upstream's 68–75 to 72–79 (upstream
  `073_ActiveTurnItemIndexes` is the fork's 77, from the 2026-10-29 sync;
  `074_ExcludeAttachmentPlaceholdersFromSearch` and `075_SubagentDeliveryState`
  are the fork's 78 and 79, from the 2026-10-31 sync). Upstream also edited its
  `069_ThreadMessageSearch` (the fork's 73) in place to share
  `createMessageSearchTriggers` with 78.
  Upstream and the fork mean different things by IDs 68–79, so a database must
  never move between a stock build and a fork build. Retiring a LAN table keeps
  its migration file. Dropping the table takes a new forward migration plus
  home-repair support.
- Upstream now compares migration numbers across builds: the environment
  descriptor carries `databaseMigration`, the npm `t3` manifest carries the
  release's head, and a Stable/Nightly switch refuses a target whose head is
  lower than the database's (`trackSwitchBlockReason` in `cloud/selfUpdate.ts`).
  A fork head is not comparable with a stock one. This stays inert while LAN
  builds report no self-update capability (`resolveServerSelfUpdateCapability`
  returns null when native updates are off), so they never offer or accept a
  track switch.
- Every upstream migration must also be added to `supportedMigrationIds` in
  `scripts/lan/home-repair.ts` and to the release audits' current schema (see
  `b428bda9d`).
- `apps/server/src/lan/NativeMaintenance.ts` and `nativeWorkStates.ts` read a
  closed `statev2.sqlite` by table and status names. An upstream projection
  change can break them without causing a type error. Their `workGeneration`
  hashes whole rows except the columns migrations derive from `payload_json`
  (`derivedColumns`); an upstream migration that adds such a column must join
  that list, or verifying a home across candidate migrations reports its work
  as changed (fork 79's `completion_delivery_state` did, fixed in `be56dd16c`).
  A fork column a migration adds as null for every row joins `addedNullColumns`
  instead: null hashes as absent and a value hashes (fork 80's
  `scheduled_tasks.owner_id`).
- Fork migration 80 `ScheduledTaskOwner` (task owners, row 14) has no upstream
  counterpart; the next upstream migration takes the number after the fork's
  head.
- Fork migration 81 `AgentEventSubscriptions` (MCP Events phase 0, rows 4–5,
  [design](agent-events-and-approvals.md)) adds only delivery-state tables
  (`agent_event_log_state`, `agent_event_subscriptions`, `agent_event_probes`,
  `agent_event_deliveries`, `agent_event_callback_verifications`). They are not
  work: `workGeneration` hashes named tables only, so rows in them never change
  it, and the migration writes no row. Webhook secrets live in the preserved
  `userdata/secrets` tree as flat `agent-events-*.bin` files, never in
  `statev2.sqlite`.

## Summary

| #   | Behavior                                         | Native equivalent                                              | Upstream status                   | Decision                                                                                     |
| --- | ------------------------------------------------ | -------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- |
| 1   | Fleet membership and machine links               | None (T3 Connect needs the cloud)                              | —                                 | keep                                                                                         |
| 2   | Agent target discovery                           | `t3_environment_links`, link-request card                      | nightly, Labs beta                | adapt ([design](native-link-adapter.md))                                                     |
| 3   | Remote task lifecycle                            | `environmentId` on thread tools, remote `delegate_task`        | nightly, Labs beta                | replace (in-app agents) · defer (gateway)                                                    |
| 4   | Remote questions and approvals                   | `t3_pending_request` with `environmentId`                      | nightly, Labs beta                | replace with row 3 · guarded approvals implemented ([design](agent-events-and-approvals.md)) |
| 5   | Task observation and notifications               | `t3_thread_wait`; delegated-task wake inside T3 only           | partial                           | keep · events implemented, off by default ([design](agent-events-and-approvals.md))          |
| 6   | Renewable task-only OAuth grants                 | 30-day outside-agent OAuth, no refresh                         | released                          | keep                                                                                         |
| 7   | Encrypted LAN endpoint, startup, reconnect       | None for Windows LAN (Connect, Tailscale, Linux/macOS service) | —                                 | keep                                                                                         |
| 8   | Task grouping by machine                         | Boring sidebar project folders                                 | nightly Labs, no machine grouping | keep (protected)                                                                             |
| 9   | Hub install, update and launch adapter           | Electron updater from GitHub, `t3 update`                      | released                          | keep                                                                                         |
| 10  | Switchyard gateway adapter                       | Outside agents on `/mcp` with `environmentId`                  | nightly, Labs beta                | defer                                                                                        |
| 11  | LAN build, distribution and update gate          | Upstream release and updater pipeline                          | released                          | keep                                                                                         |
| 12  | Native maintenance, home repair, retained import | `t3_thread_import` (#16731), "Continue threads after restarts" | proposed / released               | keep                                                                                         |
| 13  | Per-machine fleet access                         | One `AuthMcpClientAccess` mode per peer link                   | nightly, Labs beta                | keep                                                                                         |
| 14  | Task owners                                      | None                                                           | none (`cb9629e68`)                | keep                                                                                         |
| 15  | Agent usage report (`usage_report`)              | Usage page and `/usage-limits`, no MCP tool                    | released (page only)              | keep ([design](usage-report-tool.md))                                                        |
| 16  | MCP Events (`events/*`, `2026-07-28`)            | Native milestone events and sessionless requests (SEP-3415)    | released (always served)          | keep ([2026-11-26](#2026-11-26-sync-decisions))                                              |
| 17  | Codex Full access command approvals              | Granular elicitation policy with command auto-accept (#40773)  | merged for LAN 1.0.55             | keep                                                                                         |

## Rows

### 1. Fleet membership and machine links

- **Local:** `apps/server/src/lan/{LanFleet,FleetAuthority,FleetEnrollment,FleetDelivery,FleetFiles,FleetBootstrap,FleetVault}.ts`
  (about 2.1k lines, plus 2.3k lines of tests), `apps/web/src/connection/lanFleet*.ts`,
  `LanFleetSettings.tsx` and `LanFleetSetup.tsx`. Hub supplies
  `T3CODE_LAN_FLEET_ROSTER_PATH`. The output is saved client connections in each
  desktop's catalog. See [LAN machine links](../operations/lan-machine-links.md).
- **Upstream:** no non-cloud way to share client connections between desktops.
  The T3 Connect account list depends on the cloud, and the LAN profile sets
  `cloudConfiguration: "disabled"`. Linked environments (row 2) connect servers
  for agents, not client catalogs.
- **Must preserve:** owner approval with verification codes, signed membership,
  recipient-encrypted deliveries, identity by environment ID, and no plaintext
  credentials on the share.
- **Data:** OS credential-store vault, `userdata\lan-fleet-state.json`, the
  shared roster directory and saved connections.
- **Tests:** `Fleet*.test.ts`, `LanFleet.test.ts`, `LanFleetSetup.browser.test.tsx`.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when upstream shares connections between desktops without the
  cloud, or when the fleet can create native peer links from which the client
  catalog is derived.

- **LAN 1.0.44:** upstream now offers peer-assisted client pairing and link renewal.
  Keep fleet membership and delivery; use native pairing with the existing
  outside-sharing policy checked on both ends. A Full access link that derives
  its rights from a fleet exception cannot mint independent credentials.

### 2. Agent target discovery

- **Local:** `t3_lan_environments` (`apps/server/src/mcp/toolkits/lan`) and
  `EnvironmentRegistry.ts`, which reads `<stateDir>/lan-routing.json`
  (environments, grants, project and thread allowlists, models, runtime
  ceilings). A destination must advertise `capabilities.lanTaskRouting: 1`, so it
  has to run the fork.
- **Upstream:** `t3_environment_links`, `t3_environment_link` (a link-request card
  from a hint such as "my vps") and `t3_environment_unlink`, in
  `apps/server/src/peer/PeerLinks.ts` and `PeerLinkRequests.ts`. Merged PRs:
  #16684, #16695, #16698 and #17130. Nightly only, behind the Labs beta
  `linkedEnvironmentsEnabled`, which is off by default on both machines. Open
  at `1854e14d0`: #26475 (Tailscale 100.x addresses), #26551 and #26567
  (performance). The 2026-10-31 sync changed no peer-link code; #27313 only
  makes the dev-database copy script drop links.
- **Must preserve:** explicit selection by environment ID, and denial reported
  separately from an absent or offline machine.
- **Gaps:**
  - A link has one access mode. There is no project, thread or model allowlist.
  - Links last 30 days and cannot be renewed, so relinking is a recurring manual
    step.
  - A link requires HTTPS, or HTTP to a loopback or tailnet address. Fleet
    endpoints use self-signed, pinned TLS that the server-side peer fetch does
    not trust (inferred from the source; `apps/server/src/peer` is unmodified in
    the fork; not tested).
  - When Labs is off on the destination, the call returns 403
    `linked_environments_off`, which is reported as retryable.
- **Data:** the upstream peer-link tables (fork migrations 74–76) are empty on
  AnvilToad.
- **Decision:** adapt. Use native discovery for in-app agents as the first
  replacement (see Sequence). The fleet creates, renews and removes the links;
  see [Fleet-managed native link adapter](native-link-adapter.md) for the
  design, answers and proof plan. From LAN 1.0.26 the adapter is on by default
  on every machine (`fleetLinkedEnvironmentsEnabled`). It neither offers nor
  links until the fleet has a Machine access list, adopted from
  `fleet-access-seed.json` or saved in Settings, and linked environments count
  as on only for an enrolled member with an enabled roster row and a list;
  elsewhere Labs decides. A starting list waits for every enabled machine to
  run 1.0.26; after 24 hours it stops waiting only for machines silent for a
  day. A machine never links above its own access, and ignores 1.0.25 offers.
  It has not yet run between two real servers. Keep
  `t3_lan_environments` for the gateway's grant path until rows 5, 6 and 10
  are settled.
- **Tests:** `EnvironmentRegistry.test.ts`, `FleetPeerLinks.test.ts`,
  `FleetPeerHttpClient.test.ts`, `serverSettings.test.ts` (default on, only
  with a list), `McpHttpServer.test.ts` (link tools with the real default);
  upstream `PeerLinks.test.ts` and `PeerLinkRequests.test.ts`.
- **Owner:** Dan. **Rollback:** `"fleetLinkedEnvironmentsEnabled": false` in a
  machine's `settings.json` (its next pass forgets and revokes what its adapter
  made), or restore the `false` default in a release.
- **Revisit:** when linked environments leave Labs or ship in a stable release,
  or when links become renewable.

### 3. Remote task lifecycle

- **Local:** `t3_lan_task_{launch,list,read,send,interrupt}`, routed by
  `EnvironmentRouting.ts` to `NativeTaskService.ts` (which wraps
  `ThreadLaunchService`, `ThreadManagementService` and `OrchestratorMcpService`)
  or to `RemoteTaskTransport.ts` (an OAuth MCP client that calls the same
  `t3_lan_*` tools on a fork destination). Receipts are stored by migration 070.
  These files total about 1.6k lines, plus 1.7k lines of tests. The only
  intended caller is the unpublished gateway (row 10). Since LAN 1.0.26 in-app
  threads don't see the ten tools, which refuse every thread caller
  (`hiddenFromThreads`); outside clients still do.
- **Upstream:** an `environmentId` parameter on `t3_thread_launch/list/read/send/wait/interrupt`,
  `t3_queue`, `t3_project_*` and scheduling (#16684). `delegate_task` can run in
  a linked environment, with a restart-safe follower that wakes the parent
  (#16719, `RemoteDelegation.ts`). `clientRequestId` retries are hashed per
  caller. `T3-Mode-Limit` caps a link at the caller's modes. The `linkOrigin`
  fence keeps work below full access inside its link (#16695). Synced
  2026-10-31: Stop always completes and a thread that ignores it can be force
  stopped (#27252, WebSocket `orchestration.forceStopThread`, operate scope),
  and a task cancelled as its usage limit lands no longer resumes (#24634).
  Still open: #16751 (hand a thread off), #16758 (Continue on…) and #26625.
- **Must preserve:** a task keeps the destination's environment, thread and run
  IDs; project and model options; queueing; interrupting a specific run; retry
  safety.
- **Gaps:**
  - No per-grant project or thread allowlist.
  - A full-access link is not fenced.
  - Upstream adds `steer` and `restart` send modes; the fork exposes only `auto`
    and `queue`.
- **Data:** the LAN mutation and ownership tables (migrations 069–070) stay as
  they are. The native path writes ordinary threads on the destination.
- **Decision:** replace for in-app agents; defer for the gateway.
- **Tests:** `NativeTaskService.test.ts`, `EnvironmentRouting.test.ts`,
  `RemoteTaskTransport.test.ts`; upstream `PeerForwarding.test.ts`,
  `RemoteDelegation.test.ts`, `linkOrigin.test.ts` and
  `OrchestratorMcpToolkit.integration.test.ts`.
- **Owner:** Dan. **Rollback:** drop the `hiddenFromThreads` annotations in
  `toolkits/lan/tools.ts` and turn the fleet adapter off.
- **Revisit (gateway):** when upstream offers project- or thread-scoped link
  access, or when the gateway can accept a link-scoped client.

### 4. Remote questions and approvals

- **Local:** `t3_lan_task_requests` and `t3_lan_task_respond` answer new
  user-input questions only. Approvals stay with the native approval holder.
- **Upstream:** `t3_pending_request` (`list`, `read`, `respond`) with
  `environmentId`. It cannot approve a permission request. Open: #26344
  (questions and approvals from remote delegated tasks appear on the parent),
  #26492 and #26665.
- **Gaps:**
  - None known for questions.
  - Surfacing approvals from remote delegated tasks is still a proposal
    (#26344 closed 2026-10-30 pending triage of #26527).
  - No MCP client can answer a permission request. On 2026-10-30, Gecko
    Butler could not submit Dan's verbal approval of a Codex "Allow … to use
    Google Chrome?" request.
- **Decision:** replace together with row 3 for questions. Guarded approvals
  use `t3_approval_request` with separate explicit consent, immutable presentation
  binding, truthful turn scope, live native commitment and delivery checks,
  destination-specific link/client/thread authority, and durable receipts.
  `t3_pending_request` remains question-only. See the implemented
  [Agent events and approvals](agent-events-and-approvals.md) contract.
- **Tests:** `ApprovalFleetHarness.test.ts`, approval service/delivery/authority
  suites, native writer tests, owner administration and pairing tests.
- **Owner, rollback and revisit:** as row 3. Remove approval permission to stop
  future admission; already-admitted handoff is the recall boundary. Unsupported
  native profiles stay app-only.

### 5. Task observation and notifications

- **Local:** `t3_lan_task_observe` and `t3_lan_events_ack`, with `RoutingStore.ts`
  and migrations 069 and 071. Cursors are anchored, ACKs are scoped to a source,
  replay starts a new generation, and a `taskWorkState` snapshot accompanies
  each page. The gateway's ledger is encrypted and holds at most 1,000 facts
  and 100 task states. There is no wake receiver: responses report
  `wakeDelivery: "unsupported"`.
- **Upstream:** no event or push stream for outside agents. `t3_thread_wait`
  long-polls, and forwarded waits are split into calls of at most 50 s. A
  delegated task wakes its parent thread inside T3. Mobile push goes through the
  cloud relay.
- **Must preserve:** durable capture, deduplication, replay, restart recovery,
  quiet routine events and a real assistant wake. Test each one separately; an
  HTTP success proves none of them.
- **Gaps:** neither upstream nor the fork can wake an external assistant. On
  2026-10-30, Gecko Butler learned of a native approval only by polling.
  `/mcp` serves only MCP `2025-06-18`. effect 4.0.5 has a `2026-07-28` adapter
  with `server/discover`, but it has no events capability or `events/*`
  methods.
- **Decision:** keep for the gateway. For in-app agents, native `delegate_task`
  and `t3_thread_wait` take over with row 3. Do not add a second ledger.
  **Events: planned.** See [Agent events and approvals](agent-events-and-approvals.md):
  - OpenAI MCP Events (MCP `2026-07-28`, webhook delivery) on `/mcp`;
  - a durable per-machine fact log with deterministic IDs;
  - BuildMachine pulls linked peers' facts over native links;
  - owner metadata in every event, never used as a filter.

  The fact log is proposed to **replace** `RoutingStore`'s observation inbox
  as the single ledger. That changes this row to replace and needs Dan's
  approval.

- **Tests:** `EnvironmentRouting.test.ts`, `GatewayTaskSurface.test.ts`; the
  planned events tests, harness and live dot test are in the design.
- **Owner:** Dan. **Rollback:** not applicable today; the planned events turn
  off with `agentEvents.enabled`.
- **Revisit:** when upstream adds MCP events, notifications or webhooks for
  thread state, or when a supported assistant wake receiver exists. Also when
  the design's wake probe (phase 0, live step L2) has run.

### 6. Renewable task-only OAuth grants

- **Local:** `apps/server/src/auth/McpOAuthGrants.ts` and migration 068.
  Renewable grants are opt-in: one-hour access tokens, rotating refresh tokens
  and a 90-day family limit, and reusing a refresh token revokes the family.
  `taskOnlyTools` in `McpToolAccess.ts` limits a grant to the task tools.
  `GatewayT3OAuthClient.ts` uses PKCE and a pinned issuer.
- **Upstream:** outside-agent OAuth and peer links both use a fixed 30-day
  session with no refresh (`docs/user/outside-agents.md`). Scope is an access
  mode, narrowed per call by `T3-Mode-Limit`. Since #25222 (synced 2026-10-29)
  an approval code is checked for the requested scopes before it is consumed,
  so a refused code stays usable; the fork's `consumeMcpApprovalCode` still
  returns the grant subject for credential attribution.
- **Gaps:** upstream has no renewal and no task-only scope, and its lifetimes
  differ. Never swap one kind of grant for the other silently.
- **Data:** grant tables, refresh-token hashes and the server secret store.
- **Decision:** keep.
- **Tests:** `McpOAuthGrants.test.ts`, `GatewayT3OAuthClient.test.ts`.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when upstream adds renewable or narrower outside-agent grants.

### 7. Encrypted LAN endpoint, startup and reconnect

- **Local:** `FleetTransport.ts`, `FleetNetwork.ts`, `FleetVault.ts`,
  `packages/shared/src/fleetTls{Certificate,Proxy}.ts` and
  `apps/desktop/src/lan/DesktopFleetGateway.ts`, a loopback proxy that pins peer
  certificates. Since `fdc282140`, an enabled endpoint restarts with its
  existing key when T3 reopens, and saved encrypted connections reconnect
  without another endpoint or access choice. **Stop encrypted endpoint** stays
  off across restarts. Pickup stops when the desktop app closes.
- **Upstream:** no pinned-TLS LAN endpoint. The supported routes are T3 Connect
  (cloud, disabled here), Tailscale HTTPS and plain HTTP pairing on a private
  LAN. The background service runs only on Linux and macOS. "Continue threads
  after restarts" resumes threads but does not restore endpoints. Since #24474
  (synced 2026-10-31) desktop LAN pairing links follow the current network
  address; they are still plain HTTP.
- **Must preserve:** automatic restore with no recurring manual step, offline
  and reconnect behavior, and no plaintext fallback.
- **Gaps:** there is no native replacement. This row also blocks native links
  over fleet routes (row 2).
- **Follow-up:** Windows wildcard port selection can miss a port held by a
  concrete-address listener. Apply managed-policy reachability before probing
  non-loopback addresses.
- **Decision:** keep. If native links are adopted over fleet routes, add one
  small adapter that gives the peer fetch the fleet's pinned trust, or use
  Tailscale routes instead. The
  [native link adapter](native-link-adapter.md#3-tls) design covers it.
- **Tests:** `FleetTransport.test.ts`, `DesktopFleetGateway.test.ts`,
  `fleetTlsProxy.test.ts`. The restart behavior has no runtime proof from this
  review.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when upstream ships a Windows background service or LAN HTTPS.

### 8. Task grouping by machine

- **Local:** the client setting `sidebarThreadGrouping: "none" | "machine"`;
  web in `97c00ec39` (`Sidebar.tsx`, `SidebarMachineGroupHeader.tsx`, the
  command palette and Settings); mobile in `b48277a17`; shared ordering in
  `packages/client-runtime/src/state/machineGroups.ts`. Grouping shipped in
  1.0.23. Per-device machine ordering is `a275a2d1d`, not yet released.
- **Upstream:** the boring sidebar (Labs, `boringSidebarEnabled`; nightly only,
  not in v0.1.3) puts threads in project folders
  (`SidebarProjectFolderHeader`). Upstream `main` at
  `1854e14d0` has no grouping by machine or environment. The fork turns machine
  grouping off while the boring sidebar is on (`canGroupByMachine`). Synced
  2026-10-31: #26803 moves a folder row's remote-machine icon onto the title
  line instead of a third line. The fork's compact card row keeps its own icon,
  which machine grouping hides (`showEnvironmentMachine`); the sidebar logo
  keeps the fork's build-version label rather than #24209's "T3 Code home".
- **Must preserve:** a group is an environment ID; a thread belongs to the
  group of the environment it runs on; groups are ordered by the device's saved
  order, otherwise primary first and then by label; the setting persists across
  restarts; behavior holds across machines.
- **Data:** client settings only (`client-settings.json` and mobile
  preferences). No server data.
- **Decision:** keep. This is protected local work, owned by Dan's orchestrator
  thread. It reuses upstream's folder-header pattern, and it should stay that
  way.
- **Tests:** `machineGroups.test.ts`, `Sidebar.drag.test.ts`.
- **Rollback:** set the grouping to `none`.
- **Revisit:** if upstream adds environment grouping or puts machines into
  project folders. Compare how ordering is persisted before migrating the
  setting.

### 9. Hub install, update and launch adapter

- **Local:** `JacKAsterisK/ReprintHub` (`src/ReprintWorkspaceCore/T3Code*.cs`):
  installation and activation (`active.json`); automatic updates at logon and
  every 15 minutes; an idle-close reservation through the fork's
  `NativeUpdateControl` pipe; home repair, including a bundled
  `native-home-repair-*.mjs`; adopting the original home; importing connections
  and history; replacing the stock app; and the fleet roster variable.
- **Upstream:** the Electron updater pulls from GitHub releases, the "update
  everything" button updates every machine, and servers update through npm. The
  LAN profile sets `nativeUpdater: "disabled"`. Since #26288 (synced
  2026-10-29) Settings → About → Update track switches this app and every
  connected machine between Stable and Nightly in one step, after checking each
  database's migration head against the target release.
- **Decision:** keep. The independent identity and offline BuildShare are
  product requirements. Retire Hub's import pieces only together with row 12.
  The fleet track switch overlaps Hub's fleet updates but relies on GitHub and
  npm releases and upstream migration numbering, so LAN builds hide it:
  the track select renders only with native updates on, the app never counts
  itself as off-track, and servers advertise no self-update capability.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** if upstream supports a custom update feed with stopped-state
  gates, or if Hub no longer needs a side-by-side home.

### 10. Switchyard gateway adapter

- **Local:** the fork exports `GatewayT3OAuthClient.ts` and
  `GatewayTaskSurface.ts`, bundled with `lan:bundle-gateway`. The Switchyard
  composition `Maintenance/Direct/Transport/T3TaskSelection.mjs` is
  unpublished, its selection is disabled, and it is not installed. Switchyard
  `HEAD` `32a2793` contains no T3 task code.
- **Upstream:** outside agents use `/mcp` with OAuth. Once links exist, they can
  reach other machines through `environmentId`.
- **Gaps:** rows 5 and 6.
- **Decision:** defer. Nothing is running. When gateway activation is approved,
  prefer native tools with `environmentId` through one destination, and keep
  only the observe/ACK and renewable-grant adapters.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when gateway activation is requested.

### 11. LAN build, distribution and update gate

- **Local:** `scripts/lan` (about 10.2k lines, not counting home repair),
  `scripts/lib/lan-build-policy.ts`, `ForkUpdateDiscovery.ts`,
  `NativeUpdate{Gate,Readiness,Control}.ts`, `DesktopNativeUpdateClose.ts` and
  `NativePromptReadiness.ts`. The per-release scripts live outside this repo.
  See [LAN distribution](../operations/lan-distribution.md).
- **Upstream:** a GitHub release workflow, the Electron updater and signing.
  "Update everything" counts the threads a restart will interrupt. Upstream has
  no offline build and no independent app identity.
- **Decision:** keep. The fork's idle and draft gate is stricter than upstream's
  interrupt-then-resume approach.
- **Synced 2026-10-31:** upstream's new `secret-provider-*` workspace packages
  (#27115) are bundled into the server, so the refreshed stage locks gain only
  the `micromark` and `mdast-util-to-hast` overrides; Electron is unchanged.
  `check:changed` is now upstream's Effect CLI (#26122, #27227) with the fork's
  `--defer-test` allowlist, generated-input hashing and Windows `vp` launch
  kept on top. #24434's `copyDesktopBuildArtifacts` copies directories only for
  the `dir` target, so the LAN ZIP is unaffected.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when upstream changes the desktop updater APIs these modules wrap.

### 12. Native maintenance, home repair and retained import

- **Local:** `NativeMaintenance.ts`, `nativeWorkStates.ts`,
  `OfflineWorkCancellation.ts`, `NativeDataGeneration.ts`, and
  `scripts/lan/home-repair*.ts` (about 7.5k lines). The scripts include the
  retained-conversation import from the original `~/.t3` (`fb25f39f9`). Hub
  calls them from `T3CodeHomeRepair*`.
- **Upstream:** `DatabaseMaintenance.ts`, and "Continue threads after restarts"
  (`docs/user/updating.md`). Open: #16731 (`t3_thread_import`, conversation only)
  and #25494 (nightly starts on databases a preview build migrated). Upstream
  has no offline repair across homes. Synced 2026-10-29: startup removes
  abandoned `.v2-import-*` copies beside the database (#25301), and
  `databaseMigrationHead.ts` reads the migration history read-only. Upstream
  changed no table, column or status that `NativeMaintenance.ts` or
  `nativeWorkStates.ts` read; its migration 77 only adds two partial indexes on
  `orchestration_v2_projection_turn_items` over the same `pending`, `running`
  and `waiting` states. Synced 2026-10-31: fork 79 (#27711) adds
  `completion_delivery_state` to `orchestration_v2_projection_subagents`,
  filled from `payload_json.completionDelivery.state`, plus a settled-subagent
  index; `NativeMaintenance.ts` still reads the payload and leaves the column
  out of `workGeneration` (`be56dd16c`). Fork 78 (#27383) recreates the
  message-search triggers to skip attachment placeholders; maintenance still
  skips `orchestration_v2_message_search_*`. #16731 and #25494 are still open.
- **Must preserve:** `t3 doctor --dry-run` skips CLI startup writes (#44031).
  Database inspection still takes LAN native admission to coordinate with Hub
  maintenance, creating an empty `native-admission.lock` if absent.
- **Gaps:** the proposed import works per thread, not per home. Resuming threads
  is not the same as cancelling work offline.
- **Data:** `statev2.sqlite` and recovery receipts under `T3CodeLAN\recovery`.
  The original home is left unchanged.
- **Decision:** keep. If #16731 lands, evaluate it as a replacement for the
  retained-conversation import. Do not resume the cancelled history migration.
- **Tests:** `NativeMaintenance.test.ts`, `NativeDataGeneration.test.ts`,
  `doctor.test.ts` (dry-run lock, directory contents and upload preservation),
  `scripts/lan/home-repair*.test.ts`, and the release receipt's
  `retained-lan-history-import` check.
- **Owner:** Dan. **Rollback:** not applicable.
- **Revisit:** when #16731 merges or upstream adds offline maintenance commands.

### 13. Per-machine fleet access

- **Local:** `apps/server/src/lan/FleetAccessPolicy.ts` (the `FleetAccess`
  service), `LanFleet.ts` (issue, revoke and replace peer credentials),
  `FleetEnrollment.ts` (the `access` setup operation), `EnvironmentRouting.ts`
  (a read-only machine forwards no task changes), `FleetCredentialAccess.ts`
  (each credential capped at its machine's access per use, and revocation) and
  **Machine access** in `LanFleetSetup.tsx`. Attribution is
  `apps/server/src/auth/CredentialAttribution.ts`, shared with the peer-link
  adapter: subjects `lan-fleet-by:<root>` and `mcp-client:<root>|local`, a
  `CredentialAccessCap` applied to verified sessions in `EnvironmentAuth.ts`, to
  task grants in `authenticateMcpClient`, and per call in `RpcAuthorization.layer`
  and the WebSocket handlers that check scopes themselves (`layerWsRpc`).
  `FleetGrantAttribution.ts` attributes pre-attribution task grants to their
  holder through a signed `fleet_assertion` on refresh (`McpOAuthGrants.refresh`).
  `FleetMembership.ts` keeps a machine a trust check only misses until it stays
  missing. See [LAN machine links](../operations/lan-machine-links.md#machine-access).
- **Upstream:** each peer link and outside-agent grant has one
  `AuthMcpClientAccess` mode, set by whoever approves it on the destination.
  There is no fleet-wide policy and no way to change a link's mode without
  relinking. Enforcement reuses upstream's read scopes, `refuseReadOnlyClient`
  and the `orchestration:operate` checks on RPCs and in the web client. The
  2026-10-31 sync added two WebSocket methods, both scoped in
  `RPC_REQUIRED_SCOPES` and so capped per call with no fork change:
  `orchestration.forceStopThread` (operate; also client-guarded) and
  `review.getBranchCommits` (filesystem read). It added no MCP tools.
- **Must preserve:** the receiving machine enforces; one signed, synced policy; a
  read-only machine cannot lift its own restriction; changes need no approval or
  relink; links between unaffected machines are untouched. Exceptions (a
  read-only machine standard on named machines) are evaluated per pair on the
  receiver and stored in the signed `machines` array as hashed entries 1.0.26
  reads as unknown machines; never add a field to revision files, which 1.0.26
  decodes strictly and skips with everything after them. Which revisions count
  is 1.0.26's rule, applied to the entries as signed (`revisionCounts`), so both
  versions follow the same chain; exceptions change only what a counted
  revision grants, and a read-only machine can neither grant nor remove one.
  An exception applies only while its receiver's own level is read-only
  (`exceptionApplies`, inside `pairAccess`, which every consumer reads):
  standard on a machine includes its reach, meaning its agents and shell and
  through them its credentials, its peer links to other machines and owner
  access to its own server (`t3` on the host configures the fleet as that
  machine). An exception onto a standard machine would reach every machine
  that one writes to and could administer the fleet through it. One onto a
  machine that is or becomes standard stays stored and does nothing; it narrows
  that pair like any downgrade and applies again if the receiver turns
  read-only. A save that adds one onto a machine standard in the resulting list
  is refused (`LanFleetError.refusal` `exception-onto-standard`), and so is one
  whose caller or receiver is not a fleet machine (`exception-unknown-machine`;
  stored ones are kept). This is evaluation only; revision acceptance is
  unchanged.
  While it applies, an exception gives the caller full control of the receiver:
  standard includes its shell. Removing it stops further use of the caller's
  fleet credentials and peer links there, but not what the caller did there
  meanwhile, such as an unattributed credential from `t3 auth pairing create`, a
  scheduled task or a key. Making the receiver standard extends trust to all of
  that, which passes as the receiver's own; Settings names the machines with
  stored exceptions onto it and asks before such a save. This is inherent to
  standard access and is documented, not prevented.
  An exception never grants fleet administration: `server.syncLanFleet`,
  `server.getLanFleetSetup` and `server.configureLanFleet` from a fleet-attributed
  credential need the caller's own standard level
  (`CredentialAccessCap.administersFleet`, checked per call in `layerWsRpc`).
  The same bar holds for handing access outside the fleet, which would outlive
  the exception: `guestShare.create` (`sharingOutside` in `layerWsRpc`),
  webhook URLs in scheduled-task lists and mutation results over WebSocket and
  in MCP summaries (`McpClientSession.sharesOutside`), and T3 Connect
  `linkProof`/`relayConfig` (`cloud/http.ts`), the step that installs the key
  the cloud then mints `cloud-connect` credentials with. Every other credential
  a fleet credential mints or approves stays attributed and capped with it:
  pairing credentials (`lan-fleet-by:`), MCP sign-ins and task grants
  (`mcp-client:<root>`), peer-link and fleet codes (machine-issued).
  An entry with an exception's or writer mark's ID is always read as one,
  whatever the fleet's membership (no machine set enters evaluation); machine
  IDs starting `pair-access-` are never admitted, trusted, approved or given
  access, and their credentials are refused, while `evaluateAccess` still
  verifies signers against the full 1.0.26 peer set (`fleetPeers`). Narrowing
  is make-before-break for fleet credentials, task grants and peer links alike:
  the receiver caps each call at once, keeps the session reading, and retires
  it only after its replacement is in use. The requester also holds every
  peer-link call to its own live list: writes, as each MCP tool's
  `McpToolAccess` declaration classifies them, are refused locally
  (`PeerWriteCeiling` in `PeerMcpClient.call`), read again right before every
  `tools/call` send, retries and new sessions included. A link that signs in
  above a list that narrowed meanwhile is kept for reads and receipted as usual,
  first link or not, and a narrower one is requested; dropping it would leave a
  1.0.26 receiver holding the spent offer for up to an hour. A code, fleet or
  peer-link, is re-checked against the live list before minting and after
  publishing, the first list adopted mid-sync included, and withdrawn (revoked,
  offer removed) if it narrowed.
  Only a successful
  read revokes: an unreadable policy caps at the last accepted one and revokes
  nothing, and with none accepted changes nothing; a machine leaves only when
  shown disabled or missing for the departure grace. A grant holder's claim
  re-attributes only an unattributed grant, and only to the claim's signer.
- **Read-only allowance (task owners, row 14):** setting a thread's owner is
  the one write a read-only session may make. `requiredScopesForRpcCall` in
  `RpcAuthorization.ts` asks only `orchestration:read` of an
  `orchestration.dispatchCommand` whose payload is `thread.owner.set`
  (`THREAD_OWNER_COMMAND_TYPE`); every other command type still needs
  `orchestration:operate`. Because the check runs per call on the capped
  scopes, a read-only fleet machine (`fleetCredentialScopes("read-only")`) may
  set an owner on a machine it reads, including after it narrows
  mid-connection; one that left the fleet may not. Guests hold no WebSocket
  session, so they never can. No MCP route sets an owner, so no
  `McpToolAccess` declaration or `PeerMcpClient` write ceiling changes; agents
  only name an owner when they create a thread, which is already a write. The
  web client sends it without the operate check (`useSetThreadOwner`).
  `RpcAuthorization.test.ts` ("thread owner authorization") walks every
  `OrchestrationV2Command` member to prove only this one opens.
- **Gaps:** task grants approved before attribution only read while any machine
  is restricted until their holder's next refresh, and indefinitely for a holder
  that is not a fleet server. Sessions from codes minted before attribution keep
  their issued access until they expire (at most 30 days). Webhook URLs a
  connection saw while standard stay usable after it is downgraded, until rotated;
  one standard only by an exception never sees them, but a full-access thread it
  starts there can list them, like anything else that machine's shell can read
  (the documented full-control limit). Guest shares made before this rule stay
  until they expire or are closed. The requester's write re-check and the send
  are not atomic: a list that narrows between them lets that one write go.
  Owner-approval fleets get no automatic credential replacement. Software forging
  share files is out of scope (shared-folder trust). Accepted propagation delay:
  the desktop client's own fleet connections to peers, and the codes fleet sync
  collects, are capped by the receiver, not the requester, so after a narrowing
  they keep their old access until the receiver reads the list, within its sync
  delay. Agents reach peers through peer links, on which the requester already
  refuses writes locally; the remaining window is the receiver's sync delay. A
  1.0.26 machine still revokes or unlinks a
  narrowed peer link rather than keeping it for reads; this ends once every
  machine is updated.
- **Data:** signed revisions in `fleet-access` on the share, an optional one-time
  starting list `fleet-access-seed.json` beside the roster (removed once
  adopted) with signed readiness markers in `fleet-access-ready`, the accepted
  chain in `userdata\lan-fleet-access.json`; trust-check misses in
  `lan-fleet-members.json` and `lan-fleet-trusted.json`. No database migration.
- **Decision:** keep. A fleet adapter that creates native peer links must take
  each link's access from `FleetAccess.accessFor` and follow `FleetAccess.changes`
  instead of choosing one itself.
- **Tests:** `FleetAccessPolicy.test.ts` (competing and orphaned revisions, the
  starting list and its readiness wait, departed signers, locks, floods,
  exceptions and their 1.0.26 encoding, the same reading from cache, with a
  machine disabled and after a save, forged exception-shaped IDs, exceptions
  only onto read-only receivers and between fleet machines, saves refused
  otherwise), `FleetAccessPolicy.parity.test.ts` (revision acceptance against
  `FleetAccessPolicy.v1026.fixtures.ts`, a frozen copy of 1.0.26's verifier
  that must never be edited to match newer code),
  `FleetCredentialAccess.test.ts` (receiver caps, revocation, unreadable
  policy, holder attribution, exceptions, capped peer-link sessions, fleet
  administration and outside sharing by base level, reserved IDs refused),
  `FleetPeerLinks.test.ts` (per-pair widen and narrow, reads kept through
  narrowing whichever side reads it first, a receiver turning standard, writes refused by the requester at
  once, a link signed in above a narrowed list kept for reads and receipted
  with a receiver that never sees the request, a peer-link code withdrawn when
  the list narrows while it is published, under the real receiver cap),
  `PeerMcpClient.test.ts` (writes re-checked at every send: narrowing during
  resolve, session start and the 404 retry), `McpToolAccess.test.ts` (each linked call carries its declaration's
  write flag), `RpcAuthorization.test.ts` (per-call scopes), `ws.test.ts`
  (webhook URLs, fleet administration refused, guest shares and webhook URLs
  withheld from a connection standard by an exception),
  `OrchestratorMcpService.test.ts` (MCP webhook URLs withheld likewise),
  `FleetEnrollment.test.ts` (sync, refused lifts, departure grace, reserved
  IDs), `LanFleet.test.ts` (replacement, renewal, stale sync lock, codes
  withdrawn when the list narrows mid-sync, the first list included),
  `GatewayT3OAuthClient.test.ts`, `EnvironmentRouting.test.ts`.
- **Owner:** Dan. **Rollback:** set every machine to Standard in **Machine
  access**; each machine replaces the read-only credentials on its next sync.
- **Revisit:** when upstream adds per-link access changes or project-scoped links.

### 14. Task owners

- **Local:** `ownerId` on `OrchestrationV2AppThread` and the thread shell, the
  `thread.owner.set` command and `thread.owner-set` event
  (`packages/contracts/src/orchestrationV2.ts`, `dispatchThreadOwnerSet` in
  `Orchestrator.ts`); `apps/server/src/lan/FleetUsers.ts` (`fleet-users.json`
  beside the roster, read on fleet sync, cached in
  `userdata\lan-fleet-users.json`, sent as `ServerConfig.fleetUsers`);
  `TaskOwnerBackfill.ts` (one pass, marker `userdata\task-owner-backfill.json`);
  the agent line `taskOwnerInstructions` in `runtimeInstructions.ts`, passed as
  `taskOwnerName` by `RunExecutionService`; `ownerId`/`ownerName` in
  `t3_thread_list` and `t3_thread_read`; `ownerId` parameters on
  `t3_thread_launch`, `create_threads`, `schedule_task` and
  `t3_lan_task_launch`; the web badge, header, menus, palette, sidebar filter
  and **I am** setting (`apps/web/src/taskOwners.ts`, `ThreadOwnerBadge.tsx`).
  See [Task owners](../operations/task-owners.md).
- **Upstream:** no thread owner or assignee (checked upstream `main`
  `cb9629e68`, 2026-10-30). Threads belong to the environment's one user.
- **Must preserve:** an owner is a label: it never changes access or locks a
  thread. Owner changes keep `updatedAt` (not activity) and choosing the
  current owner is not an error. The owner lives on the hosting machine's
  thread, so every viewer sees it through the shell stream. Children (provider
  subagents, `delegate_task` here and across machines, forks) inherit the
  parent's owner. The backfill runs once per machine. The read-only allowance is
  recorded in row 13.
- **Gaps:** a users-file edit reaches a connected window on its next reconnect
  (`ServerConfig` snapshot; no stream event). A Claude session learns an owner
  change when its query reopens. There is no unassign. A peer older than this
  feature drops the `ownerId` a remote `delegate_task` sends (excess parameters
  are ignored on decode; not tested against an old build). The mobile app shows
  no owners.
- **Data:** thread payload JSON (no column). Fork migration 080
  `ScheduledTaskOwner` adds `scheduled_tasks.owner_id`; `workGeneration` hashes
  a null `owner_id` as absent (`addedNullColumns` in `NativeMaintenance.ts`), so
  the migration alone changes no work. Owner events count as work like pins.
- **Decision:** keep.
- **Tests:** `FleetUsers.test.ts`, `TaskOwnerBackfill.test.ts`,
  `Orchestrator.control-reads.test.ts` (owner storage, events, create
  defaults), `SubagentProjection.test.ts`, `ThreadForkService.test.ts`,
  `RemoteDelegation.test.ts`, `ScheduledTaskService.test.ts`,
  `OrchestratorMcpService.test.ts`, `NativeMaintenance.test.ts`,
  `RpcAuthorization.test.ts`, `runtimeInstructions.test.ts`,
  `CodexDeveloperInstructions.test.ts`, contracts `lanFleet.test.ts` and
  `orchestrationV2.test.ts`, client-runtime `orchestrationV2Projection.test.ts`,
  web `taskOwners.test.ts`, `threadActionMenu.logic.test.ts`,
  `Sidebar.logic.test.ts`, `ThreadOwners.browser.test.tsx`.
- **Owner:** Dan. **Rollback:** remove `fleet-users.json`; badges and defaults
  stop, stored owners stay on threads as raw ids.
- **Revisit:** if upstream adds thread assignment or multi-user environments.

## Sequence

Proposed; each step needs Dan's approval.

1. **In-app agents use native linked environments (rows 2–4).**
   1. Write down the contract: launch, read, send, queue, interrupt and answer a
      question on a named machine, with denial and offline reported distinctly.
      Add fork tests only where upstream's tests leave a gap.
   2. With Labs on for two fleet machines, link one test environment at
      read-only access over a route the peer client accepts. Prove
      `t3_environment_links` and `t3_thread_list`/`t3_thread_read` with
      `environmentId`.
   3. Exercise the mutations on a disposable project: launch, a queued send,
      wait, interrupt by run, `t3_pending_request`, and a remote
      `delegate_task` that survives a restart.
   4. Done in LAN 1.0.26: in-app threads no longer see `LanToolkit`; outside
      clients, task-only grants included, keep it. Steps 2 and 3 are still owed.
2. **Gateway on native tools (rows 3, 5, 6, 10)**, after gateway activation is
   approved. Then retire `NativeTaskService`, `EnvironmentRouting`,
   `RemoteTaskTransport`, `EnvironmentRegistry` and the routing half of the LAN
   toolkit and docs, and keep migrations 068–071.
3. **Retained import (row 12)**, if #16731 lands.
4. **LAN Android app**, wanted eventually and not scheduled. The official app
   can likely pair with each machine over plain HTTP on the home network, once
   its server is opened to the LAN; that is unverified against the fork's
   server version. It cannot use T3 Connect (off in LAN builds) or the fleet's
   self-signed endpoints, and it shows no fork features. A sideloaded build of
   `apps/mobile` would add machine grouping (`b48277a17`), trust in the fleet's
   pinned certificates and, with a VPN or our own relay, access away from home.

## Known bugs

- **Fixed in `9a8adb212f`, not yet released: thread tools rejected the
  `thread_` ID that T3 gives agents** (reported 2026-10-30 from a Reprint
  thread on CryoFrog). A thread mention carries the
  context ID `thread_<uuid>`: in `t3-context://v1/thread/thread_<uuid>`, in
  `ref=` and in the `<t3_context>` block's `id`. The same block's `threadId`,
  and every thread tool, take the bare UUID. `t3_thread_read("thread_<uuid>")`
  fails with `thread_not_found`, "Thread … is no longer available."
  (`OrchestratorMcpService.ts:1201`; upstream `main` `9b1d351ba0` has the same
  path), even for a running thread. Agents read that as deleted: CryoFrog thread
  `e9a40c65` skipped a coordination check the user asked for. Only
  `t3_thread_read` was tested; `t3_thread_send`, `_wait`, `_interrupt` and
  `_update` likely share the lookup.
  - **Fix:** `McpToolAccess.toLayer` resolves `threadId` and `targetThreadId`
    for every tool before its checks and route. It accepts the ID,
    `thread_<id>`, `t3-context://v1/thread/<id>` and `t3-thread://` links; a
    v2 link's environment becomes `environmentId`, and a conflicting one is
    refused. `thread_` is dropped only before a UUID or an ID that names a
    thread, so `thread:provider:…` IDs stay intact. An unknown ID says "No
    thread … exists here." with the accepted forms; only a deleted thread is
    "no longer available". Codes are unchanged. `<t3_context>` labels
    `threadId` as the ID tools take.
  - **Limit:** a thread whose ID holds characters a context ID cannot, such
    as `:`, gets a hashed context ID, which still names no thread. The error
    points agents at `threadId`.
  - **Next:** ships in the next release. Worth offering upstream; upstream
    `main` at `1854e14d0` still has the same lookup.

### 15. Agent usage report

- **Local:** `usage_report` in `apps/server/src/mcp/toolkits/usage`, registered
  beside the LAN tools in `McpHttpServer.ts`. See [Usage report tool](usage-report-tool.md).
- **Upstream:** the Usage page (`server.getUsageSummary`), Usage → Limits and
  `/usage-limits`. No MCP tool exposes them.
- **Must preserve:** no scanning, polling or refresh beyond what the page does,
  and `live-event`/`probe` freshness per limit window.
- **Tests:** `apps/server/src/mcp/toolkits/usage/{report,handlers}.test.ts`.
- **Owner:** Dan. **Rollback:** remove the registration and the toolkit folder.
- **Revisit:** when upstream adds a usage tool for agents, or stores a reading
  time per limit window.

### 16. MCP Events

- **Local:** `apps/server/src/mcp/events/{McpEventsAdmission,McpEventsEndpoint}.ts`,
  served from `McpHttpServer.ts`, which offers MCP `2026-07-28` beside
  `2025-06-18` only when agent events were on at startup. See
  [Agent events and approvals](agent-events-and-approvals.md).
- **Upstream:** `apps/server/src/milestones/MilestoneEvents.ts` always serves
  `2026-07-28` with milestone events (SEP-3415) and sessionless requests.
- **Must preserve:** the fork's events admission in front of `events/*`, and
  `2025-06-18` alone while agent events are off.
- **Tests:** the upstream milestone-event and sessionless tests in
  `MilestoneEvents.test.ts` and `McpHttpServer.test.ts` skip under
  `lanServesEventsOnlyWithAgentEvents` (`036f9bccfc`).
- **Owner:** Dan. **Rollback:** drop the admission gate and the skips, and let
  upstream's milestone events answer `events/*`.
- **Revisit:** when the fork's events move onto the native implementation.

### 17. Codex Full access command approvals

- **LAN 1.0.54:** `107a31d555` included upstream #37104 and still showed
  `item/commandExecution/requestApproval` prompts for Full access commands.
- **Upstream:** `f29c824614` (#40773), merged for LAN 1.0.55, accepts ordinary
  command approvals during Full access turns. Keep the native handler in
  [CodexAdapterV2](../../apps/server/src/orchestration-v2/Adapters/CodexAdapterV2.ts).
- **Must preserve:** MCP elicitations for browser and app access, managed-network
  approval handling and the existing approval behavior in other runtime modes.
- **Tests:** [CodexAdapterV2.test.ts](../../apps/server/src/orchestration-v2/Adapters/CodexAdapterV2.test.ts)
  covers runtime defaults, ordinary and managed-network command requests, and MCP elicitations.
- **Owner:** Dan. **Revisit:** if Codex changes its approval or elicitation protocol.
