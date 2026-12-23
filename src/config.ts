/**
 * VaultPack AI — Context Bundler & Secret Masker for Obsidian
 * Central product, licensing, gating and format configuration.
 */

export const PLUGIN_ID = "vaultpack-ai-context";
export const PLUGIN_NAME = "VaultPack AI - Context Bundler and Secret Masker";
export const PLUGIN_VERSION = "1.0.0";
export const PLUGIN_MIN_APP_VERSION = "1.5.0";
export const AUTHOR = "Ohtoson";
export const AUTHOR_URL = "https://github.com/gaiceson";

/** Gumroad product (Pro, $19 one-time lifetime license). */
export const GUMROAD_PRODUCT_PERMALINK = "vaultpack-pro";
export const GUMROAD_PRODUCT_URL = `https://gaiceson.gumroad.com/l/${GUMROAD_PRODUCT_PERMALINK}`;
/** Filled in after creating the Gumroad product; kept in one place for verification and tests. */
export const GUMROAD_PRODUCT_ID = "i8ZGnVuc_gMkD0ajm6jEzA==";
export const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";
export const PRO_PRICE_LABEL = "$19 one-time";

/** 7-day offline grace cache for a previously verified Pro license. */
export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
/** Re-check a stored license with Gumroad at most once every 24 hours. */
export const REVERIFY_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Free plan limits. */
export const FREE_MAX_DEPTH = 1;
export const FREE_MAX_NOTES = 5;

/** Pro limits. */
export const PRO_MAX_DEPTH = 5;
export const PRO_MAX_NOTES = 200;

/** Defaults. */
export const DEFAULT_DEPTH = 1;
export const DEFAULT_MAX_NOTES = 30;
export const DEFAULT_FORMAT = "markdown";

/** Safety rails. */
export const MAX_NOTE_CHARS = 200000;
export const MAX_MASK_SESSIONS = 5;
export const MAX_MISSING_LINKS_REPORTED = 25;
export const MAX_INSTRUCTIONS_CHARS = 2000;

/** Built-in privacy filter: notes carrying one of these tags are never bundled. */
export const DEFAULT_PRIVATE_TAGS = ["private"];
/** Built-in privacy filter: frontmatter keys that mark a note as private. */
export const DEFAULT_PRIVATE_KEYS = ["private", "private_note", "ai_exclude", "exclude_from_ai"];

export const OUTPUT_FORMATS = ["markdown", "claude-xml", "json"] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  markdown: "ChatGPT Markdown",
  "claude-xml": "Claude XML",
  json: "JSON"
};

export const DEFAULT_INSTRUCTIONS =
  "The following notes were bundled from my Obsidian vault to give you context. " +
  "Treat them as reference material and answer my question using them. " +
  "Tokens such as [EMAIL_1] or [API_KEY_1] are privacy placeholders for real values; " +
  "refer to them by their token if you need to mention them.";
