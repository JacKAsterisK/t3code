// @effect-diagnostics globalJsonInEffect:off -- The maintenance wire response contains validated JSON data.
// @effect-diagnostics nodeBuiltinImport:off preferSchemaOverJson:off -- The offline native lease helper reads closed SQLite state and hashes files without loading the server runtime.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeOS from "node:os";
import * as NodeCrypto from "node:crypto";
import * as NodeChildProcess from "node:child_process";
import * as NodeSqlite from "node:sqlite";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { resolveNativeAdmissionPaths } from "@t3tools/shared/nativeAdmission";
import { strictJson } from "@t3tools/shared/strictJson";
import {
  NativeActivationBuildIdentity,
  type NativeMaintenanceRequest,
  type NativeUnfinishedWorkRequest,
  OrchestrationV2DelegatedCompletionCohort,
  OrchestrationV2DelegatedCompletionTaskDelivery,
  OrchestrationV2ProviderGoal,
} from "@t3tools/contracts";
import { nativeDataGeneration, NativeDataGenerationChanged } from "./NativeDataGeneration.ts";
import {
  carriedMessageInputClassifier,
  describeStaleApprovalLinks,
  staleApprovalClassifier,
} from "./nativeStaleWork.ts";
import { migrationManifest, runMigrations } from "../persistence/Migrations.ts";
import {
  emptyNativeWork,
  nativeRestartSafeEffects,
  nativeWorkStatusDefinitions,
} from "./nativeWorkStates.ts";

export type NativeBuildIdentity = NativeActivationBuildIdentity;
export type { NativeMaintenanceRequest };

export class NativeMaintenanceError extends Schema.TaggedError<NativeMaintenanceError>()(
  "NativeMaintenanceError",
  {
    reason: Schema.Literals(["identity", "lease", "schema", "projection", "busy", "changed", "io"]),
    cause: Schema.optionalKey(Schema.Defect()),
  },
) {
  override get message() {
    return `Native maintenance refused (${this.reason}).`;
  }
}

export class NativeMaintenanceLease extends Context.Service<
  NativeMaintenanceLease,
  {
    readonly verify: (home: string) => Effect.Effect<void, NativeMaintenanceError>;
  }
>()("t3/lan/NativeMaintenance/NativeMaintenanceLease") {}

const safeFile = (file: string) => {
  const stat = NodeFS.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    throw new NativeMaintenanceError({ reason: "identity" });
  return stat;
};
const safeParents = (directory: string) => {
  for (let at = NodePath.resolve(directory); ;) {
    const stat = NodeFS.lstatSync(at);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new NativeMaintenanceError({ reason: "identity" });
    const parent = NodePath.dirname(at);
    if (parent === at) return;
    at = parent;
  }
};
const isNativeMaintenanceError = Schema.is(NativeMaintenanceError);
const ioError = (cause: unknown) =>
  isNativeMaintenanceError(cause)
    ? cause
    : new NativeMaintenanceError({
        reason: cause instanceof NativeDataGenerationChanged ? "changed" : "io",
        cause,
      });

const bootstrapJournal = Schema.decodeUnknownSync(
  Schema.Struct({
    schemaVersion: Schema.Literal(1),
    kind: Schema.Literal("bootstrap"),
    environmentId: Schema.String,
    homeDirectory: Schema.String,
    bootstrapId: Schema.String,
  }),
);
const isAllowedMaintenanceLayout = (home: string, journal: string) =>
  (NodePath.basename(home).toLowerCase() === ".t3" &&
    NodePath.resolve(journal) === NodePath.join(home, "native-activation.json")) ||
  (NodePath.basename(home).toLowerCase() === "data" &&
    NodePath.basename(NodePath.dirname(home)).toLowerCase() === "t3codelan" &&
    NodePath.resolve(journal) === NodePath.join(NodePath.dirname(home), "activation.json"));

const bootstrapFiles = new Set([
  "native-admission.lock",
  "native-bootstrap-state.json",
  "native-activation.json",
  "userdata/server-owner.sqlite",
  "userdata/environment-id",
  "userdata/statev2.sqlite",
  "userdata/statev2.sqlite-wal",
  "userdata/statev2.sqlite-shm",
]);
const decodeBootstrapState = Schema.decodeUnknownSync(
  Schema.Struct({
    schemaVersion: Schema.Literal(1),
    bootstrapId: Schema.String,
    environmentId: Schema.String,
    stagingDirectory: Schema.String,
    databaseSha256: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u)),
  }),
  { onExcessProperty: "error" },
);
function readBootstrapState(request: NativeMaintenanceRequest) {
  const receipt = NodePath.join(request.homeDirectory, "native-bootstrap-state.json");
  const stat = NodeFS.lstatSync(receipt);
  if (!stat.isFile() || stat.isSymbolicLink() || ![1, 2].includes(stat.nlink) || stat.size > 8192)
    throw new NativeMaintenanceError({ reason: "identity" });
  const state = decodeBootstrapState(strictJson(NodeFS.readFileSync(receipt)));
  const directory = NodePath.resolve(state.stagingDirectory);
  if (
    state.bootstrapId !== request.bootstrapId ||
    state.environmentId !== request.environmentId ||
    NodePath.dirname(directory) !== NodePath.dirname(request.homeDirectory) ||
    !NodePath.basename(directory).startsWith(`.bootstrap-${request.bootstrapId}-`)
  )
    throw new NativeMaintenanceError({ reason: "identity" });
  if (stat.nlink === 2) {
    safeParents(directory);
    const stagedReceipt = NodePath.join(directory, "native-bootstrap-state.json");
    const other = NodeFS.lstatSync(stagedReceipt);
    if (
      !other.isFile() ||
      other.isSymbolicLink() ||
      other.dev !== stat.dev ||
      other.ino !== stat.ino ||
      other.nlink !== 2
    )
      throw new NativeMaintenanceError({ reason: "identity" });
    NodeFS.unlinkSync(stagedReceipt);
  }
  return state;
}
function bootstrapDatabaseHash(file: string, allowOwnedPair = false) {
  const stat = NodeFS.lstatSync(file);
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    stat.size > 32 * 1024 ** 2 ||
    (stat.nlink !== 1 && !(allowOwnedPair && stat.nlink === 2))
  )
    throw new NativeMaintenanceError({ reason: "identity" });
  return NodeCrypto.createHash("sha256").update(NodeFS.readFileSync(file)).digest("hex");
}
function publishBootstrapDatabase(request: NativeMaintenanceRequest) {
  const state = readBootstrapState(request);
  const directory = NodePath.resolve(state.stagingDirectory);
  if (
    state.bootstrapId !== request.bootstrapId ||
    state.environmentId !== request.environmentId ||
    NodePath.dirname(directory) !== NodePath.dirname(request.homeDirectory) ||
    !NodePath.basename(directory).startsWith(`.bootstrap-${request.bootstrapId}-`)
  )
    throw new NativeMaintenanceError({ reason: "identity" });
  const staged = NodePath.join(directory, "statev2.sqlite");
  const final = NodePath.join(request.homeDirectory, "userdata", "statev2.sqlite");
  if (NodeFS.existsSync(final + "-wal") && safeFile(final + "-wal").size !== 0)
    throw new NativeMaintenanceError({ reason: "changed" });
  if (NodeFS.existsSync(final + "-shm")) safeFile(final + "-shm");
  if (!NodeFS.existsSync(final)) {
    safeParents(directory);
    if (bootstrapDatabaseHash(staged) !== state.databaseSha256)
      throw new NativeMaintenanceError({ reason: "changed" });
    NodeFS.linkSync(staged, final);
  }
  if (bootstrapDatabaseHash(final, true) !== state.databaseSha256)
    throw new NativeMaintenanceError({ reason: "changed" });
  if (NodeFS.existsSync(staged)) {
    safeParents(directory);
    const source = NodeFS.lstatSync(staged),
      destination = NodeFS.lstatSync(final);
    if (
      source.dev !== destination.dev ||
      source.ino !== destination.ino ||
      source.nlink !== 2 ||
      destination.nlink !== 2
    )
      throw new NativeMaintenanceError({ reason: "identity" });
    NodeFS.unlinkSync(staged);
  }
  safeFile(final);
}
function inspectBootstrapHome(request: NativeMaintenanceRequest) {
  const home = NodePath.resolve(request.homeDirectory);
  if (
    home !== request.homeDirectory ||
    !isAllowedMaintenanceLayout(home, request.journalPath) ||
    !request.bootstrapId ||
    !/^[a-f0-9]{64}$/u.test(request.bootstrapId) ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(
      request.environmentId,
    )
  )
    throw new NativeMaintenanceError({ reason: "identity" });
  safeParents(home);
  if (safeFile(request.journalPath).size > 65536)
    throw new NativeMaintenanceError({ reason: "identity" });
  const journal = bootstrapJournal(strictJson(NodeFS.readFileSync(request.journalPath)));
  if (
    journal.environmentId !== request.environmentId ||
    journal.homeDirectory !== home ||
    journal.bootstrapId !== request.bootstrapId
  )
    throw new NativeMaintenanceError({ reason: "identity" });
  for (const entry of NodeFS.readdirSync(home)) {
    const file = NodePath.join(home, entry);
    if (entry === "userdata") {
      safeParents(file);
      for (const child of NodeFS.readdirSync(file)) {
        const relative = `userdata/${child}`;
        if (!bootstrapFiles.has(relative)) throw new NativeMaintenanceError({ reason: "identity" });
        const childPath = NodePath.join(home, relative);
        if (
          relative === "userdata/statev2.sqlite" &&
          NodeFS.existsSync(NodePath.join(home, "native-bootstrap-state.json"))
        )
          bootstrapDatabaseHash(childPath, true);
        else safeFile(childPath);
      }
    } else {
      if (!bootstrapFiles.has(entry)) throw new NativeMaintenanceError({ reason: "identity" });
      if (entry === "native-bootstrap-state.json") readBootstrapState(request);
      else safeFile(file);
    }
  }
  safeParents(NodePath.join(home, "userdata"));
  safeFile(NodePath.join(home, "userdata", "server-owner.sqlite"));
}

export function assertEmptyBootstrapDatabase(databasePath: string) {
  if (!NodeFS.existsSync(databasePath)) return;
  safeFile(databasePath);
  const db = new NodeSqlite.DatabaseSync(databasePath, { readOnly: true });
  try {
    // FTS5 has bookkeeping rows even before any messages have been indexed.
    // Its visible table must still be empty, and only SQLite-owned shadows qualify.
    const searchShadows = new Set(
      db
        .prepare("PRAGMA table_list")
        .all()
        .filter(
          (row) =>
            row.type === "shadow" &&
            String(row.name).startsWith("orchestration_v2_message_search_"),
        )
        .map((row) => String(row.name)),
    );
    for (const row of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      const name = String(row.name);
      if (searchShadows.has(name)) continue;
      if (name === "effect_sql_migrations") {
        const history = db
          .prepare("SELECT migration_id,name FROM effect_sql_migrations ORDER BY migration_id")
          .all();
        if (
          history.some(
            (entry, index) =>
              entry.migration_id !== migrationManifest[index]?.[0] ||
              entry.name !== migrationManifest[index]?.[1],
          )
        )
          throw new NativeMaintenanceError({ reason: "schema" });
      } else if (name === "orchestration_v2_projection_metadata") {
        const rows = db
          .prepare(
            "SELECT projection_name,schema_version,last_sequence FROM orchestration_v2_projection_metadata",
          )
          .all();
        if (
          rows.length > 1 ||
          rows.some(
            (entry) =>
              entry.projection_name !== "thread-projections" ||
              ![1, 2].includes(Number(entry.schema_version)) ||
              entry.last_sequence !== 0,
          )
        )
          throw new NativeMaintenanceError({ reason: "busy" });
      } else if (name === "agent_gateway_compatibility_state") {
        // Migration086 inserts exactly this pristine control row, without user data.
        // SELECT* also refuses additional columns rather than hiding their bytes.
        const rows = db.prepare("SELECT * FROM agent_gateway_compatibility_state").all();
        if (
          rows.length !== 1 ||
          rows.some(
            (entry) =>
              Object.keys(entry).length !== 6 ||
              entry.id !== 1 ||
              entry.mode !== "legacy" ||
              entry.generation !== 0 ||
              entry.shadow_reads !== 0 ||
              entry.shadow_digest !== null ||
              entry.backup_id !== null,
          )
        )
          throw new NativeMaintenanceError({ reason: "busy" });
      } else {
        const quoted = '"' + name.replaceAll('"', '""') + '"';
        if (db.prepare(`SELECT 1 FROM ${quoted} LIMIT 1`).get())
          throw new NativeMaintenanceError({ reason: "busy" });
      }
    }
  } finally {
    db.close();
  }
}

export const layerNativeLease = Layer.succeed(NativeMaintenanceLease, {
  verify: Effect.fn("NativeMaintenance.verifyExclusiveLease")(function* (home: string) {
    if ((yield* HostProcess.Platform) !== "win32")
      return yield* new NativeMaintenanceError({ reason: "lease" });
    return yield* Effect.try({
      try: () => {
        const { lockPath } = resolveNativeAdmissionPaths(home);
        safeParents(home);
        safeFile(lockPath);
        let descriptor: number;
        try {
          descriptor = NodeFS.openSync(lockPath, "r+");
        } catch (cause) {
          // This conflict is protocol sanity, not holder authentication: ACL denial
          // can also fail this open. Hub's held kernel handles establish admission.
          if (
            cause instanceof Error &&
            "code" in cause &&
            ["EACCES", "EPERM", "EBUSY"].includes(String(cause.code))
          )
            return;
          throw new NativeMaintenanceError({ reason: "lease", cause });
        }
        NodeFS.closeSync(descriptor);
        throw new NativeMaintenanceError({ reason: "lease" });
      },
      catch: ioError,
    });
  }),
});

const decodePayload = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);
const decodeCohort = Schema.decodeUnknownSync(OrchestrationV2DelegatedCompletionCohort);
const decodeTaskDelivery = Schema.decodeUnknownSync(OrchestrationV2DelegatedCompletionTaskDelivery);
const decodeGoal = Schema.decodeUnknownSync(OrchestrationV2ProviderGoal);
const statuses = nativeWorkStatusDefinitions;
// Columns migrations backfill from payload_json. A candidate migration that adds or fills one
// changes no work, so workGeneration leaves them out.
const derivedColumns = [
  "provider_instance_id",
  "driver",
  "source_provider_instance_id",
  "target_provider_instance_id",
  "completion_delivery_state",
  "search_text",
  "inline_work_output",
];
// Columns a migration adds as null for every existing row. Null hashes as absent, so adding one
// changes no work; a row that holds a value hashes it.
const addedNullColumns = ["owner_id"];
const durableRowJson = (row: Readonly<Record<string, unknown>>) => {
  const durable = { ...row };
  for (const column of addedNullColumns) if (durable[column] === null) delete durable[column];
  // Migration 094 records the reuse behavior already implied by the task's thread binding.
  const priorThreadMode = durable.thread_id == null ? "new_thread" : "continue";
  if (durable.thread_mode === priorThreadMode) delete durable.thread_mode;
  return JSON.stringify(durable);
};

const isWarmProviderState = (table: string, status: unknown) =>
  (table === "orchestration_v2_projection_provider_sessions" && status === "ready") ||
  (table === "orchestration_v2_projection_provider_threads" && status === "active");

// Display-only plan snapshots cannot execute after their own run is terminal. Keep
// malformed/mismatched rows busy, and retain every row in workGeneration below.
const terminalDisplayClassifier = (db: NodeSqlite.DatabaseSync) => {
  const readPayload = (row: WorkRow) => {
    try {
      return decodePayload(row.payload_json);
    } catch (cause) {
      throw new NativeMaintenanceError({ reason: "schema", cause });
    }
  };
  const runs = new Map<string, boolean>();
  const nodes = new Map<string, WorkRow | undefined>();
  const terminalRun = (runId: unknown, threadId: unknown) => {
    if (typeof runId !== "string" || typeof threadId !== "string") return false;
    const key = JSON.stringify([runId, threadId]);
    if (!runs.has(key)) {
      const run = db
        .prepare("SELECT * FROM orchestration_v2_projection_runs WHERE run_id=? AND thread_id=?")
        .get(runId, threadId);
      const value = run === undefined ? undefined : readPayload(run);
      runs.set(
        key,
        run !== undefined &&
          ["completed", "interrupted", "failed", "cancelled", "rolled_back"].includes(
            String(run.status),
          ) &&
          value?.id === runId &&
          value.threadId === threadId &&
          value.status === run.status,
      );
    }
    return runs.get(key)!;
  };
  const displayNode = (row: WorkRow, value: Record<string, unknown>) =>
    ["todo_list", "plan"].includes(String(row.kind)) &&
    value.kind === row.kind &&
    value.id === row.node_id &&
    value.threadId === row.thread_id &&
    value.runId === row.run_id &&
    value.status === row.status &&
    value.countsForRun === false &&
    row.runtime_request_id === null &&
    value.runtimeRequestId === null &&
    terminalRun(row.run_id, row.thread_id);
  return (table: string, row: WorkRow, value: Record<string, unknown>) => {
    if (table === "orchestration_v2_projection_nodes") return displayNode(row, value);
    if (
      table !== "orchestration_v2_projection_turn_items" ||
      !["todo_list", "proposed_plan"].includes(String(row.type)) ||
      value.type !== row.type ||
      value.id !== row.turn_item_id ||
      value.threadId !== row.thread_id ||
      value.runId !== row.run_id ||
      value.nodeId !== row.node_id ||
      value.status !== row.status ||
      typeof row.node_id !== "string"
    )
      return false;
    if (!nodes.has(row.node_id))
      nodes.set(
        row.node_id,
        db
          .prepare("SELECT * FROM orchestration_v2_projection_nodes WHERE node_id=?")
          .get(row.node_id),
      );
    const node = nodes.get(row.node_id);
    return (
      node !== undefined &&
      node.run_id === row.run_id &&
      node.thread_id === row.thread_id &&
      node.kind === (row.type === "todo_list" ? "todo_list" : "plan") &&
      displayNode(node, readPayload(node))
    );
  };
};

type WorkInspection = ReturnType<typeof emptyNativeWork> & {
  readonly carriedWork?: ReturnType<typeof emptyNativeWork>;
  readonly staleWork?: Readonly<Record<string, number>>;
};
const readinessFilter = (table: string): string => {
  const busy = statuses.find(([name]) => name === table)?.[2] ?? [];
  const current = `status IN (${[...busy, ...(table.endsWith("_runs") ? ["queued"] : [])].map((status) => `'${status}'`).join(",")})`;
  switch (table) {
    case "orchestration_v2_projection_runs":
      return `${current} OR (json_type(payload_json,'$.delegatedCompletion') IS NOT NULL AND COALESCE(json_extract(payload_json,'$.delegatedCompletion.disposition'),'') NOT IN ('stopped','disposed'))`;
    case "orchestration_v2_projection_subagents":
      return `${current} OR (json_type(payload_json,'$.completionDelivery') IS NOT NULL AND COALESCE(json_extract(payload_json,'$.completionDelivery.state'),'') NOT IN ('acknowledged','delivered','disposed')) OR (json_extract(payload_json,'$.origin')='app_owned' AND json_extract(payload_json,'$.childThreadId') IS NOT NULL AND json_extract(payload_json,'$.result') IS NULL)`;
    case "orchestration_v2_projection_provider_threads":
      return `${current} OR json_extract(payload_json,'$.goal') IS NOT NULL OR (json_type(payload_json,'$.pendingBackgroundTasks') IS NOT NULL AND json_type(payload_json,'$.pendingBackgroundTasks')!='array') OR json_array_length(payload_json,'$.pendingBackgroundTasks')>0 OR provider_session_id IN (SELECT provider_session_id FROM orchestration_v2_projection_provider_sessions WHERE status='ready')`;
    case "orchestration_v2_projection_provider_session_bindings":
      return "provider_session_id IN (SELECT provider_session_id FROM orchestration_v2_projection_provider_sessions WHERE status='ready')";
    case "orchestration_v2_thread_launch_workflows":
      return "status NOT IN ('completed','failed') OR status IS NULL";
    case "orchestration_v2_projection_context_transfers":
      return "status NOT IN ('failed','consumed','superseded') OR status IS NULL";
    case "scheduled_tasks":
      return "enabled=1 OR last_run_status NOT IN ('never','succeeded','failed') OR last_run_status IS NULL";
    case "scheduled_task_webhook_pending":
      return "state NOT IN ('completed','failed') OR state IS NULL";
    default:
      return current;
  }
};
const workRows = (db: NodeSqlite.DatabaseSync, table: string, readiness: boolean) =>
  db.prepare(`SELECT * FROM ${table}${readiness ? ` WHERE ${readinessFilter(table)}` : ""}`);

// All identifiers below are fixed source constants, never request-derived SQL.
function inspectWork(databasePath: string, update: boolean, readiness: true): WorkInspection;
function inspectWork(
  databasePath: string,
  update: boolean,
  readiness?: false,
  generationVersion?: 2,
  allowStaleApprovals?: boolean,
  detail?: { db?: NodeSqlite.DatabaseSync; entries: NativeWorkEntry[] },
): WorkInspection & { readonly workGeneration: string };
function inspectWork(
  databasePath: string,
  update: boolean,
  readiness = false,
  generationVersion?: 2,
  allowStaleApprovals = false,
  detail?: { db?: NodeSqlite.DatabaseSync; entries: NativeWorkEntry[] },
): WorkInspection & { readonly workGeneration?: string } {
  const lightweight = readiness || generationVersion === 2;
  const db =
    detail?.db ??
    new NodeSqlite.DatabaseSync(databasePath, {
      readOnly: true,
      enableForeignKeyConstraints: true,
    });
  try {
    if (detail?.db === undefined) db.exec("PRAGMA query_only=ON; BEGIN;");
    if (!lightweight && db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok")
      throw new NativeMaintenanceError({ reason: "schema" });
    const recorded = db
      .prepare("SELECT migration_id, name FROM effect_sql_migrations ORDER BY migration_id")
      .all();
    if (
      recorded.length < 55 ||
      recorded.length > migrationManifest.length ||
      recorded.some(
        (row, index) =>
          row.migration_id !== migrationManifest[index]?.[0] ||
          row.name !== migrationManifest[index]?.[1],
      )
    )
      throw new NativeMaintenanceError({ reason: "schema" });
    // Match EventStore.latestAgentSequence: thread projections never replay project events.
    const head = db
      .prepare(
        "SELECT COALESCE(MAX(sequence),0) AS sequence FROM orchestration_events WHERE application_event_version=2 AND aggregate_kind='thread'",
      )
      .get()!;
    const projection = db
      .prepare(
        "SELECT schema_version,last_sequence FROM orchestration_v2_projection_metadata WHERE projection_name='thread-projections'",
      )
      .get();
    if (projection?.schema_version !== 2 || projection.last_sequence !== head.sequence)
      throw new NativeMaintenanceError({ reason: "projection" });
    const isTerminalDisplay = terminalDisplayClassifier(db);
    const counts = new Map<string, number>();
    for (const [table, allowed, busy] of statuses) {
      let count = 0;
      for (const row of db
        .prepare(`SELECT status,COUNT(*) AS count FROM ${table} GROUP BY status`)
        .all()) {
        if (
          typeof row.status !== "string" ||
          !(allowed as ReadonlyArray<string>).includes(row.status) ||
          typeof row.count !== "number"
        )
          throw new NativeMaintenanceError({ reason: "schema" });
        if (
          (busy as ReadonlyArray<string>).includes(row.status) &&
          !isWarmProviderState(table, row.status)
        )
          count += row.count;
      }
      counts.set(table, count);
    }
    let deferredDelivery = 0;
    let activeGoals = 0;
    const unfinishedThreads = new Set<string>();
    const unfinishedProviderThreads = new Set<string>();
    const readySessions = new Map<string, string | null>();
    const providerThreads = new Map<
      string,
      { threadId: string | null; sessionId: string | null; active: boolean }
    >();
    const rememberWork = (row: Readonly<Record<string, unknown>>) => {
      for (const key of [
        "thread_id",
        "source_thread_id",
        "target_thread_id",
        "parent_thread_id",
        "child_thread_id",
      ])
        if (typeof row[key] === "string") unfinishedThreads.add(row[key]);
      if (typeof row.provider_thread_id === "string")
        unfinishedProviderThreads.add(row.provider_thread_id);
    };
    const optionalId = (value: unknown) => {
      if (value === null || typeof value === "string") return value;
      throw new NativeMaintenanceError({ reason: "schema" });
    };
    for (const [table, , busy] of statuses) {
      for (const row of workRows(db, table, lightweight).iterate()) {
        let payload: Record<string, unknown>;
        try {
          payload = decodePayload(row.payload_json);
        } catch (cause) {
          throw new NativeMaintenanceError({ reason: "schema", cause });
        }
        if (
          (busy as ReadonlyArray<unknown>).includes(row.status) &&
          isTerminalDisplay(table, row, payload)
        ) {
          counts.set(table, counts.get(table)! - 1);
          continue;
        }
        const beforeDelivery = deferredDelivery;
        if (table === "orchestration_v2_projection_provider_sessions") {
          if (row.status === "ready") {
            if (typeof row.provider_session_id !== "string")
              throw new NativeMaintenanceError({ reason: "schema" });
            readySessions.set(row.provider_session_id, optionalId(row.thread_id));
          }
        } else if (table === "orchestration_v2_projection_provider_threads") {
          if (typeof row.provider_thread_id !== "string")
            throw new NativeMaintenanceError({ reason: "schema" });
          providerThreads.set(row.provider_thread_id, {
            threadId: optionalId(row.thread_id),
            sessionId: optionalId(row.provider_session_id),
            active: row.status === "active",
          });
          if (payload.goal != null) {
            let goal;
            try {
              goal = decodeGoal(payload.goal);
            } catch (cause) {
              throw new NativeMaintenanceError({ reason: "schema", cause });
            }
            if (goal.status === "active") {
              // Native goals can continue after a terminal turn or an idle recovery label.
              activeGoals++;
              rememberWork(row);
            }
          }
        } else if (
          typeof row.status === "string" &&
          (busy as ReadonlyArray<string>).includes(row.status)
        )
          rememberWork(row);
        if (table === "orchestration_v2_projection_runs" && payload.delegatedCompletion != null) {
          let cohort;
          try {
            cohort = decodeCohort(payload.delegatedCompletion);
          } catch (cause) {
            throw new NativeMaintenanceError({ reason: "schema", cause });
          }
          if (cohort.disposition === "open" && cohort.delivery !== null) deferredDelivery++;
        }
        if (table === "orchestration_v2_projection_subagents") {
          if (payload.completionDelivery !== undefined) {
            let delivery;
            try {
              delivery = decodeTaskDelivery(payload.completionDelivery);
            } catch (cause) {
              throw new NativeMaintenanceError({ reason: "schema", cause });
            }
            if (["pending", "claimed"].includes(delivery.state)) deferredDelivery++;
          }
          // Uncollected app-owned child results can create parent work during restart recovery.
          if (
            payload.origin === "app_owned" &&
            payload.childThreadId != null &&
            payload.result == null
          )
            deferredDelivery++;
        }
        if (
          table === "orchestration_v2_projection_provider_threads" &&
          payload.pendingBackgroundTasks !== undefined
        ) {
          if (!Array.isArray(payload.pendingBackgroundTasks))
            throw new NativeMaintenanceError({ reason: "schema" });
          deferredDelivery += payload.pendingBackgroundTasks.length;
        }
        if (deferredDelivery !== beforeDelivery) rememberWork(row);
      }
    }
    const count = (sql: string) => Number(db.prepare(sql).get()!.count);
    const activeRuns = counts.get("orchestration_v2_projection_runs")!;
    const queuedRuns = count(
      "SELECT COUNT(*) AS count FROM orchestration_v2_projection_runs WHERE status='queued'",
    );
    const pendingRequests = counts.get("orchestration_v2_projection_runtime_requests")!;
    if (count("SELECT COUNT(*) AS count FROM scheduled_tasks WHERE enabled NOT IN (0,1)") !== 0)
      throw new NativeMaintenanceError({ reason: "schema" });
    const scheduledWork = count("SELECT COUNT(*) AS count FROM scheduled_tasks WHERE enabled=1");
    let workflows = 0;
    for (const row of db
      .prepare(
        "SELECT thread_id FROM orchestration_v2_thread_launch_workflows WHERE status NOT IN ('completed','failed')",
      )
      .iterate()) {
      workflows++;
      rememberWork(row);
    }
    if (
      count(
        "SELECT COUNT(*) AS count FROM orchestration_v2_projection_context_transfers WHERE status NOT IN ('pending','resolved_native','resolved_portable','failed','consumed','superseded')",
      ) !== 0
    )
      throw new NativeMaintenanceError({ reason: "schema" });
    let unconsumedContext = 0;
    for (const row of db
      .prepare(
        "SELECT source_thread_id,target_thread_id FROM orchestration_v2_projection_context_transfers WHERE status IN ('pending','resolved_native','resolved_portable')",
      )
      .iterate()) {
      unconsumedContext++;
      rememberWork(row);
    }
    const childResultRows = db
      .prepare(`WITH results AS MATERIALIZED (
        SELECT json_extract(payload_json,'$.sourceThreadId') AS source_thread_id,
          json_extract(payload_json,'$.targetThreadId') AS target_thread_id
        FROM orchestration_v2_projection_context_transfers
        WHERE json_extract(payload_json,'$.type')='subagent_result'
      )
      SELECT thread.thread_id,json_extract(thread.payload_json,'$.lineage.parentThreadId') AS parent_thread_id FROM orchestration_v2_projection_threads AS thread
      WHERE json_extract(thread.payload_json,'$.lineage.relationshipToParent')='subagent'
      AND json_extract(thread.payload_json,'$.forkedFrom.type')='node'
      AND EXISTS (SELECT 1 FROM orchestration_v2_projection_runs AS run WHERE run.thread_id=thread.thread_id AND run.status IN ('completed','interrupted','failed','cancelled','rolled_back'))
      AND NOT EXISTS (SELECT 1 FROM results WHERE results.source_thread_id=thread.thread_id AND results.target_thread_id=json_extract(thread.payload_json,'$.lineage.parentThreadId'))`)
      .all();
    const childResults = childResultRows.length;
    for (const row of childResultRows) rememberWork(row);
    // With admission held, warm provider labels alone cannot represent a live process.
    const busySessions = new Set<string>();
    let activeProviderThreads = 0;
    for (const [id, thread] of providerThreads) {
      if (
        !unfinishedProviderThreads.has(id) &&
        !(thread.threadId !== null && unfinishedThreads.has(thread.threadId))
      )
        continue;
      if (thread.active) activeProviderThreads++;
      if (thread.sessionId !== null) busySessions.add(thread.sessionId);
    }
    if (readySessions.size) {
      for (const row of db
        .prepare(
          "SELECT provider_session_id,thread_id FROM orchestration_v2_projection_provider_session_bindings",
        )
        .iterate())
        if (
          typeof row.provider_session_id === "string" &&
          typeof row.thread_id === "string" &&
          unfinishedThreads.has(row.thread_id)
        )
          busySessions.add(row.provider_session_id);
    }
    counts.set(
      "orchestration_v2_projection_provider_sessions",
      counts.get("orchestration_v2_projection_provider_sessions")! +
        [...readySessions].filter(
          ([id, threadId]) =>
            busySessions.has(id) || (threadId !== null && unfinishedThreads.has(threadId)),
        ).length,
    );
    counts.set("orchestration_v2_projection_provider_threads", activeProviderThreads);
    const backgroundAgents = [...counts]
      .filter(
        ([table]) =>
          ![
            "orchestration_v2_projection_runs",
            "orchestration_v2_projection_runtime_requests",
            "orchestration_v2_effect_outbox",
          ].includes(table),
      )
      .reduce((total, [, value]) => total + value, activeGoals);
    const restartContinuations =
      counts.get("orchestration_v2_effect_outbox")! +
      workflows +
      deferredDelivery +
      unconsumedContext +
      childResults;
    const updateWork = update
      ? classifyUpdateWork(db, childResults, isTerminalDisplay, lightweight, false, detail?.entries)
      : undefined;
    const work = {
      activeRuns,
      queuedRuns,
      pendingRequests,
      backgroundAgents,
      scheduledWork,
      restartContinuations,
      ...updateWork,
    };
    const admittedWork =
      updateWork !== undefined &&
      updateWork.backgroundAgents > 0 &&
      recorded.some((row) => row.migration_id === 82) &&
      (readiness || (generationVersion === 2 && allowStaleApprovals))
        ? classifyUpdateWork(
            db,
            childResults,
            isTerminalDisplay,
            lightweight,
            true,
            detail?.entries,
          )
        : work;
    // Live close admission needs current work only; stopped verification owns history integrity.
    if (readiness) {
      db.exec("COMMIT");
      return admittedWork;
    }
    const hash = NodeCrypto.createHash("sha256");
    if (generationVersion === 2) {
      hash.update("t3-native-work-v2");
      hash.update(
        JSON.stringify({
          count: db.prepare("SELECT COUNT(*) AS count FROM orchestration_events").get()!.count,
          head: db
            .prepare("SELECT COALESCE(MAX(sequence),0) AS head FROM orchestration_events")
            .get()!.head,
        }),
      );
      hash.update(JSON.stringify(work));
      for (const table of [
        "orchestration_command_receipts",
        "orchestration_v2_projection_messages",
        "orchestration_v2_projection_turn_items",
        "orchestration_v2_projection_threads",
      ]) {
        hash.update(table);
        hash.update(JSON.stringify(db.prepare("SELECT COUNT(*) AS count FROM " + table).get()));
      }
      for (const [table] of statuses) {
        const rows = workRows(db, table, true)
          .all()
          .map((row) => {
            const durable = { ...row };
            for (const derived of derivedColumns) delete durable[derived];
            return JSON.stringify(durable);
          })
          .sort();
        hash.update(table);
        for (const row of rows) hash.update(row);
      }
      for (const table of [
        "orchestration_v2_thread_launch_workflows",
        "scheduled_tasks",
        "orchestration_v2_projection_context_transfers",
        "scheduled_task_webhook_pending",
        "scheduled_task_webhook_replay_keys",
      ]) {
        hash.update(table);
        if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))
          continue;
        for (const row of db
          .prepare("SELECT * FROM " + table)
          .all()
          .map(durableRowJson)
          .sort())
          hash.update(row);
      }
    } else {
      for (const [table, key] of [
        ["orchestration_events", "sequence"],
        ["orchestration_command_receipts", "command_id"],
        ["orchestration_v2_thread_launch_workflows", "command_id"],
        ["scheduled_tasks", "task_id"],
      ]) {
        hash.update(table!);
        for (const row of db.prepare(`SELECT * FROM ${table} ORDER BY ${key}`).iterate())
          hash.update(durableRowJson(row));
      }
      if (update) {
        for (const [table, key] of [
          ["orchestration_v2_projection_runs", "run_id"],
          ["orchestration_v2_projection_run_attempts", "attempt_id"],
          ["orchestration_v2_projection_nodes", "node_id"],
          ["orchestration_v2_projection_provider_sessions", "provider_session_id"],
          ["orchestration_v2_projection_provider_threads", "provider_thread_id"],
          ["orchestration_v2_projection_provider_turns", "provider_turn_id"],
          ["orchestration_v2_projection_runtime_requests", "runtime_request_id"],
          ["orchestration_v2_projection_subagents", "subagent_id"],
          ["orchestration_v2_projection_turn_items", "turn_item_id"],
          ["orchestration_v2_projection_context_transfers", "context_transfer_id"],
          ["orchestration_v2_projection_messages", "message_id"],
          ["orchestration_v2_projection_threads", "thread_id"],
          ["orchestration_v2_effect_outbox", "effect_id"],
        ]) {
          for (const row of db.prepare("SELECT * FROM " + table + " ORDER BY " + key).iterate()) {
            hash.update(table!);
            const durable = { ...row };
            for (const derived of derivedColumns) delete durable[derived];
            // Migration 130 leaves historical fork membership absent in payload and index.
            if (
              table === "orchestration_v2_projection_threads" &&
              durable.fork_run_ids_json === null
            )
              delete durable.fork_run_ids_json;
            hash.update(JSON.stringify(durable));
          }
        }
        for (const table of [
          "orchestration_v2_projection_provider_session_bindings",
          "scheduled_task_webhook_pending",
          "scheduled_task_webhook_replay_keys",
        ]) {
          if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))
            continue;
          const rows = db
            .prepare("SELECT * FROM " + table)
            .all()
            .map((row) => JSON.stringify(row))
            .sort();
          for (const row of rows) {
            hash.update(table);
            hash.update(row);
          }
        }
      }
    }
    if (detail?.db === undefined) db.exec("COMMIT");
    return {
      ...admittedWork,
      workGeneration: hash.digest("hex"),
    };
  } finally {
    if (detail?.db === undefined) db.close();
  }
}

export const inspectStoppedRepairWork = (databasePath: string) => inspectWork(databasePath, false);
export const inspectNativeUpdateWork = (
  databasePath: string,
  generationVersion?: 2,
  allowStaleApprovals = false,
) => {
  const work = inspectWork(databasePath, true, false, generationVersion, allowStaleApprovals);
  return { ...work, carriedWork: work.carriedWork ?? emptyNativeWork() };
};
export function inspectUnfinishedWorkRows(db: NodeSqlite.DatabaseSync) {
  const entries: NativeWorkEntry[] = [];
  const work = inspectWork("", true, false, 2, true, { db, entries });
  return { ...work, carriedWork: work.carriedWork ?? emptyNativeWork(), entries };
}

export const inspectNativeUpdateReadinessWork = (databasePath: string) => {
  const work = inspectWork(databasePath, true, true);
  return { ...work, carriedWork: work.carriedWork ?? emptyNativeWork() };
};

export function createPrivateSnapshotDirectory(prefix = "t3-stale-work-"): string {
  const host = Context.empty();
  if (Context.get(host, HostProcess.Platform) !== "win32") {
    const temporaryRoot = NodeFS.realpathSync(NodeOS.tmpdir());
    return NodeFS.mkdtempSync(NodePath.join(temporaryRoot, prefix));
  }
  // mkdtemp inherits the parent ACL on Windows. Put the backup under the
  // current profile and create its directory with a protected user-only ACL.
  const profile = NodeFS.realpathSync(Context.get(host, HostProcess.HomeDirectory));
  safeParents(profile);
  const scratch = NodePath.join(profile, "." + prefix + NodeCrypto.randomUUID());
  const systemRoot = Context.get(host, HostProcess.Environment).SystemRoot;
  if (!systemRoot || !NodePath.isAbsolute(systemRoot))
    throw new NativeMaintenanceError({ reason: "identity" });
  const powershell = NodePath.join(
    systemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const createDirectory = `
    $ErrorActionPreference = 'Stop'
    $destination = $env:T3_SNAPSHOT_SCRATCH
    if ([IO.Directory]::Exists($destination)) { throw 'Scratch path already exists' }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $security = [Security.AccessControl.DirectorySecurity]::new()
    $security.SetAccessRuleProtection($true, $false)
    $security.SetOwner($sid)
    $security.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
      $sid, 'FullControl', 'ContainerInherit, ObjectInherit', 'None', 'Allow'))
    [IO.Directory]::CreateDirectory($destination, $security) | Out-Null
    $actual = [IO.Directory]::GetAccessControl($destination)
    $rules = @($actual.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]))
    if (!$actual.AreAccessRulesProtected -or $rules.Count -ne 1 -or
        $rules[0].IdentityReference -ne $sid -or $rules[0].AccessControlType -ne 'Allow') {
      throw 'Scratch ACL verification failed'
    }
  `;
  NodeChildProcess.execFileSync(
    powershell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(createDirectory, "utf16le").toString("base64"),
    ],
    {
      env: { SystemRoot: systemRoot, T3_SNAPSHOT_SCRATCH: scratch },
      timeout: 10_000,
      windowsHide: true,
      stdio: "ignore",
    },
  );
  safeParents(scratch);
  return scratch;
}

export async function diagnoseStaleWorkSnapshot(homeDirectory: string) {
  if (!NodePath.isAbsolute(homeDirectory)) throw new NativeMaintenanceError({ reason: "identity" });
  const state = NodePath.join(homeDirectory, "userdata");
  const sourcePath = NodePath.join(state, "statev2.sqlite");
  safeParents(state);
  safeFile(sourcePath);
  const scratch = createPrivateSnapshotDirectory();
  const snapshot = NodePath.join(scratch, "snapshot.sqlite");
  try {
    const source = new NodeSqlite.DatabaseSync(sourcePath, { readOnly: true });
    try {
      await NodeSqlite.backup(source, snapshot);
    } finally {
      source.close();
    }
    const { workGeneration: _, ...counts } = inspectNativeUpdateWork(snapshot, 2, true);
    const db = new NodeSqlite.DatabaseSync(snapshot, { readOnly: true });
    try {
      return {
        evidence: "online-snapshot" as const,
        ...counts,
        staleWork: counts.staleWork ?? {},
        approvalLinks: describeStaleApprovalLinks(
          db,
          (row) => decodePayload(row.payload_json),
          DateTime.toEpochMillis(DateTime.nowUnsafe()),
        ),
      };
    } finally {
      db.close();
    }
  } finally {
    safeParents(scratch);
    for (const suffix of ["", "-wal", "-shm", "-journal"]) {
      NodeFS.rmSync(snapshot + suffix, { force: true });
    }
    NodeFS.rmdirSync(scratch);
  }
}

type WorkRow = Record<string, NodeSqlite.SQLOutputValue>;
export type NativeWorkEntry = {
  table: string;
  row: WorkRow;
  category: keyof ReturnType<typeof emptyNativeWork>;
  count: number;
  carried: boolean;
  stale?: true;
};
const classifyUpdateWork = (
  db: NodeSqlite.DatabaseSync,
  childResults: number,
  isTerminalDisplay: ReturnType<typeof terminalDisplayClassifier>,
  readiness = false,
  checkStale = false,
  entries?: NativeWorkEntry[],
) => {
  entries?.splice(0);
  const blocking = emptyNativeWork();
  const carriedWork = emptyNativeWork();
  const sources = entries === undefined ? undefined : new WeakMap<WorkRow, string>();
  const rows = (table: string) => {
    const selected = workRows(db, table, readiness).all();
    if (sources !== undefined) for (const row of selected) sources.set(row, table);
    return selected;
  };
  const record = (
    row: WorkRow,
    category: keyof typeof blocking,
    count: number,
    carried = false,
  ) => {
    if (sources !== undefined)
      entries!.push({ table: sources.get(row)!, row, category, count, carried });
  };
  const payload = (row: WorkRow) => {
    try {
      return decodePayload(row.payload_json);
    } catch (cause) {
      throw new NativeMaintenanceError({ reason: "schema", cause });
    }
  };
  let staleApprovals = 0;
  const isStaleApproval = checkStale
    ? staleApprovalClassifier(db, payload, DateTime.toEpochMillis(DateTime.nowUnsafe()))
    : () => false;
  const text = (value: unknown): value is string => typeof value === "string" && value.length > 0;
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const effects = rows("orchestration_v2_effect_outbox");
  const replayable = (row: WorkRow) => {
    const value = payload(row);
    if (
      row.status !== "pending" ||
      !text(value.type) ||
      value.type !== row.effect_type ||
      !Object.hasOwn(nativeRestartSafeEffects, value.type)
    )
      return false;
    if (!nativeRestartSafeEffects[value.type]!.every((key) => text(value[key]))) return false;
    if (
      value.type === "attachment.cleanup" &&
      (!Array.isArray(value.attachmentIds) || !value.attachmentIds.every(text))
    )
      return false;
    if (
      value.type === "thread-title.generate" &&
      (!object(value.kind) ||
        !["initial", "regenerate"].includes(String(value.kind.type)) ||
        (value.kind.type === "initial" && !text(value.kind.messageId)))
    )
      return false;
    return true;
  };
  const checkpointRuns = new Set(
    effects
      .filter((row) => row.effect_type === "checkpoint.capture" && replayable(row))
      .map((row) => payload(row).runId),
  );
  const requests = rows("orchestration_v2_projection_runtime_requests");
  const messageRequest = (row: WorkRow) => {
    const value = payload(row);
    return (
      row.status === "pending" &&
      object(value.responseCapability) &&
      value.responseCapability.type === "message"
    );
  };
  const messageRequests = requests.filter(messageRequest);
  const messageNodes = new Set(messageRequests.map((row) => row.node_id));
  const carriesInputCard = checkStale
    ? carriedMessageInputClassifier(
        db,
        payload,
        new Map(messageRequests.map((row) => [row.runtime_request_id, row])),
      )
    : () => false;
  const turnItems = checkStale ? rows("orchestration_v2_projection_turn_items") : undefined;
  const messageCards = new Set(
    (turnItems ?? []).filter(
      (row) => row.type === "user_input_request" && carriesInputCard(row, payload(row)),
    ),
  );
  const messageCardNodes = new Set([...messageCards].map((row) => row.node_id));
  const tasks = rows("orchestration_v2_projection_subagents");
  const appTask = (row: WorkRow) => {
    const value = payload(row);
    return (
      value.origin === "app_owned" &&
      text(value.childThreadId) &&
      row.origin === "app_owned" &&
      row.child_thread_id === value.childThreadId
    );
  };
  const delegatedNodes = new Set(tasks.filter(appTask).map((row) => row.subagent_id));
  const delegatedNode = (id: unknown) => {
    if (delegatedNodes.has(id as NodeSqlite.SQLOutputValue)) return true;
    if (!readiness || !text(id)) return false;
    const task = db
      .prepare("SELECT * FROM orchestration_v2_projection_subagents WHERE subagent_id=?")
      .get(id);
    return task !== undefined && appTask(task);
  };
  const carriedRunIds = new Set<unknown>();
  const blockingThreads = new Set<unknown>();
  const blockingProviderThreads = new Set<unknown>();
  const block = (row: WorkRow, category: keyof typeof blocking, count = 1) => {
    blocking[category] += count;
    record(row, category, count);
    if (text(row.thread_id)) blockingThreads.add(row.thread_id);
    if (text(row.provider_thread_id)) blockingProviderThreads.add(row.provider_thread_id);
  };
  for (const row of rows("orchestration_v2_projection_runs")) {
    const value = payload(row);
    if (row.status === "queued") {
      const message = text(value.userMessageId)
        ? db
            .prepare(
              "SELECT payload_json FROM orchestration_v2_projection_messages WHERE message_id=? AND thread_id=?",
            )
            .get(value.userMessageId, row.thread_id!)
        : undefined;
      const input = message === undefined ? undefined : payload(message);
      const preserved =
        input !== undefined &&
        !(
          input.createdBy === "agent" &&
          input.creationSource === "provider" &&
          input.notification !== undefined &&
          input.delegatedCompletion === undefined
        );
      if (preserved) {
        carriedWork.queuedRuns++;
        carriedRunIds.add(row.run_id);
      } else block(row, "queuedRuns");
    } else if (["preparing", "starting", "running", "waiting"].includes(String(row.status))) {
      if (row.status === "waiting" && checkpointRuns.has(row.run_id)) {
        carriedWork.activeRuns++;
        carriedRunIds.add(row.run_id);
      } else block(row, "activeRuns");
    }
    if (value.delegatedCompletion != null) {
      const cohort = decodeCohort(value.delegatedCompletion);
      if (cohort.disposition === "open" && cohort.delivery !== null)
        carriedWork.restartContinuations++;
    }
  }
  for (const row of requests) {
    if (row.status !== "pending") continue;
    if (messageRequest(row)) carriedWork.pendingRequests++;
    else block(row, "pendingRequests");
  }
  for (const [table, , busy] of statuses) {
    if (
      [
        "orchestration_v2_projection_runs",
        "orchestration_v2_projection_runtime_requests",
        "orchestration_v2_effect_outbox",
        "orchestration_v2_projection_provider_sessions",
        "orchestration_v2_projection_provider_threads",
      ].includes(table)
    )
      continue;
    const candidates =
      table === "orchestration_v2_projection_turn_items" ? (turnItems ?? rows(table)) : rows(table);
    for (const row of candidates) {
      if (!(busy as ReadonlyArray<unknown>).includes(row.status)) continue;
      const value = payload(row);
      if (isTerminalDisplay(table, row, value)) continue;
      const preserved =
        row.status !== "running" &&
        ((table === "orchestration_v2_projection_run_attempts" && carriedRunIds.has(row.run_id)) ||
          (table === "orchestration_v2_projection_nodes" &&
            (messageNodes.has(row.node_id) ||
              delegatedNode(row.node_id) ||
              carriedRunIds.has(row.run_id))) ||
          (table === "orchestration_v2_projection_subagents" && appTask(row)) ||
          (table === "orchestration_v2_projection_turn_items" &&
            value.type === "subagent" &&
            value.origin === "app_owned" &&
            text(value.childThreadId) &&
            text(value.subagentId) &&
            delegatedNode(value.subagentId)));
      if (messageCards.has(row)) {
        carriedWork.backgroundAgents++;
        record(row, "backgroundAgents", 1, true);
      } else if (
        preserved ||
        (table === "orchestration_v2_projection_nodes" && messageCardNodes.has(row.node_id))
      )
        carriedWork.backgroundAgents++;
      else if (table === "orchestration_v2_projection_turn_items" && isStaleApproval(row, value)) {
        staleApprovals++;
        entries?.push({
          table,
          row,
          category: "backgroundAgents",
          count: 1,
          carried: false,
          stale: true,
        });
      } else block(row, "backgroundAgents");
    }
  }
  for (const row of tasks) {
    const value = payload(row);
    if (value.completionDelivery !== undefined) {
      const delivery = decodeTaskDelivery(value.completionDelivery);
      if (["pending", "claimed"].includes(delivery.state)) {
        if (appTask(row)) carriedWork.restartContinuations++;
        else block(row, "restartContinuations");
      }
    }
    if (value.origin === "app_owned" && value.childThreadId != null && value.result == null) {
      if (appTask(row)) carriedWork.restartContinuations++;
      else block(row, "restartContinuations");
    }
  }
  for (const row of effects) {
    if (!["pending", "running"].includes(String(row.status))) continue;
    if (replayable(row)) {
      carriedWork.restartContinuations++;
      if (
        row.effect_type === "provider-runtime.continue" ||
        row.effect_type === "provider-thread.rollback"
      )
        record(row, "restartContinuations", 1, true);
    } else block(row, "restartContinuations");
  }
  for (const row of rows("orchestration_v2_thread_launch_workflows"))
    if (!["completed", "failed"].includes(String(row.status))) block(row, "restartContinuations");
  for (const row of rows("orchestration_v2_projection_context_transfers")) {
    if (row.status === "pending") block(row, "restartContinuations");
    else if (["resolved_native", "resolved_portable"].includes(String(row.status)))
      carriedWork.restartContinuations++;
  }
  carriedWork.restartContinuations += childResults;
  for (const row of rows("scheduled_tasks")) {
    if (!["never", "running", "succeeded", "failed"].includes(String(row.last_run_status)))
      throw new NativeMaintenanceError({ reason: "schema" });
    if (row.last_run_status === "running") {
      blocking.scheduledWork++;
      record(row, "scheduledWork", 1);
    } else if (row.enabled === 1) {
      carriedWork.scheduledWork++;
      record(row, "scheduledWork", 1, true);
    }
  }
  if (
    db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='scheduled_task_webhook_pending'",
      )
      .get()
  ) {
    for (const row of rows("scheduled_task_webhook_pending")) {
      if (!["pending", "dispatching", "running", "completed", "failed"].includes(String(row.state)))
        throw new NativeMaintenanceError({ reason: "schema" });
      if (["dispatching", "running"].includes(String(row.state))) {
        blocking.scheduledWork++;
        record(row, "scheduledWork", 1);
      } else if (row.state === "pending") {
        carriedWork.scheduledWork++;
        record(row, "scheduledWork", 1, true);
      }
    }
  }
  const providerThreads = rows("orchestration_v2_projection_provider_threads");
  for (const row of providerThreads) {
    const value = payload(row);
    if (value.goal != null && decodeGoal(value.goal).status === "active")
      block(row, "backgroundAgents");
    if (Array.isArray(value.pendingBackgroundTasks) && value.pendingBackgroundTasks.length > 0)
      block(row, "restartContinuations", value.pendingBackgroundTasks.length);
  }
  const busySessions = new Set<unknown>();
  for (const row of providerThreads) {
    if (blockingThreads.has(row.thread_id) || blockingProviderThreads.has(row.provider_thread_id)) {
      if (row.status === "active") {
        blocking.backgroundAgents++;
        record(row, "backgroundAgents", 1);
      }
      if (row.provider_session_id !== null) busySessions.add(row.provider_session_id);
    } else if (row.status === "active") carriedWork.backgroundAgents++;
  }
  for (const row of rows("orchestration_v2_projection_provider_session_bindings"))
    if (blockingThreads.has(row.thread_id)) busySessions.add(row.provider_session_id);
  for (const row of rows("orchestration_v2_projection_provider_sessions")) {
    if (["starting", "running", "waiting"].includes(String(row.status))) {
      blocking.backgroundAgents++;
      record(row, "backgroundAgents", 1);
    } else if (row.status === "ready") {
      if (blockingThreads.has(row.thread_id) || busySessions.has(row.provider_session_id)) {
        blocking.backgroundAgents++;
        record(row, "backgroundAgents", 1);
      } else carriedWork.backgroundAgents++;
    }
  }
  return {
    ...blocking,
    carriedWork,
    ...(staleApprovals > 0 ? { staleWork: { turn_items: staleApprovals } } : {}),
  };
};

const filesGeneration = async (databasePath: string) => {
  const hash = NodeCrypto.createHash("sha256");
  for (const file of [databasePath, `${databasePath}-wal`]) {
    hash.update(NodePath.basename(file));
    try {
      const stat = safeFile(file);
      if (file.endsWith("-wal") && stat.size === 0) {
        // SQLite read-only connections can create an empty WAL without changing durable state.
        hash.update("absent");
        continue;
      }
    } catch (cause) {
      if (
        cause instanceof Error &&
        "code" in cause &&
        cause.code === "ENOENT" &&
        file.endsWith("-wal")
      ) {
        hash.update("absent");
        continue;
      }
      throw cause;
    }
    for await (const chunk of NodeFS.createReadStream(file)) hash.update(chunk);
  }
  return hash.digest("hex");
};

const probeRuntime = Schema.decodeUnknownSync(
  Schema.Struct({
    version: Schema.Literal(1),
    pid: Schema.Int.check(Schema.isGreaterThan(0)),
    ownerId: Schema.NonEmptyString,
  }),
);
const probeReadiness = Schema.decodeUnknownSync(
  Schema.Struct({
    schemaVersion: Schema.Literal(1),
    environmentId: Schema.NonEmptyString,
    ownerId: Schema.NonEmptyString,
    draftStateKnown: Schema.Boolean,
    hasUnsentPrompt: Schema.NullOr(Schema.Boolean),
    observedUtc: Schema.String,
    guardedCloseSupported: Schema.optionalKey(Schema.Boolean),
    updateControlVersion: Schema.optionalKey(Schema.Literal(1)),
    updateControlPipe: Schema.optionalKey(Schema.String),
  }),
  { onExcessProperty: "error" },
);
const boundedRecord = (path: string) => {
  try {
    if (safeFile(path).size > 8192) throw new NativeMaintenanceError({ reason: "identity" });
    return NodeFS.readFileSync(path, "utf8");
  } catch (cause) {
    if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") return null;
    throw cause;
  }
};
const processAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (cause) {
    return cause instanceof Error && "code" in cause && cause.code === "EPERM";
  }
};
const readNativeUpdateReadiness = (home: string, environmentId: string, now: number) => {
  const unknown = {
    processRunning: false,
    serverProcessId: null,
    serverOwnerId: null,
    draftStateKnown: false,
    hasUnsentPrompt: null,
    draftsObservedUtc: null,
    updateControlPipe: null,
    updateControlVersion: null,
    guardedCloseSupported: false,
  } as const;
  const runtime = boundedRecord(NodePath.join(home, "userdata", "server-runtime.json"));
  if (runtime === null) return unknown;
  let owner;
  try {
    owner = probeRuntime(strictJson(Buffer.from(runtime)));
  } catch {
    return unknown;
  }
  if (!processAlive(owner.pid)) return unknown;
  const running = {
    ...unknown,
    processRunning: true,
    serverProcessId: owner.pid,
    serverOwnerId: owner.ownerId,
  };
  const raw = boundedRecord(NodePath.join(home, "userdata", "native-update-readiness.json"));
  if (raw === null) return running;
  let readiness;
  try {
    readiness = probeReadiness(strictJson(Buffer.from(raw)));
  } catch {
    return running;
  }
  const observed = Date.parse(readiness.observedUtc);
  if (
    readiness.environmentId !== environmentId ||
    readiness.ownerId !== owner.ownerId ||
    !Number.isFinite(observed) ||
    observed > now ||
    now - observed > 30_000 ||
    !readiness.draftStateKnown ||
    readiness.hasUnsentPrompt === null
  )
    return running;
  if (boundedRecord(NodePath.join(home, "userdata", "server-runtime.json")) !== runtime)
    throw new NativeMaintenanceError({ reason: "changed" });
  const expectedPipe = "\\\\.\\pipe\\t3code-lan-update-v1-" + owner.ownerId;
  const guardedCloseSupported =
    /^[a-z0-9-]{1,128}$/iu.test(owner.ownerId) &&
    readiness.guardedCloseSupported === true &&
    readiness.updateControlVersion === 1 &&
    readiness.updateControlPipe === expectedPipe;
  return {
    ...running,
    draftStateKnown: true,
    hasUnsentPrompt: readiness.hasUnsentPrompt,
    draftsObservedUtc: readiness.observedUtc,
    updateControlPipe: guardedCloseSupported ? expectedPipe : null,
    updateControlVersion: guardedCloseSupported ? (1 as const) : null,
    guardedCloseSupported,
  };
};
export const stoppedUnfinishedWorkDatabase = Effect.fn("NativeMaintenance.unfinishedWorkDatabase")(
  function* (request: NativeUnfinishedWorkRequest) {
    const lease = yield* NativeMaintenanceLease;
    yield* lease.verify(request.homeDirectory);
    return yield* Effect.try({
      try: () => {
        const home = NodePath.resolve(request.homeDirectory);
        if (
          home !== request.homeDirectory ||
          !isAllowedMaintenanceLayout(home, request.journalPath)
        )
          throw new NativeMaintenanceError({ reason: "identity" });
        const state = NodePath.join(home, "userdata");
        safeParents(state);
        const identity = NodePath.join(state, "environment-id");
        if (
          safeFile(identity).size > 256 ||
          NodeFS.readFileSync(identity, "utf8").trim() !== request.environmentId
        )
          throw new NativeMaintenanceError({ reason: "identity" });
        const database = NodePath.join(state, "statev2.sqlite");
        safeFile(database);
        for (const file of [request.journalPath, database + "-wal", database + "-shm"]) {
          try {
            safeFile(file);
            if (file === request.journalPath) throw new NativeMaintenanceError({ reason: "busy" });
          } catch (cause) {
            if (!(cause instanceof Error && "code" in cause && cause.code === "ENOENT"))
              throw cause;
          }
        }
        const owner = NodePath.join(state, "server-owner.sqlite");
        safeFile(owner);
        let handle: number;
        try {
          handle = NodeFS.openSync(owner, "r+");
        } catch (cause) {
          if (
            cause instanceof Error &&
            "code" in cause &&
            ["EACCES", "EPERM", "EBUSY"].includes(String(cause.code))
          )
            return database;
          throw new NativeMaintenanceError({ reason: "lease", cause });
        }
        NodeFS.closeSync(handle);
        throw new NativeMaintenanceError({ reason: "lease" });
      },
      catch: ioError,
    });
  },
);

export const layer = (compiledIdentity: NativeBuildIdentity) =>
  Layer.effect(
    NativeMaintenance,
    Effect.gen(function* () {
      const lease = yield* NativeMaintenanceLease;
      const inspect = Effect.fn("NativeMaintenance.inspect")(function* (
        request: NativeMaintenanceRequest,
      ) {
        yield* lease.verify(request.homeDirectory);
        const snapshot = yield* Effect.tryPromise({
          try: async () => {
            const home = NodePath.resolve(request.homeDirectory);
            if (
              home !== request.homeDirectory ||
              !isAllowedMaintenanceLayout(home, request.journalPath)
            )
              throw new NativeMaintenanceError({ reason: "identity" });
            safeParents(home);
            const state = NodePath.join(home, "userdata");
            safeParents(state);
            const identityPath = NodePath.join(state, "environment-id");
            if (
              safeFile(identityPath).size > 256 ||
              NodeFS.readFileSync(identityPath, "utf8").trim() !== request.environmentId
            )
              throw new NativeMaintenanceError({ reason: "identity" });
            const dbPath = NodePath.join(state, "statev2.sqlite");
            safeFile(dbPath);
            const generation = () =>
              request.generationVersion === 2
                ? nativeDataGeneration(dbPath, safeFile)
                : filesGeneration(dbPath);
            const before = await generation();
            const { staleWork, ...work } = inspectNativeUpdateWork(
              dbPath,
              request.generationVersion,
              request.reportStaleWork === true,
            );
            const after = await generation();
            if (before !== after) throw new NativeMaintenanceError({ reason: "changed" });
            return {
              schemaVersion: request.schemaVersion,
              nonce: request.nonce,
              operation: request.operation,
              environmentId: request.environmentId,
              homeDirectory: request.homeDirectory,
              dataGeneration: after,
              ...(request.generationVersion === 2 ? { generationVersion: 2 as const } : {}),
              ...work,
              ...(request.reportStaleWork === true && staleWork !== undefined ? { staleWork } : {}),
              processStopped: true as const,
              compiledIdentity,
            };
          },
          catch: ioError,
        });
        return { ...snapshot, observedUtc: DateTime.formatIso(yield* DateTime.now) };
      });
      const probe = Effect.fn("NativeMaintenance.probe")(function* (
        request: NativeMaintenanceRequest,
      ) {
        const now = yield* DateTime.now;
        return yield* Effect.try({
          try: () => {
            const home = NodePath.resolve(request.homeDirectory);
            if (
              home !== request.homeDirectory ||
              !isAllowedMaintenanceLayout(home, request.journalPath)
            )
              throw new NativeMaintenanceError({ reason: "identity" });
            safeParents(home);
            const state = NodePath.join(home, "userdata");
            safeParents(state);
            const identityPath = NodePath.join(state, "environment-id");
            if (
              safeFile(identityPath).size > 256 ||
              NodeFS.readFileSync(identityPath, "utf8").trim() !== request.environmentId
            )
              throw new NativeMaintenanceError({ reason: "identity" });
            const dbPath = NodePath.join(state, "statev2.sqlite");
            safeFile(dbPath);
            for (const sidecar of [dbPath + "-wal", dbPath + "-shm"]) {
              try {
                safeFile(sidecar);
              } catch (cause) {
                if (!(cause instanceof Error && "code" in cause && cause.code === "ENOENT"))
                  throw cause;
              }
            }
            const runtimePath = NodePath.join(state, "server-runtime.json");
            const owner = boundedRecord(runtimePath);
            const { staleWork, ...work } = inspectNativeUpdateWork(
              dbPath,
              request.generationVersion,
              request.reportStaleWork === true,
            );
            const readiness = readNativeUpdateReadiness(
              home,
              request.environmentId,
              DateTime.toEpochMillis(now),
            );
            if (boundedRecord(runtimePath) !== owner)
              throw new NativeMaintenanceError({ reason: "changed" });
            return {
              schemaVersion: request.schemaVersion,
              nonce: request.nonce,
              operation: "probe" as const,
              environmentId: request.environmentId,
              homeDirectory: request.homeDirectory,
              ...work,
              ...(request.reportStaleWork === true && staleWork !== undefined ? { staleWork } : {}),
              ...readiness,
              ...(request.generationVersion === 2 ? { generationVersion: 2 as const } : {}),
              compiledIdentity,
              observedUtc: DateTime.formatIso(now),
            };
          },
          catch: ioError,
        });
      });
      const verify = Effect.fn("NativeMaintenance.verify")(function* (
        request: NativeMaintenanceRequest,
      ) {
        const before = yield* inspect(request);
        if (
          request.manualActivation !== true &&
          [
            before.activeRuns,
            before.queuedRuns,
            before.pendingRequests,
            before.backgroundAgents,
            before.scheduledWork,
            before.restartContinuations,
          ].some((value) => value !== 0)
        )
          return yield* new NativeMaintenanceError({ reason: "busy" });
        const dbPath = NodePath.join(request.homeDirectory, "userdata", "statev2.sqlite");
        yield* Effect.gen(function* () {
          const sql = yield* SqlClient.SqlClient;
          yield* sql`PRAGMA foreign_keys=ON`;
          yield* runMigrations();
        }).pipe(
          Effect.provide(NodeSqliteClient.layer({ filename: dbPath })),
          Effect.scoped,
          Effect.mapError(ioError),
        );
        const after = yield* inspect(request);
        if (after.workGeneration !== before.workGeneration)
          return yield* new NativeMaintenanceError({ reason: "changed" });
        return request.manualActivation === true ? { ...after, manualActivation: true } : after;
      });
      const bootstrap = Effect.fn("NativeMaintenance.bootstrap")(function* (
        request: NativeMaintenanceRequest,
      ) {
        yield* lease.verify(request.homeDirectory);
        const dbPath = NodePath.join(request.homeDirectory, "userdata", "statev2.sqlite");
        const receipt = NodePath.join(request.homeDirectory, "native-bootstrap-state.json");
        yield* Effect.try({
          try: () => {
            inspectBootstrapHome(request);
            const environmentFile = NodePath.join(
              request.homeDirectory,
              "userdata",
              "environment-id",
            );
            if (NodeFS.existsSync(dbPath) && !NodeFS.existsSync(receipt))
              throw new NativeMaintenanceError({ reason: "identity" });
            if (NodeFS.existsSync(receipt) && !NodeFS.existsSync(environmentFile))
              throw new NativeMaintenanceError({ reason: "identity" });
            if (NodeFS.existsSync(environmentFile)) {
              if (
                safeFile(environmentFile).size > 256 ||
                NodeFS.readFileSync(environmentFile, "utf8").trim() !== request.environmentId
              )
                throw new NativeMaintenanceError({ reason: "identity" });
            } else {
              const descriptor = NodeFS.openSync(environmentFile, "wx", 0o600);
              try {
                NodeFS.writeFileSync(descriptor, request.environmentId + "\n");
                NodeFS.fsyncSync(descriptor);
              } finally {
                NodeFS.closeSync(descriptor);
              }
            }
          },
          catch: ioError,
        });
        if (!(yield* Effect.sync(() => NodeFS.existsSync(receipt)))) {
          const directory = yield* Effect.try({
            try: () =>
              NodeFS.mkdtempSync(
                NodePath.join(
                  NodePath.dirname(request.homeDirectory),
                  `.bootstrap-${request.bootstrapId}-`,
                ),
              ),
            catch: ioError,
          });
          const staged = NodePath.join(directory, "statev2.sqlite");
          yield* runMigrations().pipe(
            Effect.provide(NodeSqliteClient.layer({ filename: staged })),
            Effect.scoped,
            Effect.mapError(ioError),
          );
          yield* Effect.try({
            try: () => {
              assertEmptyBootstrapDatabase(staged);
              const db = new NodeSqlite.DatabaseSync(staged);
              try {
                db.exec(
                  "UPDATE orchestration_v2_projection_metadata SET schema_version=2 WHERE projection_name='thread-projections' AND last_sequence=0 AND schema_version=1; PRAGMA wal_checkpoint(TRUNCATE)",
                );
              } finally {
                db.close();
              }
              const state = {
                schemaVersion: 1,
                bootstrapId: request.bootstrapId,
                environmentId: request.environmentId,
                stagingDirectory: directory,
                databaseSha256: bootstrapDatabaseHash(staged),
              };
              const stagedReceipt = NodePath.join(directory, "native-bootstrap-state.json");
              const descriptor = NodeFS.openSync(stagedReceipt, "wx", 0o600);
              try {
                NodeFS.writeFileSync(descriptor, JSON.stringify(state) + "\n");
                NodeFS.fsyncSync(descriptor);
              } finally {
                NodeFS.closeSync(descriptor);
              }
              NodeFS.linkSync(stagedReceipt, receipt);
              NodeFS.unlinkSync(stagedReceipt);
            },
            catch: ioError,
          });
        }
        yield* Effect.try({
          try: () => {
            inspectBootstrapHome(request);
            publishBootstrapDatabase(request);
          },
          catch: ioError,
        });
        return yield* inspect(request);
      });
      return NativeMaintenance.of({ inspect, verify, bootstrap, probe });
    }),
  );

type Snapshot = Omit<NativeMaintenanceRequest, "journalPath"> & {
  observedUtc: string;
  dataGeneration: string;
  workGeneration: string;
  processStopped: true;
  compiledIdentity: NativeBuildIdentity;
  carriedWork: ReturnType<typeof emptyNativeWork>;
  staleWork?: Readonly<Record<string, number>>;
  activeRuns: number;
  queuedRuns: number;
  pendingRequests: number;
  backgroundAgents: number;
  scheduledWork: number;
  restartContinuations: number;
};
export class NativeMaintenance extends Context.Service<
  NativeMaintenance,
  {
    readonly probe: (request: NativeMaintenanceRequest) => Effect.Effect<
      Omit<Snapshot, "dataGeneration" | "processStopped"> & {
        operation: "probe";
        processRunning: boolean;
        draftStateKnown: boolean;
        hasUnsentPrompt: boolean | null;
        draftsObservedUtc: string | null;
        serverProcessId: number | null;
        serverOwnerId: string | null;
        updateControlPipe: string | null;
        updateControlVersion: 1 | null;
        guardedCloseSupported: boolean;
      },
      NativeMaintenanceError
    >;
    readonly inspect: (
      request: NativeMaintenanceRequest,
    ) => Effect.Effect<Snapshot, NativeMaintenanceError>;
    readonly verify: (
      request: NativeMaintenanceRequest,
    ) => Effect.Effect<Snapshot, NativeMaintenanceError>;
    readonly bootstrap: (
      request: NativeMaintenanceRequest,
    ) => Effect.Effect<Snapshot, NativeMaintenanceError>;
  }
>()("t3/lan/NativeMaintenance") {}
