import { describe, expect, it } from "vitest";
import { estimateTokens, formatTokenCount, formatTokensLabel, tokenBudgetShare } from "../src/tokens";

describe("estimateTokens", () => {
  it("returns 0 for empty input", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens(null as unknown as string)).toBe(0);
  });

  it("estimates English text at roughly 4 characters per token", () => {
    expect(estimateTokens("hello world")).toBe(3);
    expect(estimateTokens("a".repeat(400))).toBe(100);
  });

  it("estimates Korean text at roughly 1.5 characters per token", () => {
    expect(estimateTokens("안녕하세요")).toBe(3);
    expect(estimateTokens("가".repeat(150))).toBe(100);
  });

  it("mixes ASCII and non-ASCII text", () => {
    const tokens = estimateTokens("Hello 세계");
    expect(tokens).toBeGreaterThan(0);
    expect(tokens).toBeLessThan(10);
  });

  it("never returns less than 1 for non-empty text", () => {
    expect(estimateTokens("a")).toBe(1);
    expect(estimateTokens("한")).toBe(1);
  });

  it("counts emoji as non-ASCII", () => {
    expect(estimateTokens("🎉🎉🎉")).toBe(2);
  });

  it("scales monotonically", () => {
    const short = estimateTokens("word ".repeat(20));
    const long = estimateTokens("word ".repeat(200));
    expect(long).toBeGreaterThan(short * 5);
  });
});

describe("token formatting", () => {
  it("formats with thousands separators", () => {
    expect(formatTokenCount(1234)).toBe("1,234");
    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(999)).toBe("999");
  });

  it("handles invalid input", () => {
    expect(formatTokenCount(Number.NaN)).toBe("0");
    expect(formatTokenCount(-5)).toBe("0");
  });

  it("formats a label", () => {
    expect(formatTokensLabel(12345)).toBe("~12,345 tokens");
  });
});

describe("tokenBudgetShare", () => {
  it("returns null without a budget", () => {
    expect(tokenBudgetShare(100, 0)).toBeNull();
    expect(tokenBudgetShare(100, Number.NaN)).toBeNull();
  });

  it("clamps between 0 and 1", () => {
    expect(tokenBudgetShare(50, 100)).toBe(0.5);
    expect(tokenBudgetShare(150, 100)).toBe(1);
    expect(tokenBudgetShare(-10, 100)).toBe(0);
  });
});
