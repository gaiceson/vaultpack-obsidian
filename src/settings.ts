/**
 * Plugin settings shape, defaults, and safe merging of persisted data.
 */

import {
  DEFAULT_DEPTH,
  DEFAULT_FORMAT,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_MAX_NOTES,
  MAX_MASK_SESSIONS,
  OUTPUT_FORMATS
} from "./config";
import { createEmptyLicenseState, type LicenseState, type LicenseStatus } from "./license";
import type { MaskEntry, MaskSession, VaultPackSettings } from "./types";

export type { VaultPackSettings };

export const DEFAULT_SETTINGS: VaultPackSettings = {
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

function sanitizeLicenseState(raw: unknown): LicenseState {
  const empty = createEmptyLicenseState();
  if (!raw || typeof raw !== "object") return empty;
  const value = raw as Partial<LicenseState>;
  const status: LicenseStatus = value.status === "active" ? "active" : "free";
  return {
    key: typeof value.key === "string" ? value.key : "",
    status,
    lastVerifiedAt:
      typeof value.lastVerifiedAt === "number" && Number.isFinite(value.lastVerifiedAt) ? value.lastVerifiedAt : 0,
    lastAttemptAt:
      typeof value.lastAttemptAt === "number" && Number.isFinite(value.lastAttemptAt) ? value.lastAttemptAt : 0,
    email: typeof value.email === "string" ? value.email : "",
    purchaseId: typeof value.purchaseId === "string" ? value.purchaseId : "",
    productName: typeof value.productName === "string" ? value.productName : "",
    reason: typeof value.reason === "string" ? value.reason : empty.reason,
    message: typeof value.message === "string" ? value.message : empty.message,
    offline: value.offline === true
  };
}

function sanitizeEntries(raw: unknown): MaskEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: MaskEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<MaskEntry>;
    if (typeof entry.token !== "string" || typeof entry.original !== "string") continue;
    entries.push({
      token: entry.token,
      type: typeof entry.type === "string" ? entry.type : "SECRET",
      original: entry.original
    });
  }
  return entries;
}

function sanitizeSessions(raw: unknown): MaskSession[] {
  if (!Array.isArray(raw)) return [];
  const sessions: MaskSession[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const value = item as Partial<MaskSession>;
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

export function mergeSettings(raw: unknown): VaultPackSettings {
  const loaded = raw && typeof raw === "object" ? (raw as Partial<VaultPackSettings>) : {};
  const format = typeof loaded.defaultFormat === "string" && (OUTPUT_FORMATS as readonly string[]).includes(loaded.defaultFormat)
    ? loaded.defaultFormat
    : DEFAULT_SETTINGS.defaultFormat;
  const depth =
    typeof loaded.defaultDepth === "number" && Number.isFinite(loaded.defaultDepth)
      ? Math.min(5, Math.max(0, Math.round(loaded.defaultDepth)))
      : DEFAULT_SETTINGS.defaultDepth;
  const maxNotes =
    typeof loaded.maxNotes === "number" && Number.isFinite(loaded.maxNotes)
      ? Math.min(200, Math.max(1, Math.round(loaded.maxNotes)))
      : DEFAULT_SETTINGS.maxNotes;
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

/** Adds a masking session to the front of the list, capped at MAX_MASK_SESSIONS. */
export function addMaskSession(sessions: MaskSession[], session: MaskSession): MaskSession[] {
  const filtered = sessions.filter((item) => item.id !== session.id);
  return [session, ...filtered].slice(0, MAX_MASK_SESSIONS);
}

/** Builds a session id from a timestamp and the number of entries. */
export function makeMaskSessionId(now: number, suffix: number = 0): string {
  const base = Math.max(0, Math.round(now)).toString(36);
  return `mask-${base}${suffix > 0 ? `-${suffix}` : ""}`;
}
