import { describe, expect, it } from "vitest";
import {
  escapeXmlAttribute,
  escapeXmlText,
  formatBundle,
  formatClaudeXmlBundle,
  formatJsonBundle,
  formatMarkdownBundle,
  type FormatInput
} from "../src/formatters";

const input: FormatInput = {
  generator: "VaultPack AI 1.0.0",
  rootTitle: "Alpha Project",
  rootPath: "Projects/Alpha.md",
  generatedAt: "2026-12-23T00:00:00.000Z",
  totalTokens: 1234,
  instructions: "Answer using the notes.",
  notes: [
    {
      title: "Alpha Project",
      path: "Projects/Alpha.md",
      depth: 0,
      tags: ["project", "ai"],
      content: "Alpha body with [[link]] text",
      tokens: 10
    },
    {
      title: "Beta Notes",
      path: "Projects/Beta.md",
      depth: 1,
      tags: [],
      content: "Beta body <with> & special \"chars\"",
      tokens: 8
    }
  ]
};

describe("XML escaping", () => {
  it("escapes text nodes", () => {
    expect(escapeXmlText('<a href="x">&</a>')).toBe("&lt;a href=\"x\"&gt;&amp;&lt;/a&gt;");
  });

  it("escapes attribute quotes", () => {
    expect(escapeXmlAttribute(`a "b" 'c' & <d>`)).toBe("a &quot;b&quot; &apos;c&apos; &amp; &lt;d&gt;");
  });
});

describe("markdown formatter", () => {
  const text = formatMarkdownBundle(input);

  it("includes the bundle header with counts and token estimate", () => {
    expect(text).toContain("# VaultPack context bundle");
    expect(text).toContain("- Root note: Alpha Project (`Projects/Alpha.md`)");
    expect(text).toContain("- Notes: 2");
    expect(text).toContain("- Estimated tokens: ~1,234");
    expect(text).toContain("- Generator: VaultPack AI 1.0.0");
  });

  it("renders instructions as a blockquote", () => {
    expect(text).toContain("## Instructions");
    expect(text).toContain("> Answer using the notes.");
  });

  it("numbers notes and lists metadata", () => {
    expect(text).toContain("## 1. Alpha Project");
    expect(text).toContain("- Depth: 0");
    expect(text).toContain("- Tags: #project, #ai");
    expect(text).toContain("## 2. Beta Notes");
    expect(text).toContain("- Depth: 1");
    expect(text).toContain("- Tags: none");
  });

  it("keeps note content intact", () => {
    expect(text).toContain("Alpha body with [[link]] text");
    expect(text).toContain('Beta body <with> & special "chars"');
  });

  it("omits the instructions section when instructions are empty", () => {
    const plain = formatMarkdownBundle({ ...input, instructions: "" });
    expect(plain).not.toContain("## Instructions");
  });

  it("sanitizes backticks in paths", () => {
    const out = formatMarkdownBundle({
      ...input,
      notes: [{ ...input.notes[0], path: "Weird/`path`.md" }]
    });
    expect(out).toContain("`Weird/'path'.md`");
  });
});

describe("claude XML formatter", () => {
  const xml = formatClaudeXmlBundle(input);

  it("wraps the bundle in vaultpack_bundle with metadata attributes", () => {
    expect(xml).toContain("<vaultpack_bundle generator=\"VaultPack AI 1.0.0\"");
    expect(xml).toContain("root_title=\"Alpha Project\"");
    expect(xml).toContain("notes=\"2\"");
    expect(xml).toContain("estimated_tokens=\"1234\"");
    expect(xml.trimEnd().endsWith("</vaultpack_bundle>")).toBe(true);
  });

  it("renders one document element per note", () => {
    expect((xml.match(/<document /g) || []).length).toBe(2);
    expect(xml).toContain("index=\"1\" title=\"Alpha Project\" path=\"Projects/Alpha.md\" depth=\"0\" tags=\"project, ai\"");
    expect(xml).toContain("index=\"2\" title=\"Beta Notes\"");
  });

  it("escapes content so nested tags cannot break the XML", () => {
    expect(xml).toContain("&lt;with&gt; &amp; special \"chars\"");
    expect(xml).not.toContain("<with>");
  });

  it("includes escaped instructions", () => {
    expect(xml).toContain("<instructions>Answer using the notes.</instructions>");
  });

  it("omits instructions when empty", () => {
    expect(formatClaudeXmlBundle({ ...input, instructions: undefined })).not.toContain("<instructions>");
  });
});

describe("JSON formatter", () => {
  const json = formatJsonBundle(input);
  const parsed = JSON.parse(json);

  it("produces valid JSON with totals and notes", () => {
    expect(parsed.format).toBe("vaultpack-context-v1");
    expect(parsed.generator).toBe("VaultPack AI 1.0.0");
    expect(parsed.root).toEqual({ title: "Alpha Project", path: "Projects/Alpha.md" });
    expect(parsed.totals).toEqual({ notes: 2, estimated_tokens: 1234 });
    expect(parsed.notes).toHaveLength(2);
  });

  it("numbers notes and keeps tags and content", () => {
    expect(parsed.notes[0].index).toBe(1);
    expect(parsed.notes[0].tags).toEqual(["project", "ai"]);
    expect(parsed.notes[1].content).toContain("<with>");
  });

  it("includes instructions only when present", () => {
    expect(parsed.instructions).toBe("Answer using the notes.");
    expect(JSON.parse(formatJsonBundle({ ...input, instructions: "" })).instructions).toBeUndefined();
  });

  it("escapes nothing that would break JSON", () => {
    const out = JSON.parse(formatJsonBundle({ ...input, rootTitle: 'Quote " and \\ slash' }));
    expect(out.root.title).toBe('Quote " and \\ slash');
  });
});

describe("formatBundle dispatcher", () => {
  it("routes to each preset and defaults to markdown", () => {
    expect(formatBundle("markdown", input)).toBe(formatMarkdownBundle(input));
    expect(formatBundle("claude-xml", input)).toBe(formatClaudeXmlBundle(input));
    expect(formatBundle("json", input)).toBe(formatJsonBundle(input));
    expect(formatBundle("unknown" as unknown as "markdown", input)).toBe(formatMarkdownBundle(input));
  });
});
