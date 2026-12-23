/**
 * Rough token estimation so users can gauge how much context a bundle costs.
 * ASCII text is estimated at ~4 characters per token, non-ASCII (CJK, Korean, emoji)
 * at ~1.5 characters per token — an approximation good enough for budgeting.
 */

export function estimateTokens(text: string): number {
  const input = String(text ?? "");
  if (!input) return 0;
  let ascii = 0;
  let nonAscii = 0;
  for (const char of input) {
    if (char.codePointAt(0)! < 128) ascii += 1;
    else nonAscii += 1;
  }
  const tokens = ascii / 4 + nonAscii / 1.5;
  if (tokens <= 0) return 0;
  return Math.max(1, Math.round(tokens));
}

export function formatTokenCount(tokens: number): string {
  const n = Number.isFinite(tokens) ? Math.max(0, Math.round(tokens)) : 0;
  return n.toLocaleString("en-US");
}

export function formatTokensLabel(tokens: number): string {
  return `~${formatTokenCount(tokens)} tokens`;
}

/** 0..1 share of a token budget (returns null when no budget is set). */
export function tokenBudgetShare(tokens: number, budget: number): number | null {
  if (!Number.isFinite(budget) || budget <= 0) return null;
  return Math.max(0, Math.min(1, tokens / budget));
}
