// @effect-diagnostics nodeBuiltinImport:off - Exercise real HTML entry paths on the test filesystem.
import { beforeAll, it } from "@effect/vitest";
import * as NodeAssert from "node:assert/strict";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { parseLanBuildIdentity } from "@t3tools/shared/distribution";
import {
  lanBuildDefines,
  lanBuildEnvironment,
  loadLanBuildPolicy,
  transformLanIndexHtml,
  transformLanWebManifest,
} from "./lan-build-policy.ts";

const identity = () =>
  parseLanBuildIdentity({
    appId: "com.example.lanfixture",
    productName: "LAN Fixture",
    protocolScheme: "lan-fixture",
    homeDirectoryName: "T3CodeLAN",
    telemetry: "disabled",
    cloudConfiguration: "disabled",
    nativeUpdater: "disabled",
    protocolVersion: 2,
    applicationVersion: "0.1.2",
    sourceCommit: "a".repeat(40),
  });

const script = '<script>const label = "T3 Code";</script>';
const mainHtml = `${script}<title>T3 Code (Beta)</title><div aria-label="T3 Code splash screen"><img alt="T3 Code"></div>`;
const brandedHtml = `${script}<title>LAN &amp; Fixture</title><div aria-label="LAN &amp; Fixture splash screen"><img alt="LAN &amp; Fixture"></div>`;
const changedMainHtml = mainHtml.replace('alt="T3 Code"', 'alt="Changed template"');
const previewHtml = '<title>EPUB preview</title><div id="t3-epub-preview"></div>';

let webRoot: string;
beforeAll(() => {
  const fixture = NodeFS.mkdtempDisposableSync(NodePath.join(NodeOS.tmpdir(), "t3-lan-html-"));
  webRoot = fixture.path;
  NodeFS.mkdirSync(NodePath.join(webRoot, "preview"));
  NodeFS.writeFileSync(NodePath.join(webRoot, "index.html"), mainHtml);
  NodeFS.writeFileSync(NodePath.join(webRoot, "preview", "index.html"), previewHtml);
  NodeFS.writeFileSync(NodePath.join(webRoot, "epub-preview.html"), previewHtml);
  return () => fixture.remove();
});

it("default compiler selection reads no file and retains upstream undefined policy", () => {
  const result = loadLanBuildPolicy({}, () => {
    throw new Error("unexpected file read");
  });
  NodeAssert.equal(result, undefined);
  NodeAssert.deepEqual(lanBuildDefines(result), { __T3_LAN_BUILD_IDENTITY__: "undefined" });
  NodeAssert.deepEqual(lanBuildDefines(result, true), {});
  NodeAssert.deepEqual(lanBuildEnvironment(undefined), {
    T3CODE_LAN_BUILD_POLICY: "",
    T3CODE_LAN_BUILD_POLICY_SHA256: "",
  });
});

it("brands only public HTML and PWA labels while preserving embedded scripts and upstream defaults", () => {
  const selected = { ...identity(), productName: "LAN & Fixture" };
  NodeAssert.equal(transformLanIndexHtml(mainHtml, selected, "index.html", webRoot), brandedHtml);
  NodeAssert.equal(transformLanIndexHtml(mainHtml, undefined, "index.html", webRoot), mainHtml);
  NodeAssert.equal(
    JSON.parse(
      transformLanWebManifest(
        Buffer.from('{"name":"T3 Code","short_name":"T3 Code","start_url":"/"}'),
        selected,
      ),
    ).name,
    selected.productName,
  );
  NodeAssert.throws(
    () => transformLanIndexHtml(changedMainHtml, selected, "index.html", webRoot),
    /anchors/u,
  );
});

it("brands the mixed-case main filename and keeps its anchor check", ({ expect, skip }) => {
  const entryPath = "Index.html";
  if (!NodeFS.existsSync(NodePath.join(webRoot, entryPath))) {
    skip("The fixture filesystem is case-sensitive.");
  }
  const selected = { ...identity(), productName: "LAN & Fixture" };
  expect.soft(transformLanIndexHtml(mainHtml, selected, entryPath, webRoot)).toBe(brandedHtml);
  expect
    .soft(() => transformLanIndexHtml(changedMainHtml, selected, entryPath, webRoot))
    .toThrow(/anchors/u);
});

it.each(["epub-preview.html", "preview/index.html"])(
  "leaves the non-main HTML entry %s unchanged under a LAN policy",
  (entryPath) => {
    NodeAssert.equal(
      transformLanIndexHtml(previewHtml, identity(), entryPath, webRoot),
      previewHtml,
    );
  },
);

it("compiler policy digest binds all entries to one immutable public identity", () => {
  const selected = {
    path: "C:\\Approved\\fixture-policy.json",
    sha256: "b".repeat(64),
    identity: identity(),
  };
  const env = lanBuildEnvironment(selected);
  NodeAssert.equal(
    loadLanBuildPolicy(env, () => selected),
    selected.identity,
  );
  NodeAssert.equal(
    lanBuildDefines(selected.identity).__T3_LAN_BUILD_IDENTITY__,
    JSON.stringify(selected.identity),
  );
  NodeAssert.throws(
    () => loadLanBuildPolicy({ T3CODE_LAN_BUILD_POLICY: selected.path }, () => selected),
    /SHA-256/u,
  );
  NodeAssert.throws(
    () => loadLanBuildPolicy(env, () => ({ ...selected, sha256: "c".repeat(64) })),
    /changed/u,
  );
  NodeAssert.throws(
    () => loadLanBuildPolicy({ T3CODE_LAN_BUILD_POLICY_SHA256: selected.sha256 }),
    /no policy/u,
  );
  NodeAssert.equal(Object.isFrozen(selected.identity), true);
});
