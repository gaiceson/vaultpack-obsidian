import { describe, expect, it } from "vitest";
import { addMaskSession, DEFAULT_SETTINGS, makeMaskSessionId, mergeSettings } from "../src/settings";
import type { MaskSession } from "../src/types";

function session(id: string): MaskSession {
  return {
    id,
    createdAt: Date.now(),
    rootTitle: "Root",
    rootPath: "Root.md",
    entries: [{ token: "[EMAIL_1]", type: "EMAIL", original: "a@x.com" }]
  };
}

describe("mergeSettings", () => {
  it("returns defaults for missing data", () => {
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings("garbage")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid stored values", () => {
    const merged = mergeSettings({
      defaultDepth: 3,
      maxNotes: 80,
      defaultFormat: "claude-xml",
      maskByDefault: true,
      includeFrontmatter: true,
      includeInstructions: false,
      instructions: "Custom",
      extraPrivateTags: "secret",
      extraPrivateKeys: "confidential",
      openBundleModal: false
    });
    expect(merged.defaultDepth).toBe(3);
    expect(merged.maxNotes).toBe(80);
    expect(merged.defaultFormat).toBe("claude-xml");
    expect(merged.maskByDefault).toBe(true);
    expect(merged.includeFrontmatter).toBe(true);
    expect(merged.includeInstructions).toBe(false);
    expect(merged.instructions).toBe("Custom");
    expect(merged.extraPrivateTags).toBe("secret");
    expect(merged.extraPrivateKeys).toBe("confidential");
    expect(merged.openBundleModal).toBe(false);
  });

  it("clamps depth and maxNotes into range", () => {
    expect(mergeSettings({ defaultDepth: 99 }).defaultDepth).toBe(5);
    expect(mergeSettings({ defaultDepth: -3 }).defaultDepth).toBe(0);
    expect(mergeSettings({ defaultDepth: "abc" }).defaultDepth).toBe(DEFAULT_SETTINGS.defaultDepth);
    expect(mergeSettings({ maxNotes: 9999 }).maxNotes).toBe(200);
    expect(mergeSettings({ maxNotes: 0 }).maxNotes).toBe(1);
    expect(mergeSettings({ maxNotes: Number.NaN }).maxNotes).toBe(DEFAULT_SETTINGS.maxNotes);
  });

  it("falls back for invalid formats and wrong types", () => {
    expect(mergeSettings({ defaultFormat: "pdf" }).defaultFormat).toBe("markdown");
    expect(mergeSettings({ instructions: 42 }).instructions).toBe(DEFAULT_SETTINGS.instructions);
    expect(mergeSettings({ extraPrivateTags: [] }).extraPrivateTags).toBe("");
  });

  it("sanitizes the stored license state", () => {
    const merged = mergeSettings({
      license: {
        key: "AAAA-BBBB",
        status: "active",
        lastVerifiedAt: 123,
        lastAttemptAt: 456,
        email: "buyer@example.com",
        purchaseId: "p1",
        productName: "VaultPack Pro",
        reason: "none",
        message: "Pro is active.",
        offline: false
      }
    });
    expect(merged.license.key).toBe("AAAA-BBBB");
    expect(merged.license.status).toBe("active");
    expect(merged.license.lastVerifiedAt).toBe(123);
    expect(merged.license.email).toBe("buyer@example.com");
  });

  it("drops malformed license values", () => {
    const merged = mergeSettings({ license: { key: 5, status: "weird", lastVerifiedAt: "x" } });
    expect(merged.license.key).toBe("");
    expect(merged.license.status).toBe("free");
    expect(merged.license.lastVerifiedAt).toBe(0);
  });

  it("sanitizes mask sessions and caps them at 5", () => {
    const sessions = Array.from({ length: 8 }, (_, index) => ({
      id: `s${index}`,
      createdAt: index,
      rootTitle: "R",
      rootPath: "R.md",
      entries: [
        { token: "[EMAIL_1]", type: "EMAIL", original: "a@x.com" },
        { bad: true },
        { token: 5, original: "x" }
      ]
    }));
    const merged = mergeSettings({ maskSessions: [...sessions, { nope: true }, null] });
    expect(merged.maskSessions).toHaveLength(5);
    expect(merged.maskSessions[0].entries).toEqual([{ token: "[EMAIL_1]", type: "EMAIL", original: "a@x.com" }]);
  });

  it("ignores non-array mask sessions", () => {
    expect(mergeSettings({ maskSessions: "oops" }).maskSessions).toEqual([]);
  });
});

describe("mask session helpers", () => {
  it("adds a session at the front", () => {
    const first = session("a");
    const second = session("b");
    expect(addMaskSession([first], second).map((item) => item.id)).toEqual(["b", "a"]);
  });

  it("replaces an existing session with the same id", () => {
    const updated = session("a");
    updated.rootTitle = "Updated";
    const list = addMaskSession([session("a"), session("b")], updated);
    expect(list.map((item) => item.id)).toEqual(["a", "b"]);
    expect(list[0].rootTitle).toBe("Updated");
  });

  it("caps the list at 5 sessions", () => {
    let list: MaskSession[] = [];
    for (let i = 0; i < 8; i += 1) list = addMaskSession(list, session(`s${i}`));
    expect(list).toHaveLength(5);
    expect(list[0].id).toBe("s7");
    expect(list[4].id).toBe("s3");
  });

  it("builds stable ids with optional suffixes", () => {
    expect(makeMaskSessionId(1000)).toBe("mask-" + (1000).toString(36));
    expect(makeMaskSessionId(1000, 2)).toBe("mask-" + (1000).toString(36) + "-2");
    expect(makeMaskSessionId(-5)).toBe("mask-0");
  });
});
