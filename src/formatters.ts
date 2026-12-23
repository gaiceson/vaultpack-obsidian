/**
 * Output presets: ChatGPT Markdown, Claude XML and JSON.
 */

import type { BundleFormat } from "./types";
import { formatTokenCount } from "./tokens";

export interface FormatNote {
  title: string;
  path: string;
  depth: number;
  tags: string[];
  content: string;
  tokens: number;
}

export interface FormatInput {
  generator: string;
  rootTitle: string;
  rootPath: string;
  generatedAt: string;
  notes: FormatNote[];
  totalTokens: number;
  instructions?: string;
}

export function escapeXmlText(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeXmlAttribute(value: string): string {
  return escapeXmlText(value).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function quoteMarkdownValue(value: string): string {
  const text = String(value ?? "").replace(/`/g, "'").replace(/\s+/g, " ").trim();
  return `\`${text || "untitled"}\``;
}

export function formatMarkdownBundle(input: FormatInput): string {
  const lines: string[] = [];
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

export function formatClaudeXmlBundle(input: FormatInput): string {
  const lines: string[] = [];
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

export function formatJsonBundle(input: FormatInput): string {
  const payload = {
    generator: input.generator,
    format: "vaultpack-context-v1",
    generated_at: input.generatedAt,
    root: { title: input.rootTitle, path: input.rootPath },
    totals: { notes: input.notes.length, estimated_tokens: input.totalTokens },
    instructions: input.instructions && input.instructions.trim() ? input.instructions.trim() : undefined,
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

export function formatBundle(format: BundleFormat, input: FormatInput): string {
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
