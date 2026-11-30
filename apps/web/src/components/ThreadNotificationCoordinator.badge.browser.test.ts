import type { AnyRouter } from "@tanstack/react-router";
import {
  AVAILABLE_CONNECTION_STATE,
  BearerConnectionTarget,
  EnvironmentRegistry,
  EnvironmentSupervisor,
  PrimaryConnectionTarget,
  type PreparedConnection,
} from "@t3tools/client-runtime/connection";
import type { EnvironmentCatalogState } from "@t3tools/client-runtime/state/connections";
import { Persistence } from "@t3tools/client-runtime/platform";
import type { RpcSession } from "@t3tools/client-runtime/rpc";
import {
  DEFAULT_SERVER_SETTINGS,
  EnvironmentId,
  type ServerConfig,
  ServerConfigStreamEvent,
  ServerSettings,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import { fakeTimers, stubGlobal } from "../../test/render";
import { environmentCatalog } from "../connection/catalog";
import { readThreadAlertOwnerId } from "../hooks/useTaskOwners";
import { hostEnvironmentIdAtom } from "../state/primaryEnvironment";
import { serverEnvironment } from "../state/server";
import { RELEASED_COMPLETION_GRACE_MS } from "./ThreadNotificationCoordinator.logic";

const state = vi.hoisted(() => ({
  configLayer: null as Layer.Layer<
    EnvironmentRegistry.EnvironmentRegistry | Persistence.EnvironmentCacheStore
  > | null,
  mode: "notifications",
  inApp: false,
  selfOwnerId: "",
  toast: vi.fn(),
  closeToast: vi.fn(),
  shells: null as unknown as { set: (id: string, value: unknown) => void },
  navigate: vi.fn(),
  sound: vi.fn(),
  unlock: vi.fn(),
  badge: vi.fn(),
  settingsListeners: new Set<() => void>(),
}));
vi.mock("../connection/runtime", async () => {
  const { Atom } = await import("effect/reactivity");
  const Layer = await import("effect/Layer");
  const Effect = await import("effect/Effect");
  return {
    connectionAtomRuntime: Atom.runtime(
      Layer.unwrap(Effect.sync(() => state.configLayer ?? Layer.empty)),
    ),
  };
});
vi.mock(import("./ui/toast"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    toastManager: {
      ...actual.toastManager,
      add: state.toast as never,
      close: state.closeToast as never,
    },
  };
});
vi.mock(import("../state/shell"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    environmentShell: {
      ...actual.environmentShell,
      stateValueAtom: ((id: string) => shellAtom(id)) as never,
    },
  };
});
vi.mock(import("../state/presentation"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    environmentSummaries: {
      ...actual.environmentSummaries,
      // Read lazily: the factory runs before this module's own bindings exist.
      get environmentIdsAtom() {
        return environmentIdsAtom as never;
      },
    },
  };
});
vi.mock(import("../state/threads"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    environmentThreadShells: {
      ...actual.environmentThreadShells,
      pendingSubagentRequestsAtom: (() => noRequestsAtom) as never,
      get delegatedUnderParentAtom() {
        return noDelegatedAtom as never;
      },
    },
  };
});
vi.mock(import("../hooks/useSettings"), async (original) => ({
  ...(await original()),
  subscribeClientSettings: ((listener: () => void) => {
    state.settingsListeners.add(listener);
    return () => state.settingsListeners.delete(listener);
  }) as never,
  getClientSettings: (() => ({
    notificationMode: state.mode,
    inAppNotificationsEnabled: state.inApp,
    taskOwnerSelf: state.selfOwnerId,
  })) as never,
}));
vi.mock(import("../threadNotifications"), async (original) => ({
  ...(await original()),
  playNotificationSound: state.sound,
  unlockNotificationAudio: state.unlock,
  setNotificationBadge: state.badge,
}));

import { startThreadNotifications } from "./ThreadNotificationCoordinator";

let registry: AtomRegistry.AtomRegistry;
const shellAtom = Atom.family((_id: string) => Atom.make<unknown>(null));
const environmentIdsAtom = Atom.make<ReadonlyArray<string>>([]);
const ONE = EnvironmentId.make("one");
const TWO = EnvironmentId.make("two");
const hostTarget = new PrimaryConnectionTarget({
  environmentId: ONE,
  label: ONE,
  httpBaseUrl: "http://one.example.test",
  wsBaseUrl: "ws://one.example.test",
});
const configAtom = Atom.family((_id: EnvironmentId | null) => Atom.make<ServerConfig | null>(null));
const configWithOwner = (defaultOwnerId: string | null) =>
  ({
    environment: { environmentId: ONE, serverVersion: "1.0.55", capabilities: {} },
    providers: [],
    settings: DEFAULT_SERVER_SETTINGS,
    fleetUsers: {
      users: [
        { id: "gavin", name: "Gavin" },
        { id: "dan", name: "Dan" },
      ],
      machineId: "one",
      defaultOwnerId,
    },
  }) as unknown as ServerConfig;
const encodeServerSettings = Schema.encodeSync(ServerSettings);
const decodeConfigEvent = Schema.decodeUnknownSync(ServerConfigStreamEvent);
const noRequestsAtom = Atom.make(new Map());
const noDelegatedAtom = Atom.make<ReadonlySet<string>>(new Set<string>());
state.shells = { set: (id, value) => registry.set(shellAtom(id), value) };

class TestNotification extends EventTarget {
  static permission = "granted";
  static sent: TestNotification[] = [];
  close = vi.fn();
  get tag() {
    return this.options.tag ?? "";
  }
  constructor(
    readonly title: string,
    readonly options: NotificationOptions,
  ) {
    super();
    TestNotification.sent.push(this);
  }
}

const thread = {
  id: "thread",
  title: "Test thread",
  ownerId: null as string | null,
  backgroundWake: false,
  archivedAt: null as string | null,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  pendingRequestId: "request-1",
  session: null as { status: string } | null,
  latestTurn: { turnId: "turn", state: "running", completedAt: null as string | null },
};
let focused = false;
let visibility = "visible";

const SHELL_NOW = DateTime.makeUnsafe("2026-09-13T07:00:00.000Z");

function toV2ThreadShell(input: typeof thread) {
  const latestTurn = input.latestTurn;
  return {
    id: input.id,
    projectId: "project",
    title: input.title,
    ownerId: input.ownerId,
    latestRunBackgroundWake: input.backgroundWake,
    providerInstanceId: "codex",
    modelSelection: { instanceId: "codex", model: "gpt-5.4" },
    runtimeMode: "full-access",
    interactionMode: "default",
    branch: null,
    worktreePath: null,
    activeProviderThreadId: null,
    lineage: {
      rootThreadId: input.id,
      parentThreadId: null,
      relationshipToParent: null,
    },
    forkedFrom: null,
    createdBy: "user",
    creationSource: "web",
    latestRunId: latestTurn.turnId,
    activeRunId: null,
    status:
      latestTurn.state === "completed"
        ? "completed"
        : latestTurn.state === "error" || input.session?.status === "error"
          ? "failed"
          : "running",
    pendingRuntimeRequest: input.hasPendingUserInput
      ? { id: input.pendingRequestId, kind: "user_input", createdAt: SHELL_NOW }
      : input.hasPendingApprovals
        ? { id: input.pendingRequestId, kind: "command", createdAt: SHELL_NOW }
        : null,
    latestVisibleMessage: null,
    latestUserMessageAt: null,
    hasActionableProposedPlan: false,
    itemCount: 0,
    visibleItemCount: 0,
    createdAt: SHELL_NOW,
    updatedAt: SHELL_NOW,
    latestRunRequestedAt: SHELL_NOW,
    latestRunStartedAt: SHELL_NOW,
    latestRunCompletedAt: latestTurn.completedAt
      ? DateTime.makeUnsafe(latestTurn.completedAt)
      : undefined,
    archivedAt: input.archivedAt ? DateTime.makeUnsafe(input.archivedAt) : null,
    settledOverride: null,
    settledAt: null,
    lastVisitedAt: null,
    deletedAt: null,
  };
}

function shell(overrides: Partial<typeof thread> = {}, ...others: Partial<typeof thread>[]) {
  return {
    status: "live",
    snapshot: Option.some({
      threads: [overrides, ...others].map((override) =>
        toV2ThreadShell({ ...thread, ...override }),
      ),
    }),
  };
}

function configSubscription(cachedConfig?: ServerConfig) {
  const initialConfig = Promise.withResolvers<ServerConfig>();
  const subscribed = Promise.withResolvers<(event: ServerConfigStreamEvent) => void>();
  const subscribeServerConfig = vi.fn(() =>
    Stream.callback<ServerConfigStreamEvent>((events) =>
      Effect.sync(() => subscribed.resolve((event) => void Queue.offerUnsafe(events, event))),
    ),
  );
  const session = {
    initialConfig: Effect.promise(() => initialConfig.promise),
    subscribeServerConfig,
  } as unknown as RpcSession;
  const registryLayer = Layer.effect(
    EnvironmentRegistry.EnvironmentRegistry,
    Effect.gen(function* () {
      const supervisor = EnvironmentSupervisor.EnvironmentSupervisor.of({
        target: hostTarget,
        state: yield* SubscriptionRef.make(AVAILABLE_CONNECTION_STATE),
        session: yield* SubscriptionRef.make(Option.some(session)),
        prepared: yield* SubscriptionRef.make(Option.none<PreparedConnection>()),
        connect: Effect.void,
        disconnect: Effect.void,
        retryNow: Effect.void,
      });
      return {
        followStream: ((environmentId, stream) =>
          environmentId === ONE
            ? Stream.provideService(stream, EnvironmentSupervisor.EnvironmentSupervisor, supervisor)
            : Stream.never) as EnvironmentRegistry.EnvironmentRegistry["Service"]["followStream"],
      } as EnvironmentRegistry.EnvironmentRegistry["Service"];
    }),
  );
  const layer = Layer.merge(
    registryLayer,
    Layer.mock(Persistence.EnvironmentCacheStore)({
      loadServerConfig: () => Effect.succeed(Option.fromUndefinedOr(cachedConfig)),
      saveServerConfig: () => Effect.void,
    }),
  );
  return {
    layer,
    subscribeServerConfig,
    confirm: async (config: ServerConfig) => {
      initialConfig.resolve(config);
      const send = await subscribed.promise;
      send({ version: 1, type: "snapshot", config });
    },
    deliver: async (event: unknown) => {
      const send = await subscribed.promise;
      send(decodeConfigEvent(event));
    },
  };
}

// The mocked modules read `state` and the focus flags, so every test resets them before
// starting the service.
function setup({
  primary = true,
  subscription,
}: { primary?: boolean; subscription?: ReturnType<typeof configSubscription> } = {}) {
  vi.clearAllMocks();
  const stack = new AsyncDisposableStack();
  const catalog: EnvironmentCatalogState = {
    isReady: true,
    entries: new Map(
      [ONE, TWO].map((environmentId) => [
        environmentId,
        {
          target:
            environmentId === ONE && primary
              ? hostTarget
              : new BearerConnectionTarget({
                  environmentId,
                  connectionId: environmentId,
                  label: environmentId,
                }),
          profile: Option.none(),
          enabled: true,
        },
      ]),
    ),
  };
  state.configLayer = subscription?.layer ?? null;
  if (!subscription) {
    stack.use(
      vi.spyOn(serverEnvironment, "confirmedConfigValueAtom").mockImplementation(configAtom),
    );
  }
  registry = AtomRegistry.make({ initialValues: [[environmentCatalog.catalogValueAtom, catalog]] });
  const testRegistry = registry;
  stack.defer(() => testRegistry.dispose());
  state.mode = "notifications";
  state.inApp = false;
  state.selfOwnerId = "";
  state.settingsListeners.clear();
  registry.set(environmentIdsAtom, [ONE, TWO]);
  registry.set(configAtom(ONE), configWithOwner("gavin"));
  registry.set(configAtom(TWO), configWithOwner("dan"));
  state.shells.set("one", shell());
  state.shells.set("two", shell());
  focused = false;
  visibility = "visible";
  TestNotification.permission = "granted";
  TestNotification.sent = [];
  stack.use(stubGlobal("Notification", TestNotification));
  stack.use(vi.spyOn(window, "focus").mockImplementation(() => undefined));
  stack.use(vi.spyOn(document, "hasFocus").mockImplementation(() => focused));
  stack.use(
    vi
      .spyOn(document, "visibilityState", "get")
      .mockImplementation(() => visibility as DocumentVisibilityState),
  );
  const routeListeners = new Set<() => void>();
  const route = { params: {} as Record<string, string> };
  const router = {
    state: { matches: [route] },
    navigate: state.navigate,
    subscribe: (_event: string, listener: () => void) => {
      routeListeners.add(listener);
      return () => routeListeners.delete(listener);
    },
  } as unknown as AnyRouter;
  return {
    setLocalDefault: (ownerId: string | null) =>
      registry.set(configAtom(ONE), configWithOwner(ownerId)),
    start: () => {
      stack.defer(startThreadNotifications(testRegistry, router));
    },
    setEnvironmentIds: (ids: ReadonlyArray<string>) => testRegistry.set(environmentIdsAtom, ids),
    openThread: (environmentId: string, threadId: string) => {
      route.params = { environmentId, threadId };
      for (const listener of routeListeners) listener();
    },
    changeSettings: () => {
      for (const listener of state.settingsListeners) listener();
    },
    [Symbol.asyncDispose]: () => stack.disposeAsync(),
  };
}

it.each(["hasPendingApprovals", "hasPendingUserInput"] as const)(
  "badges %s and clears when notifications are disabled",
  async (flag) => {
    await using app = setup();
    app.start();
    state.shells.set("one", shell({ [flag]: true }));
    expect(state.badge).toHaveBeenLastCalledWith(1);
    const notification = TestNotification.sent[0]!;
    notification.dispatchEvent(new Event("click"));
    expect(state.navigate).toHaveBeenCalledWith({
      to: "/$environmentId/$threadId",
      params: { environmentId: EnvironmentId.make("one"), threadId: "thread" },
    });
    state.mode = "sound";
    app.changeSettings();
    expect(state.badge).toHaveBeenLastCalledWith(0);
    expect(notification.close).toHaveBeenCalled();
  },
);

it.each(["hasPendingApprovals", "hasPendingUserInput"] as const)(
  "notifies once per %s request, not again as queued runs start behind it",
  async (flag) => {
    await using app = setup();
    app.start();
    const waiting = (turnId: string, pendingRequestId: string) =>
      shell({
        [flag]: true,
        pendingRequestId,
        latestTurn: { turnId, state: "running", completedAt: null },
      });
    state.shells.set("one", waiting("turn-1", "request-1"));
    state.shells.set("one", waiting("turn-2", "request-1"));
    state.shells.set("one", waiting("turn-2", "request-2"));
    const title = flag === "hasPendingApprovals" ? "Approval needed" : "Input needed";
    expect(TestNotification.sent.map(({ title }) => title)).toEqual([title, title]);
  },
);

const completion = {
  latestTurn: { turnId: "turn", state: "completed", completedAt: "2026-09-13T07:01:00Z" },
};

it.each([
  { title: "Thread completed", change: completion },
  { title: "Approval needed", change: { hasPendingApprovals: true } },
  { title: "Input needed", change: { hasPendingUserInput: true } },
])(
  "alerts eligible local and linked threads for $title, and badges only those scopes",
  async ({ title, change }) => {
    await using app = setup();
    state.mode = "notifications-and-sound";
    visibility = "hidden";
    const eligible = { ownerId: "gavin", title: "Gavin's thread" };
    const foreign = { ownerId: "dan", title: "Dan's thread" };
    const other = { id: "other", title: "Unowned thread" };
    const localForeign = { ...foreign, id: "foreign" };
    const peerEligible = { ...eligible, id: "peer-owned" };
    state.shells.set(ONE, shell(eligible, localForeign, other));
    state.shells.set(TWO, shell(foreign, peerEligible, other));
    app.start();
    const update = (...threads: Partial<typeof thread>[]) =>
      shell(...threads.map((thread) => ({ ...thread, ...change })));
    state.shells.set(ONE, update(eligible, localForeign, other));
    state.shells.set(TWO, update(foreign, peerEligible, other));
    expect(TestNotification.sent.map((item) => [item.title, item.options.body])).toEqual([
      [title, eligible.title],
      [title, other.title],
      [title, eligible.title],
      [title, other.title],
    ]);
    expect(new Set(TestNotification.sent.map((item) => item.tag)).size).toBe(4);
    expect(state.sound).toHaveBeenCalledTimes(4);
    expect(state.badge).toHaveBeenLastCalledWith(4);

    state.shells.set(ONE, update(foreign, other));
    expect(TestNotification.sent.map((item) => item.close.mock.calls.length)).toEqual([1, 0, 0, 0]);
    expect(state.badge).toHaveBeenLastCalledWith(3);
    window.dispatchEvent(new Event("focus"));
    expect(TestNotification.sent.map((item) => item.close.mock.calls.length)).toEqual([1, 1, 1, 1]);
    expect(state.badge).toHaveBeenLastCalledWith(0);
  },
);

it("uses the verified host or the device override when only linked configs exist", async () => {
  await using app = setup({ primary: false });
  expect(readThreadAlertOwnerId(registry)).toBeNull();
  registry.set(hostEnvironmentIdAtom, ONE);
  expect(readThreadAlertOwnerId(registry)).toBe("gavin");
  state.selfOwnerId = "dan";
  expect(readThreadAlertOwnerId(registry)).toBe("dan");
  state.selfOwnerId = "";
  app.setLocalDefault(null);
  expect(readThreadAlertOwnerId(registry)).toBeNull();
});

it("alerts the new default owner after a live fleet directory update without reconnecting", async () => {
  const subscription = configSubscription();
  await using app = setup({ subscription });
  state.shells.set("one", shell({ ownerId: "dan" }, { id: "foreign", ownerId: "gavin" }));
  app.start();
  const initial = configWithOwner("gavin");
  await subscription.confirm(initial);
  await vi.waitFor(() => expect(readThreadAlertOwnerId(registry)).toBe("gavin"));

  await subscription.deliver({
    version: 1,
    type: "settingsUpdated",
    payload: {
      settings: encodeServerSettings(initial.settings),
      fleetUsers: configWithOwner("dan").fleetUsers,
    },
  });
  await vi.waitFor(() => {
    expect(registry.get(serverEnvironment.configValueAtom(ONE))?.fleetUsers?.defaultOwnerId).toBe(
      "dan",
    );
  });
  state.shells.set(
    "one",
    shell(
      { ownerId: "dan", hasPendingApprovals: true },
      { id: "foreign", ownerId: "gavin", hasPendingUserInput: true },
    ),
  );
  expect(TestNotification.sent.map(({ title }) => title)).toEqual(["Approval needed"]);
  expect(subscription.subscribeServerConfig).toHaveBeenCalledTimes(1);
});

it("alerts for a fresh linked question while host owner identity exists only in the cache", async () => {
  const subscription = configSubscription(configWithOwner("gavin"));
  await using app = setup({ subscription });
  state.shells.set("two", shell({ ownerId: "dan" }));
  app.start();
  await vi.waitFor(() => {
    expect(registry.get(serverEnvironment.configValueAtom(ONE))?.fleetUsers?.defaultOwnerId).toBe(
      "gavin",
    );
  });
  state.shells.set("two", shell({ ownerId: "dan", hasPendingUserInput: true }));
  expect(TestNotification.sent.map(({ title }) => title)).toEqual(["Input needed"]);

  await subscription.confirm(configWithOwner("dan"));
  await vi.waitFor(() => expect(readThreadAlertOwnerId(registry)).toBe("dan"));
  expect(TestNotification.sent.map(({ title }) => title)).toEqual(["Input needed"]);
});

it("keeps tracked ownership across disconnect when recalculating the badge", async () => {
  await using app = setup();
  app.start();
  state.shells.set(TWO, shell({ hasPendingUserInput: true }));
  state.shells.set(TWO, shell({ ownerId: "gavin", hasPendingUserInput: true }));
  state.shells.set(TWO, { status: "cached", snapshot: Option.none() });
  expect(state.badge).toHaveBeenLastCalledWith(1);

  state.selfOwnerId = "dan";
  app.changeSettings();
  expect(TestNotification.sent[0]?.close).toHaveBeenCalledOnce();
  expect(state.badge).toHaveBeenLastCalledWith(0);
  state.shells.set(TWO, shell({ ownerId: "dan", hasPendingUserInput: true }));
  expect(TestNotification.sent).toHaveLength(1);
});

it("closes foreign toasts and rejects late audio when the device identity changes", async () => {
  await using app = setup();
  state.inApp = true;
  state.mode = "sound";
  focused = true;
  state.toast.mockReturnValueOnce("owned").mockReturnValueOnce("unowned");
  app.setLocalDefault(null);
  state.shells.set(TWO, shell({ ownerId: "dan" }, { id: "unowned" }));
  app.start();
  const waiting = (pendingRequestId: string) =>
    shell(
      { ownerId: "dan", hasPendingApprovals: true, pendingRequestId },
      { id: "unowned", hasPendingUserInput: true },
    );
  state.shells.set(TWO, waiting("first"));
  expect(state.toast).toHaveBeenCalledTimes(2);
  const ownedSound = state.sound.mock.calls[0]?.[1];
  expect(ownedSound()).toBe(true);

  app.setLocalDefault("gavin");
  expect(state.closeToast.mock.calls).toEqual([["owned"]]);
  expect(ownedSound()).toBe(false);
  expect(state.sound.mock.calls[1]?.[1]()).toBe(true);
  state.shells.set(TWO, waiting("fresh-foreign"));
  expect(state.toast).toHaveBeenCalledTimes(2);
  expect(state.sound).toHaveBeenCalledTimes(2);
  expect(TestNotification.sent).toHaveLength(0);

  state.selfOwnerId = "dan";
  app.changeSettings();
  expect(state.toast).toHaveBeenCalledTimes(2);
  expect(state.sound).toHaveBeenCalledTimes(2);
});

it.each(["hasPendingApprovals", "hasPendingUserInput"] as const)(
  "alerts once when a live %s request is assigned to the recipient",
  async (flag) => {
    await using app = setup();
    state.mode = "notifications-and-sound";
    app.start();
    const waiting = (ownerId: string) => shell({ ownerId, [flag]: true });
    state.shells.set(TWO, waiting("dan"));
    expect(TestNotification.sent).toHaveLength(0);
    state.shells.set(TWO, waiting("gavin"));
    expect(TestNotification.sent).toHaveLength(1);
    const shouldPlay = state.sound.mock.calls[0]?.[1];
    expect(shouldPlay()).toBe(true);
    state.shells.set(TWO, waiting("dan"));
    expect(shouldPlay()).toBe(false);
    expect(state.badge).toHaveBeenLastCalledWith(0);
    state.shells.set(TWO, waiting("gavin"));
    expect(TestNotification.sent).toHaveLength(1);
  },
);

it.each(["thread", "device"] as const)(
  "consumes an armed grace completion when %s ownership makes it foreign",
  async (changed) => {
    await using app = setup();
    using _timers = fakeTimers();
    app.start();
    const wake = { ...completion, ownerId: "gavin", backgroundWake: true };
    state.shells.set(ONE, shell(wake));
    if (changed === "thread") state.shells.set(ONE, shell({ ...wake, ownerId: "dan" }));
    else app.setLocalDefault("dan");
    vi.advanceTimersByTime(RELEASED_COMPLETION_GRACE_MS);
    if (changed === "device") app.setLocalDefault("gavin");
    state.shells.set(ONE, shell(wake));
    vi.advanceTimersByTime(RELEASED_COMPLETION_GRACE_MS);
    expect(TestNotification.sent).toHaveLength(0);
  },
);

it("presents completion notifications and sound as soon as the shell completes", async () => {
  await using app = setup();
  state.mode = "notifications-and-sound";
  app.start();
  state.shells.set(
    "one",
    shell({
      latestTurn: { turnId: "turn", state: "completed", completedAt: "2026-09-13T07:00:01.000Z" },
    }),
  );
  expect(TestNotification.sent.map((sent) => sent.title)).toEqual(["Thread completed"]);
  expect(state.sound).toHaveBeenCalledWith("completion", expect.any(Function));
});

it.each([
  { client: "desktop app", when: "at startup", bridge: {}, beforeGesture: 1 },
  { client: "browser", when: "on the first gesture", bridge: undefined, beforeGesture: 0 },
])("readies notification sound in the $client $when", async ({ bridge, beforeGesture }) => {
  await using app = setup();
  using _bridge = stubGlobal("desktopBridge", bridge);
  state.mode = "sound";
  app.start();
  expect(state.unlock).toHaveBeenCalledTimes(beforeGesture);
  document.dispatchEvent(new Event("pointerdown"));
  expect(state.unlock).toHaveBeenCalledTimes(beforeGesture + 1);
});

it.each([false, true])(
  "presents one completion when a monitor ends with a final wake (disconnected: %s)",
  async (disconnect) => {
    await using app = setup();
    using _timers = fakeTimers();
    state.mode = "notifications-and-sound";
    app.start();
    const watching = (
      turnId: string,
      turnState: string,
      completedAt: string | null,
      latestRunBackgroundWake: boolean,
      pendingBackgroundTasks: ReadonlyArray<{ taskId: string; kind: "monitor" }>,
    ) => ({
      status: "live",
      snapshot: Option.some({
        threads: [
          {
            ...toV2ThreadShell({
              ...thread,
              latestTurn: { turnId, state: turnState, completedAt },
            }),
            latestRunBackgroundWake,
            pendingBackgroundTasks,
          },
        ],
      }),
    });
    const monitor = [{ taskId: "watch", kind: "monitor" as const }];
    const titles = () => TestNotification.sent.map(({ title }) => title);
    state.shells.set(
      "one",
      watching("turn", "completed", "2026-09-13T07:00:01.000Z", false, monitor),
    );
    expect(titles()).toEqual(["Thread completed"]);

    state.shells.set("one", watching("wake", "running", null, true, monitor));
    state.shells.set(
      "one",
      watching("wake", "completed", "2026-09-13T07:00:09.000Z", true, monitor),
    );
    expect(titles()).toEqual(["Thread completed"]);

    // The adapter drains the roster before the final wake starts.
    state.shells.set("one", watching("wake", "completed", "2026-09-13T07:00:09.000Z", true, []));
    expect(titles()).toEqual(["Thread completed"]);
    if (disconnect) {
      state.shells.set("one", {
        ...watching("wake", "completed", "2026-09-13T07:00:09.000Z", true, []),
        status: "cached",
      });
      vi.advanceTimersByTime(RELEASED_COMPLETION_GRACE_MS);
      expect(titles()).toEqual(["Thread completed"]);
    }

    state.shells.set("one", watching("final", "running", null, false, []));
    vi.advanceTimersByTime(RELEASED_COMPLETION_GRACE_MS);
    state.shells.set("one", watching("final", "completed", "2026-09-13T07:00:11.000Z", false, []));
    expect(titles()).toEqual(["Thread completed", "Thread completed"]);
    expect(state.sound).toHaveBeenCalledTimes(2);
  },
);

it.each(["hasPendingApprovals", "hasPendingUserInput"] as const)(
  "notifies for offline completion and %s once across reconnects",
  async (flag) => {
    await using app = setup();
    const asking = { id: "asking", hasPendingApprovals: true };
    const offline = { id: "offline", [flag]: true };
    const done = {
      id: "done",
      latestTurn: {
        turnId: "done-turn",
        state: "completed",
        completedAt: "2026-09-13T07:00:00.000Z",
      },
    };
    state.shells.set("one", shell({ id: "working" }, { id: "asking" }, { id: "offline" }, done));
    app.start();
    state.shells.set("one", shell({ id: "working" }, asking, { id: "offline" }, done));
    state.shells.set("one", {
      ...shell({ id: "working" }, asking, { id: "offline" }, done),
      status: "cached",
    });

    const completed = {
      id: "working",
      latestTurn: { turnId: "turn", state: "completed", completedAt: "2026-09-13T07:05:00.000Z" },
    };
    state.shells.set("one", {
      ...shell(completed, asking, offline, done),
      status: "synchronizing",
    });
    state.shells.set("one", shell(completed, asking, offline, done));

    expect(TestNotification.sent.map(({ title }) => title)).toEqual([
      "Approval needed",
      "Thread completed",
      flag === "hasPendingApprovals" ? "Approval needed" : "Input needed",
    ]);
    state.shells.set("one", { ...shell(completed, asking, offline, done), status: "cached" });
    state.shells.set("one", shell(completed, asking, offline, done));
    expect(TestNotification.sent.map(({ title }) => title)).toEqual([
      "Approval needed",
      "Thread completed",
      flag === "hasPendingApprovals" ? "Approval needed" : "Input needed",
    ]);
  },
);

it.each([false, true])(
  "does not replay a notified completion after reconnect (continued: %s)",
  async (continued) => {
    await using app = setup();
    app.start();
    const completed = shell({
      latestTurn: { turnId: "turn", state: "completed", completedAt: "2026-09-13T07:05:00.000Z" },
    });
    state.shells.set("one", completed);
    state.shells.set("one", { ...completed, status: "cached" });
    expect(TestNotification.sent.map(({ title }) => title)).toEqual(["Thread completed"]);
    state.shells.set("one", continued ? shell() : completed);
    expect(TestNotification.sent.map(({ title }) => title)).toEqual(["Thread completed"]);
  },
);

it("opening a thread or removing its environment closes only its in-app toasts, and disabling notifications closes the rest", async () => {
  await using app = setup();
  state.inApp = true;
  focused = true;
  state.toast
    .mockReturnValueOnce("one-completed")
    .mockReturnValueOnce("one-approval")
    .mockReturnValueOnce("one-other")
    .mockReturnValueOnce("two-completed");
  state.shells.set("one", shell({}, { id: "other" }));
  app.start();
  const completed = {
    latestTurn: { turnId: "turn", state: "completed", completedAt: "2026-09-13T07:01:00Z" },
  };
  state.shells.set("one", shell(completed, { id: "other" }));
  state.shells.set("one", shell({ ...completed, hasPendingApprovals: true }, { id: "other" }));
  state.shells.set(
    "one",
    shell({ ...completed, hasPendingApprovals: true }, { ...completed, id: "other" }),
  );
  state.shells.set("two", shell(completed));
  expect(state.toast).toHaveBeenCalledTimes(4);

  app.openThread("one", "thread");
  expect(state.closeToast.mock.calls).toEqual([["one-completed"], ["one-approval"]]);

  app.setEnvironmentIds(["one"]);
  expect(state.closeToast.mock.calls.slice(2)).toEqual([["two-completed"]]);

  state.mode = "off";
  state.inApp = false;
  app.changeSettings();
  expect(state.closeToast.mock.calls.slice(3)).toEqual([["one-other"]]);
});
