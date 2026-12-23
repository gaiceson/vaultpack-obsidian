/**
 * VaultPack AI — Context Bundler & Secret Masker
 * Obsidian plugin entry point.
 */

import { MarkdownView, Notice, Plugin, TFile, requestUrl } from "obsidian";
import { buildBundle, describeNote } from "./bundler";
import {
  GUMROAD_PRODUCT_ID,
  GUMROAD_PRODUCT_URL,
  GUMROAD_VERIFY_URL,
  PLUGIN_VERSION
} from "./config";
import {
  applyLicenseVerification,
  describeLicenseState,
  isLicenseActive,
  shouldReverify,
  verifyGumroadLicense,
  type LicenseHttpResponse,
  type LicenseRequest
} from "./license";
import { addMaskSession, makeMaskSessionId, mergeSettings } from "./settings";
import type {
  BundleRequest,
  BundleResult,
  MaskSession,
  VaultNoteInfo,
  VaultPackSettings,
  VaultSource
} from "./types";
import { BatchBundleModal, BundleModal, UnmaskModal } from "./ui/modals";
import { VaultPackSettingTab } from "./ui/settings-tab";

interface CachedMetadataLike {
  frontmatter?: Record<string, unknown>;
  tags?: { tag?: string }[];
}

export default class VaultPackPlugin extends Plugin {
  settings!: VaultPackSettings;
  settingTab: VaultPackSettingTab | null = null;

  async onload(): Promise<void> {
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
      }, 60 * 60 * 1000)
    );

    this.app.workspace.onLayoutReady(() => {
      void this.maybeReverifyLicense();
    });
  }

  async loadSettings(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  isPro(): boolean {
    return isLicenseActive(this.settings.license, Date.now());
  }

  openGumroad(): void {
    window.open(GUMROAD_PRODUCT_URL, "_blank", "noopener,noreferrer");
  }

  private licenseFetcher = async (request: LicenseRequest): Promise<LicenseHttpResponse> => {
    try {
      const response = await requestUrl({
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: request.body,
        throw: false
      });
      let json: unknown = undefined;
      try {
        json = JSON.parse(response.text);
      } catch {
        json = undefined;
      }
      return { status: response.status, text: response.text, json };
    } catch {
      return { status: 0 };
    }
  };

  async verifyLicense(manual: boolean = false): Promise<boolean> {
    const key = this.settings.license.key;
    if (!key.trim()) {
      if (manual) new Notice("VaultPack: enter your Gumroad license key first.");
      return false;
    }
    const now = Date.now();
    const result = await verifyGumroadLicense(key, this.licenseFetcher, now, {
      productId: GUMROAD_PRODUCT_ID,
      verifyUrl: GUMROAD_VERIFY_URL
    });
    this.settings.license = applyLicenseVerification(this.settings.license, key, result, now);
    await this.saveSettings();
    const tab = this.settingTab as unknown as { update?: () => void } | null;
    if (tab && typeof tab.update === "function") tab.update();
    if (manual) {
      if (this.isPro()) {
        new Notice(
          this.settings.license.offline
            ? "VaultPack: Gumroad could not be reached. Pro stays active during the 7-day offline grace period."
            : "VaultPack Pro is active. Thank you!"
        );
      } else {
        new Notice(`VaultPack: ${describeLicenseState(this.settings.license, now)}`);
      }
    }
    return this.isPro();
  }

  async maybeReverifyLicense(): Promise<void> {
    const now = Date.now();
    if (shouldReverify(this.settings.license, now)) {
      await this.verifyLicense(false);
    }
  }

  /** Obsidian-backed vault source for the bundler. */
  getVaultSource(): VaultSource {
    const app = this.app;
    return {
      listNotes: (): VaultNoteInfo[] => {
        const files = app.vault.getMarkdownFiles();
        return files.map((file) => {
          const cache = app.metadataCache.getFileCache(file) as CachedMetadataLike | null;
          const frontmatter = (cache?.frontmatter as Record<string, unknown> | undefined) ?? {};
          const basename = file.basename;
          const aliasesRaw = frontmatter.aliases ?? frontmatter.alias;
          const aliases = Array.isArray(aliasesRaw)
            ? aliasesRaw.map((item) => String(item ?? "").trim()).filter(Boolean)
            : typeof aliasesRaw === "string" && aliasesRaw.trim()
              ? aliasesRaw.split(",").map((item) => item.trim()).filter(Boolean)
              : [];
          const tags: string[] = [];
          const fmTags = frontmatter.tags ?? frontmatter.tag ?? frontmatter.keywords;
          if (Array.isArray(fmTags)) {
            for (const tag of fmTags) {
              const clean = String(tag ?? "").replace(/^#+/, "").trim();
              if (clean) tags.push(clean);
            }
          } else if (typeof fmTags === "string") {
            for (const tag of fmTags.split(",")) {
              const clean = tag.replace(/^#+/, "").trim();
              if (clean) tags.push(clean);
            }
          }
          if (Array.isArray(cache?.tags)) {
            for (const item of cache.tags) {
              const clean = String(item?.tag ?? "").replace(/^#+/, "").trim();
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
      readNote: async (path: string): Promise<string> => {
        const target = app.vault.getAbstractFileByPath(path);
        if (target instanceof TFile) return app.vault.cachedRead(target);
        // Fallback: rebuild the info from any matching markdown file path.
        const file = app.vault.getMarkdownFiles().find((candidate) => candidate.path.toLowerCase() === path.toLowerCase());
        if (file) return app.vault.cachedRead(file);
        throw new Error(`Note not found: ${path}`);
      }
    };
  }

  /** Runs the bundler with the current settings and license state. */
  async bundle(request: BundleRequest): Promise<BundleResult> {
    return buildBundle(this.getVaultSource(), request, this.settings, this.isPro());
  }

  /** Stores a masking session (token → secret map) so an AI reply can be unmasked later. */
  async rememberMaskSession(result: BundleResult): Promise<MaskSession | null> {
    if (!result.ok || result.maskEntries.length === 0) return null;
    const now = Date.now();
    const existingIds = new Set(this.settings.maskSessions.map((session) => session.id));
    let id = makeMaskSessionId(now);
    let suffix = 1;
    while (existingIds.has(id)) {
      id = makeMaskSessionId(now, suffix);
      suffix += 1;
    }
    const session: MaskSession = {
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

  async clearMaskSessions(): Promise<void> {
    this.settings.maskSessions = [];
    await this.saveSettings();
  }

  getActiveMarkdownPath(): string | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (view && view.file) return view.file.path;
    const active = this.app.workspace.getActiveFile?.();
    return active ? active.path : null;
  }

  async bundleActiveNote(): Promise<void> {
    const path = this.getActiveMarkdownPath();
    if (!path) {
      new Notice("VaultPack: open a Markdown note first.");
      return;
    }
    new BundleModal(this, { roots: [path] }).open();
  }

  /** Exposed for tests and diagnostics: describes a note with the pure helper. */
  describe(path: string, content: string): VaultNoteInfo {
    return describeNote(path, content);
  }

  getVersion(): string {
    return PLUGIN_VERSION;
  }
}
