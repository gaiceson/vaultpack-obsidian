import { describe, expect, it } from "vitest";
import {
  buildBundle,
  bundleSummary,
  describeNote,
  listNotesByFolder,
  listNotesByTag
} from "../src/bundler";
import { makeSettings, makeVault, sampleVaultFiles } from "./helpers";
import type { VaultNoteInfo, VaultSource } from "../src/types";

function vault() {
  return makeVault(sampleVaultFiles());
}

describe("describeNote", () => {
  it("reads title, aliases and tags from frontmatter and body", () => {
    const info = describeNote("Projects/Alpha.md", sampleVaultFiles()["Projects/Alpha.md"]);
    expect(info.title).toBe("Alpha Project");
    expect(info.aliases).toEqual(["Alpha"]);
    expect(info.tags).toEqual(["project", "ai"]);
    expect(info.basename).toBe("Alpha");
  });

  it("falls back to basename when no frontmatter title exists", () => {
    const info = describeNote("Notes/Plain.md", "# Plain");
    expect(info.title).toBe("Plain");
    expect(info.tags).toEqual([]);
  });
});

describe("folder and tag listing", () => {
  it("lists notes inside a folder sorted by path", () => {
    const notes = vault().listNotes();
    expect(listNotesByFolder(notes, "Work").map((note) => note.path)).toEqual(["Work/Client A.md", "Work/Client B.md"]);
    expect(listNotesByFolder(notes, "work/").map((note) => note.path)).toEqual(["Work/Client A.md", "Work/Client B.md"]);
  });

  it("treats an empty folder as the whole vault", () => {
    const notes = vault().listNotes();
    expect(listNotesByFolder(notes, "").length).toBe(notes.length);
  });

  it("lists notes by tag with or without a hash and case-insensitively", () => {
    const notes = vault().listNotes();
    expect(listNotesByTag(notes, "work").map((note) => note.path)).toEqual(["Work/Client A.md", "Work/Client B.md"]);
    expect(listNotesByTag(notes, "#PROJECT").map((note) => note.path)).toEqual([
      "Projects/Alpha.md",
      "Projects/Beta.md",
      "Projects/Gamma.md"
    ]);
    expect(listNotesByTag(notes, "")).toEqual([]);
  });
});

describe("buildBundle — Free flow", () => {
  it("bundles the root note and its 1-level links (max 5) as Markdown", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"] }, makeSettings(), false);
    expect(result.ok).toBe(true);
    expect(result.format).toBe("markdown");
    expect(result.batchMode).toBe("roots");
    expect(result.notes.map((note) => note.path)).toEqual([
      "Projects/Alpha.md",
      "Projects/Beta.md",
      "Projects/Gamma.md"
    ]);
    expect(result.notes.map((note) => note.depth)).toEqual([0, 1, 1]);
    expect(result.rootTitle).toBe("Alpha Project");
    expect(result.rootPath).toBe("Projects/Alpha.md");
    expect(result.missingLinks).toEqual(["Missing Note"]);
    expect(result.totalTokens).toBeGreaterThan(0);
  });

  it("renders the bundle text with header, note sections and instructions", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"] }, makeSettings(), false);
    expect(result.text).toContain("# VaultPack context bundle");
    expect(result.text).toContain("## 1. Alpha Project");
    expect(result.text).toContain("## 2. Beta Notes");
    expect(result.text).toContain("## 3. Gamma");
    expect(result.text).toContain("> The following notes were bundled from my Obsidian vault");
    expect(result.text).not.toContain("title: Alpha Project");
  });

  it("converts wiki links in content to readable text and leaves embeds as placeholders", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"] }, makeSettings(), false);
    expect(result.text).toContain("See Beta Notes and the Gamma note.");
    expect(result.text).toContain("Alpha Project > Overview");
    expect(result.text).toContain("[attached file: diagram.png]");
    expect(result.text).not.toContain("[[Beta]]");
  });

  it("clamps depth to 1 and notes to 5 on Free", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 4 }, makeSettings(), false);
    expect(result.notes.map((note) => note.path)).not.toContain("Projects/Delta.md");
    expect(result.warnings.join(" ")).toContain("Free plan");
  });

  it("stops at 5 notes on Free and flags truncation", async () => {
    const files: Record<string, string> = { "Root.md": "Root links: [[N1]] [[N2]] [[N3]] [[N4]] [[N5]] [[N6]] [[N7]]" };
    for (let i = 1; i <= 7; i += 1) files[`N${i}.md`] = `# N${i}`;
    const result = await buildBundle(makeVault(files), { roots: ["Root.md"] }, makeSettings(), false);
    expect(result.ok).toBe(true);
    expect(result.notes).toHaveLength(5);
    expect(result.truncated).toBe(true);
    expect(result.excluded.some((item) => item.reason === "limit")).toBe(true);
    expect(result.warnings.join(" ")).toContain("truncated at 5 notes");
  });

  it("detects sensitive data but does not mask on Free", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], mask: true }, makeSettings(), false);
    expect(result.masked).toBe(false);
    expect(result.maskEntries).toEqual([]);
    expect(result.findings.length).toBeGreaterThanOrEqual(2);
    expect(result.text).toContain("owner@example.com");
    expect(result.warnings.join(" ")).toContain("masking is a Pro feature");
  });

  it("forces Markdown when a Pro preset is requested on Free", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], format: "json" }, makeSettings(), false);
    expect(result.format).toBe("markdown");
    expect(result.warnings.join(" ")).toContain("Pro feature");
  });

  it("rejects folder and tag batches on Free", async () => {
    const folderResult = await buildBundle(vault(), { folder: "Work" }, makeSettings(), false);
    expect(folderResult.ok).toBe(false);
    expect(folderResult.code).toBe("pro_required");
    expect(folderResult.message).toContain("$19");

    const tagResult = await buildBundle(vault(), { tag: "work" }, makeSettings(), false);
    expect(tagResult.code).toBe("pro_required");
  });

  it("returns a clear error for a missing root note", async () => {
    const result = await buildBundle(vault(), { roots: ["Does/Not/Exist.md"] }, makeSettings(), false);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("root_not_found");
  });

  it("returns a clear error when no roots are given", async () => {
    const result = await buildBundle(vault(), {}, makeSettings(), false);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("no_notes");
  });
});

describe("buildBundle — link graph", () => {
  it("follows links to depth 2 on Pro and skips private notes", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 2 }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.notes.map((note) => note.path)).toEqual([
      "Projects/Alpha.md",
      "Projects/Beta.md",
      "Projects/Gamma.md",
      "Projects/Delta.md"
    ]);
    expect(result.notes.map((note) => note.depth)).toEqual([0, 1, 1, 2]);
    expect(result.excluded).toContainEqual({ path: "Projects/Private Diary.md", reason: "private" });
    expect(result.text).not.toContain("Secret thoughts");
  });

  it("handles link cycles without looping", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 5 }, makeSettings(), true);
    expect(result.notes.filter((note) => note.path === "Projects/Alpha.md")).toHaveLength(1);
    expect(result.notes).toHaveLength(4);
  });

  it("depth 0 bundles only the current note", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 0 }, makeSettings(), true);
    expect(result.notes.map((note) => note.path)).toEqual(["Projects/Alpha.md"]);
  });

  it("caps notes at the requested maxNotes and marks truncation", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md"], depth: 2, maxNotes: 2 },
      makeSettings(),
      true
    );
    expect(result.notes.map((note) => note.path)).toEqual(["Projects/Alpha.md", "Projects/Beta.md"]);
    expect(result.truncated).toBe(true);
    expect(result.excluded.filter((item) => item.reason === "limit").length).toBeGreaterThanOrEqual(1);
  });

  it("resolves roots given by basename or alias", async () => {
    const byBasename = await buildBundle(vault(), { roots: ["Alpha"] }, makeSettings(), true);
    expect(byBasename.rootPath).toBe("Projects/Alpha.md");
    const byAlias = await buildBundle(vault(), { roots: ["Alpha"] }, makeSettings(), true);
    expect(byAlias.rootPath).toBe("Projects/Alpha.md");
  });

  it("reports missing links but ignores attachments and same-note anchors", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"] }, makeSettings(), true);
    expect(result.missingLinks).toEqual(["Missing Note"]);
  });

  it("caps the missing-links report at 25 entries", async () => {
    const links = Array.from({ length: 30 }, (_, index) => `[[Missing ${index}]]`).join(" ");
    const result = await buildBundle(makeVault({ "Root.md": links }), { roots: ["Root.md"] }, makeSettings(), true);
    expect(result.missingLinks).toHaveLength(25);
  });

  it("records read errors and continues with the rest of the bundle", async () => {
    const base = makeVault(sampleVaultFiles());
    const broken: VaultSource = {
      listNotes: () => base.listNotes(),
      readNote: (path: string) => {
        if (path === "Projects/Beta.md") throw new Error("boom");
        return base.readNote(path);
      }
    };
    const result = await buildBundle(broken, { roots: ["Projects/Alpha.md"] }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.notes.map((note) => note.path)).toEqual(["Projects/Alpha.md", "Projects/Gamma.md"]);
    expect(result.excluded).toContainEqual({ path: "Projects/Beta.md", reason: "read_error" });
  });

  it("excludes notes with private frontmatter flags", async () => {
    const files = {
      "Root.md": "Links: [[Frontmatter Private]] [[AI Off]] [[Normal]]",
      "Frontmatter Private.md": "---\nprivate: true\n---\nhidden",
      "AI Off.md": "---\nai: false\n---\nhidden",
      "Normal.md": "visible"
    };
    const result = await buildBundle(makeVault(files), { roots: ["Root.md"] }, makeSettings(), true);
    expect(result.notes.map((note) => note.path)).toEqual(["Root.md", "Normal.md"]);
    expect(result.excluded.map((item) => item.path).sort()).toEqual(["AI Off.md", "Frontmatter Private.md"]);
  });

  it("refuses to bundle a root note that is private", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Private Diary.md"] }, makeSettings(), true);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("private_note");
    expect(result.text).toBe("");
  });

  it("refuses a root note with private frontmatter", async () => {
    const result = await buildBundle(vault(), { roots: ["Notes/Frontmatter Private.md"] }, makeSettings(), false);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("private_note");
  });

  it("applies Pro custom private tags and keys", async () => {
    const settings = makeSettings({ extraPrivateTags: "#backend", extraPrivateKeys: "confidential" });
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 1 }, settings, true);
    expect(result.notes.map((note) => note.path)).toEqual(["Projects/Alpha.md", "Projects/Gamma.md"]);
    expect(result.excluded).toContainEqual({ path: "Projects/Beta.md", reason: "private" });
  });
});

describe("buildBundle — masking and presets (Pro)", () => {
  it("masks sensitive values across the bundle and returns a token map", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md"], depth: 1, mask: true },
      makeSettings(),
      true
    );
    expect(result.ok).toBe(true);
    expect(result.masked).toBe(true);
    expect(result.maskEntries.map((entry) => entry.token).sort()).toEqual(["[API_KEY_1]", "[EMAIL_1]"]);
    expect(result.text).toContain("[EMAIL_1]");
    expect(result.text).toContain("[API_KEY_1]");
    expect(result.text).not.toContain("owner@example.com");
    expect(result.text).not.toContain("sk-proj-AbCd");
    expect(result.findings.length).toBe(2);
  });

  it("does not set masked when masking is on but nothing sensitive exists", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Inbox/Plain.md"], mask: true },
      makeSettings(),
      true
    );
    expect(result.ok).toBe(true);
    expect(result.masked).toBe(false);
    expect(result.findings).toEqual([]);
    expect(result.maskEntries).toEqual([]);
  });

  it("produces Claude XML output", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md"], depth: 1, format: "claude-xml" },
      makeSettings(),
      true
    );
    expect(result.format).toBe("claude-xml");
    expect(result.text).toContain("<vaultpack_bundle");
    expect(result.text).toContain("<document index=\"1\" title=\"Alpha Project\"");
    expect(result.text).toContain("</vaultpack_bundle>");
  });

  it("produces valid JSON output", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md"], depth: 1, format: "json" },
      makeSettings(),
      true
    );
    const parsed = JSON.parse(result.text);
    expect(parsed.totals.notes).toBe(3);
    expect(parsed.notes[1].path).toBe("Projects/Beta.md");
    expect(parsed.notes[1].content).toContain("Connects to Delta");
  });

  it("includes frontmatter when requested", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md"], includeFrontmatter: true },
      makeSettings(),
      true
    );
    expect(result.text).toContain("title: Alpha Project");
  });

  it("respects the includeInstructions toggle and custom instructions", async () => {
    const custom = makeSettings({ instructions: "Use only verified facts." });
    const withCustom = await buildBundle(vault(), { roots: ["Inbox/Plain.md"] }, custom, true);
    expect(withCustom.text).toContain("> Use only verified facts.");

    const noHeader = makeSettings({ includeInstructions: false });
    const without = await buildBundle(vault(), { roots: ["Inbox/Plain.md"] }, noHeader, true);
    expect(without.text).not.toContain("## Instructions");
  });

  it("Free ignores custom instructions and uses the default text", async () => {
    const custom = makeSettings({ instructions: "Use only verified facts." });
    const result = await buildBundle(vault(), { roots: ["Inbox/Plain.md"] }, custom, false);
    expect(result.text).not.toContain("Use only verified facts.");
    expect(result.text).toContain("The following notes were bundled from my Obsidian vault");
  });

  it("truncates very long notes and warns", async () => {
    const big = "word ".repeat(50000);
    const result = await buildBundle(makeVault({ "Big.md": big }), { roots: ["Big.md"] }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.warnings.join(" ")).toContain("truncated");
    expect(result.notes[0].content.length).toBeLessThanOrEqual(200000);
  });
});

describe("buildBundle — folder and tag batches (Pro)", () => {
  it("bundles every note in a folder", async () => {
    const result = await buildBundle(vault(), { folder: "Work" }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.batchMode).toBe("folder");
    expect(result.notes.map((note) => note.path)).toEqual(["Work/Client A.md", "Work/Client B.md"]);
    expect(result.notes.every((note) => note.depth === 0)).toBe(true);
  });

  it("bundles every note with a tag", async () => {
    const result = await buildBundle(vault(), { tag: "#work" }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.batchMode).toBe("tag");
    expect(result.notes.map((note) => note.path)).toEqual(["Work/Client A.md", "Work/Client B.md"]);
  });

  it("returns empty_folder for an unknown folder", async () => {
    const result = await buildBundle(vault(), { folder: "Nowhere" }, makeSettings(), true);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("empty_folder");
  });

  it("returns empty_tag for an unknown tag", async () => {
    const result = await buildBundle(vault(), { tag: "nothing-here" }, makeSettings(), true);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("empty_tag");
  });

  it("returns all_private when a folder or tag contains only private notes", async () => {
    const result = await buildBundle(vault(), { tag: "private" }, makeSettings(), true);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("all_private");
  });

  it("excludes private notes from a folder batch and follows links from the rest", async () => {
    const result = await buildBundle(vault(), { folder: "Projects", depth: 1 }, makeSettings(), true);
    expect(result.ok).toBe(true);
    expect(result.notes.map((note) => note.path)).toEqual([
      "Projects/Alpha.md",
      "Projects/Beta.md",
      "Projects/Delta.md",
      "Projects/Gamma.md"
    ]);
    expect(result.excluded).toContainEqual({ path: "Projects/Private Diary.md", reason: "private" });
  });

  it("caps a folder batch at maxNotes and marks truncation", async () => {
    const result = await buildBundle(vault(), { folder: "Work", maxNotes: 1 }, makeSettings(), true);
    expect(result.notes).toHaveLength(1);
    expect(result.truncated).toBe(true);
  });
});

describe("bundleSummary", () => {
  it("summarizes note count and token estimate", async () => {
    const result = await buildBundle(vault(), { roots: ["Inbox/Plain.md"] }, makeSettings(), false);
    expect(bundleSummary(result)).toMatch(/^1 note · ~[\d,]+ tokens$/);
  });
});

describe("buildBundle — note info edge cases", () => {
  it("keeps note order stable when multiple roots include duplicates", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md", "Projects/Beta.md"] },
      makeSettings(),
      true
    );
    expect(result.notes.map((note) => note.path)).toEqual([
      "Projects/Alpha.md",
      "Projects/Beta.md",
      "Projects/Gamma.md",
      "Projects/Delta.md"
    ]);
    expect(result.notes.filter((note) => note.path === "Projects/Beta.md")).toHaveLength(1);
  });

  it("skips missing notes in a multi-root request but keeps the rest", async () => {
    const result = await buildBundle(
      vault(),
      { roots: ["Projects/Alpha.md", "Ghost.md"] },
      makeSettings(),
      true
    );
    expect(result.ok).toBe(true);
    expect(result.excluded).toContainEqual({ path: "Ghost.md", reason: "missing" });
  });

  it("returns notes with title, depth, tags and tokens", async () => {
    const result = await buildBundle(vault(), { roots: ["Projects/Alpha.md"], depth: 1 }, makeSettings(), true);
    const beta = result.notes.find((note) => note.path === "Projects/Beta.md")!;
    expect(beta.title).toBe("Beta Notes");
    expect(beta.depth).toBe(1);
    expect(beta.tags).toEqual(["project", "backend"]);
    expect(beta.tokens).toBeGreaterThan(0);
  });

  it("handles notes without any links", async () => {
    const result = await buildBundle(vault(), { roots: ["Inbox/Plain.md"], depth: 3 }, makeSettings(), true);
    expect(result.notes).toHaveLength(1);
    expect(result.missingLinks).toEqual([]);
  });

  it("returns a VaultNoteInfo-compatible root title from a basename-only root", async () => {
    const notes: VaultNoteInfo[] = [describeNote("A/B.md", "# B")];
    const source: VaultSource = { listNotes: () => notes, readNote: () => "# B" };
    const result = await buildBundle(source, { roots: ["a/b"] }, makeSettings(), false);
    expect(result.ok).toBe(true);
    expect(result.rootTitle).toBe("B");
  });
});
