/**
 * Bundle builder: walks the wiki-link graph from a root note (or a folder/tag
 * batch on Pro), assembles the output format, runs sensitive-data detection
 * and optional masking, and reports token estimates.
 */

import {
  DEFAULT_INSTRUCTIONS,
  MAX_INSTRUCTIONS_CHARS,
  MAX_MISSING_LINKS_REPORTED,
  MAX_NOTE_CHARS,
  PLUGIN_VERSION,
  PRO_PRICE_LABEL
} from "./config";
import {
  getAllNoteTags,
  getFrontmatterAliases,
  getFrontmatterTags,
  getFrontmatterTitle,
  isPrivateNote,
  normalizeTag,
  parseListSetting,
  parseNote
} from "./frontmatter";
import { formatBundle } from "./formatters";
import { resolveBundleRequest, type ResolvedBundleOptions } from "./gating";
import { maskText } from "./masking";
import { estimateTokens, formatTokensLabel } from "./tokens";
import type {
  BundleRequest,
  BundleResult,
  BundledNote,
  ExcludedNote,
  Finding,
  MaskEntry,
  VaultNoteInfo,
  VaultPackSettings,
  VaultSource
} from "./types";
import {
  extractWikiLinks,
  findNoteByPath,
  isAttachmentTarget,
  renderWikiLinksAsText,
  resolveWikiLink
} from "./wikilink";

export const BUNDLE_ERRORS: Record<string, string> = {
  pro_required: `This is a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license).`,
  no_notes: "There are no notes to bundle.",
  root_not_found: "Could not find the requested note in this vault.",
  private_note: "This note is marked private (#private tag or private frontmatter) and was not bundled.",
  empty_folder: "No Markdown notes were found in that folder.",
  empty_tag: "No notes with that tag were found.",
  all_private: "Every note in this selection was excluded by the private filter."
};

function emptyResult(rootPath: string, options: ResolvedBundleOptions): BundleResult {
  return {
    ok: false,
    rootTitle: "",
    rootPath,
    format: options.format,
    text: "",
    notes: [],
    totalTokens: 0,
    findings: [],
    masked: false,
    maskEntries: [],
    warnings: [],
    excluded: [],
    missingLinks: [],
    truncated: false,
    batchMode: "roots"
  };
}

function normalizeFolder(folder: string): string {
  return String(folder ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}

/** Describes a note from its raw markdown (used by vault adapters and tests). */
export function describeNote(path: string, content: string): VaultNoteInfo {
  const normalizedPath = String(path ?? "").replace(/\\/g, "/");
  const fileName = normalizedPath.split("/").pop() ?? normalizedPath;
  const basename = fileName.toLowerCase().endsWith(".md") ? fileName.slice(0, -3) : fileName;
  const parsed = parseNote(content);
  return {
    path: normalizedPath,
    basename,
    title: getFrontmatterTitle(parsed.fields, basename),
    aliases: getFrontmatterAliases(parsed.fields),
    tags: getAllNoteTags(parsed.fields, parsed.body),
    frontmatter: parsed.fields
  };
}

/** Notes whose path is inside the folder (case-insensitive). Empty folder = whole vault. */
export function listNotesByFolder(notes: VaultNoteInfo[], folder: string): VaultNoteInfo[] {
  const normalized = normalizeFolder(folder).toLowerCase();
  const filtered = notes.filter((note) => {
    const path = note.path.replace(/\\/g, "/").toLowerCase();
    if (!normalized) return true;
    return path.startsWith(`${normalized}/`);
  });
  return [...filtered].sort((a, b) => a.path.localeCompare(b.path));
}

/** Notes carrying the tag (frontmatter or inline). */
export function listNotesByTag(notes: VaultNoteInfo[], tag: string): VaultNoteInfo[] {
  const wanted = normalizeTag(tag);
  if (!wanted) return [];
  const filtered = notes.filter((note) => {
    const all = [...note.tags, ...getFrontmatterTags(note.frontmatter ?? {})];
    return all.some((candidate) => normalizeTag(candidate) === wanted);
  });
  return [...filtered].sort((a, b) => a.path.localeCompare(b.path));
}

interface QueueItem {
  path: string;
  depth: number;
}

interface IncludedNote {
  info: VaultNoteInfo;
  depth: number;
  content: string;
  tokens: number;
}

function clampInstructions(text: string): string {
  const cleaned = String(text ?? "").trim();
  if (cleaned.length <= MAX_INSTRUCTIONS_CHARS) return cleaned;
  return cleaned.slice(0, MAX_INSTRUCTIONS_CHARS).trimEnd() + "…";
}

/**
 * Builds a bundle. Never throws for user-level problems; failures come back as
 * `{ ok: false, code, message }`.
 */
export async function buildBundle(
  source: VaultSource,
  request: BundleRequest,
  settings: VaultPackSettings,
  isPro: boolean
): Promise<BundleResult> {
  const resolved = resolveBundleRequest(request, settings, isPro);
  const options = resolved.options;
  const requestedRoot = (request.roots && request.roots[0]) || request.folder || request.tag || "";
  if (!resolved.ok) {
    return {
      ...emptyResult(requestedRoot, options),
      code: resolved.code,
      message: BUNDLE_ERRORS[resolved.code ?? ""] ?? "This bundle request is not allowed on the current plan."
    };
  }

  const warnings: string[] = [...resolved.notes];
  const excluded: ExcludedNote[] = [];
  const missingLinks: string[] = [];
  const allNotes = source.listNotes();
  const filterConfig = {
    tags: parseListSetting(settings.extraPrivateTags),
    keys: parseListSetting(settings.extraPrivateKeys)
  };

  const explicitRoots = request.folder === undefined && request.tag === undefined;
  let batchMode: BundleResult["batchMode"] = "roots";
  let rootPaths: string[] = [];

  if (request.folder !== undefined) {
    batchMode = "folder";
    const candidates = listNotesByFolder(allNotes, request.folder);
    if (candidates.length === 0) {
      return {
        ...emptyResult(request.folder, options),
        code: "empty_folder",
        message: BUNDLE_ERRORS.empty_folder
      };
    }
    rootPaths = candidates.map((note) => note.path);
  } else if (request.tag !== undefined) {
    batchMode = "tag";
    const candidates = listNotesByTag(allNotes, request.tag);
    if (candidates.length === 0) {
      return {
        ...emptyResult(`#${normalizeTag(request.tag)}`, options),
        code: "empty_tag",
        message: BUNDLE_ERRORS.empty_tag
      };
    }
    rootPaths = candidates.map((note) => note.path);
  } else {
    const requested = (request.roots ?? []).map((root) => String(root ?? "").trim()).filter(Boolean);
    if (requested.length === 0) {
      return {
        ...emptyResult("", options),
        code: "no_notes",
        message: BUNDLE_ERRORS.no_notes
      };
    }
    for (const raw of requested) {
      const found = findNoteByPath(allNotes, raw) ?? resolveWikiLink(raw, allNotes, "");
      if (found) rootPaths.push(found.path);
      else if (requested.length === 1) {
        return {
          ...emptyResult(raw, options),
          code: "root_not_found",
          message: BUNDLE_ERRORS.root_not_found
        };
      } else {
        excluded.push({ path: raw, reason: "missing" });
      }
    }
    if (rootPaths.length === 0) {
      return {
        ...emptyResult(requested[0] ?? "", options),
        code: "root_not_found",
        message: BUNDLE_ERRORS.root_not_found
      };
    }
  }

  const noteByPath = new Map<string, VaultNoteInfo>();
  for (const note of allNotes) noteByPath.set(note.path.toLowerCase(), note);
  const infoByLowerPath = new Map<string, VaultNoteInfo>();
  for (const note of allNotes) infoByLowerPath.set(note.path.replace(/\\/g, "/").toLowerCase(), note);

  const visited = new Set<string>();
  const queued = new Set<string>();
  const queue: QueueItem[] = [];
  const pushQueue = (path: string, depth: number): void => {
    const key = path.toLowerCase();
    if (visited.has(key) || queued.has(key)) return;
    queued.add(key);
    queue.push({ path, depth });
  };
  for (const path of rootPaths) pushQueue(path, 0);

  const included: IncludedNote[] = [];
  let truncated = false;

  while (queue.length > 0) {
    const item = queue.shift()!;
    const key = item.path.toLowerCase();
    if (visited.has(key)) continue;
    visited.add(key);

    const listed = infoByLowerPath.get(key);
    const path = listed ? listed.path : item.path;

    if (included.length >= options.maxNotes) {
      truncated = true;
      excluded.push({ path, reason: "limit" });
      continue;
    }

    let raw: string;
    try {
      raw = await source.readNote(path);
    } catch {
      excluded.push({ path, reason: "read_error" });
      continue;
    }

    const parsed = parseNote(raw);
    const tags = getAllNoteTags(parsed.fields, parsed.body);
    const fileName = path.split("/").pop() ?? path;
    const basename = fileName.toLowerCase().endsWith(".md") ? fileName.slice(0, -3) : fileName;
    const info: VaultNoteInfo = {
      path,
      basename,
      title: getFrontmatterTitle(parsed.fields, basename),
      aliases: getFrontmatterAliases(parsed.fields),
      tags,
      frontmatter: parsed.fields
    };

    if (isPrivateNote(parsed.fields, tags, filterConfig)) {
      excluded.push({ path, reason: "private" });
      if (explicitRoots && included.length === 0 && rootPaths.length === 1) {
        return {
          ...emptyResult(path, options),
          code: "private_note",
          message: BUNDLE_ERRORS.private_note,
          excluded
        };
      }
      continue;
    }

    let content = options.includeFrontmatter ? raw.trim() : parsed.body.trim();
    if (content.length > MAX_NOTE_CHARS) {
      content = content.slice(0, MAX_NOTE_CHARS).trimEnd();
      warnings.push(`${info.title} was truncated to ${MAX_NOTE_CHARS} characters.`);
    }
    content = renderWikiLinksAsText(content, (target) => {
      const resolvedTarget = resolveWikiLink(target, allNotes, path);
      return resolvedTarget ? resolvedTarget.title : null;
    });
    const tokens = estimateTokens(content);
    included.push({ info, depth: item.depth, content, tokens });

    if (item.depth < options.depth) {
      const links = extractWikiLinks(parsed.body);
      for (const link of links) {
        if (!link.target) continue;
        if (isAttachmentTarget(link.target)) continue;
        const target = resolveWikiLink(link.target, allNotes, path);
        if (!target) {
          if (missingLinks.length < MAX_MISSING_LINKS_REPORTED && !missingLinks.includes(link.target)) {
            missingLinks.push(link.target);
          }
          continue;
        }
        pushQueue(target.path, item.depth + 1);
      }
    }
  }

  if (included.length === 0) {
    const code = excluded.some((item) => item.reason === "private") ? "all_private" : "no_notes";
    return {
      ...emptyResult(requestedRoot, options),
      code,
      message: BUNDLE_ERRORS[code],
      excluded
    };
  }

  if (truncated) {
    warnings.push(`Bundle truncated at ${options.maxNotes} notes. Increase the note limit in settings (Pro) or bundle a smaller scope.`);
  }

  const formatNotes = included.map((note) => ({
    title: note.info.title,
    path: note.info.path,
    depth: note.depth,
    tags: note.info.tags,
    content: note.content,
    tokens: note.tokens
  }));

  const instructionsRaw = options.includeInstructions
    ? clampInstructions(options.instructions || DEFAULT_INSTRUCTIONS)
    : "";
  const instructions = instructionsRaw || undefined;
  const generator = `VaultPack AI ${request.pluginVersion ?? PLUGIN_VERSION}`;
  const generatedAt = (request.now ?? new Date()).toISOString();
  const base = {
    generator,
    rootTitle: included[0].info.title,
    rootPath: included[0].info.path,
    generatedAt,
    notes: formatNotes,
    instructions
  };

  // Two passes so the header carries the estimated total token count.
  const provisional = formatBundle(options.format, { ...base, totalTokens: 0 });
  let totalTokens = estimateTokens(provisional);
  let text = formatBundle(options.format, { ...base, totalTokens });
  let detection = maskText(text);
  if (options.mask) text = detection.text;

  const finalTokens = estimateTokens(text);
  if (finalTokens !== totalTokens) {
    totalTokens = finalTokens;
    text = formatBundle(options.format, { ...base, totalTokens });
    detection = maskText(text);
    if (options.mask) text = detection.text;
  }

  const findings: Finding[] = detection.findings;
  const maskEntries: MaskEntry[] = options.mask ? detection.entries : [];
  const masked = options.mask && detection.found;

  const bundledNotes: BundledNote[] = included.map((note) => ({
    path: note.info.path,
    title: note.info.title,
    depth: note.depth,
    tags: note.info.tags,
    tokens: note.tokens,
    content: note.content
  }));

  return {
    ok: true,
    rootTitle: included[0].info.title,
    rootPath: included[0].info.path,
    format: options.format,
    text,
    notes: bundledNotes,
    totalTokens: estimateTokens(text),
    findings,
    masked,
    maskEntries,
    warnings,
    excluded,
    missingLinks,
    truncated,
    batchMode
  };
}

/** Short one-line summary, e.g. `3 notes · ~1,230 tokens`. */
export function bundleSummary(result: BundleResult): string {
  const count = result.notes.length;
  return `${count} ${count === 1 ? "note" : "notes"} · ${formatTokensLabel(result.totalTokens)}`;
}
