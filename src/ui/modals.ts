/**
 * Modals: bundle preview (Free/Pro options), Pro folder/tag batch picker and
 * the Pro unmask tool for AI replies.
 */

import { Modal, Notice } from "obsidian";
import { FORMAT_LABELS, OUTPUT_FORMATS, PRO_PRICE_LABEL } from "../config";
import { bundleSummary, listNotesByFolder, listNotesByTag } from "../bundler";
import { maskTypeLabel, redactedPreview, summarizeFindings, unmaskText } from "../masking";
import type { BundleFormat, BundleRequest, BundleResult } from "../types";
import type VaultPackPlugin from "../main";
import { formatTokenCount } from "../tokens";

function formatCounts(items: { type: string; count: number }[]): string {
  return items.map(({ type, count }) => `${maskTypeLabel(type)} ×${count}`).join(", ");
}

export class BundleModal extends Modal {
  private readonly plugin: VaultPackPlugin;
  private request: BundleRequest;
  private result: BundleResult | null = null;
  private rebuilding = false;

  private progressEl: HTMLElement | null = null;
  private summaryEl: HTMLElement | null = null;
  private noticeEl: HTMLElement | null = null;
  private warningEl: HTMLElement | null = null;
  private previewEl: HTMLTextAreaElement | null = null;
  private copyButton: HTMLButtonElement | null = null;
  private depthSelect: HTMLSelectElement | null = null;
  private maxNotesInput: HTMLInputElement | null = null;
  private formatSelect: HTMLSelectElement | null = null;
  private maskToggle: HTMLInputElement | null = null;

  constructor(plugin: VaultPackPlugin, request: BundleRequest) {
    super(plugin.app);
    this.plugin = plugin;
    this.request = request;
  }

  onOpen(): void {
    const { contentEl, titleEl } = this;
    titleEl.setText("Bundle notes for AI");
    contentEl.addClass("vaultpack-modal");

    this.summaryEl = contentEl.createDiv({ cls: "vaultpack-summary" });
    this.summaryEl.setText("Building bundle…");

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
        text:
          `Free: current note + 1-level wiki links, up to 5 notes, ChatGPT Markdown output, ` +
          `token estimate and sensitive-data warning. Pro (${PRO_PRICE_LABEL}) adds automatic masking, ` +
          `unmasking, unlimited depth, folder/tag batch bundles, Claude XML/JSON presets and custom privacy filters.`
      });
      const buy = freeHint.createEl("button", { text: `Buy VaultPack Pro — ${PRO_PRICE_LABEL}` });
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

  private buildProControls(container: HTMLElement): void {
    const settings = this.plugin.settings;
    const row = container.createDiv({ cls: "vaultpack-controls" });

    const depthWrap = row.createDiv({ cls: "vaultpack-control" });
    depthWrap.createEl("label", { text: "Link depth" });
    const depthSelect = depthWrap.createEl("select", { attr: { "aria-label": "Link depth" } });
    for (let depth = 0; depth <= 5; depth += 1) {
      const label = depth === 0 ? "0 — current note only" : `${depth} ${depth === 1 ? "level" : "levels"}`;
      depthSelect.createEl("option", { text: label, value: String(depth) });
    }
    depthSelect.value = String(this.request.depth ?? settings.defaultDepth ?? 1);
    depthSelect.addEventListener("change", () => void this.rebuild());
    this.depthSelect = depthSelect;

    const maxWrap = row.createDiv({ cls: "vaultpack-control" });
    maxWrap.createEl("label", { text: "Max notes" });
    const maxNotes = maxWrap.createEl("input", {
      type: "number",
      attr: { min: "1", max: "200", step: "1", "aria-label": "Max notes" }
    });
    maxNotes.value = String(this.request.maxNotes ?? settings.maxNotes ?? 30);
    maxNotes.addEventListener("change", () => void this.rebuild());
    this.maxNotesInput = maxNotes;

    const formatWrap = row.createDiv({ cls: "vaultpack-control" });
    formatWrap.createEl("label", { text: "Output preset" });
    const formatSelect = formatWrap.createEl("select", { attr: { "aria-label": "Output preset" } });
    for (const format of OUTPUT_FORMATS) {
      formatSelect.createEl("option", { text: FORMAT_LABELS[format], value: format });
    }
    formatSelect.value = this.request.format ?? settings.defaultFormat ?? "markdown";
    formatSelect.addEventListener("change", () => void this.rebuild());
    this.formatSelect = formatSelect;

    const maskWrap = row.createDiv({ cls: "vaultpack-control vaultpack-control-check" });
    const maskToggle = maskWrap.createEl("input", { type: "checkbox", attr: { "aria-label": "Mask sensitive data" } });
    maskToggle.checked = this.request.mask ?? settings.maskByDefault === true;
    maskToggle.addEventListener("change", () => void this.rebuild());
    maskWrap.createSpan({ text: " Mask sensitive data" });
    this.maskToggle = maskToggle;
  }

  private currentOverrides(): Partial<BundleRequest> {
    const overrides: Partial<BundleRequest> = {};
    if (this.depthSelect) overrides.depth = Number(this.depthSelect.value);
    if (this.maxNotesInput) overrides.maxNotes = Number(this.maxNotesInput.value);
    if (this.formatSelect) overrides.format = this.formatSelect.value as BundleFormat;
    if (this.maskToggle) overrides.mask = this.maskToggle.checked;
    return overrides;
  }

  private async rebuild(): Promise<void> {
    if (this.rebuilding) return;
    this.rebuilding = true;
    if (this.progressEl) this.progressEl.setText("Building…");
    if (this.copyButton) this.copyButton.disabled = true;
    try {
      const merged: BundleRequest = { ...this.request, ...this.currentOverrides() };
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

  private render(): void {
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
      this.summaryEl.setText(`${result.rootTitle} · ${bundleSummary(result)} · ${FORMAT_LABELS[result.format]}`);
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
          summary.setText(`Sensitive data detected (${formatCounts(counts)}) — NOT masked in this bundle.`);
          this.warningEl.createDiv({
            cls: "vaultpack-warning-body",
            text:
              `Automatic masking ([EMAIL_1], [API_KEY_1], ...) and reply unmasking are a VaultPack Pro feature (${PRO_PRICE_LABEL}). ` +
              "Review the preview before pasting it into an AI chat, or upgrade to Pro to mask in one click."
          });
          const buy = this.warningEl.createEl("button", { text: `Buy VaultPack Pro — ${PRO_PRICE_LABEL}` });
          buy.addEventListener("click", () => this.plugin.openGumroad());
        }
        if (result.masked && result.maskEntries.length > 0) {
          const list = this.warningEl.createEl("ul", { cls: "vaultpack-mask-list" });
          for (const entry of result.maskEntries) {
            list.createEl("li", {
              text: `${entry.token} ← ${redactedPreview(entry.original)}`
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
      const parts: string[] = [];
      if (result.missingLinks.length > 0) {
        parts.push(`Missing links: ${result.missingLinks.join(", ")}`);
      }
      if (result.excluded.length > 0) {
        parts.push(`Skipped ${result.excluded.length} note(s) (${result.excluded[0].reason}${result.excluded.length > 1 ? ", …" : ""}).`);
      }
      parts.push(`Estimated cost: ~${formatTokenCount(result.totalTokens)} tokens`);
      this.progressEl.setText(parts.join(" · "));
    }
  }

  private async copyBundle(): Promise<void> {
    const result = this.result;
    if (!result || !result.ok) return;
    try {
      await navigator.clipboard.writeText(result.text);
    } catch {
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
      new Notice(
        `VaultPack: copied ${bundleSummary(result)} — warning: ${result.findings.length} sensitive item(s) were NOT masked.`
      );
    } else if (result.masked) {
      new Notice(`VaultPack: copied masked bundle (${bundleSummary(result)}).`);
    } else {
      new Notice(`VaultPack: copied bundle (${bundleSummary(result)}).`);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class BatchBundleModal extends Modal {
  private readonly plugin: VaultPackPlugin;
  private readonly mode: "folder" | "tag";

  constructor(plugin: VaultPackPlugin, mode: "folder" | "tag") {
    super(plugin.app);
    this.plugin = plugin;
    this.mode = mode;
  }

  onOpen(): void {
    const { contentEl, titleEl } = this;
    titleEl.setText(this.mode === "folder" ? "Bundle a folder for AI" : "Bundle a tag for AI");
    contentEl.addClass("vaultpack-modal");

    if (!this.plugin.isPro()) {
      const note = contentEl.createDiv({ cls: "vaultpack-upgrade-note" });
      note.createSpan({
        text: `Folder and tag batch bundles are a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license). Free bundles the current note and its 1-level links (up to 5 notes).`
      });
      const buy = note.createEl("button", { text: `Buy VaultPack Pro — ${PRO_PRICE_LABEL}` });
      buy.addEventListener("click", () => this.plugin.openGumroad());
      const close = contentEl.createEl("button", { text: "Close" });
      close.addEventListener("click", () => this.close());
      return;
    }

    const notes = this.plugin.getVaultSource().listNotes();
    const select = contentEl.createEl("select", { cls: "vaultpack-batch-select" });
    if (this.mode === "folder") {
      const folders = new Set<string>();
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
      const sorted = [...folders].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)));
      for (const folder of sorted) {
        select.createEl("option", { text: folder === "" ? "(vault root)" : folder, value: folder });
      }
    } else {
      const tagMap = new Map<string, string>();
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
    const updateInfo = (): void => {
      const value = select.value;
      const count =
        this.mode === "folder"
          ? listNotesByFolder(notes, value).length
          : listNotesByTag(notes, value).length;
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
      const request: BundleRequest = this.mode === "folder" ? { folder: value } : { tag: value };
      this.close();
      new BundleModal(this.plugin, request).open();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class UnmaskModal extends Modal {
  private readonly plugin: VaultPackPlugin;
  private sessionSelect: HTMLSelectElement | null = null;
  private inputEl: HTMLTextAreaElement | null = null;
  private outputEl: HTMLTextAreaElement | null = null;
  private statusEl: HTMLElement | null = null;

  constructor(plugin: VaultPackPlugin) {
    super(plugin.app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl, titleEl } = this;
    titleEl.setText("Unmask AI reply");
    contentEl.addClass("vaultpack-modal");

    if (!this.plugin.isPro()) {
      const note = contentEl.createDiv({ cls: "vaultpack-upgrade-note" });
      note.createSpan({
        text: `Unmasking AI replies is a VaultPack Pro feature (${PRO_PRICE_LABEL} lifetime license).`
      });
      const buy = note.createEl("button", { text: `Buy VaultPack Pro — ${PRO_PRICE_LABEL}` });
      buy.addEventListener("click", () => this.plugin.openGumroad());
      const close = contentEl.createEl("button", { text: "Close" });
      close.addEventListener("click", () => this.close());
      return;
    }

    const sessions = this.plugin.settings.maskSessions;
    if (sessions.length === 0) {
      contentEl.createDiv({
        cls: "vaultpack-modal-desc",
        text: "No masking session is stored yet. Bundle a note with “Mask sensitive data” on, copy the bundle, then paste the AI reply here."
      });
      const close = contentEl.createEl("button", { text: "Close" });
      close.addEventListener("click", () => this.close());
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
        text: `${when} — ${session.rootTitle || session.rootPath} (${session.entries.length} masked)`,
        value: session.id
      });
    }

    this.inputEl = contentEl.createEl("textarea", {
      cls: "vaultpack-unmask-input",
      attr: { rows: "8", placeholder: "Paste the AI reply here…", spellcheck: "false" }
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

  private async copyUnmasked(): Promise<void> {
    if (!this.outputEl || !this.outputEl.value) return;
    try {
      await navigator.clipboard.writeText(this.outputEl.value);
      new Notice("VaultPack: copied the unmasked reply.");
    } catch {
      if (this.statusEl) this.statusEl.setText("Could not access the clipboard. Select the output text and copy it manually.");
    }
  }

  private async runUnmask(): Promise<void> {
    if (!this.inputEl || !this.outputEl || !this.sessionSelect) return;
    const session = this.plugin.settings.maskSessions.find((item) => item.id === this.sessionSelect?.value);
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

  onClose(): void {
    this.contentEl.empty();
  }
}
