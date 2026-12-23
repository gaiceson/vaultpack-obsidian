/**
 * Sensitive data detection, masking (`[EMAIL_1]`, `[API_KEY_1]`, ...) and
 * reverse unmasking of AI replies.
 *
 * Pure logic (no Obsidian imports) so it is fully unit-testable.
 * The regexes avoid lookbehind so they run on every mobile WebView.
 */

import type { Finding, MaskEntry } from "./types";

export interface MaskDetector {
  type: string;
  priority: number;
  pattern: RegExp;
  /** Returns the span (start/end in `text`) and value to mask for this match. */
  span: (match: RegExpExecArray, text: string) => { start: number; end: number; value: string } | null;
}

function fullSpan(match: RegExpExecArray): { start: number; end: number; value: string } {
  return { start: match.index, end: match.index + match[0].length, value: match[0] };
}

function groupSpan(group: number, trimTrailingQuote: boolean = false) {
  return (match: RegExpExecArray): { start: number; end: number; value: string } | null => {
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

function prevChar(text: string, index: number): string {
  return index > 0 ? text[index - 1] : "";
}

function nextChar(text: string, index: number): string {
  return index < text.length ? text[index] : "";
}

export function luhnValid(digits: string): boolean {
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

/** Korean resident registration number checksum (13 digits, gender digit 1-8). */
export function rrnValid(digits: string): boolean {
  const clean = digits.replace(/\D/g, "");
  if (clean.length !== 13) return false;
  const gender = Number(clean[6]);
  if (gender < 1 || gender > 8) return false;
  const weights = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5];
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += (clean.charCodeAt(i) - 48) * weights[i];
  const check = (11 - (sum % 11)) % 10;
  return check === clean.charCodeAt(12) - 48;
}

function looksLikePlaceholder(value: string): boolean {
  const v = value.trim();
  if (!v) return true;
  if (v.startsWith("$") || v.startsWith("<") || v.startsWith("{{")) return true;
  if (/^\[[A-Z_]+_\d+\]$/.test(v)) return true;
  if (/^\[?(redacted|hidden|masked|removed)\]?$/i.test(v)) return true;
  if (/^(x+|\*+|\.+|-+|_+)$/i.test(v)) return true;
  if (/^(your|example|sample|changeme|placeholder|redacted)/i.test(v)) return true;
  return false;
}

const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
const API_KEY_PATTERN =
  /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})\b/g;
const URL_CREDENTIAL_PATTERN = /\bhttps?:\/\/[^/\s:@]+:[^/\s@]+@[^\s)]+/g;
const BEARER_PATTERN = /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/g;
const SECRET_ASSIGNMENT_PATTERN =
  /\b(password|passwd|pwd|secret|client[_-]?secret|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|bearer[_-]?token|token)\b["']?\s*[:=]\s*["']?([^\s"',;]{8,})["']?/gi;
const RRN_PATTERN = /\b\d{6}[- ]?[1-8]\d{6}\b/g;
const CARD_PATTERN = /\b\d(?:[ -]?\d){12,18}\b/g;
const KR_MOBILE_PATTERN = /\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
const KR_LANDLINE_PATTERN = /\b0(?:2|3[1-9]|[4-6]\d|70)[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;
const INTL_PHONE_PATTERN = /\+\d{1,3}[-.\s]?(?:\d[-.\s]?){7,14}\d\b/g;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g;

export const MASK_DETECTORS: MaskDetector[] = [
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
    span: (match) => (rrnValid(match[0]) ? fullSpan(match) : null)
  },
  {
    type: "CARD",
    priority: 80,
    pattern: CARD_PATTERN,
    span: (match) => (luhnValid(match[0]) ? fullSpan(match) : null)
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

interface Candidate {
  type: string;
  priority: number;
  start: number;
  end: number;
  value: string;
}

function collectCandidates(text: string, disabledTypes?: Set<string>): Candidate[] {
  const candidates: Candidate[] = [];
  for (const detector of MASK_DETECTORS) {
    if (disabledTypes && disabledTypes.has(detector.type)) continue;
    const regex = new RegExp(detector.pattern.source, detector.pattern.flags);
    let match: RegExpExecArray | null;
    let guard = 0;
    while ((match = regex.exec(text)) !== null) {
      guard += 1;
      if (guard > 50000) break;
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      const span = detector.span(match, text);
      if (!span || span.end <= span.start) continue;
      if (span.start < 0 || span.end > text.length) continue;
      // Boundaries: never start or end in the middle of an alphanumeric run.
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

export interface MaskOptions {
  /** Detector types to skip, e.g. `["PHONE"]`. */
  disabledTypes?: string[];
}

export interface MaskingResult {
  text: string;
  entries: MaskEntry[];
  findings: Finding[];
  counts: Record<string, number>;
  /** True when at least one sensitive item was found. */
  found: boolean;
}

/**
 * Finds sensitive items and replaces each distinct value with a stable token
 * (`[EMAIL_1]`, `[API_KEY_1]`, ...). The same value always receives the same
 * token so an AI reply stays readable after unmasking.
 */
export function maskText(text: string, options: MaskOptions = {}): MaskingResult {
  const source = String(text ?? "");
  const disabled = options.disabledTypes ? new Set(options.disabledTypes.map((t) => t.toUpperCase())) : undefined;
  const candidates = collectCandidates(source, disabled);

  candidates.sort((a, b) => a.start - b.start || a.priority - b.priority || (b.end - b.start) - (a.end - a.start));

  const accepted: Candidate[] = [];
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

  const counters: Record<string, number> = {};
  const tokenByValue = new Map<string, string>();
  const entryByToken = new Map<string, MaskEntry>();
  const entries: MaskEntry[] = [];
  const findings: Finding[] = [];
  const counts: Record<string, number> = {};

  let output = "";
  let cursor = 0;
  for (const item of accepted) {
    output += source.slice(cursor, item.start);
    const key = JSON.stringify([item.type, item.value]);
    let token = tokenByValue.get(key);
    if (!token) {
      const next = (counters[item.type] ?? 0) + 1;
      counters[item.type] = next;
      token = `[${item.type}_${next}]`;
      tokenByValue.set(key, token);
      const entry: MaskEntry = { token, type: item.type, original: item.value };
      entryByToken.set(token, entry);
      entries.push(entry);
    }
    output += token;
    cursor = item.end;
    counts[item.type] = (counts[item.type] ?? 0) + 1;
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

/** Detects sensitive items without changing the text. */
export function detectSensitive(text: string, options: MaskOptions = {}): {
  findings: Finding[];
  counts: Record<string, number>;
  found: boolean;
} {
  const result = maskText(text, options);
  return { findings: result.findings, counts: result.counts, found: result.found };
}

export interface UnmaskResult {
  text: string;
  /** Number of placeholder occurrences replaced. */
  replaced: number;
  /** Placeholder occurrences that had no matching stored value. */
  unmatched: string[];
  entries: MaskEntry[];
}

/**
 * Replaces masking tokens in an AI reply with their original values.
 * Accepts small formatting variations AI models produce, such as `[email_1]`,
 * `[ EMAIL_1 ]`, `[EMAIL\_1]` or backtick-wrapped tokens.
 */
export function unmaskText(text: string, entries: MaskEntry[]): UnmaskResult {
  const source = String(text ?? "");
  const lookup = new Map<string, MaskEntry>();
  for (const entry of entries) {
    lookup.set(entry.token.toUpperCase(), entry);
  }
  let replaced = 0;
  const unmatched: string[] = [];
  const seenUnmatched = new Set<string>();

  const regex = /\[\s*([A-Za-z]+)\\?_(\d+)\s*\]/g;
  let output = "";
  let cursor = 0;
  let match: RegExpExecArray | null;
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

  // Literal pass for any custom token that does not follow the [TYPE_n] shape.
  for (const entry of [...entries].sort((a, b) => b.token.length - a.token.length)) {
    if (output.includes(entry.token)) {
      const parts = output.split(entry.token);
      replaced += parts.length - 1;
      output = parts.join(entry.original);
    }
  }

  return { text: output, replaced, unmatched, entries };
}

/** Groups masked values by type for UI summaries. */
export function summarizeMaskEntries(entries: MaskEntry[]): { type: string; count: number }[] {
  const map = new Map<string, number>();
  for (const entry of entries) {
    map.set(entry.type, (map.get(entry.type) ?? 0) + 1);
  }
  return [...map.entries()].map(([type, count]) => ({ type, count }));
}

/** Counts occurrences per detected type in a findings list. */
export function summarizeFindings(findings: Finding[]): { type: string; count: number }[] {
  const map = new Map<string, number>();
  for (const finding of findings) {
    map.set(finding.type, (map.get(finding.type) ?? 0) + 1);
  }
  return [...map.entries()].map(([type, count]) => ({ type, count }));
}

/** Short, non-revealing preview of a masked value for the masking report. */
export function redactedPreview(value: string): string {
  const v = String(value ?? "");
  if (v.length <= 4) return "••••";
  return `${v.slice(0, 2)}${"•".repeat(Math.min(8, Math.max(2, v.length - 4)))}${v.slice(-2)} (${v.length} chars)`;
}

/** Friendly labels for detector types. */
export const MASK_TYPE_LABELS: Record<string, string> = {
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

export function maskTypeLabel(type: string): string {
  return MASK_TYPE_LABELS[type] ?? type;
}
