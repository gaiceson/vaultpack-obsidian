import { describe, expect, it } from "vitest";
import {
  extractWikiLinks,
  fileExtension,
  findNoteByPath,
  isAttachmentTarget,
  parseWikiLinkInner,
  renderWikiLinksAsText,
  resolveWikiLink,
  stripInlineCode
} from "../src/wikilink";
import { describeNote } from "../src/bundler";

const notes = [
  describeNote("Projects/Alpha.md", "---\ntitle: Alpha Project\naliases: [Alfa]\n---\nBody"),
  describeNote("Projects/Beta.md", "# Beta"),
  describeNote("Archive/Beta.md", "# Old Beta"),
  describeNote("People/Jane.md", "---\naliases: [Janie]\n---\nBio"),
  describeNote("Deep/Nested/Gamma.md", "# Gamma")
];

describe("parseWikiLinkInner", () => {
  it("parses a plain target", () => {
    expect(parseWikiLinkInner("Note")).toEqual({ target: "Note", heading: "", alias: "" });
  });

  it("parses an alias", () => {
    expect(parseWikiLinkInner("Note|Display")).toEqual({ target: "Note", heading: "", alias: "Display" });
  });

  it("parses a heading", () => {
    expect(parseWikiLinkInner("Note#Section")).toEqual({ target: "Note", heading: "Section", alias: "" });
  });

  it("parses heading and alias together", () => {
    expect(parseWikiLinkInner("Note#Section|Display")).toEqual({ target: "Note", heading: "Section", alias: "Display" });
  });

  it("handles same-note heading anchors", () => {
    expect(parseWikiLinkInner("#Overview")).toEqual({ target: "", heading: "Overview", alias: "" });
  });

  it("handles escaped pipes in tables", () => {
    expect(parseWikiLinkInner("Note\\|Display")).toEqual({ target: "Note", heading: "", alias: "Display" });
  });

  it("trims whitespace", () => {
    expect(parseWikiLinkInner("  Note | Alias  ")).toEqual({ target: "Note", heading: "", alias: "Alias" });
  });
});

describe("extractWikiLinks", () => {
  it("extracts plain links, aliases, headings and embeds in order", () => {
    const links = extractWikiLinks("A [[One]] B [[Two|2]] C [[Three#H]] D ![[Four]]");
    expect(links.map((link) => link.target)).toEqual(["One", "Two", "Three", "Four"]);
    expect(links[3].embed).toBe(true);
    expect(links[0].embed).toBe(false);
    expect(links[1].alias).toBe("2");
    expect(links[2].heading).toBe("H");
  });

  it("records offsets that match the raw text", () => {
    const text = "start [[Target]] end";
    const link = extractWikiLinks(text)[0];
    expect(text.slice(link.start, link.end)).toBe("[[Target]]");
  });

  it("ignores links inside fenced code blocks", () => {
    const links = extractWikiLinks("[[Real]]\n```\n[[Fake]]\n```");
    expect(links.map((link) => link.target)).toEqual(["Real"]);
  });

  it("ignores links inside inline code spans", () => {
    const links = extractWikiLinks("Use `[[Example Link]]` syntax, then [[Real]]");
    expect(links.map((link) => link.target)).toEqual(["Real"]);
  });

  it("handles double-backtick inline code", () => {
    const links = extractWikiLinks("``[[Fake]]`` [[Real]]");
    expect(links.map((link) => link.target)).toEqual(["Real"]);
  });

  it("keeps content after an unclosed backtick", () => {
    const links = extractWikiLinks("A stray ` tick [[Real]]");
    expect(links.map((link) => link.target)).toEqual(["Real"]);
  });

  it("returns an empty array when there are no links", () => {
    expect(extractWikiLinks("Just text [not a wiki link](https://example.com)")).toEqual([]);
  });

  it("does not span multiple lines", () => {
    const links = extractWikiLinks("[[Multi\nline]]");
    expect(links).toEqual([]);
  });
});

describe("stripInlineCode", () => {
  it("leaves text without code spans unchanged", () => {
    expect(stripInlineCode("plain text")).toBe("plain text");
  });
});

describe("resolveWikiLink", () => {
  it("matches a note by exact path without extension", () => {
    expect(resolveWikiLink("Projects/Alpha", notes)?.path).toBe("Projects/Alpha.md");
  });

  it("matches a note by exact path with extension", () => {
    expect(resolveWikiLink("Projects/Alpha.md", notes)?.path).toBe("Projects/Alpha.md");
  });

  it("matches a unique basename", () => {
    expect(resolveWikiLink("Alpha", notes)?.path).toBe("Projects/Alpha.md");
    expect(resolveWikiLink("Gamma", notes)?.path).toBe("Deep/Nested/Gamma.md");
  });

  it("prefers a note in the same folder when basenames collide", () => {
    expect(resolveWikiLink("Beta", notes, "Archive/Other.md")?.path).toBe("Archive/Beta.md");
    expect(resolveWikiLink("Beta", notes, "Projects/Alpha.md")?.path).toBe("Projects/Beta.md");
  });

  it("prefers a same-folder relative path", () => {
    expect(resolveWikiLink("Beta", notes, "Archive/Other.md")?.path).toBe("Archive/Beta.md");
  });

  it("resolves by alias when the basename does not match", () => {
    expect(resolveWikiLink("Janie", notes)?.path).toBe("People/Jane.md");
  });

  it("is case-insensitive", () => {
    expect(resolveWikiLink("people/JANE", notes)?.path).toBe("People/Jane.md");
    expect(resolveWikiLink("janie", notes)?.path).toBe("People/Jane.md");
  });

  it("returns null for unknown targets or empty input", () => {
    expect(resolveWikiLink("Does Not Exist", notes)).toBeNull();
    expect(resolveWikiLink("", notes)).toBeNull();
  });

  it("ignores headings when resolving", () => {
    expect(resolveWikiLink("Alpha#Overview", notes)).toBeNull();
  });
});

describe("findNoteByPath", () => {
  it("finds notes with or without .md and with any casing", () => {
    expect(findNoteByPath(notes, "projects/alpha.md")?.path).toBe("Projects/Alpha.md");
    expect(findNoteByPath(notes, "Projects/Alpha")?.path).toBe("Projects/Alpha.md");
  });

  it("returns null when missing", () => {
    expect(findNoteByPath(notes, "Nope")).toBeNull();
    expect(findNoteByPath(notes, "  ")).toBeNull();
  });
});

describe("attachment helpers", () => {
  it("detects extensions", () => {
    expect(fileExtension("image.PNG")).toBe("png");
    expect(fileExtension("noext")).toBe("");
  });

  it("detects attachment targets", () => {
    expect(isAttachmentTarget("diagram.png")).toBe(true);
    expect(isAttachmentTarget("Folder/doc.pdf")).toBe(true);
    expect(isAttachmentTarget("Board.canvas")).toBe(true);
    expect(isAttachmentTarget("Note")).toBe(false);
    expect(isAttachmentTarget("Note.md")).toBe(false);
  });
});

describe("renderWikiLinksAsText", () => {
  it("renders aliases, headings and plain links", () => {
    const out = renderWikiLinksAsText("See [[Beta|the beta note]] and [[Alpha#Overview]] and [[Gamma]]");
    expect(out).toBe("See the beta note and Alpha > Overview and Gamma");
  });

  it("uses the lookup title for plain links", () => {
    const out = renderWikiLinksAsText("[[Alpha]]", (target) => (target === "Alpha" ? "Alpha Project" : null));
    expect(out).toBe("Alpha Project");
  });

  it("renders attachments as placeholders", () => {
    expect(renderWikiLinksAsText("![[diagram.png]]")).toBe("[attached file: diagram.png]");
    expect(renderWikiLinksAsText("![[Folder/Board.canvas]]")).toBe("[attached file: Board.canvas]");
  });

  it("renders note embeds as text", () => {
    expect(renderWikiLinksAsText("![[Beta]]")).toBe("Beta");
  });

  it("renders same-note anchors and leaves plain text intact", () => {
    expect(renderWikiLinksAsText("[[#Overview]]")).toBe("(heading: Overview)");
    expect(renderWikiLinksAsText("no links")).toBe("no links");
  });
});
