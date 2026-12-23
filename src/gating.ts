/**
 * Free vs Pro gating. Every limit and entitlement is decided here so it is
 * easy to test.
 *
 * Free: current note + depth-1 wiki links (up to 5 notes), Markdown output,
 * token estimate, sensitive-data detection warning (no masking).
 * Pro: unlimited depth (up to 5) and notes (up to 200), folder/tag batch
 * bundles, one-click masking + unmasking, Claude XML / JSON output presets,
 * custom privacy filter rules.
 */

import {
  DEFAULT_DEPTH,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_MAX_NOTES,
  FREE_MAX_DEPTH,
  FREE_MAX_NOTES,
  OUTPUT_FORMATS,
  PRO_MAX_DEPTH,
  PRO_MAX_NOTES,
  type OutputFormat
} from "./config";
import type { BundleRequest, BundleFormat, VaultPackSettings } from "./types";

export interface BundlePolicy {
  isPro: boolean;
  maxDepth: number;
  maxNotes: number;
  formats: BundleFormat[];
  allowMasking: boolean;
  allowFolderBatch: boolean;
  allowTagBatch: boolean;
  allowCustomExclusions: boolean;
  allowCustomInstructions: boolean;
  defaultDepth: number;
  defaultMaxNotes: number;
  defaultFormat: BundleFormat;
  defaultMask: boolean;
}

export interface ResolvedBundleOptions {
  depth: number;
  maxNotes: number;
  format: BundleFormat;
  mask: boolean;
  includeFrontmatter: boolean;
  includeInstructions: boolean;
  instructions: string;
}

export interface ResolvedBundleRequest {
  ok: boolean;
  code?: string;
  message?: string;
  options: ResolvedBundleOptions;
  notes: string[];
}

export function isOutputFormat(value: unknown): value is OutputFormat {
  return typeof value === "string" && (OUTPUT_FORMATS as readonly string[]).includes(value);
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function resolveBundlePolicy(settings: VaultPackSettings, isPro: boolean): BundlePolicy {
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
  const defaultDepth = clamp(settings.defaultDepth ?? DEFAULT_DEPTH, 0, PRO_MAX_DEPTH);
  const defaultMaxNotes = clamp(settings.maxNotes ?? DEFAULT_MAX_NOTES, 1, PRO_MAX_NOTES);
  const defaultFormat: BundleFormat = isOutputFormat(settings.defaultFormat) ? settings.defaultFormat : "markdown";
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

/**
 * Resolves a bundle request against the policy: clamps depth and note count,
 * falls back to Markdown when a Pro format is requested on Free, and turns
 * masking off on Free with an explanatory note. Folder/tag batches are rejected
 * on Free with `pro_required`.
 */
export function resolveBundleRequest(
  request: BundleRequest,
  settings: VaultPackSettings,
  isPro: boolean
): ResolvedBundleRequest {
  const policy = resolveBundlePolicy(settings, isPro);
  const notes: string[] = [];

  const options: ResolvedBundleOptions = {
    depth: policy.defaultDepth,
    maxNotes: policy.defaultMaxNotes,
    format: policy.defaultFormat,
    mask: policy.defaultMask,
    includeFrontmatter: settings.includeFrontmatter === true,
    includeInstructions: settings.includeInstructions !== false,
    instructions: policy.allowCustomInstructions
      ? (settings.instructions ?? DEFAULT_INSTRUCTIONS).trim()
      : DEFAULT_INSTRUCTIONS
  };

  if (request.folder !== undefined) {
    if (!policy.allowFolderBatch) {
      return { ok: false, code: "pro_required", notes, options };
    }
    return {
      ok: true,
      options: applyOverrides(options, request, policy, notes),
      notes
    };
  }
  if (request.tag !== undefined) {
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

function applyOverrides(
  base: ResolvedBundleOptions,
  request: BundleRequest,
  policy: BundlePolicy,
  notes: string[]
): ResolvedBundleOptions {
  const options: ResolvedBundleOptions = { ...base };

  if (request.depth !== undefined && Number.isFinite(request.depth)) {
    const wanted = Math.max(0, Math.round(request.depth));
    if (wanted > policy.maxDepth) {
      options.depth = policy.maxDepth;
      notes.push(
        policy.isPro
          ? `Depth limited to ${policy.maxDepth}.`
          : `Free plan bundles ${policy.maxDepth}-level links; deeper links are a Pro feature.`
      );
    } else {
      options.depth = wanted;
    }
  }

  if (request.maxNotes !== undefined && Number.isFinite(request.maxNotes)) {
    const wanted = Math.max(1, Math.round(request.maxNotes));
    if (wanted > policy.maxNotes) {
      options.maxNotes = policy.maxNotes;
      notes.push(
        policy.isPro
          ? `Note limit capped at ${policy.maxNotes}.`
          : `Free plan bundles up to ${policy.maxNotes} notes; larger bundles are a Pro feature.`
      );
    } else {
      options.maxNotes = wanted;
    }
  }

  if (request.format !== undefined) {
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

  if (request.includeFrontmatter !== undefined) {
    options.includeFrontmatter = request.includeFrontmatter === true;
  }
  if (request.includeInstructions !== undefined) {
    options.includeInstructions = request.includeInstructions === true;
  }
  if (request.instructions !== undefined) {
    options.instructions = String(request.instructions ?? "").trim();
  }

  return options;
}
