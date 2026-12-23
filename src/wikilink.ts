/**
 * Wiki link parsing, target resolution and a readable text transform.
 */

import { stripFencedCode } from "./frontmatter";
import type { VaultNoteInfo } from "./types";

export interface WikiLink {
  /** True for embeds written as `![[note]]`. */
  embed: boolean;
  /** Note name or path part (before `#` and `|`). May be empty for same-note anchors. */
  target: string;
  /** Heading or block reference after `#`, without the `#`. */
  heading: string;
  /** Display alias after `|`, if any. */
  alias: string;
  /** Original matched text. */
  raw: string;
  /** UTC-like character offset in the source body. */
  start: number;
  end: number;
}

const WIKILINK_PATTERN = /(!?)\[\[([^[\]\n]+?)\]\]/g;

const NON_NOTE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "avif",
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "mp4",
  "webm",
  "mov",
  "mkv",
  "pdf",
  "zip",
  "canvas",
  "excalidraw",
  "csv",
  "xlsx",
  "docx"
]);

/** Removes inline code spans so `[[links]]` written as examples are ignored. */
export function stripInlineCode(markdown: string): string {
  const text = String(markdown ?? "");
  let result = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "`") {
      let tickCount = 0;
      while (i + tickCount < text.length && text[i + tickCount] === "`") tickCount += 1;
      const fence = "`".repeat(tickCount);
      const close = text.indexOf(fence, i + tickCount);
      if (close === -1) {
        result += text.slice(i);
        break;
      }
      // Keep the code span as-is, just skip scanning inside it.
      const inside = text.slice(i + tickCount, close);
      if (inside.includes("[[") || inside.includes("]]")) {
        result += " " + inside.replace(/\[/g, "(").replace(/\]/g, ")") + " ";
      } else {
        result += text.slice(i, close + tickCount);
      }
      i = close + tickCount;
      continue;
    }
    result += text[i];
    i += 1;
  }
  return result;
}

/** Parses the inner part of a wiki link: `target#heading|alias`. */
export function parseWikiLinkInner(inner: string): {
  target: string;
  heading: string;
  alias: string;
} {
  const pipeIndex = inner.indexOf("|");
  let targetPart = inner;
  let alias = "";
  if (pipeIndex !== -1) {
    targetPart = inner.slice(0, pipeIndex);
    alias = inner.slice(pipeIndex + 1).trim();
    // In markdown tables the pipe is escaped as `\|`.
    if (targetPart.endsWith("\\")) targetPart = targetPart.slice(0, -1);
  }
  const hashIndex = targetPart.indexOf("#");
  let target = targetPart;
  let heading = "";
  if (hashIndex !== -1) {
    target = targetPart.slice(0, hashIndex);
    heading = targetPart.slice(hashIndex + 1).trim();
  }
  return { target: target.trim(), heading, alias };
}

/** Extracts wiki links from markdown, ignoring fenced and inline code. */
export function extractWikiLinks(markdown: string): WikiLink[] {
  const cleaned = stripInlineCode(stripFencedCode(markdown));
  const links: WikiLink[] = [];
  WIKILINK_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WIKILINK_PATTERN.exec(cleaned)) !== null) {
    const parsed = parseWikiLinkInner(match[2]);
    links.push({
      embed: match[1] === "!",
      target: parsed.target,
      heading: parsed.heading,
      alias: parsed.alias,
      raw: match[0],
      start: match.index,
      end: match.index + match[0].length
    });
  }
  return links;
}

export function fileExtension(path: string): string {
  const name = String(path ?? "").split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return "";
  return name.slice(dot + 1).toLowerCase();
}

/** True when a wiki link target points at a non-note attachment (image, PDF, canvas...). */
export function isAttachmentTarget(target: string): boolean {
  const ext = fileExtension(target);
  return ext !== "" && ext !== "md" && NON_NOTE_EXTENSIONS.has(ext);
}

function normalizePath(raw: string): string {
  return String(raw ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}

function stripMd(path: string): string {
  return path.toLowerCase().endsWith(".md") ? path.slice(0, -3) : path;
}

function folderOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}

function basenameOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? path : path.slice(index + 1);
}

/**
 * Resolves a wiki link target to a note in the vault.
 *
 * Resolution order matches Obsidian's behaviour closely enough for bundling:
 * 1. exact vault path (with or without `.md`), relative to the source note's folder first
 * 2. unique basename match, preferring a note in the same folder
 * 3. alias match
 */
export function resolveWikiLink(
  target: string,
  notes: VaultNoteInfo[],
  sourcePath: string = ""
): VaultNoteInfo | null {
  const wantedRaw = normalizePath(target);
  if (!wantedRaw) return null;
  const wanted = stripMd(wantedRaw).toLowerCase();
  const sourceFolder = folderOf(normalizePath(sourcePath));

  // 1. Path matches (relative to source folder, then vault root).
  const pathMatches: VaultNoteInfo[] = [];
  for (const note of notes) {
    const notePath = stripMd(normalizePath(note.path)).toLowerCase();
    if (notePath === wanted) pathMatches.push(note);
    else if (sourceFolder && notePath === `${sourceFolder}/${wanted}`.toLowerCase()) pathMatches.push(note);
  }
  if (pathMatches.length > 0) return pathMatches[0];

  // 2. Basename matches.
  const byBasename: VaultNoteInfo[] = [];
  for (const note of notes) {
    if (stripMd(basenameOf(normalizePath(note.path))).toLowerCase() === wanted) byBasename.push(note);
  }
  if (byBasename.length > 0) {
    if (byBasename.length === 1) return byBasename[0];
    const sameFolder = byBasename.find((note) => folderOf(normalizePath(note.path)).toLowerCase() === sourceFolder.toLowerCase());
    if (sameFolder) return sameFolder;
    return [...byBasename].sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path))[0];
  }

  // 3. Alias matches.
  const aliasMatches: VaultNoteInfo[] = [];
  for (const note of notes) {
    if (note.aliases.some((alias) => alias.trim().toLowerCase() === wantedRaw.toLowerCase())) {
      aliasMatches.push(note);
    }
  }
  if (aliasMatches.length > 0) {
    const sameFolder = aliasMatches.find((note) => folderOf(normalizePath(note.path)).toLowerCase() === sourceFolder.toLowerCase());
    if (sameFolder) return sameFolder;
    return [...aliasMatches].sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path))[0];
  }

  return null;
}

/** Finds a note by its vault path (case-insensitive, with or without `.md`). */
export function findNoteByPath(notes: VaultNoteInfo[], rawPath: string): VaultNoteInfo | null {
  const wanted = stripMd(normalizePath(rawPath)).toLowerCase();
  if (!wanted) return null;
  for (const note of notes) {
    if (stripMd(normalizePath(note.path)).toLowerCase() === wanted) return note;
  }
  return null;
}

/**
 * Converts wiki links into readable plain text for AI context:
 * `[[Note|Alias]]` → `Alias`, `[[Note#Heading]]` → `Note > Heading`,
 * embeds of notes → display text, embeds of attachments → `[attached file: name]`.
 */
export function renderWikiLinksAsText(markdown: string, lookup?: (target: string) => string | null): string {
  return String(markdown ?? "").replace(WIKILINK_PATTERN, (raw, bang: string, inner: string) => {
    const parsed = parseWikiLinkInner(inner);
    if (!parsed.target) {
      // Same-note anchor like [[#Heading]]
      return parsed.alias || (parsed.heading ? `(heading: ${parsed.heading})` : raw);
    }
    if (bang === "!" && isAttachmentTarget(parsed.target)) {
      return `[attached file: ${basenameOf(normalizePath(parsed.target))}]`;
    }
    const title = lookup ? lookup(parsed.target) : null;
    const label = parsed.alias || title || stripMd(basenameOf(normalizePath(parsed.target)));
    if (parsed.heading) return `${label} > ${parsed.heading}`;
    return label;
  });
}
