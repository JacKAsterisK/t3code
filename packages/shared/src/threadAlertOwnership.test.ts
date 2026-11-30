import { expect, it } from "vite-plus/test";

import { shouldAlertForThread } from "./threadAlertOwnership.ts";

it("alerts only the exact matching owner of an assigned thread", () => {
  expect(shouldAlertForThread({ ownerId: "gavin" }, "gavin")).toBe(true);
  expect(shouldAlertForThread({ ownerId: "dan" }, "gavin")).toBe(false);
  expect(shouldAlertForThread({ ownerId: "Gavin" }, "gavin")).toBe(false);
});

it("alerts for unassigned threads and unknown recipients", () => {
  expect(shouldAlertForThread({}, "gavin")).toBe(true);
  expect(shouldAlertForThread({ ownerId: null }, "gavin")).toBe(true);
  expect(shouldAlertForThread({ ownerId: "dan" }, null)).toBe(true);
  expect(shouldAlertForThread({ ownerId: "dan" })).toBe(true);
});
