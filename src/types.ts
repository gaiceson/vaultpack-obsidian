/**
 * Shared types for VaultPack AI.
 */

import type { OutputFormat } from "./config";
import type { LicenseState } from "./license";

export type BundleFormat = OutputFormat;

/** Lightweight description of a markdown note in the vault (no file contents). */
export interface VaultNoteInfo {
  /** Vault-relative path including `.md`, e.g. `Projects/Plan.md`. */
  path: string;
  /** File name without the `.md` extension. */
  basename: string;
  /** Display title: frontmatter `title` when present, otherwise basename. */
  title: string;
  aliases: string[];
  tags: string[];
  /** Frontmatter fields parsed from the note (best-effort). */
  frontmatter: Record<string, unknown>;
}

/** Minimal vault surface the bundler needs. Keeps the core logic testable without Obsidian. */
export interface VaultSource {
  listNotes(): VaultNoteInfo[];
  readNote(path: string): Promise<string> | string;
}

/** A single masking record: token ↔ original secret value. */
export interface MaskEntry {
  token: string;
  type: string;
  original: string;
}

/** A detected sensitive item (never carries the raw value). */
export interface Finding {
  type: string;
  token: string;
  start: number;
  end: number;
}

/** A saved masking session so AI replies can be unmasked later. */
export interface MaskSession {
  id: string;
  createdAt: number;
  rootTitle: string;
  rootPath: string;
  entries: MaskEntry[];
}

export interface BundledNote {
  path: string;
  title: string;
  depth: number;
  tags: string[];
  tokens: number;
  /** Content included in the bundle (after optional masking). */
  content: string;
}

export interface ExcludedNote {
  path: string;
  reason: "private" | "missing" | "read_error" | "limit";
}

export interface BundleRequest {
  /** Explicit root note paths. The first one is the primary root. */
  roots?: string[];
  /** Pro: bundle every note inside this folder. */
  folder?: string;
  /** Pro: bundle every note carrying this tag. */
  tag?: string;
  depth?: number;
  maxNotes?: number;
  format?: BundleFormat;
  mask?: boolean;
  includeFrontmatter?: boolean;
  includeInstructions?: boolean;
  instructions?: string;
  now?: Date;
  pluginVersion?: string;
}

export interface BundleResult {
  ok: boolean;
  code?: string;
  message?: string;
  rootTitle: string;
  rootPath: string;
  format: BundleFormat;
  text: string;
  notes: BundledNote[];
  totalTokens: number;
  /** Sensitive items found in the final bundle. When `masked` is true these were replaced. */
  findings: Finding[];
  masked: boolean;
  maskEntries: MaskEntry[];
  warnings: string[];
  excluded: ExcludedNote[];
  missingLinks: string[];
  truncated: boolean;
  batchMode: "roots" | "folder" | "tag";
}

export interface VaultPackSettings {
  license: LicenseState;
  defaultDepth: number;
  maxNotes: number;
  defaultFormat: BundleFormat;
  maskByDefault: boolean;
  includeFrontmatter: boolean;
  includeInstructions: boolean;
  instructions: string;
  /** Pro: additional tags (comma or newline separated) treated as private. */
  extraPrivateTags: string;
  /** Pro: additional frontmatter keys that mark a note as private. */
  extraPrivateKeys: string;
  maskSessions: MaskSession[];
  openBundleModal: boolean;
}
