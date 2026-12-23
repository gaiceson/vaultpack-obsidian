import { describe, expect, it } from "vitest";
import {
  clamp,
  isOutputFormat,
  resolveBundlePolicy,
  resolveBundleRequest
} from "../src/gating";
import { makeSettings } from "./helpers";

describe("isOutputFormat / clamp", () => {
  it("recognizes supported formats", () => {
    expect(isOutputFormat("markdown")).toBe(true);
    expect(isOutputFormat("claude-xml")).toBe(true);
    expect(isOutputFormat("json")).toBe(true);
    expect(isOutputFormat("pdf")).toBe(false);
    expect(isOutputFormat(undefined)).toBe(false);
  });

  it("clamps and rounds numbers", () => {
    expect(clamp(7, 0, 5)).toBe(5);
    expect(clamp(-1, 0, 5)).toBe(0);
    expect(clamp(2.6, 0, 5)).toBe(3);
    expect(clamp(Number.NaN, 0, 5)).toBe(0);
  });
});

describe("resolveBundlePolicy", () => {
  it("gives Free depth 1, 5 notes, markdown only and no masking/batches", () => {
    const policy = resolveBundlePolicy(makeSettings(), false);
    expect(policy.maxDepth).toBe(1);
    expect(policy.maxNotes).toBe(5);
    expect(policy.formats).toEqual(["markdown"]);
    expect(policy.allowMasking).toBe(false);
    expect(policy.allowFolderBatch).toBe(false);
    expect(policy.allowTagBatch).toBe(false);
    expect(policy.allowCustomExclusions).toBe(false);
    expect(policy.defaultMask).toBe(false);
  });

  it("gives Pro depth 5, 200 notes, all formats and masking", () => {
    const policy = resolveBundlePolicy(makeSettings({ defaultDepth: 3, maxNotes: 50, defaultFormat: "claude-xml", maskByDefault: true }), true);
    expect(policy.maxDepth).toBe(5);
    expect(policy.maxNotes).toBe(200);
    expect(policy.formats).toEqual(["markdown", "claude-xml", "json"]);
    expect(policy.allowMasking).toBe(true);
    expect(policy.allowFolderBatch).toBe(true);
    expect(policy.allowTagBatch).toBe(true);
    expect(policy.defaultDepth).toBe(3);
    expect(policy.defaultMaxNotes).toBe(50);
    expect(policy.defaultFormat).toBe("claude-xml");
    expect(policy.defaultMask).toBe(true);
  });

  it("falls back to safe Pro defaults for invalid stored values", () => {
    const policy = resolveBundlePolicy(
      makeSettings({ defaultDepth: 99, maxNotes: 0, defaultFormat: "bogus" as unknown as "json" }),
      true
    );
    expect(policy.defaultDepth).toBe(5);
    expect(policy.defaultMaxNotes).toBe(1);
    expect(policy.defaultFormat).toBe("markdown");
  });
});

describe("resolveBundleRequest", () => {
  it("resolves Free defaults", () => {
    const resolved = resolveBundleRequest({}, makeSettings(), false);
    expect(resolved.ok).toBe(true);
    expect(resolved.options.depth).toBe(1);
    expect(resolved.options.maxNotes).toBe(5);
    expect(resolved.options.format).toBe("markdown");
    expect(resolved.options.mask).toBe(false);
  });

  it("clamps Free depth and note count with explanatory notes", () => {
    const resolved = resolveBundleRequest({ depth: 3, maxNotes: 20 }, makeSettings(), false);
    expect(resolved.options.depth).toBe(1);
    expect(resolved.options.maxNotes).toBe(5);
    expect(resolved.notes.join(" ")).toContain("1-level links");
    expect(resolved.notes.join(" ")).toContain("up to 5 notes");
  });

  it("forces Markdown and disables masking on Free with notes", () => {
    const resolved = resolveBundleRequest({ format: "json", mask: true }, makeSettings(), false);
    expect(resolved.options.format).toBe("markdown");
    expect(resolved.options.mask).toBe(false);
    expect(resolved.notes.join(" ")).toContain("Pro feature");
  });

  it("rejects folder and tag batches on Free with pro_required", () => {
    expect(resolveBundleRequest({ folder: "Work" }, makeSettings(), false).code).toBe("pro_required");
    expect(resolveBundleRequest({ tag: "work" }, makeSettings(), false).code).toBe("pro_required");
  });

  it("allows Pro depth, notes, format and masking", () => {
    const resolved = resolveBundleRequest(
      { depth: 4, maxNotes: 80, format: "claude-xml", mask: true },
      makeSettings(),
      true
    );
    expect(resolved.ok).toBe(true);
    expect(resolved.options.depth).toBe(4);
    expect(resolved.options.maxNotes).toBe(80);
    expect(resolved.options.format).toBe("claude-xml");
    expect(resolved.options.mask).toBe(true);
    expect(resolved.notes).toEqual([]);
  });

  it("clamps Pro requests to the global maximums", () => {
    const resolved = resolveBundleRequest({ depth: 12, maxNotes: 999 }, makeSettings(), true);
    expect(resolved.options.depth).toBe(5);
    expect(resolved.options.maxNotes).toBe(200);
    expect(resolved.notes.length).toBe(2);
  });

  it("allows explicit mask=false to override maskByDefault", () => {
    const resolved = resolveBundleRequest({ mask: false }, makeSettings({ maskByDefault: true }), true);
    expect(resolved.options.mask).toBe(false);
  });

  it("uses maskByDefault on Pro when mask is unspecified", () => {
    const resolved = resolveBundleRequest({}, makeSettings({ maskByDefault: true }), true);
    expect(resolved.options.mask).toBe(true);
  });

  it("passes through folder and tag batches on Pro", () => {
    expect(resolveBundleRequest({ folder: "Work" }, makeSettings(), true).ok).toBe(true);
    expect(resolveBundleRequest({ tag: "work" }, makeSettings(), true).ok).toBe(true);
  });

  it("applies frontmatter/instructions overrides", () => {
    const resolved = resolveBundleRequest(
      { includeFrontmatter: true, includeInstructions: false, instructions: "Custom" },
      makeSettings(),
      true
    );
    expect(resolved.options.includeFrontmatter).toBe(true);
    expect(resolved.options.includeInstructions).toBe(false);
    expect(resolved.options.instructions).toBe("Custom");
  });
});
