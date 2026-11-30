import { assert, it } from "@effect/vitest";
import { ThreadId } from "@t3tools/contracts";
import { cloudEnabled } from "@t3tools/shared/distribution";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { afterAll, vi } from "vite-plus/test";

import * as AgentAwarenessRelay from "./AgentAwarenessRelay.ts";

vi.hoisted(() => {
  vi.stubGlobal("__T3_LAN_BUILD_IDENTITY__", {
    appId: "example.t3code.lan",
    productName: "T3 Code LAN",
    protocolScheme: "t3code-lan",
    homeDirectoryName: "T3CodeLAN",
    telemetry: "disabled",
    cloudConfiguration: "disabled",
    nativeUpdater: "disabled",
    protocolVersion: 2,
    applicationVersion: "1.0.55",
    sourceCommit: "a".repeat(40),
  });
});
afterAll(() => vi.unstubAllGlobals());

it.effect("leaves agent activity publication inert with the LAN build identity", () =>
  Effect.gen(function* () {
    assert.isFalse(cloudEnabled);
    const relay = yield* AgentAwarenessRelay.make.pipe(
      Effect.provide(
        Context.empty() as Context.Context<Effect.Services<typeof AgentAwarenessRelay.make>>,
      ),
    );
    yield* relay.start();
    yield* relay.publishThread(ThreadId.make("lan-thread"));
    yield* relay.requestCatchUp();
    yield* relay.drain;
  }),
);
