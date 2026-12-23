/**
 * Markdown frontmatter reading, tag extraction and the private-note filter.
 * Uses a small, dependency-free parser (mobile friendly; no Node APIs).
 */

import { DEFAULT_PRIVATE_KEYS, DEFAULT_PRIVATE_TAGS } from "./config";

export interface SplitNote {
  /** Raw YAML text between the `---` fences (without fences). Empty when absent. */
  yaml: string;
  /** Note body with frontmatter removed. */
  body: string;
  hasFrontmatter: boolean;
}

/** Splits leading YAML frontmatter from a markdown note. */
export function splitFrontmatter(content: string): SplitNote {
  const raw = String(content ?? "");
  const withoutBom = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const text = withoutBom.replace(/\r\n?/g, "\n");
  if (!text.startsWith("---\n") && text.trim() !== "---") {
    return { yaml: "", body: text, hasFrontmatter: false };
  }
  const lines = text.split("\n");
  if (lines[0].trim() !== "---") {
    return { yaml: "", body: text, hasFrontmatter: false };
  }
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "---") {
      return {
        yaml: lines.slice(1, i).join("\n"),
        body: lines.slice(i + 1).join("\n"),
        hasFrontmatter: true
      };
    }
  }
  return { yaml: "", body: text, hasFrontmatter: false };
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      const inner = trimmed.slice(1, -1);
      if (first === '"') {
        return inner.replace(/\\"/g, '"').replace(/\\n/g, "\n").replace(/\\\\/g, "\\");
      }
      return inner.replace(/''/g, "'");
    }
  }
  return trimmed;
}

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  if (trimmed === "true" || trimmed === "True" || trimmed === "TRUE") return true;
  if (trimmed === "false" || trimmed === "False" || trimmed === "FALSE") return false;
  if (trimmed === "null" || trimmed === "Null" || trimmed === "~") return null;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return parseInlineList(trimmed.slice(1, -1));
  }
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return unquote(trimmed);
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : trimmed;
  }
  return trimmed;
}

/** Splits an inline list on commas that are not inside quotes. */
function splitInlineList(inner: string): string[] {
  const items: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (quote) {
      current += char;
      if (char === quote && inner[i - 1] !== "\\") quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === ",") {
      items.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "" || inner.trim() === "") items.push(current);
  return items.map((item) => unquote(item)).filter((item) => item !== "");
}

function parseInlineList(inner: string): string[] {
  return splitInlineList(inner);
}

/**
 * Parses top-level frontmatter keys. Supports scalars, inline lists and
 * `- item` block lists. Nested maps are returned as a plain joined string,
 * which is enough for title, tags, aliases and privacy flags.
 */
export function parseFrontmatterFields(yaml: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = String(yaml ?? "").split("\n");
  let currentListKey: string | null = null;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      const existing = result[currentListKey];
      const list: string[] = Array.isArray(existing)
        ? existing.filter((value): value is string => typeof value === "string")
        : [];
      const item = unquote(listItem[1]);
      if (item) list.push(item);
      result[currentListKey] = list;
      continue;
    }
    const field = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!field) {
      currentListKey = null;
      continue;
    }
    const key = field[1];
    const value = field[2];
    if (value.trim() === "") {
      // Could be a block list that follows.
      result[key] = [];
      currentListKey = key;
      continue;
    }
    currentListKey = null;
    result[key] = parseScalar(value);
  }
  return result;
}

/** Parses a note into frontmatter fields and body. */
export function parseNote(content: string): {
  fields: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
  yaml: string;
} {
  const split = splitFrontmatter(content);
  return {
    fields: split.hasFrontmatter ? parseFrontmatterFields(split.yaml) : {},
    body: split.body,
    hasFrontmatter: split.hasFrontmatter,
    yaml: split.yaml
  };
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? "").trim()).filter((item) => item !== "");
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== "");
  }
  return [];
}

/** Normalizes a tag: strips #, trims and lowercases for comparisons. */
export function normalizeTag(raw: string): string {
  return String(raw ?? "")
    .trim()
    .replace(/^#+/, "")
    .trim()
    .toLowerCase();
}

/** Frontmatter tags: `tags`, `tag`, `keywords`. */
export function getFrontmatterTags(fields: Record<string, unknown>): string[] {
  const tags: string[] = [];
  for (const key of ["tags", "tag", "keywords"]) {
    for (const item of toStringArray(fields[key])) {
      const cleaned = item.replace(/^#+/, "").trim();
      if (cleaned) tags.push(cleaned);
    }
  }
  return tags;
}

/** Aliases from frontmatter: `aliases`, `alias`. */
export function getFrontmatterAliases(fields: Record<string, unknown>): string[] {
  const aliases: string[] = [];
  for (const key of ["aliases", "alias"]) {
    for (const item of toStringArray(fields[key])) aliases.push(item);
  }
  return aliases;
}

/** Frontmatter title when present, otherwise the given fallback (basename). */
export function getFrontmatterTitle(fields: Record<string, unknown>, fallback: string): string {
  const raw = fields.title;
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "number") return String(raw);
  return fallback;
}

/** Removes fenced code blocks so inline hashtags inside code are not counted as tags. */
export function stripFencedCode(markdown: string): string {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (match && trimmed.startsWith(fence)) fence = null;
      continue;
    }
    if (match) {
      fence = match[1];
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n");
}

/**
 * Inline hashtags from the note body (`#tag`, `#project/sub`).
 * Headings (`# Title`) do not match because a tag needs a non-space character
 * right after `#`, and pure numbers (e.g. `#123`) are ignored.
 */
export function getInlineTags(body: string): string[] {
  const text = stripFencedCode(body);
  const tags: string[] = [];
  const regex = /(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tags.push(match[2]);
  }
  return tags;
}

/** All tags for a note: frontmatter tags + inline hashtags (deduped, original casing). */
export function getAllNoteTags(fields: Record<string, unknown>, body: string): string[] {
  const all: string[] = [];
  const seen = new Set<string>();
  for (const tag of [...getFrontmatterTags(fields), ...getInlineTags(body)]) {
    const key = normalizeTag(tag);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    all.push(tag.replace(/^#+/, "").trim());
  }
  return all;
}

export interface PrivateFilterConfig {
  /** Tags (without #) that mark a note private. Defaults to `["private"]`. */
  tags?: string[];
  /** Frontmatter keys that mark a note private when truthy. */
  keys?: string[];
}

/**
 * Returns true when a note must be excluded from bundles.
 * Built-in rule: a `#private` tag, a frontmatter key from DEFAULT_PRIVATE_KEYS
 * set to true/yes/on, or `ai: false` / `exclude: true`.
 */
export function isPrivateNote(
  fields: Record<string, unknown>,
  tags: string[],
  config: PrivateFilterConfig = {}
): boolean {
  const privateTags = new Set(
    [...DEFAULT_PRIVATE_TAGS, ...(config.tags ?? [])].map((tag) => normalizeTag(tag)).filter(Boolean)
  );
  for (const tag of tags) {
    if (privateTags.has(normalizeTag(tag))) return true;
  }
  const keys = [...DEFAULT_PRIVATE_KEYS, ...(config.keys ?? [])]
    .map((key) => String(key ?? "").trim().toLowerCase())
    .filter(Boolean);
  for (const key of keys) {
    const value = fields[key];
    if (value === true) return true;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (normalized === "true" || normalized === "yes" || normalized === "on") return true;
    }
  }
  if (fields.ai === false) return true;
  if (fields.exclude === true) return true;
  if (typeof fields.exclude === "string" && fields.exclude.trim().toLowerCase() === "true") return true;
  return false;
}

/** Parses a comma/newline separated list into clean, unique strings (lowercased for keys/tags). */
export function parseListSetting(raw: string, stripHash: boolean = true): string[] {
  const items: string[] = [];
  const seen = new Set<string>();
  for (const part of String(raw ?? "").split(/[,;\n]/)) {
    let item = part.trim();
    if (!item) continue;
    if (stripHash) item = item.replace(/^#+/, "").trim();
    item = item.toLowerCase();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    items.push(item);
  }
  return items;
}
