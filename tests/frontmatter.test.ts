import { describe, expect, it } from "vitest";
import {
  getAllNoteTags,
  getFrontmatterAliases,
  getFrontmatterTags,
  getFrontmatterTitle,
  getInlineTags,
  isPrivateNote,
  normalizeTag,
  parseFrontmatterFields,
  parseListSetting,
  parseNote,
  splitFrontmatter,
  stripFencedCode
} from "../src/frontmatter";

describe("splitFrontmatter", () => {
  it("splits YAML frontmatter from the body", () => {
    const split = splitFrontmatter("---\ntitle: Hello\n---\n# Body\n");
    expect(split.hasFrontmatter).toBe(true);
    expect(split.yaml).toBe("title: Hello");
    expect(split.body).toBe("# Body\n");
  });

  it("handles CRLF line endings and a BOM", () => {
    const split = splitFrontmatter("\uFEFF---\r\ntitle: Win\r\n---\r\nBody\r\n");
    expect(split.hasFrontmatter).toBe(true);
    expect(split.yaml).toBe("title: Win");
    expect(split.body).toContain("Body");
  });

  it("returns the whole text as body when there is no frontmatter", () => {
    const split = splitFrontmatter("# Just a note");
    expect(split.hasFrontmatter).toBe(false);
    expect(split.body).toBe("# Just a note");
    expect(split.yaml).toBe("");
  });

  it("treats an unterminated fence as no frontmatter", () => {
    const split = splitFrontmatter("---\ntitle: Broken\nstill going");
    expect(split.hasFrontmatter).toBe(false);
    expect(split.body).toContain("title: Broken");
  });

  it("supports empty frontmatter", () => {
    const split = splitFrontmatter("---\n---\nBody");
    expect(split.hasFrontmatter).toBe(true);
    expect(split.yaml).toBe("");
    expect(split.body).toBe("Body");
  });
});

describe("parseFrontmatterFields", () => {
  it("parses scalars, quoted strings and booleans", () => {
    const fields = parseFrontmatterFields('title: "My Note"\ncount: 3\nprivate: true\ndraft: false\nempty: null');
    expect(fields.title).toBe("My Note");
    expect(fields.count).toBe(3);
    expect(fields.private).toBe(true);
    expect(fields.draft).toBe(false);
    expect(fields.empty).toBeNull();
  });

  it("parses single-quoted strings and escapes", () => {
    const fields = parseFrontmatterFields("a: 'it''s fine'\nb: \"say \\\"hi\\\"\"");
    expect(fields.a).toBe("it's fine");
    expect(fields.b).toBe('say "hi"');
  });

  it("parses inline lists", () => {
    const fields = parseFrontmatterFields('tags: [one, "two words", three]\naliases: [A, B]');
    expect(fields.tags).toEqual(["one", "two words", "three"]);
    expect(fields.aliases).toEqual(["A", "B"]);
  });

  it("parses empty inline list", () => {
    expect(parseFrontmatterFields("tags: []")).toEqual({ tags: [] });
  });

  it("parses block lists", () => {
    const fields = parseFrontmatterFields("tags:\n  - project\n  - ai\nstatus: active");
    expect(fields.tags).toEqual(["project", "ai"]);
    expect(fields.status).toBe("active");
  });

  it("ignores comments and blank lines", () => {
    const fields = parseFrontmatterFields("# comment\n\ntitle: Note\n  # indented comment\n");
    expect(fields.title).toBe("Note");
    expect(fields.comment).toBeUndefined();
  });

  it("skips nested map lines without breaking following keys", () => {
    const fields = parseFrontmatterFields("meta:\n  author: X\ntitle: After");
    expect(fields.title).toBe("After");
  });
});

describe("parseNote", () => {
  it("returns fields, body and frontmatter flag", () => {
    const note = parseNote("---\ntitle: T\ntags: [a]\n---\nBody [[Link]]");
    expect(note.hasFrontmatter).toBe(true);
    expect(note.fields.title).toBe("T");
    expect(note.body).toBe("Body [[Link]]");
  });
});

describe("tags and aliases", () => {
  it("collects frontmatter tags from tags, tag and keywords", () => {
    expect(getFrontmatterTags({ tags: ["a", "#b"], tag: "c", keywords: "d, e" })).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("ignores non-list tag values that are empty", () => {
    expect(getFrontmatterTags({ tags: [] })).toEqual([]);
    expect(getFrontmatterTags({})).toEqual([]);
  });

  it("collects aliases", () => {
    expect(getFrontmatterAliases({ aliases: ["A", "B"] })).toEqual(["A", "B"]);
    expect(getFrontmatterAliases({ alias: "Single" })).toEqual(["Single"]);
  });

  it("prefers the frontmatter title and falls back to basename", () => {
    expect(getFrontmatterTitle({ title: " Given Title " }, "basename")).toBe("Given Title");
    expect(getFrontmatterTitle({}, "basename")).toBe("basename");
    expect(getFrontmatterTitle({ title: 2026 }, "basename")).toBe("2026");
  });

  it("normalizes tags", () => {
    expect(normalizeTag("#Private")).toBe("private");
    expect(normalizeTag("  Project/Sub ")).toBe("project/sub");
  });

  it("extracts inline hashtags but not headings or numbers", () => {
    const tags = getInlineTags("# Heading\nText with #project and #프로젝트 and #123 and (#paren)");
    expect(tags).toContain("project");
    expect(tags).toContain("프로젝트");
    expect(tags).toContain("paren");
    expect(tags).not.toContain("123");
    expect(tags).not.toContain("Heading");
  });

  it("ignores hashtags inside fenced code blocks", () => {
    const body = "before #real\n```js\nconst x = '#fake';\n```\nafter";
    const tags = getInlineTags(body);
    expect(tags).toEqual(["real"]);
  });

  it("ignores hashtags inside URLs", () => {
    const tags = getInlineTags("See https://example.com/page#section here");
    expect(tags).toEqual([]);
  });

  it("dedupes frontmatter and inline tags case-insensitively", () => {
    const tags = getAllNoteTags({ tags: ["Project"] }, "Body #project and #extra");
    expect(tags).toEqual(["Project", "extra"]);
  });

  it("stripFencedCode removes fenced blocks only", () => {
    const out = stripFencedCode("a\n```\nb\n```\nc\n~~~\nd\n~~~\ne");
    expect(out).toContain("a");
    expect(out).toContain("c");
    expect(out).toContain("e");
    expect(out).not.toContain("b");
    expect(out).not.toContain("d");
  });
});

describe("isPrivateNote", () => {
  it("flags the built-in #private tag", () => {
    expect(isPrivateNote({}, ["private"])).toBe(true);
    expect(isPrivateNote({}, ["Private"])).toBe(true);
    expect(isPrivateNote({}, ["project", "private"])).toBe(true);
  });

  it("does not flag unrelated tags", () => {
    expect(isPrivateNote({}, ["project", "privateer"])).toBe(false);
  });

  it("flags private frontmatter keys", () => {
    expect(isPrivateNote({ private: true }, [])).toBe(true);
    expect(isPrivateNote({ private_note: true }, [])).toBe(true);
    expect(isPrivateNote({ ai_exclude: true }, [])).toBe(true);
    expect(isPrivateNote({ exclude_from_ai: "yes" }, [])).toBe(true);
  });

  it("flags ai: false and exclude: true", () => {
    expect(isPrivateNote({ ai: false }, [])).toBe(true);
    expect(isPrivateNote({ exclude: true }, [])).toBe(true);
    expect(isPrivateNote({ exclude: "true" }, [])).toBe(true);
    expect(isPrivateNote({ ai: true, exclude: false }, [])).toBe(false);
  });

  it("honours custom excluded tags and keys", () => {
    expect(isPrivateNote({}, ["secret"], { tags: ["secret", "#work/client"] })).toBe(true);
    expect(isPrivateNote({}, ["work/client"], { tags: ["work/client"] })).toBe(true);
    expect(isPrivateNote({ confidential: true }, [], { keys: ["confidential"] })).toBe(true);
    expect(isPrivateNote({ confidential: false }, [], { keys: ["confidential"] })).toBe(false);
  });

  it("does not flag truthy non-boolean private values such as a string note", () => {
    expect(isPrivateNote({ private: "no" }, [])).toBe(false);
  });
});

describe("parseListSetting", () => {
  it("splits commas, semicolons and newlines and strips hashes", () => {
    expect(parseListSetting("#Secret, work/client\nInternal; secret")).toEqual(["secret", "work/client", "internal"]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseListSetting("")).toEqual([]);
    expect(parseListSetting(" , # , \n ")).toEqual([]);
  });

  it("keeps keys as-is when stripHash is off", () => {
    expect(parseListSetting("Confidential, Internal", false)).toEqual(["confidential", "internal"]);
  });
});
