/**
 * VaultPack AI settings tab: license activation, bundle defaults, privacy
 * filter, masking history. Provides declarative settings for Obsidian 1.13+
 * and a legacy display() fallback.
 */

import { App, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import { DEFAULT_MAX_NOTES, FORMAT_LABELS, OUTPUT_FORMATS, PRO_PRICE_LABEL } from "../config";
import { describeLicenseState } from "../license";
import { maskTypeLabel, summarizeMaskEntries } from "../masking";
import type VaultPackPlugin from "../main";

function depthOptions(): Record<string, string> {
  const options: Record<string, string> = {};
  for (let depth = 0; depth <= 5; depth += 1) {
    options[String(depth)] = depth === 0 ? "0 — current note only" : `${depth} ${depth === 1 ? "level" : "levels"}`;
  }
  return options;
}

function formatOptions(): Record<string, string> {
  const options: Record<string, string> = {};
  for (const format of OUTPUT_FORMATS) options[format] = FORMAT_LABELS[format];
  return options;
}

export class VaultPackSettingTab extends PluginSettingTab {
  private readonly plugin: VaultPackPlugin;

  constructor(app: App, plugin: VaultPackPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  private refreshDeclarative(): void {
    const tab = this as unknown as { update?: () => void };
    if (typeof tab.update === "function") tab.update();
    else this.display();
  }

  getControlValue(key: string): unknown {
    const s = this.plugin.settings;
    switch (key) {
      case "licenseKey":
        return s.license.key;
      case "defaultDepth":
        return String(s.defaultDepth ?? 1);
      case "maxNotes":
        return String(s.maxNotes ?? DEFAULT_MAX_NOTES);
      case "defaultFormat":
        return s.defaultFormat ?? "markdown";
      case "maskByDefault":
        return s.maskByDefault === true;
      case "includeFrontmatter":
        return s.includeFrontmatter === true;
      case "includeInstructions":
        return s.includeInstructions !== false;
      case "instructions":
        return s.instructions;
      case "extraPrivateTags":
        return s.extraPrivateTags;
      case "extraPrivateKeys":
        return s.extraPrivateKeys;
      default:
        return undefined;
    }
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const s = this.plugin.settings;
    switch (key) {
      case "licenseKey":
        s.license.key = String(value ?? "").trim();
        break;
      case "defaultDepth": {
        const depth = Number(value);
        if (Number.isFinite(depth)) s.defaultDepth = Math.min(5, Math.max(0, Math.round(depth)));
        break;
      }
      case "maxNotes": {
        const maxNotes = Number(String(value ?? "").replace(/[^0-9]/g, ""));
        if (Number.isFinite(maxNotes) && maxNotes > 0) s.maxNotes = Math.min(200, Math.max(1, Math.round(maxNotes)));
        break;
      }
      case "defaultFormat": {
        const format = String(value ?? "");
        if ((OUTPUT_FORMATS as readonly string[]).includes(format)) {
          s.defaultFormat = format as typeof s.defaultFormat;
        }
        break;
      }
      case "maskByDefault":
        s.maskByDefault = value === true;
        break;
      case "includeFrontmatter":
        s.includeFrontmatter = value === true;
        break;
      case "includeInstructions":
        s.includeInstructions = value !== false;
        break;
      case "instructions":
        s.instructions = String(value ?? "");
        break;
      case "extraPrivateTags":
        s.extraPrivateTags = String(value ?? "");
        break;
      case "extraPrivateKeys":
        s.extraPrivateKeys = String(value ?? "");
        break;
      default:
        break;
    }
    await this.plugin.saveSettings();
    const tab = this as unknown as { refreshDomState?: () => void };
    if (typeof tab.refreshDomState === "function") tab.refreshDomState();
  }

  private maskingHistorySummary(): string {
    const sessions = this.plugin.settings.maskSessions;
    if (sessions.length === 0) return "No masking sessions are stored.";
    const latest = sessions[0];
    const types = summarizeMaskEntries(latest.entries)
      .map((item) => `${maskTypeLabel(item.type)} ×${item.count}`)
      .join(", ");
    return `${sessions.length} session(s) stored locally (latest: ${latest.rootTitle || latest.rootPath} — ${latest.entries.length} masked value(s): ${types}).`;
  }

  /**
   * Declarative settings definitions (Obsidian 1.13+): indexed by settings
   * search and rendered without the legacy display() fallback below.
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const plugin = this.plugin;
    const settings = plugin.settings;
    const isPro = plugin.isPro();
    const now = Date.now();
    const proDisabled = (): boolean => !plugin.isPro();

    return [
      {
        type: "group",
        heading: "License",
        items: [
          {
            name: "License status",
            desc: describeLicenseState(settings.license, now)
          },
          {
            name: "Verify license now",
            desc: "Check your saved license key with Gumroad.",
            action: () => {
              void plugin.verifyLicense(true);
            }
          },
          {
            name: `Buy VaultPack Pro — ${PRO_PRICE_LABEL}`,
            desc: "Opens the Gumroad checkout page in your browser.",
            action: () => plugin.openGumroad()
          },
          {
            name: "License key",
            desc: `Paste the license key from your Gumroad receipt. VaultPack Pro is a ${PRO_PRICE_LABEL} lifetime license.`,
            control: {
              type: "text",
              key: "licenseKey",
              placeholder: "XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX",
              defaultValue: ""
            }
          },
          {
            name: "Offline grace",
            desc: "A verified Pro license is cached for 7 days offline. If Gumroad cannot be reached, Pro stays active during that grace period; refunded, disputed or charged-back purchases lock immediately."
          }
        ]
      },
      {
        type: "group",
        heading: "Bundle",
        items: [
          {
            name: "Default link depth",
            desc: isPro
              ? "How many levels of [[wiki links]] to follow from the note. 0 = only the current note."
              : "Free bundles the current note and its 1-level wiki links. Deeper link levels are a Pro feature.",
            control: {
              type: "dropdown",
              key: "defaultDepth",
              options: depthOptions(),
              defaultValue: "1",
              disabled: proDisabled
            }
          },
          {
            name: "Max notes per bundle",
            desc: isPro
              ? "Upper limit of notes included in one bundle (1–200)."
              : "Free bundles up to 5 notes. Larger bundles are a Pro feature.",
            control: {
              type: "text",
              key: "maxNotes",
              placeholder: String(DEFAULT_MAX_NOTES),
              defaultValue: String(DEFAULT_MAX_NOTES),
              disabled: proDisabled
            }
          },
          {
            name: "Default output preset",
            desc: isPro
              ? "Markdown for ChatGPT, XML for Claude, or JSON for apps and scripts."
              : "Free uses ChatGPT Markdown. Claude XML and JSON presets are a Pro feature.",
            control: {
              type: "dropdown",
              key: "defaultFormat",
              options: formatOptions(),
              defaultValue: "markdown",
              disabled: proDisabled
            }
          },
          {
            name: "Mask sensitive data by default",
            desc: isPro
              ? "Replace emails, API keys, phone numbers, card numbers and other secrets with [TYPE_n] placeholders before the bundle is copied."
              : "Automatic masking is a Pro feature. Free still detects and warns about sensitive data.",
            control: {
              type: "toggle",
              key: "maskByDefault",
              defaultValue: false,
              disabled: proDisabled
            }
          },
          {
            name: "Include YAML frontmatter in note content",
            desc: "Off: frontmatter is omitted from each note body (title, path and tags are still listed in the bundle header).",
            control: {
              type: "toggle",
              key: "includeFrontmatter",
              defaultValue: false
            }
          },
          {
            name: "Include instructions header",
            desc: "Add an instructions section at the top of the bundle for the AI model.",
            control: {
              type: "toggle",
              key: "includeInstructions",
              defaultValue: true
            }
          },
          {
            name: "Custom instructions",
            desc: isPro
              ? "Text placed in the bundle's instructions header (up to 2,000 characters)."
              : "Custom instructions are a Pro feature. Free uses the default instructions text.",
            control: {
              type: "textarea",
              key: "instructions",
              rows: 3,
              defaultValue: "",
              disabled: proDisabled
            }
          }
        ]
      },
      {
        type: "group",
        heading: "Privacy filter",
        items: [
          {
            name: "Built-in private filter",
            desc: "Always on: notes with a #private tag or private: true / ai_exclude: true / exclude_from_ai: true / ai: false / exclude: true in frontmatter are never bundled, on Free and Pro."
          },
          {
            name: "Additional private tags",
            desc: isPro
              ? "Comma or newline separated tags (without #) that are treated like #private."
              : "Custom exclusion tags are a Pro feature.",
            control: {
              type: "textarea",
              key: "extraPrivateTags",
              rows: 2,
              placeholder: "secret, work/client",
              defaultValue: "",
              disabled: proDisabled
            }
          },
          {
            name: "Additional private frontmatter keys",
            desc: isPro
              ? "Comma separated frontmatter keys that mark a note as private when set to true."
              : "Custom exclusion keys are a Pro feature.",
            control: {
              type: "text",
              key: "extraPrivateKeys",
              placeholder: "confidential, internal",
              defaultValue: "",
              disabled: proDisabled
            }
          }
        ]
      },
      {
        type: "group",
        heading: "Masking",
        items: [
          {
            name: "Masking history",
            desc: this.maskingHistorySummary()
          },
          {
            name: "Clear masking history",
            desc: "Delete all stored token → value maps. AI replies from older bundles can no longer be unmasked.",
            action: () => {
              void plugin.clearMaskSessions().then(() => this.refreshDeclarative());
            }
          }
        ]
      },
      {
        type: "group",
        heading: "About",
        items: [
          {
            name: "Free vs Pro",
            desc: `Free (MIT): current note + 1-level wiki links (up to 5 notes), Markdown bundle copy, token estimate, sensitive-data detection warning, built-in #private filter. Pro (${PRO_PRICE_LABEL} lifetime license via Gumroad): depth up to 5 and up to 200 notes, folder/tag batch bundles, one-click masking + AI reply unmasking, Claude XML and JSON presets, custom privacy filter rules and custom instructions.`
          },
          {
            name: "Network use",
            desc: "VaultPack processes your notes entirely on this device. The only network request is Gumroad license verification (api.gumroad.com) when you save a license key, at most once every 24 hours. No telemetry, no ads, no analytics."
          }
        ]
      }
    ];
  }

  /** Legacy fallback for Obsidian versions older than 1.13. */
  display(): void {
    const { containerEl } = this;
    const plugin = this.plugin;
    const settings = plugin.settings;
    const isPro = plugin.isPro();
    const now = Date.now();

    containerEl.empty();
    containerEl.addClass("vaultpack-settings");

    // ---- License ----
    new Setting(containerEl).setName("License").setHeading();

    const statusSetting = new Setting(containerEl)
      .setName("License status")
      .setDesc(describeLicenseState(settings.license, now));
    statusSetting.addButton((button) =>
      button.setButtonText("Verify now").onClick(async () => {
        await plugin.verifyLicense(true);
      })
    );
    statusSetting.addButton((button) =>
      button
        .setButtonText(`Buy Pro — ${PRO_PRICE_LABEL}`)
        .setCta()
        .onClick(() => plugin.openGumroad())
    );

    new Setting(containerEl)
      .setName("License key")
      .setDesc(`Paste the license key from your Gumroad receipt. VaultPack Pro is a ${PRO_PRICE_LABEL} lifetime license.`)
      .addText((text) => {
        text
          .setPlaceholder("XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX")
          .setValue(settings.license.key)
          .onChange(async (value) => {
            settings.license.key = value.trim();
            await plugin.saveSettings();
          });
        text.inputEl.addClass("vaultpack-license-input");
        text.inputEl.setAttribute("autocomplete", "off");
        text.inputEl.setAttribute("spellcheck", "false");
      })
      .addButton((button) =>
        button.setButtonText("Verify").onClick(async () => {
          await plugin.verifyLicense(true);
        })
      );

    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "A verified Pro license is cached for 7 days offline. If Gumroad cannot be reached, Pro stays active during that grace period; refunded, disputed or charged-back purchases lock immediately."
    });

    // ---- Bundle ----
    new Setting(containerEl).setName("Bundle").setHeading();

    new Setting(containerEl)
      .setName("Default link depth")
      .setDesc(
        isPro
          ? "How many levels of [[wiki links]] to follow from the note. 0 = only the current note."
          : "Free bundles the current note and its 1-level wiki links. Deeper link levels are a Pro feature."
      )
      .addDropdown((dropdown) => {
        for (const [value, label] of Object.entries(depthOptions())) dropdown.addOption(value, label);
        dropdown
          .setValue(String(settings.defaultDepth ?? 1))
          .setDisabled(!isPro)
          .onChange(async (value) => {
            settings.defaultDepth = Math.min(5, Math.max(0, Number(value) || 0));
            await plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Max notes per bundle")
      .setDesc(isPro ? "Upper limit of notes included in one bundle (1–200)." : "Free bundles up to 5 notes. Larger bundles are a Pro feature.")
      .addText((text) => {
        text
          .setPlaceholder(String(DEFAULT_MAX_NOTES))
          .setValue(String(settings.maxNotes ?? DEFAULT_MAX_NOTES))
          .setDisabled(!isPro)
          .onChange(async (value) => {
            const parsed = Number(value.replace(/[^0-9]/g, ""));
            if (Number.isFinite(parsed) && parsed > 0) {
              settings.maxNotes = Math.min(200, Math.max(1, Math.round(parsed)));
              await plugin.saveSettings();
            }
          });
      });

    new Setting(containerEl)
      .setName("Default output preset")
      .setDesc(isPro ? "Markdown for ChatGPT, XML for Claude, or JSON for apps and scripts." : "Free uses ChatGPT Markdown. Claude XML and JSON presets are a Pro feature.")
      .addDropdown((dropdown) => {
        for (const [value, label] of Object.entries(formatOptions())) dropdown.addOption(value, label);
        dropdown
          .setValue(settings.defaultFormat ?? "markdown")
          .setDisabled(!isPro)
          .onChange(async (value) => {
            if ((OUTPUT_FORMATS as readonly string[]).includes(value)) {
              settings.defaultFormat = value as typeof settings.defaultFormat;
              await plugin.saveSettings();
            }
          });
      });

    new Setting(containerEl)
      .setName("Mask sensitive data by default")
      .setDesc(
        isPro
          ? "Replace emails, API keys, phone numbers, card numbers and other secrets with [TYPE_n] placeholders before the bundle is copied."
          : "Automatic masking is a Pro feature. Free still detects and warns about sensitive data."
      )
      .addToggle((toggle) =>
        toggle.setValue(settings.maskByDefault === true).setDisabled(!isPro).onChange(async (value) => {
          settings.maskByDefault = value;
          await plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Include YAML frontmatter in note content")
      .setDesc("Off: frontmatter is omitted from each note body (title, path and tags are still listed in the bundle header).")
      .addToggle((toggle) =>
        toggle.setValue(settings.includeFrontmatter === true).onChange(async (value) => {
          settings.includeFrontmatter = value;
          await plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Include instructions header")
      .setDesc("Add an instructions section at the top of the bundle for the AI model.")
      .addToggle((toggle) =>
        toggle.setValue(settings.includeInstructions !== false).onChange(async (value) => {
          settings.includeInstructions = value;
          await plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Custom instructions")
      .setDesc(isPro ? "Text placed in the bundle's instructions header (up to 2,000 characters)." : "Custom instructions are a Pro feature. Free uses the default instructions text.")
      .addTextArea((text) => {
        text
          .setPlaceholder("Instructions for the AI model…")
          .setValue(settings.instructions)
          .setDisabled(!isPro)
          .onChange(async (value) => {
            settings.instructions = value;
            await plugin.saveSettings();
          });
        text.inputEl.rows = 3;
        text.inputEl.cols = 42;
      });

    // ---- Privacy filter ----
    new Setting(containerEl).setName("Privacy filter").setHeading();

    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "Always on: notes with a #private tag or private: true / ai_exclude: true / exclude_from_ai: true / ai: false / exclude: true in frontmatter are never bundled, on Free and Pro."
    });

    new Setting(containerEl)
      .setName("Additional private tags")
      .setDesc(isPro ? "Comma or newline separated tags (without #) that are treated like #private." : "Custom exclusion tags are a Pro feature.")
      .addTextArea((text) => {
        text
          .setPlaceholder("secret, work/client")
          .setValue(settings.extraPrivateTags)
          .setDisabled(!isPro)
          .onChange(async (value) => {
            settings.extraPrivateTags = value;
            await plugin.saveSettings();
          });
        text.inputEl.rows = 2;
        text.inputEl.cols = 42;
      });

    new Setting(containerEl)
      .setName("Additional private frontmatter keys")
      .setDesc(isPro ? "Comma separated frontmatter keys that mark a note as private when set to true." : "Custom exclusion keys are a Pro feature.")
      .addText((text) => {
        text
          .setPlaceholder("confidential, internal")
          .setValue(settings.extraPrivateKeys)
          .setDisabled(!isPro)
          .onChange(async (value) => {
            settings.extraPrivateKeys = value;
            await plugin.saveSettings();
          });
      });

    // ---- Masking ----
    new Setting(containerEl).setName("Masking").setHeading();

    new Setting(containerEl)
      .setName("Masking history")
      .setDesc(this.maskingHistorySummary())
      .addButton((button) =>
        button.setButtonText("Clear history").onClick(async () => {
          await plugin.clearMaskSessions();
          this.display();
        })
      );

    // ---- About ----
    new Setting(containerEl).setName("About").setHeading();
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: `Free (MIT): current note + 1-level wiki links (up to 5 notes), Markdown bundle copy, token estimate, sensitive-data detection warning, built-in #private filter. Pro (${PRO_PRICE_LABEL} lifetime license via Gumroad): depth up to 5 and up to 200 notes, folder/tag batch bundles, one-click masking + AI reply unmasking, Claude XML and JSON presets, custom privacy filter rules and custom instructions.`
    });
    containerEl.createEl("p", {
      cls: "vaultpack-setting-note",
      text: "Network use: VaultPack processes your notes entirely on this device. The only network request is Gumroad license verification (api.gumroad.com) when you save a license key, at most once every 24 hours. No telemetry, no ads, no analytics."
    });
  }
}
