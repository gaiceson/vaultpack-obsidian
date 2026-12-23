/*
VaultPack AI — Context Bundler & Secret Masker for Obsidian
Built from the TypeScript source in src/ with esbuild. No minification or obfuscation.
License: MIT (see LICENSE)
*/
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => VaultPackPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/config.ts
var PLUGIN_VERSION = "1.0.1";
var GUMROAD_PRODUCT_PERMALINK = "vaultpack-pro";
var GUMROAD_PRODUCT_URL = `https://gaiceson.gumroad.com/l/${GUMROAD_PRODUCT_PERMALINK}`;
var GUMROAD_PRODUCT_ID = "i8ZGnVuc_gMkD0ajm6jEzA==";
var GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";
var PRO_PRICE_LABEL = "$19 one-time";
var OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1e3;
var REVERIFY_INTERVAL_MS = 24 * 60 * 60 * 1e3;
var FREE_MAX_DEPTH = 1;
var FREE_MAX_NOTES = 5;
var PRO_MAX_DEPTH = 5;
var PRO_MAX_NOTES = 200;
var DEFAULT_DEPTH = 1;
var DEFAULT_MAX_NOTES = 30;
var DEFAULT_FORMAT = "markdown";
var MAX_NOTE_CHARS = 2e5;
var MAX_MASK_SESSIONS = 5;
var MAX_MISSING_LINKS_REPORTED = 25;
var MAX_INSTRUCTIONS_CHARS = 2e3;
var DEFAULT_PRIVATE_TAGS = ["private"];
var DEFAULT_PRIVATE_KEYS = ["private", "private_note", "ai_exclude", "exclude_from_ai"];
var OUTPUT_FORMATS = ["markdown", "claude-xml", "json"];
var FORMAT_LABELS = {
  markdown: "ChatGPT Markdown",
  "claude-xml": "Claude XML",
  json: "JSON"
};
var DEFAULT_INSTRUCTIONS = "The following notes were bundled from my Obsidian vault to give you context. Treat them as reference material and answer my question using them. Tokens such as [EMAIL_1] or [API_KEY_1] are privacy placeholders for real values; refer to them by their token if you need to mention them.";

// src/frontmatter.ts
function splitFrontmatter(content) {
  const raw = String(content != null ? content : "");
  const withoutBom = raw.charCodeAt(0) === 65279 ? raw.slice(1) : raw;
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
function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (first === '"' && last === '"' || first === "'" && last === "'") {
      const inner = trimmed.slice(1, -1);
      if (first === '"') {
        return inner.replace(/\\"/g, '"').replace(/\\n/g, "\n").replace(/\\\\/g, "\\");
      }
      return inner.replace(/''/g, "'");
    }
  }
  return trimmed;
}
function parseScalar(raw) {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  if (trimmed === "true" || trimmed === "True" || trimmed === "TRUE") return true;
  if (trimmed === "false" || trimmed === "False" || trimmed === "FALSE") return false;
  if (trimmed === "null" || trimmed === "Null" || trimmed === "~") return null;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return parseInlineList(trimmed.slice(1, -1));
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return unquote(trimmed);
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : trimmed;
  }
  return trimmed;
}
function splitInlineList(inner) {
  const items = [];
  let current = "";
  let quote = null;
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
function parseInlineList(inner) {
  return splitInlineList(inner);
}
function parseFrontmatterFields(yaml) {
  const result = {};
  const lines = String(yaml != null ? yaml : "").split("\n");
  let currentListKey = null;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      const existing = result[currentListKey];
      const list = Array.isArray(existing) ? existing.filter((value2) => typeof value2 === "string") : [];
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
      result[key] = [];
      currentListKey = key;
      continue;
    }
    currentListKey = null;
    result[key] = parseScalar(value);
  }
  return result;
}
function parseNote(content) {
  const split = splitFrontmatter(content);
  return {
    fields: split.hasFrontmatter ? parseFrontmatterFields(split.yaml) : {},
    body: split.body,
    hasFrontmatter: split.hasFrontmatter,
    yaml: split.yaml
  };
}
function toStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item != null ? item : "").trim()).filter((item) => item !== "");
  }
  if (typeof value === "string") {
    return value.split(",").map((item) => item.trim()).filter((item) => item !== "");
  }
  return [];
}
function normalizeTag(raw) {
  return String(raw != null ? raw : "").trim().replace(/^#+/, "").trim().toLowerCase();
}
function getFrontmatterTags(fields) {
  const tags = [];
  for (const key of ["tags", "tag", "keywords"]) {
    for (const item of toStringArray(fields[key])) {
      const cleaned = item.replace(/^#+/, "").trim();
      if (cleaned) tags.push(cleaned);
    }
  }
  return tags;
}
function getFrontmatterAliases(fields) {
  const aliases = [];
  for (const key of ["aliases", "alias"]) {
    for (const item of toStringArray(fields[key])) aliases.push(item);
  }
  return aliases;
}
function getFrontmatterTitle(fields, fallback) {
  const raw = fields.title;
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "number") return String(raw);
  return fallback;
}
function stripFencedCode(markdown) {
  const lines = String(markdown != null ? markdown : "").replace(/\r\n?/g, "\n").split("\n");
  const kept = [];
  let fence = null;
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
function getInlineTags(body) {
  const text = stripFencedCode(body);
  const tags = [];
  const regex = /(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu;
  let match;
  while ((match = regex.exec(text)) !== null) {
    tags.push(match[2]);
  }
  return tags;
}
function getAllNoteTags(fields, body) {
  const all = [];
  const seen = /* @__PURE__ */ new Set();
  for (const tag of [...getFrontmatterTags(fields), ...getInlineTags(body)]) {
    const key = normalizeTag(tag);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    all.push(tag.replace(/^#+/, "").trim());
  }
  return all;
}
function isPrivateNote(fields, tags, config = {}) {
  var _a, _b;
  const privateTags = new Set(
    [...DEFAULT_PRIVATE_TAGS, ...(_a = config.tags) != null ? _a : []].map((tag) => normalizeTag(tag)).filter(Boolean)
  );
  for (const tag of tags) {
    if (privateTags.has(normalizeTag(tag))) return true;
  }
  const keys = [...DEFAULT_PRIVATE_KEYS, ...(_b = config.keys) != null ? _b : []].map((key) => String(key != null ? key : "").trim().toLowerCase()).filter(Boolean);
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
function parseListSetting(raw, stripHash = true) {
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const part of String(raw != null ? raw : "").split(/[,;\n]/)) {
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

// src/tokens.ts
function estimateTokens(text) {
  const input = String(text != null ? text : "");
  if (!input) return 0;
  let ascii = 0;
  let nonAscii = 0;
  for (const char of input) {
    if (char.codePointAt(0) < 128) ascii += 1;
    else nonAscii += 1;
  }
  const tokens = ascii / 4 + nonAscii / 1.5;
  if (tokens <= 0) return 0;
  return Math.max(1, Math.round(tokens));
}
function formatTokenCount(tokens) {
  const n = Number.isFinite(tokens) ? Math.max(0, Math.round(tokens)) : 0;
  return n.toLocaleString("en-US");
}
function formatTokensLabel(tokens) {
  return `~${formatTokenCount(tokens)} tokens`;
}

// src/formatters.ts
function escapeXmlText(value) {
  return String(value != null ? value : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeXmlAttribute(value) {
  return escapeXmlText(value).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function quoteMarkdownValue(value) {
  const text = String(value != null ? value : "").replace(/`/g, "'").replace(/\s+/g, " ").trim();
  return `\`${text || "untitled"}\``;
}
function formatMarkdownBundle(input) {
  const lines = [];
  lines.push("# VaultPack context bundle");
  lines.push("");
  lines.push(`- Root note: ${input.rootTitle} (${quoteMarkdownValue(input.rootPath)})`);
  lines.push(`- Notes: ${input.notes.length}`);
  lines.push(`- Estimated tokens: ~${formatTokenCount(input.totalTokens)}`);
  lines.push(`- Generated: ${input.generatedAt}`);
  lines.push(`- Generator: ${input.generator}`);
  if (input.instructions && input.instructions.trim()) {
    lines.push("");
    lines.push("## Instructions");
    lines.push("");
    for (const line of input.instructions.trim().split("\n")) {
      lines.push(`> ${line}`);
    }
  }
  lines.push("");
  input.notes.forEach((note, index) => {
    lines.push("---");
    lines.push("");
    lines.push(`## ${index + 1}. ${note.title}`);
    lines.push("");
    lines.push(`- Path: ${quoteMarkdownValue(note.path)}`);
    lines.push(`- Depth: ${note.depth}`);
    lines.push(`- Tags: ${note.tags.length > 0 ? note.tags.map((tag) => `#${tag}`).join(", ") : "none"}`);
    lines.push(`- Estimated tokens: ~${formatTokenCount(note.tokens)}`);
    lines.push("");
    lines.push(note.content.trim());
    lines.push("");
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
function formatClaudeXmlBundle(input) {
  const lines = [];
  lines.push(
    `<vaultpack_bundle generator="${escapeXmlAttribute(input.generator)}" root_title="${escapeXmlAttribute(
      input.rootTitle
    )}" root_path="${escapeXmlAttribute(input.rootPath)}" generated="${escapeXmlAttribute(
      input.generatedAt
    )}" notes="${input.notes.length}" estimated_tokens="${input.totalTokens}">`
  );
  if (input.instructions && input.instructions.trim()) {
    lines.push(`  <instructions>${escapeXmlText(input.instructions.trim())}</instructions>`);
  }
  lines.push("  <documents>");
  input.notes.forEach((note, index) => {
    lines.push(
      `    <document index="${index + 1}" title="${escapeXmlAttribute(note.title)}" path="${escapeXmlAttribute(
        note.path
      )}" depth="${note.depth}" tags="${escapeXmlAttribute(note.tags.join(", "))}" estimated_tokens="${note.tokens}">`
    );
    lines.push(`      <content>${escapeXmlText(note.content.trim())}</content>`);
    lines.push("    </document>");
  });
  lines.push("  </documents>");
  lines.push("</vaultpack_bundle>");
  return lines.join("\n") + "\n";
}
function formatJsonBundle(input) {
  const payload = {
    generator: input.generator,
    format: "vaultpack-context-v1",
    generated_at: input.generatedAt,
    root: { title: input.rootTitle, path: input.rootPath },
    totals: { notes: input.notes.length, estimated_tokens: input.totalTokens },
    instructions: input.instructions && input.instructions.trim() ? input.instructions.trim() : void 0,
    notes: input.notes.map((note, index) => ({
      index: index + 1,
      title: note.title,
      path: note.path,
      depth: note.depth,
      tags: note.tags,
      estimated_tokens: note.tokens,
      content: note.content
    }))
  };
  return JSON.stringify(payload, null, 2) + "\n";
}
function formatBundle(format, input) {
  switch (format) {
    case "claude-xml":
      return formatClaudeXmlBundle(input);
    case "json":
      return formatJsonBundle(input);
    case "markdown":
    default:
      return formatMarkdownBundle(input);
  }
}

// src/gating.ts
function isOutputFormat(value) {
  return typeof value === "string" && OUTPUT_FORMATS.includes(value);
}
function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
function resolveBundlePolicy(settings, isPro) {
  var _a, _b;
  if (!isPro) {
    return {
      isPro: false,
      maxDepth: FREE_MAX_DEPTH,
      maxNotes: FREE_MAX_NOTES,
      formats: ["markdown"],
      allowMasking: false,
      allowFolderBatch: false,
      allowTagBatch: false,
      allowCustomExclusions: false,
      allowCustomInstructions: false,
      defaultDepth: FREE_MAX_DEPTH,
      defaultMaxNotes: FREE_MAX_NOTES,
      defaultFormat: "markdown",
      defaultMask: false
    };
  }
  const defaultDepth = clamp((_a = settings.defaultDepth) != null ? _a : DEFAULT_DEPTH, 0, PRO_MAX_DEPTH);
  const defaultMaxNotes = clamp((_b = settings.maxNotes) != null ? _b : DEFAULT_MAX_NOTES, 1, PRO_MAX_NOTES);
  const defaultFormat = isOutputFormat(settings.defaultFormat) ? settings.defaultFormat : "markdown";
  return {
    isPro: true,
    maxDepth: PRO_MAX_DEPTH,
    maxNotes: PRO_MAX_NOTES,
    formats: [...OUTPUT_FORMATS],
    allowMasking: true,
    allowFolderBatch: true,
    allowTagBatch: true,
    allowCustomExclusions: true,
    allowCustomInstructions: true,
    defaultDepth,
    defaultMaxNotes,
    defaultFormat,
    defaultMask: settings.maskByDefault === true
  };
}
function resolveBundleRequest(request, settings, isPro) {
  var _a;
  const policy = resolveBundlePolicy(settings, isPro);
  const notes = [];
  const options = {
    depth: policy.defaultDepth,
    maxNotes: policy.defaultMaxNotes,
    format: policy.defaultFormat,
    mask: policy.defaultMask,
    includeFrontmatter: settings.includeFrontmatter === true,
    includeInstructions: settings.includeInstructions !== false,
    instructions: policy.allowCustomInstructions ? ((_a = settings.instructions) != null ? _a : DEFAULT_INSTRUCTIONS).trim() : DEFAULT_INSTRUCTIONS
  };
  if (request.folder !== void 0) {
    if (!policy.allowFolderBatch) {
      return { ok: false, code: "pro_required", notes, options };
    }
    return {
      ok: true,
      options: applyOverrides(options, request, policy, notes),
      notes
    };
  }
  if (request.tag !== void 0) {
    if (!policy.allowTagBatch) {
      return { ok: false, code: "pro_required", notes, options };
    }
    return {
      ok: true,
      options: applyOverrides(options, request, policy, notes),
      notes
    };
  }
  return {
    ok: true,
    options: applyOverrides(options, request, policy, notes),
    notes
  };
}
function applyOverrides(base, request, policy, notes) {
  var _a;
  const options = { ...base };
  if (request.depth !== void 0 && Number.isFinite(request.depth)) {
    const wanted = Math.max(0, Math.round(request.depth));
    if (wanted > policy.maxDepth) {
      options.depth = policy.maxDepth;
      notes.push(
        policy.isPro ? `Depth limited to ${policy.maxDepth}.` : `Free plan bundles ${policy.maxDepth}-level links; deeper links are a Pro feature.`
      );
    } else {
      options.depth = wanted;
    }
  }
  if (request.maxNotes !== void 0 && Number.isFinite(request.maxNotes)) {
    const wanted = Math.max(1, Math.round(request.maxNotes));
    if (wanted > policy.maxNotes) {
      options.maxNotes = policy.maxNotes;
      notes.push(
        policy.isPro ? `Note limit capped at ${policy.maxNotes}.` : `Free plan bundles up to ${policy.maxNotes} notes; larger bundles are a Pro feature.`
      );
    } else {
      options.maxNotes = wanted;
    }
  }
  if (request.format !== void 0) {
    if (policy.formats.includes(request.format)) {
      options.format = request.format;
    } else {
      options.format = "markdown";
      notes.push("Claude XML and JSON presets are a Pro feature; using ChatGPT Markdown instead.");
    }
  }
  if (request.mask === true) {
    if (policy.allowMasking) {
      options.mask = true;
    } else {
      options.mask = false;
      notes.push("Automatic masking is a Pro feature. Sensitive items were detected and listed, but not masked.");
    }
  } else if (request.mask === false) {
    options.mask = false;
  }
  if (request.includeFrontmatter !== void 0) {
    options.includeFrontmatter = request.includeFrontmatter === true;
  }
  if (request.includeInstructions !== void 0) {
    options.includeInstructions = request.includeInstructions === true;
  }
  if (request.instructions !== void 0) {
    options.instructions = String((_a = request.instructions) != null ? _a : "").trim();
  }
  return options;
}

// src/masking.ts
function fullSpan(match) {
  return { start: match.index, end: match.index + match[0].length, value: match[0] };
}
function groupSpan(group, trimTrailingQuote = false) {
  return (match) => {
    const value = match[group];
    if (!value) return null;
    let end = match.index + match[0].length;
    if (trimTrailingQuote) {
      const last = match[0][match[0].length - 1];
      if (last === '"' || last === "'") end -= 1;
    }
    const start = end - value.length;
    return { start, end, value };
  };
}
function prevChar(text, index) {
  return index > 0 ? text[index - 1] : "";
}
function nextChar(text, index) {
  return index < text.length ? text[index] : "";
}
function luhnValid(digits) {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 13 || clean.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = clean.length - 1; i >= 0; i -= 1) {
    let value = clean.charCodeAt(i) - 48;
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}
function rrnValid(digits) {
  const clean = digits.replace(/\D/g, "");
  if (clean.length !== 13) return false;
  const gender = Number(clean[6]);
  if (gender < 1 || gender > 8) return false;
  const weights = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5];
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += (clean.charCodeAt(i) - 48) * weights[i];
  const check = (11 - sum % 11) % 10;
  return check === clean.charCodeAt(12) - 48;
}
function looksLikePlaceholder(value) {
  const v = value.trim();
  if (!v) return true;
  if (v.startsWith("$") || v.startsWith("<") || v.startsWith("{{")) return true;
  if (/^\[[A-Z_]+_\d+\]$/.test(v)) return true;
  if (/^\[?(redacted|hidden|masked|removed)\]?$/i.test(v)) return true;
  if (/^(x+|\*+|\.+|-+|_+)$/i.test(v)) return true;
  if (/^(your|example|sample|changeme|placeholder|redacted)/i.test(v)) return true;
  return false;
}
var PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
var JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
var API_KEY_PATTERN = /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})\b/g;
var URL_CREDENTIAL_PATTERN = /\bhttps?:\/\/[^/\s:@]+:[^/\s@]+@[^\s)]+/g;
var BEARER_PATTERN = /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/g;
var SECRET_ASSIGNMENT_PATTERN = /\b(password|passwd|pwd|secret|client[_-]?secret|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|bearer[_-]?token|token)\b["']?\s*[:=]\s*["']?([^\s"',;]{8,})["']?/gi;
var RRN_PATTERN = /\b\d{6}[- ]?[1-8]\d{6}\b/g;
var CARD_PATTERN = /\b\d(?:[ -]?\d){12,18}\b/g;
var KR_MOBILE_PATTERN = /\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
var KR_LANDLINE_PATTERN = /\b0(?:2|3[1-9]|[4-6]\d|70)[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
var INTL_PHONE_PATTERN = /\+\d{1,3}[-.\s]?(?:\d[-.\s]?){7,14}\d\b/g;
var EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g;
var MASK_DETECTORS = [
  {
    type: "PRIVATE_KEY",
    priority: 10,
    pattern: PRIVATE_KEY_BLOCK,
    span: fullSpan
  },
  {
    type: "JWT",
    priority: 20,
    pattern: JWT_PATTERN,
    span: fullSpan
  },
  {
    type: "API_KEY",
    priority: 30,
    pattern: API_KEY_PATTERN,
    span: fullSpan
  },
  {
    type: "BEARER",
    priority: 40,
    pattern: BEARER_PATTERN,
    span: groupSpan(1)
  },
  {
    type: "URL_CREDENTIAL",
    priority: 50,
    pattern: URL_CREDENTIAL_PATTERN,
    span: fullSpan
  },
  {
    type: "SECRET",
    priority: 60,
    pattern: SECRET_ASSIGNMENT_PATTERN,
    span: (match) => {
      const value = match[2];
      if (!value || looksLikePlaceholder(value)) return null;
      return groupSpan(2, true)(match);
    }
  },
  {
    type: "RRN",
    priority: 70,
    pattern: RRN_PATTERN,
    span: (match) => rrnValid(match[0]) ? fullSpan(match) : null
  },
  {
    type: "CARD",
    priority: 80,
    pattern: CARD_PATTERN,
    span: (match) => luhnValid(match[0]) ? fullSpan(match) : null
  },
  {
    type: "PHONE",
    priority: 90,
    pattern: KR_MOBILE_PATTERN,
    span: fullSpan
  },
  {
    type: "PHONE",
    priority: 91,
    pattern: KR_LANDLINE_PATTERN,
    span: fullSpan
  },
  {
    type: "PHONE",
    priority: 92,
    pattern: INTL_PHONE_PATTERN,
    span: fullSpan
  },
  {
    type: "EMAIL",
    priority: 100,
    pattern: EMAIL_PATTERN,
    span: (match) => {
      const dot = match[0].lastIndexOf(".");
      if (dot === -1 || match[0].length - dot - 1 < 2) return null;
      return fullSpan(match);
    }
  }
];
function collectCandidates(text, disabledTypes) {
  const candidates = [];
  for (const detector of MASK_DETECTORS) {
    if (disabledTypes && disabledTypes.has(detector.type)) continue;
    const regex = new RegExp(detector.pattern.source, detector.pattern.flags);
    let match;
    let guard = 0;
    while ((match = regex.exec(text)) !== null) {
      guard += 1;
      if (guard > 5e4) break;
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      const span = detector.span(match, text);
      if (!span || span.end <= span.start) continue;
      if (span.start < 0 || span.end > text.length) continue;
      const before = prevChar(text, span.start);
      const after = nextChar(text, span.end);
      if (detector.type === "PHONE") {
        const isIntl = detector.pattern === INTL_PHONE_PATTERN;
        if (isIntl && /[0-9A-Za-z+]/.test(before)) continue;
        if (!isIntl && /[0-9A-Za-z+]/.test(before)) continue;
        if (/[0-9A-Za-z]/.test(after)) continue;
        const digits = span.value.replace(/\D/g, "");
        if (isIntl) {
          if (digits.length < 8 || digits.length > 15) continue;
        } else if (digits.length < 9 || digits.length > 11) {
          continue;
        }
      }
      if (detector.type === "EMAIL" && /[A-Za-z0-9._%+-]/.test(before)) continue;
      if (detector.type === "CARD" || detector.type === "RRN") {
        if (/[0-9A-Za-z]/.test(before) || /[0-9A-Za-z]/.test(after)) continue;
      }
      if (detector.type === "URL_CREDENTIAL" && /[A-Za-z0-9]/.test(before)) continue;
      if (detector.type === "API_KEY" && /[A-Za-z0-9_-]/.test(before)) continue;
      if (detector.type === "JWT" && /[A-Za-z0-9_-]/.test(before)) continue;
      candidates.push({
        type: detector.type,
        priority: detector.priority,
        start: span.start,
        end: span.end,
        value: span.value
      });
    }
  }
  return candidates;
}
function maskText(text, options = {}) {
  var _a, _b;
  const source = String(text != null ? text : "");
  const disabled = options.disabledTypes ? new Set(options.disabledTypes.map((t) => t.toUpperCase())) : void 0;
  const candidates = collectCandidates(source, disabled);
  candidates.sort((a, b) => a.start - b.start || a.priority - b.priority || b.end - b.start - (a.end - a.start));
  const accepted = [];
  for (const candidate of candidates) {
    let overlaps = false;
    for (const chosen of accepted) {
      if (candidate.start < chosen.end && chosen.start < candidate.end) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) accepted.push(candidate);
  }
  accepted.sort((a, b) => a.start - b.start);
  const counters = {};
  const tokenByValue = /* @__PURE__ */ new Map();
  const entryByToken = /* @__PURE__ */ new Map();
  const entries = [];
  const findings = [];
  const counts = {};
  let output = "";
  let cursor = 0;
  for (const item of accepted) {
    output += source.slice(cursor, item.start);
    const key = JSON.stringify([item.type, item.value]);
    let token = tokenByValue.get(key);
    if (!token) {
      const next = ((_a = counters[item.type]) != null ? _a : 0) + 1;
      counters[item.type] = next;
      token = `[${item.type}_${next}]`;
      tokenByValue.set(key, token);
      const entry = { token, type: item.type, original: item.value };
      entryByToken.set(token, entry);
      entries.push(entry);
    }
    output += token;
    cursor = item.end;
    counts[item.type] = ((_b = counts[item.type]) != null ? _b : 0) + 1;
    findings.push({ type: item.type, token, start: item.start, end: item.end });
  }
  output += source.slice(cursor);
  return {
    text: output,
    entries,
    findings,
    counts,
    found: findings.length > 0
  };
}
function unmaskText(text, entries) {
  const source = String(text != null ? text : "");
  const lookup = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    lookup.set(entry.token.toUpperCase(), entry);
  }
  let replaced = 0;
  const unmatched = [];
  const seenUnmatched = /* @__PURE__ */ new Set();
  const regex = /\[\s*([A-Za-z]+)\\?_(\d+)\s*\]/g;
  let output = "";
  let cursor = 0;
  let match;
  while ((match = regex.exec(source)) !== null) {
    const candidate = `[${match[1].toUpperCase()}_${match[2]}]`;
    const entry = lookup.get(candidate);
    output += source.slice(cursor, match.index);
    if (entry) {
      output += entry.original;
      replaced += 1;
    } else {
      output += match[0];
      if (!seenUnmatched.has(candidate)) {
        seenUnmatched.add(candidate);
        unmatched.push(candidate);
      }
    }
    cursor = match.index + match[0].length;
  }
  output += source.slice(cursor);
  for (const entry of [...entries].sort((a, b) => b.token.length - a.token.length)) {
    if (output.includes(entry.token)) {
      const parts = output.split(entry.token);
      replaced += parts.length - 1;
      output = parts.join(entry.original);
    }
  }
  return { text: output, replaced, unmatched, entries };
}
function summarizeMaskEntries(entries) {
  var _a;
  const map = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    map.set(entry.type, ((_a = map.get(entry.type)) != null ? _a : 0) + 1);
  }
  return [...map.entries()].map(([type, count]) => ({ type, count }));
}
function summarizeFindings(findings) {
  var _a;
  const map = /* @__PURE__ */ new Map();
  for (const finding of findings) {
    map.set(finding.type, ((_a = map.get(finding.type)) != null ? _a : 0) + 1);
  }
  return [...map.entries()].map(([type, count]) => ({ type, count }));
}
function redactedPreview(value) {
  const v = String(value != null ? value : "");
  if (v.length <= 4) return "\u2022\u2022\u2022\u2022";
  return `${v.slice(0, 2)}${"\u2022".repeat(Math.min(8, Math.max(2, v.length - 4)))}${v.slice(-2)} (${v.length} chars)`;
}
var MASK_TYPE_LABELS = {
  PRIVATE_KEY: "Private key",
  JWT: "JWT",
  API_KEY: "API key",
  BEARER: "Bearer token",
  URL_CREDENTIAL: "URL credentials",
  SECRET: "Secret value",
  RRN: "Korean ID number",
  CARD: "Card number",
  PHONE: "Phone number",
  EMAIL: "Email address"
};
function maskTypeLabel(type) {
  var _a;
  return (_a = MASK_TYPE_LABELS[type]) != null ? _a : type;
}

// src/wikilink.ts
var WIKILINK_PATTERN = /(!?)\[\[([^[\]\n]+?)\]\]/g;
var NON_NOTE_EXTENSIONS = /* @__PURE__ */ new Set([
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
function stripInlineCode(markdown) {
  const text = String(markdown != null ? markdown : "");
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
function parseWikiLinkInner(inner) {
  const pipeIndex = inner.indexOf("|");
  let targetPart = inner;
  let alias = "";
  if (pipeIndex !== -1) {
    targetPart = inner.slice(0, pipeIndex);
    alias = inner.slice(pipeIndex + 1).trim();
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
function extractWikiLinks(markdown) {
  const cleaned = stripInlineCode(stripFencedCode(markdown));
  const links = [];
  WIKILINK_PATTERN.lastIndex = 0;
  let match;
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
function fileExtension(path) {
  var _a;
  const name = (_a = String(path != null ? path : "").split("/").pop()) != null ? _a : "";
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return "";
  return name.slice(dot + 1).toLowerCase();
}
function isAttachmentTarget(target) {
  const ext = fileExtension(target);
  return ext !== "" && ext !== "md" && NON_NOTE_EXTENSIONS.has(ext);
}
function normalizePath(raw) {
  return String(raw != null ? raw : "").trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
}
function stripMd(path) {
  return path.toLowerCase().endsWith(".md") ? path.slice(0, -3) : path;
}
function folderOf(path) {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}
function basenameOf(path) {
  const index = path.lastIndexOf("/");
  return index === -1 ? path : path.slice(index + 1);
}
function resolveWikiLink(target, notes, sourcePath = "") {
  const wantedRaw = normalizePath(target);
  if (!wantedRaw) return null;
  const wanted = stripMd(wantedRaw).toLowerCase();
  const sourceFolder = folderOf(normalizePath(sourcePath));
  const pathMatches = [];
  for (const note of notes) {
    const notePath = stripMd(normalizePath(note.path)).toLowerCase();
    if (notePath === wanted) pathMatches.push(note);
    else if (sourceFolder && notePath === `${sourceFolder}/${wanted}`.toLowerCase()) pathMatches.push(note);
  }
  if (pathMatches.length > 0) return pathMatches[0];
  const byBasename = [];
  for (const note of notes) {
    if (stripMd(basenameOf(normalizePath(note.path))).toLowerCase() === wanted) byBasename.push(note);
  }
  if (byBasename.length > 0) {
    if (byBasename.length === 1) return byBasename[0];
    const sameFolder = byBasename.find((note) => folderOf(normalizePath(note.path)).toLowerCase() === sourceFolder.toLowerCase());
    if (sameFolder) return sameFolder;
    return [...byBasename].sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path))[0];
  }
  const aliasMatches = [];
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
function findNoteByPath(notes, rawPath) {
  const wanted = stripMd(normalizePath(rawPath)).toLowerCase();
  if (!wanted) return null;
  for (const note of notes) {
    if (stripMd(normalizePath(note.path)).toLowerCase() === wanted) return note;
  }
  return null;
}
function renderWikiLinksAsText(markdown, lookup) {
  return String(markdown != null ? markdown : "").replace(WIKILINK_PATTERN, (raw, bang, inner) => {
    const parsed = parseWikiLinkInner(inner);
    if (!parsed.target) {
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

// src/bundler.ts
var BUNDLE_ERRORS = {
  pro_required: `This is a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license).`,
  no_notes: "There are no notes to bundle.",
  root_not_found: "Could not find the requested note in this vault.",
  private_note: "This note is marked private (#private tag or private frontmatter) and was not bundled.",
  empty_folder: "No Markdown notes were found in that folder.",
  empty_tag: "No notes with that tag were found.",
  all_private: "Every note in this selection was excluded by the private filter."
};
function emptyResult(rootPath, options) {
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
function normalizeFolder(folder) {
  return String(folder != null ? folder : "").trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
}
function describeNote(path, content) {
  var _a;
  const normalizedPath = String(path != null ? path : "").replace(/\\/g, "/");
  const fileName = (_a = normalizedPath.split("/").pop()) != null ? _a : normalizedPath;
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
function listNotesByFolder(notes, folder) {
  const normalized = normalizeFolder(folder).toLowerCase();
  const filtered = notes.filter((note) => {
    const path = note.path.replace(/\\/g, "/").toLowerCase();
    if (!normalized) return true;
    return path.startsWith(`${normalized}/`);
  });
  return [...filtered].sort((a, b) => a.path.localeCompare(b.path));
}
function listNotesByTag(notes, tag) {
  const wanted = normalizeTag(tag);
  if (!wanted) return [];
  const filtered = notes.filter((note) => {
    var _a;
    const all = [...note.tags, ...getFrontmatterTags((_a = note.frontmatter) != null ? _a : {})];
    return all.some((candidate) => normalizeTag(candidate) === wanted);
  });
  return [...filtered].sort((a, b) => a.path.localeCompare(b.path));
}
function clampInstructions(text) {
  const cleaned = String(text != null ? text : "").trim();
  if (cleaned.length <= MAX_INSTRUCTIONS_CHARS) return cleaned;
  return cleaned.slice(0, MAX_INSTRUCTIONS_CHARS).trimEnd() + "\u2026";
}
async function buildBundle(source, request, settings, isPro) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const resolved = resolveBundleRequest(request, settings, isPro);
  const options = resolved.options;
  const requestedRoot = request.roots && request.roots[0] || request.folder || request.tag || "";
  if (!resolved.ok) {
    return {
      ...emptyResult(requestedRoot, options),
      code: resolved.code,
      message: (_b = BUNDLE_ERRORS[(_a = resolved.code) != null ? _a : ""]) != null ? _b : "This bundle request is not allowed on the current plan."
    };
  }
  const warnings = [...resolved.notes];
  const excluded = [];
  const missingLinks = [];
  const allNotes = source.listNotes();
  const filterConfig = {
    tags: parseListSetting(settings.extraPrivateTags),
    keys: parseListSetting(settings.extraPrivateKeys)
  };
  const explicitRoots = request.folder === void 0 && request.tag === void 0;
  let batchMode = "roots";
  let rootPaths = [];
  if (request.folder !== void 0) {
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
  } else if (request.tag !== void 0) {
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
    const requested = ((_c = request.roots) != null ? _c : []).map((root) => String(root != null ? root : "").trim()).filter(Boolean);
    if (requested.length === 0) {
      return {
        ...emptyResult("", options),
        code: "no_notes",
        message: BUNDLE_ERRORS.no_notes
      };
    }
    for (const raw of requested) {
      const found = (_d = findNoteByPath(allNotes, raw)) != null ? _d : resolveWikiLink(raw, allNotes, "");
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
        ...emptyResult((_e = requested[0]) != null ? _e : "", options),
        code: "root_not_found",
        message: BUNDLE_ERRORS.root_not_found
      };
    }
  }
  const noteByPath = /* @__PURE__ */ new Map();
  for (const note of allNotes) noteByPath.set(note.path.toLowerCase(), note);
  const infoByLowerPath = /* @__PURE__ */ new Map();
  for (const note of allNotes) infoByLowerPath.set(note.path.replace(/\\/g, "/").toLowerCase(), note);
  const visited = /* @__PURE__ */ new Set();
  const queued = /* @__PURE__ */ new Set();
  const queue = [];
  const pushQueue = (path, depth) => {
    const key = path.toLowerCase();
    if (visited.has(key) || queued.has(key)) return;
    queued.add(key);
    queue.push({ path, depth });
  };
  for (const path of rootPaths) pushQueue(path, 0);
  const included = [];
  let truncated = false;
  while (queue.length > 0) {
    const item = queue.shift();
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
    let raw;
    try {
      raw = await source.readNote(path);
    } catch (e) {
      excluded.push({ path, reason: "read_error" });
      continue;
    }
    const parsed = parseNote(raw);
    const tags = getAllNoteTags(parsed.fields, parsed.body);
    const fileName = (_f = path.split("/").pop()) != null ? _f : path;
    const basename = fileName.toLowerCase().endsWith(".md") ? fileName.slice(0, -3) : fileName;
    const info = {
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
  const instructionsRaw = options.includeInstructions ? clampInstructions(options.instructions || DEFAULT_INSTRUCTIONS) : "";
  const instructions = instructionsRaw || void 0;
  const generator = `VaultPack AI ${(_g = request.pluginVersion) != null ? _g : PLUGIN_VERSION}`;
  const generatedAt = ((_h = request.now) != null ? _h : /* @__PURE__ */ new Date()).toISOString();
  const base = {
    generator,
    rootTitle: included[0].info.title,
    rootPath: included[0].info.path,
    generatedAt,
    notes: formatNotes,
    instructions
  };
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
  const findings = detection.findings;
  const maskEntries = options.mask ? detection.entries : [];
  const masked = options.mask && detection.found;
  const bundledNotes = included.map((note) => ({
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
function bundleSummary(result) {
  const count = result.notes.length;
  return `${count} ${count === 1 ? "note" : "notes"} \xB7 ${formatTokensLabel(result.totalTokens)}`;
}

// src/license.ts
var LICENSE_MESSAGES = {
  none: "Pro is active.",
  missing_key: "Enter your Gumroad license key to activate Pro.",
  invalid_key: "That license key was not recognized for VaultPack Pro. Check the key on your Gumroad receipt and try again.",
  product_mismatch: "That license key belongs to a different product.",
  refunded: "This purchase was refunded, so Pro is no longer active.",
  disputed: "This purchase is under dispute, so Pro is locked.",
  chargebacked: "This purchase was charged back, so Pro is locked.",
  subscription_ended: "This membership has ended, so Pro is locked.",
  subscription_failed: "This membership could not be renewed, so Pro is locked.",
  subscription_cancelled: "This membership has been cancelled, so Pro is locked.",
  network_error: "Could not reach Gumroad to verify the license. Check your connection and try again.",
  server_error: "Gumroad could not verify the license right now. Try again in a moment.",
  invalid_response: "Gumroad returned an unexpected response. Try again in a moment.",
  offline_grace_expired: "Gumroad could not be reached for more than 7 days. Connect to the internet and verify again."
};
function createEmptyLicenseState() {
  return {
    key: "",
    status: "free",
    lastVerifiedAt: 0,
    lastAttemptAt: 0,
    email: "",
    purchaseId: "",
    productName: "",
    reason: "missing_key",
    message: LICENSE_MESSAGES.missing_key,
    offline: false
  };
}
function normalizeLicenseKey(key) {
  return String(key != null ? key : "").trim().toUpperCase();
}
function buildLicenseVerifyBody(key, productId) {
  return [
    `product_id=${encodeURIComponent(productId)}`,
    `license_key=${encodeURIComponent(normalizeLicenseKey(key))}`,
    "increment_uses_count=false"
  ].join("&");
}
function parseTime(value) {
  if (value === null || value === void 0 || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return value < 1e12 ? value * 1e3 : value;
  }
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}
function toResult(outcome, reason, now, httpStatus, extra = {}) {
  return {
    outcome,
    reason,
    checkedAt: now,
    email: "",
    purchaseId: "",
    productName: "",
    message: LICENSE_MESSAGES[reason],
    endsAt: null,
    httpStatus,
    ...extra
  };
}
function evaluateGumroadResponse(data, httpStatus, now, expectedProductId = GUMROAD_PRODUCT_ID) {
  var _a;
  if (httpStatus === 0) {
    return toResult("network_error", "network_error", now, 0);
  }
  if (httpStatus >= 500 || httpStatus === 429) {
    const extra = {};
    if (data && typeof data === "object") {
      const message = data.message;
      if (typeof message === "string" && message.trim()) extra.message = message.trim();
    }
    return toResult("server_error", "server_error", now, httpStatus, extra);
  }
  if (httpStatus === 404) {
    const message = data && typeof data === "object" && typeof data.message === "string" ? String(data.message) : "";
    return toResult("invalid_key", "invalid_key", now, httpStatus, message ? { message } : {});
  }
  if (httpStatus >= 400) {
    return toResult("invalid_key", "invalid_key", now, httpStatus);
  }
  if (!data || typeof data !== "object") {
    return toResult("invalid_response", "invalid_response", now, httpStatus);
  }
  const payload = data;
  if (payload.success !== true) {
    if (typeof payload.message === "string" && payload.message.trim().toLowerCase().includes("does not exist")) {
      return toResult("invalid_key", "invalid_key", now, httpStatus);
    }
    if (payload.message !== void 0) {
      return toResult("invalid_key", "invalid_key", now, httpStatus, {
        message: String(payload.message)
      });
    }
    return toResult("invalid_response", "invalid_response", now, httpStatus);
  }
  const purchase = payload.purchase;
  if (!purchase || typeof purchase !== "object") {
    return toResult("invalid_response", "invalid_response", now, httpStatus);
  }
  const purchaseProductId = typeof purchase.product_id === "string" ? purchase.product_id.trim() : "";
  if (expectedProductId && purchaseProductId && purchaseProductId !== expectedProductId) {
    return toResult("invalid_key", "product_mismatch", now, httpStatus);
  }
  const baseExtra = {
    email: typeof purchase.email === "string" ? purchase.email.trim() : "",
    purchaseId: purchase.id !== void 0 && purchase.id !== null ? String(purchase.id) : "",
    productName: typeof purchase.product_name === "string" ? purchase.product_name.trim() : ""
  };
  if (purchase.refunded === true || purchase.refunded && typeof purchase.refunded === "string" && purchase.refunded !== "false") {
    return toResult("revoked", "refunded", now, httpStatus, baseExtra);
  }
  if (purchase.disputed === true) {
    return toResult("revoked", "disputed", now, httpStatus, baseExtra);
  }
  if (purchase.chargebacked === true) {
    return toResult("revoked", "chargebacked", now, httpStatus, baseExtra);
  }
  const endedAt = parseTime(purchase.subscription_ended_at);
  if (endedAt !== null && endedAt <= now) {
    return toResult("revoked", "subscription_ended", now, httpStatus, baseExtra);
  }
  const failedAt = parseTime(purchase.subscription_failed_at);
  if (failedAt !== null && failedAt <= now) {
    return toResult("revoked", "subscription_failed", now, httpStatus, baseExtra);
  }
  const cancelledAt = parseTime(purchase.subscription_cancelled_at);
  if (cancelledAt !== null && cancelledAt <= now) {
    return toResult("revoked", "subscription_cancelled", now, httpStatus, baseExtra);
  }
  const futureEnd = (_a = [endedAt, cancelledAt].filter((value) => value !== null && value > now).sort((a, b) => a - b)[0]) != null ? _a : null;
  return toResult("active", "none", now, httpStatus, {
    ...baseExtra,
    endsAt: futureEnd
  });
}
async function verifyGumroadLicense(key, fetcher, now, options = {}) {
  var _a, _b;
  const normalizedKey = normalizeLicenseKey(key);
  if (!normalizedKey) {
    return toResult("missing_key", "missing_key", now, 0);
  }
  const productId = (_a = options.productId) != null ? _a : GUMROAD_PRODUCT_ID;
  const verifyUrl = (_b = options.verifyUrl) != null ? _b : GUMROAD_VERIFY_URL;
  const request = {
    url: verifyUrl,
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: buildLicenseVerifyBody(normalizedKey, productId)
  };
  let response;
  try {
    response = await fetcher(request);
  } catch (e) {
    return toResult("network_error", "network_error", now, 0);
  }
  if (!response || typeof response.status !== "number" || response.status === 0) {
    return toResult("network_error", "network_error", now, 0);
  }
  let data = response.json;
  if (data === void 0 && typeof response.text === "string" && response.text.trim()) {
    try {
      data = JSON.parse(response.text);
    } catch (e) {
      data = void 0;
    }
  }
  if (response.status >= 500 || response.status === 429) {
    return evaluateGumroadResponse(data, response.status, now, productId);
  }
  if (response.status === 200 && data === void 0) {
    return toResult("invalid_response", "invalid_response", now, response.status);
  }
  return evaluateGumroadResponse(data, response.status, now, productId);
}
function applyLicenseVerification(previous, key, result, now) {
  const prev = previous != null ? previous : createEmptyLicenseState();
  const normalizedKey = normalizeLicenseKey(key);
  if (!normalizedKey) {
    return {
      ...createEmptyLicenseState(),
      lastAttemptAt: now
    };
  }
  if (result.outcome === "active") {
    return {
      key: normalizedKey,
      status: "active",
      lastVerifiedAt: result.checkedAt || now,
      lastAttemptAt: now,
      email: result.email || prev.email || "",
      purchaseId: result.purchaseId || prev.purchaseId || "",
      productName: result.productName || prev.productName || "",
      reason: "none",
      message: LICENSE_MESSAGES.none,
      offline: false
    };
  }
  const sameKey = prev.key === normalizedKey;
  if (result.outcome === "network_error" || result.outcome === "server_error") {
    const withinGrace = sameKey && prev.status === "active" && prev.lastVerifiedAt > 0 && now - prev.lastVerifiedAt <= OFFLINE_GRACE_MS;
    if (withinGrace) {
      return {
        ...prev,
        key: normalizedKey,
        status: "active",
        lastAttemptAt: now,
        offline: true,
        reason: result.reason,
        message: result.outcome === "network_error" ? "Could not reach Gumroad. Pro stays active during the 7-day offline grace period." : "Gumroad could not verify the license right now. Pro stays active during the 7-day offline grace period."
      };
    }
    const expiredGrace = sameKey && prev.status === "active" && prev.lastVerifiedAt > 0 && now - prev.lastVerifiedAt > OFFLINE_GRACE_MS;
    return {
      key: normalizedKey,
      status: "free",
      lastVerifiedAt: sameKey ? prev.lastVerifiedAt : 0,
      lastAttemptAt: now,
      email: "",
      purchaseId: "",
      productName: "",
      offline: false,
      reason: expiredGrace ? "offline_grace_expired" : result.reason,
      message: expiredGrace ? LICENSE_MESSAGES.offline_grace_expired : result.message
    };
  }
  return {
    key: normalizedKey,
    status: "free",
    lastVerifiedAt: sameKey ? prev.lastVerifiedAt : 0,
    lastAttemptAt: now,
    email: "",
    purchaseId: "",
    productName: "",
    offline: false,
    reason: result.reason,
    message: result.message
  };
}
function isLicenseActive(state, now) {
  if (!state || state.status !== "active") return false;
  if (!state.lastVerifiedAt || state.lastVerifiedAt <= 0) return false;
  return now - state.lastVerifiedAt <= OFFLINE_GRACE_MS;
}
function licenseGraceUntil(state) {
  if (!state.lastVerifiedAt) return 0;
  return state.lastVerifiedAt + OFFLINE_GRACE_MS;
}
function shouldReverify(state, now, intervalMs = REVERIFY_INTERVAL_MS) {
  if (!state) return false;
  if (!normalizeLicenseKey(state.key)) return false;
  if (!state.lastAttemptAt) return true;
  return now - state.lastAttemptAt >= intervalMs;
}
function describeLicenseState(state, now) {
  if (!state || !normalizeLicenseKey(state.key)) {
    return "Free \u2014 no license key saved.";
  }
  if (isLicenseActive(state, now)) {
    const who = state.email ? ` (${state.email})` : "";
    if (state.offline) {
      const until = new Date(licenseGraceUntil(state)).toISOString().slice(0, 10);
      return `Pro active \u2014 offline grace until ${until}. Reconnect to verify.`;
    }
    return `Pro active${who}. Lifetime license.`;
  }
  if (state.status === "active") {
    return `Free \u2014 offline grace expired. ${LICENSE_MESSAGES.offline_grace_expired}`;
  }
  return `Free \u2014 ${state.message || LICENSE_MESSAGES[state.reason] || LICENSE_MESSAGES.invalid_key}`;
}

// src/settings.ts
var DEFAULT_SETTINGS = {
  license: createEmptyLicenseState(),
  defaultDepth: DEFAULT_DEPTH,
  maxNotes: DEFAULT_MAX_NOTES,
  defaultFormat: DEFAULT_FORMAT,
  maskByDefault: false,
  includeFrontmatter: false,
  includeInstructions: true,
  instructions: DEFAULT_INSTRUCTIONS,
  extraPrivateTags: "",
  extraPrivateKeys: "",
  maskSessions: [],
  openBundleModal: true
};
function sanitizeLicenseState(raw) {
  const empty = createEmptyLicenseState();
  if (!raw || typeof raw !== "object") return empty;
  const value = raw;
  const status = value.status === "active" ? "active" : "free";
  return {
    key: typeof value.key === "string" ? value.key : "",
    status,
    lastVerifiedAt: typeof value.lastVerifiedAt === "number" && Number.isFinite(value.lastVerifiedAt) ? value.lastVerifiedAt : 0,
    lastAttemptAt: typeof value.lastAttemptAt === "number" && Number.isFinite(value.lastAttemptAt) ? value.lastAttemptAt : 0,
    email: typeof value.email === "string" ? value.email : "",
    purchaseId: typeof value.purchaseId === "string" ? value.purchaseId : "",
    productName: typeof value.productName === "string" ? value.productName : "",
    reason: typeof value.reason === "string" ? value.reason : empty.reason,
    message: typeof value.message === "string" ? value.message : empty.message,
    offline: value.offline === true
  };
}
function sanitizeEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const entries = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item;
    if (typeof entry.token !== "string" || typeof entry.original !== "string") continue;
    entries.push({
      token: entry.token,
      type: typeof entry.type === "string" ? entry.type : "SECRET",
      original: entry.original
    });
  }
  return entries;
}
function sanitizeSessions(raw) {
  if (!Array.isArray(raw)) return [];
  const sessions = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = item;
    if (typeof value.id !== "string" || !value.id) continue;
    sessions.push({
      id: value.id,
      createdAt: typeof value.createdAt === "number" && Number.isFinite(value.createdAt) ? value.createdAt : 0,
      rootTitle: typeof value.rootTitle === "string" ? value.rootTitle : "",
      rootPath: typeof value.rootPath === "string" ? value.rootPath : "",
      entries: sanitizeEntries(value.entries)
    });
    if (sessions.length >= MAX_MASK_SESSIONS) break;
  }
  return sessions;
}
function mergeSettings(raw) {
  const loaded = raw && typeof raw === "object" ? raw : {};
  const format = typeof loaded.defaultFormat === "string" && OUTPUT_FORMATS.includes(loaded.defaultFormat) ? loaded.defaultFormat : DEFAULT_SETTINGS.defaultFormat;
  const depth = typeof loaded.defaultDepth === "number" && Number.isFinite(loaded.defaultDepth) ? Math.min(5, Math.max(0, Math.round(loaded.defaultDepth))) : DEFAULT_SETTINGS.defaultDepth;
  const maxNotes = typeof loaded.maxNotes === "number" && Number.isFinite(loaded.maxNotes) ? Math.min(200, Math.max(1, Math.round(loaded.maxNotes))) : DEFAULT_SETTINGS.maxNotes;
  return {
    license: sanitizeLicenseState(loaded.license),
    defaultDepth: depth,
    maxNotes,
    defaultFormat: format,
    maskByDefault: loaded.maskByDefault === true,
    includeFrontmatter: loaded.includeFrontmatter === true,
    includeInstructions: loaded.includeInstructions !== false,
    instructions: typeof loaded.instructions === "string" ? loaded.instructions : DEFAULT_SETTINGS.instructions,
    extraPrivateTags: typeof loaded.extraPrivateTags === "string" ? loaded.extraPrivateTags : "",
    extraPrivateKeys: typeof loaded.extraPrivateKeys === "string" ? loaded.extraPrivateKeys : "",
    maskSessions: sanitizeSessions(loaded.maskSessions),
    openBundleModal: loaded.openBundleModal !== false
  };
}
function addMaskSession(sessions, session) {
  const filtered = sessions.filter((item) => item.id !== session.id);
  return [session, ...filtered].slice(0, MAX_MASK_SESSIONS);
}
function makeMaskSessionId(now, suffix = 0) {
  const base = Math.max(0, Math.round(now)).toString(36);
  return `mask-${base}${suffix > 0 ? `-${suffix}` : ""}`;
}

// src/ui/modals.ts
var import_obsidian = require("obsidian");
function formatCounts(items) {
  return items.map(({ type, count }) => `${maskTypeLabel(type)} \xD7${count}`).join(", ");
}
var BundleModal = class extends import_obsidian.Modal {
  constructor(plugin, request) {
    super(plugin.app);
    this.result = null;
    this.rebuilding = false;
    this.progressEl = null;
    this.summaryEl = null;
    this.noticeEl = null;
    this.warningEl = null;
    this.previewEl = null;
    this.copyButton = null;
    this.depthSelect = null;
    this.maxNotesInput = null;
    this.formatSelect = null;
    this.maskToggle = null;
    this.plugin = plugin;
    this.request = request;
  }
  onOpen() {
    const { contentEl, titleEl } = this;
    titleEl.setText("Bundle notes for AI");
    contentEl.addClass("vaultpack-modal");
    this.summaryEl = contentEl.createDiv({ cls: "vaultpack-summary" });
    this.summaryEl.setText("Building bundle\u2026");
    this.noticeEl = contentEl.createDiv({ cls: "vaultpack-notice" });
    this.noticeEl.hide();
    this.warningEl = contentEl.createDiv({ cls: "vaultpack-warning" });
    this.warningEl.hide();
    const isPro = this.plugin.isPro();
    if (isPro) {
      this.buildProControls(contentEl);
    } else {
      const freeHint = contentEl.createDiv({ cls: "vaultpack-upgrade-note" });
      freeHint.createSpan({
        text: `Free: current note + 1-level wiki links, up to 5 notes, ChatGPT Markdown output, token estimate and sensitive-data warning. Pro (${PRO_PRICE_LABEL}) adds automatic masking, unmasking, unlimited depth, folder/tag batch bundles, Claude XML/JSON presets and custom privacy filters.`
      });
      const buy = freeHint.createEl("button", { text: `Buy VaultPack Pro \u2014 ${PRO_PRICE_LABEL}` });
      buy.addEventListener("click", () => this.plugin.openGumroad());
    }
    this.previewEl = contentEl.createEl("textarea", {
      cls: "vaultpack-preview",
      attr: {
        readonly: "readonly",
        rows: "14",
        spellcheck: "false",
        "aria-label": "Bundle preview"
      }
    });
    const buttonRow = contentEl.createDiv({ cls: "vaultpack-modal-buttons" });
    this.copyButton = buttonRow.createEl("button", { text: "Copy bundle", cls: "mod-cta" });
    this.copyButton.addEventListener("click", () => void this.copyBundle());
    const closeButton = buttonRow.createEl("button", { text: "Close" });
    closeButton.addEventListener("click", () => this.close());
    this.progressEl = contentEl.createDiv({ cls: "vaultpack-progress" });
    void this.rebuild();
  }
  buildProControls(container) {
    var _a, _b, _c, _d, _e, _f, _g;
    const settings = this.plugin.settings;
    const row = container.createDiv({ cls: "vaultpack-controls" });
    const depthWrap = row.createDiv({ cls: "vaultpack-control" });
    depthWrap.createEl("label", { text: "Link depth" });
    const depthSelect = depthWrap.createEl("select", { attr: { "aria-label": "Link depth" } });
    for (let depth = 0; depth <= 5; depth += 1) {
      const label = depth === 0 ? "0 \u2014 current note only" : `${depth} ${depth === 1 ? "level" : "levels"}`;
      depthSelect.createEl("option", { text: label, value: String(depth) });
    }
    depthSelect.value = String((_b = (_a = this.request.depth) != null ? _a : settings.defaultDepth) != null ? _b : 1);
    depthSelect.addEventListener("change", () => void this.rebuild());
    this.depthSelect = depthSelect;
    const maxWrap = row.createDiv({ cls: "vaultpack-control" });
    maxWrap.createEl("label", { text: "Max notes" });
    const maxNotes = maxWrap.createEl("input", {
      type: "number",
      attr: { min: "1", max: "200", step: "1", "aria-label": "Max notes" }
    });
    maxNotes.value = String((_d = (_c = this.request.maxNotes) != null ? _c : settings.maxNotes) != null ? _d : 30);
    maxNotes.addEventListener("change", () => void this.rebuild());
    this.maxNotesInput = maxNotes;
    const formatWrap = row.createDiv({ cls: "vaultpack-control" });
    formatWrap.createEl("label", { text: "Output preset" });
    const formatSelect = formatWrap.createEl("select", { attr: { "aria-label": "Output preset" } });
    for (const format of OUTPUT_FORMATS) {
      formatSelect.createEl("option", { text: FORMAT_LABELS[format], value: format });
    }
    formatSelect.value = (_f = (_e = this.request.format) != null ? _e : settings.defaultFormat) != null ? _f : "markdown";
    formatSelect.addEventListener("change", () => void this.rebuild());
    this.formatSelect = formatSelect;
    const maskWrap = row.createDiv({ cls: "vaultpack-control vaultpack-control-check" });
    const maskToggle = maskWrap.createEl("input", { type: "checkbox", attr: { "aria-label": "Mask sensitive data" } });
    maskToggle.checked = (_g = this.request.mask) != null ? _g : settings.maskByDefault === true;
    maskToggle.addEventListener("change", () => void this.rebuild());
    maskWrap.createSpan({ text: " Mask sensitive data" });
    this.maskToggle = maskToggle;
  }
  currentOverrides() {
    const overrides = {};
    if (this.depthSelect) overrides.depth = Number(this.depthSelect.value);
    if (this.maxNotesInput) overrides.maxNotes = Number(this.maxNotesInput.value);
    if (this.formatSelect) overrides.format = this.formatSelect.value;
    if (this.maskToggle) overrides.mask = this.maskToggle.checked;
    return overrides;
  }
  async rebuild() {
    if (this.rebuilding) return;
    this.rebuilding = true;
    if (this.progressEl) this.progressEl.setText("Building\u2026");
    if (this.copyButton) this.copyButton.disabled = true;
    try {
      const merged = { ...this.request, ...this.currentOverrides() };
      const result = await this.plugin.bundle(merged);
      this.result = result;
      this.render();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (this.summaryEl) this.summaryEl.setText("Bundle failed.");
      if (this.noticeEl) {
        this.noticeEl.setText(`VaultPack could not build the bundle: ${message}`);
        this.noticeEl.show();
      }
    } finally {
      this.rebuilding = false;
      if (this.progressEl) this.progressEl.setText("");
      if (this.copyButton) this.copyButton.disabled = !this.result || !this.result.ok;
    }
  }
  render() {
    const result = this.result;
    if (!result) return;
    if (!result.ok) {
      if (this.summaryEl) this.summaryEl.setText("Nothing was bundled.");
      if (this.noticeEl) {
        this.noticeEl.setText(result.message || "This bundle could not be created.");
        this.noticeEl.show();
      }
      if (this.previewEl) this.previewEl.value = "";
      if (this.warningEl) this.warningEl.hide();
      return;
    }
    if (this.summaryEl) {
      this.summaryEl.setText(`${result.rootTitle} \xB7 ${bundleSummary(result)} \xB7 ${FORMAT_LABELS[result.format]}`);
    }
    if (this.noticeEl) {
      if (result.warnings.length > 0) {
        this.noticeEl.setText(result.warnings.join(" "));
        this.noticeEl.show();
      } else {
        this.noticeEl.hide();
      }
    }
    if (this.warningEl) {
      this.warningEl.empty();
      if (result.findings.length > 0) {
        this.warningEl.show();
        const counts = summarizeFindings(result.findings);
        const summary = this.warningEl.createDiv({ cls: "vaultpack-warning-title" });
        if (result.masked) {
          summary.setText(`Masked ${result.maskEntries.length} unique sensitive values (${result.findings.length} occurrences): ${formatCounts(counts)}`);
        } else {
          summary.setText(`Sensitive data detected (${formatCounts(counts)}) \u2014 NOT masked in this bundle.`);
          this.warningEl.createDiv({
            cls: "vaultpack-warning-body",
            text: `Automatic masking ([EMAIL_1], [API_KEY_1], ...) and reply unmasking are a VaultPack Pro feature (${PRO_PRICE_LABEL}). Review the preview before pasting it into an AI chat, or upgrade to Pro to mask in one click.`
          });
          const buy = this.warningEl.createEl("button", { text: `Buy VaultPack Pro \u2014 ${PRO_PRICE_LABEL}` });
          buy.addEventListener("click", () => this.plugin.openGumroad());
        }
        if (result.masked && result.maskEntries.length > 0) {
          const list = this.warningEl.createEl("ul", { cls: "vaultpack-mask-list" });
          for (const entry of result.maskEntries) {
            list.createEl("li", {
              text: `${entry.token} \u2190 ${redactedPreview(entry.original)}`
            });
          }
          this.warningEl.createDiv({
            cls: "vaultpack-warning-body",
            text: "The masking map is saved when you copy this bundle. Paste the AI reply into VaultPack: Unmask AI reply to restore the original values."
          });
        }
      } else {
        this.warningEl.hide();
      }
    }
    if (this.previewEl) this.previewEl.value = result.text;
    if (this.progressEl) {
      const parts = [];
      if (result.missingLinks.length > 0) {
        parts.push(`Missing links: ${result.missingLinks.join(", ")}`);
      }
      if (result.excluded.length > 0) {
        parts.push(`Skipped ${result.excluded.length} note(s) (${result.excluded[0].reason}${result.excluded.length > 1 ? ", \u2026" : ""}).`);
      }
      parts.push(`Estimated cost: ~${formatTokenCount(result.totalTokens)} tokens`);
      this.progressEl.setText(parts.join(" \xB7 "));
    }
  }
  async copyBundle() {
    const result = this.result;
    if (!result || !result.ok) return;
    try {
      await navigator.clipboard.writeText(result.text);
    } catch (e) {
      if (this.noticeEl) {
        this.noticeEl.setText("Could not access the clipboard. Select the preview text and copy it manually.");
        this.noticeEl.show();
      }
      return;
    }
    if (result.masked && result.maskEntries.length > 0) {
      await this.plugin.rememberMaskSession(result);
    }
    if (result.findings.length > 0 && !result.masked) {
      new import_obsidian.Notice(
        `VaultPack: copied ${bundleSummary(result)} \u2014 warning: ${result.findings.length} sensitive item(s) were NOT masked.`
      );
    } else if (result.masked) {
      new import_obsidian.Notice(`VaultPack: copied masked bundle (${bundleSummary(result)}).`);
    } else {
      new import_obsidian.Notice(`VaultPack: copied bundle (${bundleSummary(result)}).`);
    }
  }
  onClose() {
    this.contentEl.empty();
  }
};
var BatchBundleModal = class extends import_obsidian.Modal {
  constructor(plugin, mode) {
    super(plugin.app);
    this.plugin = plugin;
    this.mode = mode;
  }
  onOpen() {
    const { contentEl, titleEl } = this;
    titleEl.setText(this.mode === "folder" ? "Bundle a folder for AI" : "Bundle a tag for AI");
    contentEl.addClass("vaultpack-modal");
    if (!this.plugin.isPro()) {
      const note = contentEl.createDiv({ cls: "vaultpack-upgrade-note" });
      note.createSpan({
        text: `Folder and tag batch bundles are a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license). Free bundles the current note and its 1-level links (up to 5 notes).`
      });
      const buy = note.createEl("button", { text: `Buy VaultPack Pro \u2014 ${PRO_PRICE_LABEL}` });
      buy.addEventListener("click", () => this.plugin.openGumroad());
      const close = contentEl.createEl("button", { text: "Close" });
      close.addEventListener("click", () => this.close());
      return;
    }
    const notes = this.plugin.getVaultSource().listNotes();
    const select = contentEl.createEl("select", { cls: "vaultpack-batch-select" });
    if (this.mode === "folder") {
      const folders = /* @__PURE__ */ new Set();
      folders.add("");
      for (const note of notes) {
        const parts = note.path.split("/");
        parts.pop();
        let current = "";
        for (const part of parts) {
          current = current ? `${current}/${part}` : part;
          folders.add(current);
        }
      }
      const sorted = [...folders].sort((a, b) => a === "" ? -1 : b === "" ? 1 : a.localeCompare(b));
      for (const folder of sorted) {
        select.createEl("option", { text: folder === "" ? "(vault root)" : folder, value: folder });
      }
    } else {
      const tagMap = /* @__PURE__ */ new Map();
      for (const note of notes) {
        for (const tag of note.tags) {
          const key = tag.toLowerCase();
          if (!tagMap.has(key)) tagMap.set(key, tag);
        }
      }
      const tags = [...tagMap.values()].sort((a, b) => a.localeCompare(b));
      if (tags.length === 0) {
        contentEl.createDiv({ text: "No tags were found in this vault." });
        const close = contentEl.createEl("button", { text: "Close" });
        close.addEventListener("click", () => this.close());
        return;
      }
      for (const tag of tags) select.createEl("option", { text: `#${tag}`, value: tag });
    }
    const info = contentEl.createDiv({ cls: "vaultpack-modal-desc" });
    const updateInfo = () => {
      const value = select.value;
      const count = this.mode === "folder" ? listNotesByFolder(notes, value).length : listNotesByTag(notes, value).length;
      info.setText(`${count} note(s) found. Notes tagged #private or marked private in frontmatter are excluded.`);
    };
    updateInfo();
    select.addEventListener("change", updateInfo);
    const buttons = contentEl.createDiv({ cls: "vaultpack-modal-buttons" });
    const build = buttons.createEl("button", { text: "Build bundle", cls: "mod-cta" });
    const cancel = buttons.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
    build.addEventListener("click", () => {
      const value = select.value;
      const request = this.mode === "folder" ? { folder: value } : { tag: value };
      this.close();
      new BundleModal(this.plugin, request).open();
    });
  }
  onClose() {
    this.contentEl.empty();
  }
};
var UnmaskModal = class extends import_obsidian.Modal {
  constructor(plugin) {
    super(plugin.app);
    this.sessionSelect = null;
    this.inputEl = null;
    this.outputEl = null;
    this.statusEl = null;
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl, titleEl } = this;
    titleEl.setText("Unmask AI reply");
    contentEl.addClass("vaultpack-modal");
    if (!this.plugin.isPro()) {
      const note = contentEl.createDiv({ cls: "vaultpack-upgrade-note" });
      note.createSpan({
        text: `Unmasking AI replies is a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license).`
      });
      const buy = note.createEl("button", { text: `Buy VaultPack Pro \u2014 ${PRO_PRICE_LABEL}` });
      buy.addEventListener("click", () => this.plugin.openGumroad());
      const close2 = contentEl.createEl("button", { text: "Close" });
      close2.addEventListener("click", () => this.close());
      return;
    }
    const sessions = this.plugin.settings.maskSessions;
    if (sessions.length === 0) {
      contentEl.createDiv({
        cls: "vaultpack-modal-desc",
        text: "No masking session is stored yet. Bundle a note with \u201CMask sensitive data\u201D on, copy the bundle, then paste the AI reply here."
      });
      const close2 = contentEl.createEl("button", { text: "Close" });
      close2.addEventListener("click", () => this.close());
      return;
    }
    contentEl.createEl("p", {
      cls: "vaultpack-modal-desc",
      text: "Paste the AI reply below. Placeholders like [EMAIL_1] are replaced with the original values from the chosen masking session."
    });
    this.sessionSelect = contentEl.createEl("select", { cls: "vaultpack-session-select" });
    for (const session of sessions) {
      const when = new Date(session.createdAt).toLocaleString();
      this.sessionSelect.createEl("option", {
        text: `${when} \u2014 ${session.rootTitle || session.rootPath} (${session.entries.length} masked)`,
        value: session.id
      });
    }
    this.inputEl = contentEl.createEl("textarea", {
      cls: "vaultpack-unmask-input",
      attr: { rows: "8", placeholder: "Paste the AI reply here\u2026", spellcheck: "false" }
    });
    const buttons = contentEl.createDiv({ cls: "vaultpack-modal-buttons" });
    const unmask = buttons.createEl("button", { text: "Unmask", cls: "mod-cta" });
    const close = buttons.createEl("button", { text: "Close" });
    close.addEventListener("click", () => this.close());
    unmask.addEventListener("click", () => void this.runUnmask());
    this.statusEl = contentEl.createDiv({ cls: "vaultpack-progress" });
    this.outputEl = contentEl.createEl("textarea", {
      cls: "vaultpack-unmask-output",
      attr: { readonly: "readonly", rows: "8", placeholder: "Unmasked reply appears here", spellcheck: "false" }
    });
    const copy = contentEl.createEl("button", { text: "Copy unmasked reply" });
    copy.addEventListener("click", () => {
      void this.copyUnmasked();
    });
  }
  async copyUnmasked() {
    if (!this.outputEl || !this.outputEl.value) return;
    try {
      await navigator.clipboard.writeText(this.outputEl.value);
      new import_obsidian.Notice("VaultPack: copied the unmasked reply.");
    } catch (e) {
      if (this.statusEl) this.statusEl.setText("Could not access the clipboard. Select the output text and copy it manually.");
    }
  }
  async runUnmask() {
    if (!this.inputEl || !this.outputEl || !this.sessionSelect) return;
    const session = this.plugin.settings.maskSessions.find((item) => {
      var _a;
      return item.id === ((_a = this.sessionSelect) == null ? void 0 : _a.value);
    });
    if (!session) {
      if (this.statusEl) this.statusEl.setText("Select a masking session.");
      return;
    }
    const result = unmaskText(this.inputEl.value, session.entries);
    this.outputEl.value = result.text;
    if (this.statusEl) {
      const parts = [`Replaced ${result.replaced} placeholder(s).`];
      if (result.unmatched.length > 0) {
        parts.push(`No stored value for: ${result.unmatched.join(", ")}`);
      }
      this.statusEl.setText(parts.join(" "));
    }
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/ui/settings-tab.ts
var import_obsidian2 = require("obsidian");
function depthOptions() {
  const options = {};
  for (let depth = 0; depth <= 5; depth += 1) {
    options[String(depth)] = depth === 0 ? "0 \u2014 current note only" : `${depth} ${depth === 1 ? "level" : "levels"}`;
  }
  return options;
}
function formatOptions() {
  const options = {};
  for (const format of OUTPUT_FORMATS) options[format] = FORMAT_LABELS[format];
  return options;
}
var VaultPackSettingTab = class extends import_obsidian2.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  refreshDeclarative() {
    const tab = this;
    if (typeof tab.update === "function") tab.update();
    else this.display();
  }
  getControlValue(key) {
    var _a, _b, _c;
    const s = this.plugin.settings;
    switch (key) {
      case "licenseKey":
        return s.license.key;
      case "defaultDepth":
        return String((_a = s.defaultDepth) != null ? _a : 1);
      case "maxNotes":
        return String((_b = s.maxNotes) != null ? _b : DEFAULT_MAX_NOTES);
      case "defaultFormat":
        return (_c = s.defaultFormat) != null ? _c : "markdown";
      case "maskByDefault":
        return s.maskByDefault === true;
      case "includeFrontmatter":
        return s.includeFrontmatter === true;
      case "includeInstructions":
        return s.includeInstructions !== false;
      case "instructions":
        return s.instructions;
      case "extraPrivateTags":
        return s.extraPrivateTags;
      case "extraPrivateKeys":
        return s.extraPrivateKeys;
      default:
        return void 0;
    }
  }
  async setControlValue(key, value) {
    const s = this.plugin.settings;
    switch (key) {
      case "licenseKey":
        s.license.key = String(value != null ? value : "").trim();
        break;
      case "defaultDepth": {
        const depth = Number(value);
        if (Number.isFinite(depth)) s.defaultDepth = Math.min(5, Math.max(0, Math.round(depth)));
        break;
      }
      case "maxNotes": {
        const maxNotes = Number(String(value != null ? value : "").replace(/[^0-9]/g, ""));
        if (Number.isFinite(maxNotes) && maxNotes > 0) s.maxNotes = Math.min(200, Math.max(1, Math.round(maxNotes)));
        break;
      }
      case "defaultFormat": {
        const format = String(value != null ? value : "");
        if (OUTPUT_FORMATS.includes(format)) {
          s.defaultFormat = format;
        }
        break;
      }
      case "maskByDefault":
        s.maskByDefault = value === true;
        break;
      case "includeFrontmatter":
        s.includeFrontmatter = value === true;
        break;
      case "includeInstructions":
        s.includeInstructions = value !== false;
        break;
      case "instructions":
        s.instructions = String(value != null ? value : "");
        break;
      case "extraPrivateTags":
        s.extraPrivateTags = String(value != null ? value : "");
        break;
      case "extraPrivateKeys":
        s.extraPrivateKeys = String(value != null ? value : "");
        break;
      default:
        break;
    }
    await this.plugin.saveSettings();
    const tab = this;
    if (typeof tab.refreshDomState === "function") tab.refreshDomState();
  }
  maskingHistorySummary() {
    const sessions = this.plugin.settings.maskSessions;
    if (sessions.length === 0) return "No masking sessions are stored.";
    const latest = sessions[0];
    const types = summarizeMaskEntries(latest.entries).map((item) => `${maskTypeLabel(item.type)} \xD7${item.count}`).join(", ");
    return `${sessions.length} session(s) stored locally (latest: ${latest.rootTitle || latest.rootPath} \u2014 ${latest.entries.length} masked value(s): ${types}).`;
  }
  /**
   * Declarative settings definitions (Obsidian 1.13+): indexed by settings
   * search and rendered without the legacy display() fallback below.
   */
  getSettingDefinitions() {
    const plugin = this.plugin;
    const settings = plugin.settings;
    const isPro = plugin.isPro();
    const now = Date.now();
    const proDisabled = () => !plugin.isPro();
    return [
      {
        type: "group",
        heading: "License",
        items: [
          {
            name: "License status",
            desc: describeLicenseState(settings.license, now)
          },
          {
            name: "Verify license now",
            desc: "Check your saved license key with Gumroad.",
            action: () => {
              void plugin.verifyLicense(true);
            }
          },
          {
            name: `Buy VaultPack Pro \u2014 ${PRO_PRICE_LABEL}`,
            desc: "Opens the Gumroad checkout page in your browser.",
            action: () => plugin.openGumroad()
          },
          {
            name: "License key",
            desc: `Paste the license key from your Gumroad receipt. VaultPack Pro is a ${PRO_PRICE_LABEL} lifetime license.`,
            control: {
              type: "text",
              key: "licenseKey",
              placeholder: "XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX",
              defaultValue: ""
            }
          },
          {
            name: "Offline grace",
            desc: "A verified Pro license is cached for 7 days offline. If Gumroad cannot be reached, Pro stays active during that grace period; refunded, disputed or charged-back purchases lock immediately."
          }
        ]
      },
      {
        type: "group",
        heading: "Bundle",
        items: [
          {
            name: "Default link depth",
            desc: isPro ? "How many levels of [[wiki links]] to follow from the note. 0 = only the current note." : "Free bundles the current note and its 1-level wiki links. Deeper link levels are a Pro feature.",
            control: {
              type: "dropdown",
              key: "defaultDepth",
              options: depthOptions(),
              defaultValue: "1",
              disabled: proDisabled
            }
          },
          {
            name: "Max notes per bundle",
            desc: isPro ? "Upper limit of notes included in one bundle (1\u2013200)." : "Free bundles up to 5 notes. Larger bundles are a Pro feature.",
            control: {
              type: "text",
              key: "maxNotes",
              placeholder: String(DEFAULT_MAX_NOTES),
              defaultValue: String(DEFAULT_MAX_NOTES),
              disabled: proDisabled
            }
          },
          {
            name: "Default output preset",
            desc: isPro ? "Markdown for ChatGPT, XML for Claude, or JSON for apps and scripts." : "Free uses ChatGPT Markdown. Claude XML and JSON presets are a Pro feature.",
            control: {
              type: "dropdown",
              key: "defaultFormat",
              options: formatOptions(),
              defaultValue: "markdown",
              disabled: proDisabled
            }
          },
          {
            name: "Mask sensitive data by default",
            desc: isPro ? "Replace emails, API keys, phone numbers, card numbers and other secrets with [TYPE_n] placeholders before the bundle is copied." : "Automatic masking is a Pro feature. Free still detects and warns about sensitive data.",
            control: {
              type: "toggle",
              key: "maskByDefault",
              defaultValue: false,
              disabled: proDisabled
            }
          },
          {
            name: "Include YAML frontmatter in note content",
            desc: "Off: frontmatter is omitted from each note body (title, path and tags are still listed in the bundle header).",
            control: {
              type: "toggle",
              key: "includeFrontmatter",
              defaultValue: false
            }
          },
          {
            name: "Include instructions header",
            desc: "Add an instructions section at the top of the bundle for the AI model.",
            control: {
              type: "toggle",
              key: "includeInstructions",
              defaultValue: true
            }
          },
          {
            name: "Custom instructions",
            desc: isPro ? "Text placed in the bundle's instructions header (up to 2,000 characters)." : "Custom instructions are a Pro feature. Free uses the default instructions text.",
            control: {
              type: "textarea",
              key: "instructions",
              rows: 3,
              defaultValue: "",
              disabled: proDisabled
            }
          }
        ]
      },
      {
        type: "group",
        heading: "Privacy filter",
        items: [
          {
            name: "Built-in private filter",
            desc: "Always on: notes with a #private tag or private: true / ai_exclude: true / exclude_from_ai: true / ai: false / exclude: true in frontmatter are never bundled, on Free and Pro."
          },
          {
            name: "Additional private tags",
            desc: isPro ? "Comma or newline separated tags (without #) that are treated like #private." : "Custom exclusion tags are a Pro feature.",
            control: {
              type: "textarea",
              key: "extraPrivateTags",
              rows: 2,
              placeholder: "secret, work/client",
              defaultValue: "",
              disabled: proDisabled
            }
          },
          {
            name: "Additional private frontmatter keys",
            desc: isPro ? "Comma separated frontmatter keys that mark a note as private when set to true." : "Custom exclusion keys are a Pro feature.",
            control: {
              type: "text",
              key: "extraPrivateKeys",
              placeholder: "confidential, internal",
              defaultValue: "",
              disabled: proDisabled
            }
          }
        ]
      },
      {
        type: "group",
        heading: "Masking",
        items: [
          {
            name: "Masking history",
            desc: this.maskingHistorySummary()
          },
          {
            name: "Clear masking history",
            desc: "Delete all stored token \u2192 value maps. AI replies from older bundles can no longer be unmasked.",
            action: () => {
              void plugin.clearMaskSessions().then(() => this.refreshDeclarative());
            }
          }
        ]
      },
      {
        type: "group",
        heading: "About",
        items: [
          {
            name: "Free vs Pro",
            desc: `Free (MIT): current note + 1-level wiki links (up to 5 notes), Markdown bundle copy, token estimate, sensitive-data detection warning, built-in #private filter. Pro (${PRO_PRICE_LABEL} lifetime license via Gumroad): depth up to 5 and up to 200 notes, folder/tag batch bundles, one-click masking + AI reply unmasking, Claude XML and JSON presets, custom privacy filter rules and custom instructions.`
          },
          {
            name: "Network use",
            desc: "VaultPack processes your notes entirely on this device. The only network request is Gumroad license verification (api.gumroad.com) when you save a license key, at most once every 24 hours. No telemetry, no ads, no analytics."
          }
        ]
      }
    ];
  }
  /** Legacy fallback for Obsidian versions older than 1.13. */
  display() {
    const { containerEl } = this;
    const plugin = this.plugin;
    const settings = plugin.settings;
    const isPro = plugin.isPro();
    const now = Date.now();
    containerEl.empty();
    containerEl.addClass("vaultpack-settings");
    new import_obsidian2.Setting(containerEl).setName("License").setHeading();
    const statusSetting = new import_obsidian2.Setting(containerEl).setName("License status").setDesc(describeLicenseState(settings.license, now));
    statusSetting.addButton(
      (button) => button.setButtonText("Verify now").onClick(async () => {
        await plugin.verifyLicense(true);
      })
    );
    statusSetting.addButton(
      (button) => button.setButtonText(`Buy Pro \u2014 ${PRO_PRICE_LABEL}`).setCta().onClick(() => plugin.openGumroad())
    );
    new import_obsidian2.Setting(containerEl).setName("License key").setDesc(`Paste the license key from your Gumroad receipt. VaultPack Pro is a ${PRO_PRICE_LABEL} lifetime license.`).addText((text) => {
      text.setPlaceholder("XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX").setValue(settings.license.key).onChange(async (value) => {
        settings.license.key = value.trim();
        await plugin.saveSettings();
      });
      text.inputEl.addClass("vaultpack-license-input");
      text.inputEl.setAttribute("autocomplete", "off");
      text.inputEl.setAttribute("spellcheck", "false");
    }).addButton(
      (button) => button.setButtonText("Verify").onClick(async () => {
        await plugin.verifyLicense(true);
      })
    );
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "A verified Pro license is cached for 7 days offline. If Gumroad cannot be reached, Pro stays active during that grace period; refunded, disputed or charged-back purchases lock immediately."
    });
    new import_obsidian2.Setting(containerEl).setName("Bundle").setHeading();
    new import_obsidian2.Setting(containerEl).setName("Default link depth").setDesc(
      isPro ? "How many levels of [[wiki links]] to follow from the note. 0 = only the current note." : "Free bundles the current note and its 1-level wiki links. Deeper link levels are a Pro feature."
    ).addDropdown((dropdown) => {
      var _a;
      for (const [value, label] of Object.entries(depthOptions())) dropdown.addOption(value, label);
      dropdown.setValue(String((_a = settings.defaultDepth) != null ? _a : 1)).setDisabled(!isPro).onChange(async (value) => {
        settings.defaultDepth = Math.min(5, Math.max(0, Number(value) || 0));
        await plugin.saveSettings();
      });
    });
    new import_obsidian2.Setting(containerEl).setName("Max notes per bundle").setDesc(isPro ? "Upper limit of notes included in one bundle (1\u2013200)." : "Free bundles up to 5 notes. Larger bundles are a Pro feature.").addText((text) => {
      var _a;
      text.setPlaceholder(String(DEFAULT_MAX_NOTES)).setValue(String((_a = settings.maxNotes) != null ? _a : DEFAULT_MAX_NOTES)).setDisabled(!isPro).onChange(async (value) => {
        const parsed = Number(value.replace(/[^0-9]/g, ""));
        if (Number.isFinite(parsed) && parsed > 0) {
          settings.maxNotes = Math.min(200, Math.max(1, Math.round(parsed)));
          await plugin.saveSettings();
        }
      });
    });
    new import_obsidian2.Setting(containerEl).setName("Default output preset").setDesc(isPro ? "Markdown for ChatGPT, XML for Claude, or JSON for apps and scripts." : "Free uses ChatGPT Markdown. Claude XML and JSON presets are a Pro feature.").addDropdown((dropdown) => {
      var _a;
      for (const [value, label] of Object.entries(formatOptions())) dropdown.addOption(value, label);
      dropdown.setValue((_a = settings.defaultFormat) != null ? _a : "markdown").setDisabled(!isPro).onChange(async (value) => {
        if (OUTPUT_FORMATS.includes(value)) {
          settings.defaultFormat = value;
          await plugin.saveSettings();
        }
      });
    });
    new import_obsidian2.Setting(containerEl).setName("Mask sensitive data by default").setDesc(
      isPro ? "Replace emails, API keys, phone numbers, card numbers and other secrets with [TYPE_n] placeholders before the bundle is copied." : "Automatic masking is a Pro feature. Free still detects and warns about sensitive data."
    ).addToggle(
      (toggle) => toggle.setValue(settings.maskByDefault === true).setDisabled(!isPro).onChange(async (value) => {
        settings.maskByDefault = value;
        await plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("Include YAML frontmatter in note content").setDesc("Off: frontmatter is omitted from each note body (title, path and tags are still listed in the bundle header).").addToggle(
      (toggle) => toggle.setValue(settings.includeFrontmatter === true).onChange(async (value) => {
        settings.includeFrontmatter = value;
        await plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("Include instructions header").setDesc("Add an instructions section at the top of the bundle for the AI model.").addToggle(
      (toggle) => toggle.setValue(settings.includeInstructions !== false).onChange(async (value) => {
        settings.includeInstructions = value;
        await plugin.saveSettings();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("Custom instructions").setDesc(isPro ? "Text placed in the bundle's instructions header (up to 2,000 characters)." : "Custom instructions are a Pro feature. Free uses the default instructions text.").addTextArea((text) => {
      text.setPlaceholder("Instructions for the AI model\u2026").setValue(settings.instructions).setDisabled(!isPro).onChange(async (value) => {
        settings.instructions = value;
        await plugin.saveSettings();
      });
      text.inputEl.rows = 3;
      text.inputEl.cols = 42;
    });
    new import_obsidian2.Setting(containerEl).setName("Privacy filter").setHeading();
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "Always on: notes with a #private tag or private: true / ai_exclude: true / exclude_from_ai: true / ai: false / exclude: true in frontmatter are never bundled, on Free and Pro."
    });
    new import_obsidian2.Setting(containerEl).setName("Additional private tags").setDesc(isPro ? "Comma or newline separated tags (without #) that are treated like #private." : "Custom exclusion tags are a Pro feature.").addTextArea((text) => {
      text.setPlaceholder("secret, work/client").setValue(settings.extraPrivateTags).setDisabled(!isPro).onChange(async (value) => {
        settings.extraPrivateTags = value;
        await plugin.saveSettings();
      });
      text.inputEl.rows = 2;
      text.inputEl.cols = 42;
    });
    new import_obsidian2.Setting(containerEl).setName("Additional private frontmatter keys").setDesc(isPro ? "Comma separated frontmatter keys that mark a note as private when set to true." : "Custom exclusion keys are a Pro feature.").addText((text) => {
      text.setPlaceholder("confidential, internal").setValue(settings.extraPrivateKeys).setDisabled(!isPro).onChange(async (value) => {
        settings.extraPrivateKeys = value;
        await plugin.saveSettings();
      });
    });
    new import_obsidian2.Setting(containerEl).setName("Masking").setHeading();
    new import_obsidian2.Setting(containerEl).setName("Masking history").setDesc(this.maskingHistorySummary()).addButton(
      (button) => button.setButtonText("Clear history").onClick(async () => {
        await plugin.clearMaskSessions();
        this.display();
      })
    );
    new import_obsidian2.Setting(containerEl).setName("About").setHeading();
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: `Free (MIT): current note + 1-level wiki links (up to 5 notes), Markdown bundle copy, token estimate, sensitive-data detection warning, built-in #private filter. Pro (${PRO_PRICE_LABEL} lifetime license via Gumroad): depth up to 5 and up to 200 notes, folder/tag batch bundles, one-click masking + AI reply unmasking, Claude XML and JSON presets, custom privacy filter rules and custom instructions.`
    });
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "Network use: VaultPack processes your notes entirely on this device. The only network request is Gumroad license verification (api.gumroad.com) when you save a license key, at most once every 24 hours. No telemetry, no ads, no analytics."
    });
  }
};

// src/main.ts
var VaultPackPlugin = class extends import_obsidian3.Plugin {
  constructor() {
    super(...arguments);
    this.settingTab = null;
    this.licenseFetcher = async (request) => {
      try {
        const response = await (0, import_obsidian3.requestUrl)({
          url: request.url,
          method: request.method,
          headers: request.headers,
          body: request.body,
          throw: false
        });
        let json = void 0;
        try {
          json = JSON.parse(response.text);
        } catch (e) {
          json = void 0;
        }
        return { status: response.status, text: response.text, json };
      } catch (e) {
        return { status: 0 };
      }
    };
  }
  async onload() {
    await this.loadSettings();
    this.settingTab = new VaultPackSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.addRibbonIcon("package", "VaultPack: bundle current note for AI", () => {
      void this.bundleActiveNote();
    });
    this.addCommand({
      id: "bundle-current-note",
      name: "Bundle current note for AI",
      callback: () => {
        void this.bundleActiveNote();
      }
    });
    this.addCommand({
      id: "bundle-folder",
      name: "Bundle all notes in a folder",
      callback: () => {
        new BatchBundleModal(this, "folder").open();
      }
    });
    this.addCommand({
      id: "bundle-tag",
      name: "Bundle all notes with a tag",
      callback: () => {
        new BatchBundleModal(this, "tag").open();
      }
    });
    this.addCommand({
      id: "unmask-ai-reply",
      name: "Unmask AI reply",
      callback: () => {
        new UnmaskModal(this).open();
      }
    });
    this.addCommand({
      id: "verify-pro-license",
      name: "Verify Pro license",
      callback: () => {
        void this.verifyLicense(true);
      }
    });
    this.registerInterval(
      window.setInterval(() => {
        void this.maybeReverifyLicense();
      }, 60 * 60 * 1e3)
    );
    this.app.workspace.onLayoutReady(() => {
      void this.maybeReverifyLicense();
    });
  }
  async loadSettings() {
    this.settings = mergeSettings(await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  isPro() {
    return isLicenseActive(this.settings.license, Date.now());
  }
  openGumroad() {
    window.open(GUMROAD_PRODUCT_URL, "_blank", "noopener,noreferrer");
  }
  async verifyLicense(manual = false) {
    const key = this.settings.license.key;
    if (!key.trim()) {
      if (manual) new import_obsidian3.Notice("VaultPack: enter your Gumroad license key first.");
      return false;
    }
    const now = Date.now();
    const result = await verifyGumroadLicense(key, this.licenseFetcher, now, {
      productId: GUMROAD_PRODUCT_ID,
      verifyUrl: GUMROAD_VERIFY_URL
    });
    this.settings.license = applyLicenseVerification(this.settings.license, key, result, now);
    await this.saveSettings();
    const tab = this.settingTab;
    if (tab && typeof tab.update === "function") tab.update();
    if (manual) {
      if (this.isPro()) {
        new import_obsidian3.Notice(
          this.settings.license.offline ? "VaultPack: Gumroad could not be reached. Pro stays active during the 7-day offline grace period." : "VaultPack Pro is active. Thank you!"
        );
      } else {
        new import_obsidian3.Notice(`VaultPack: ${describeLicenseState(this.settings.license, now)}`);
      }
    }
    return this.isPro();
  }
  async maybeReverifyLicense() {
    const now = Date.now();
    if (shouldReverify(this.settings.license, now)) {
      await this.verifyLicense(false);
    }
  }
  /** Obsidian-backed vault source for the bundler. */
  getVaultSource() {
    const app = this.app;
    return {
      listNotes: () => {
        const files = app.vault.getMarkdownFiles();
        return files.map((file) => {
          var _a, _b, _c, _d, _e;
          const cache = app.metadataCache.getFileCache(file);
          const frontmatter = (_a = cache == null ? void 0 : cache.frontmatter) != null ? _a : {};
          const basename = file.basename;
          const aliasesRaw = (_b = frontmatter.aliases) != null ? _b : frontmatter.alias;
          const aliases = Array.isArray(aliasesRaw) ? aliasesRaw.map((item) => String(item != null ? item : "").trim()).filter(Boolean) : typeof aliasesRaw === "string" && aliasesRaw.trim() ? aliasesRaw.split(",").map((item) => item.trim()).filter(Boolean) : [];
          const tags = [];
          const fmTags = (_d = (_c = frontmatter.tags) != null ? _c : frontmatter.tag) != null ? _d : frontmatter.keywords;
          if (Array.isArray(fmTags)) {
            for (const tag of fmTags) {
              const clean = String(tag != null ? tag : "").replace(/^#+/, "").trim();
              if (clean) tags.push(clean);
            }
          } else if (typeof fmTags === "string") {
            for (const tag of fmTags.split(",")) {
              const clean = tag.replace(/^#+/, "").trim();
              if (clean) tags.push(clean);
            }
          }
          if (Array.isArray(cache == null ? void 0 : cache.tags)) {
            for (const item of cache.tags) {
              const clean = String((_e = item == null ? void 0 : item.tag) != null ? _e : "").replace(/^#+/, "").trim();
              if (clean) tags.push(clean);
            }
          }
          const titleRaw = frontmatter.title;
          const title = typeof titleRaw === "string" && titleRaw.trim() ? titleRaw.trim() : basename;
          return {
            path: file.path,
            basename,
            title,
            aliases,
            tags: [...new Set(tags)],
            frontmatter
          };
        });
      },
      readNote: async (path) => {
        const target = app.vault.getAbstractFileByPath(path);
        if (target instanceof import_obsidian3.TFile) return app.vault.cachedRead(target);
        const file = app.vault.getMarkdownFiles().find((candidate) => candidate.path.toLowerCase() === path.toLowerCase());
        if (file) return app.vault.cachedRead(file);
        throw new Error(`Note not found: ${path}`);
      }
    };
  }
  /** Runs the bundler with the current settings and license state. */
  async bundle(request) {
    return buildBundle(this.getVaultSource(), request, this.settings, this.isPro());
  }
  /** Stores a masking session (token → secret map) so an AI reply can be unmasked later. */
  async rememberMaskSession(result) {
    if (!result.ok || result.maskEntries.length === 0) return null;
    const now = Date.now();
    const existingIds = new Set(this.settings.maskSessions.map((session2) => session2.id));
    let id = makeMaskSessionId(now);
    let suffix = 1;
    while (existingIds.has(id)) {
      id = makeMaskSessionId(now, suffix);
      suffix += 1;
    }
    const session = {
      id,
      createdAt: now,
      rootTitle: result.rootTitle,
      rootPath: result.rootPath,
      entries: result.maskEntries
    };
    this.settings.maskSessions = addMaskSession(this.settings.maskSessions, session);
    await this.saveSettings();
    return session;
  }
  async clearMaskSessions() {
    this.settings.maskSessions = [];
    await this.saveSettings();
  }
  getActiveMarkdownPath() {
    var _a, _b;
    const view = this.app.workspace.getActiveViewOfType(import_obsidian3.MarkdownView);
    if (view && view.file) return view.file.path;
    const active = (_b = (_a = this.app.workspace).getActiveFile) == null ? void 0 : _b.call(_a);
    return active ? active.path : null;
  }
  async bundleActiveNote() {
    const path = this.getActiveMarkdownPath();
    if (!path) {
      new import_obsidian3.Notice("VaultPack: open a Markdown note first.");
      return;
    }
    new BundleModal(this, { roots: [path] }).open();
  }
  /** Exposed for tests and diagnostics: describes a note with the pure helper. */
  describe(path, content) {
    return describeNote(path, content);
  }
  getVersion() {
    return PLUGIN_VERSION;
  }
};
