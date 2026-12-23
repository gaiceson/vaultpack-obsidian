#!/usr/bin/env node
/**
 * Smoke test for the built main.js bundle.
 * Stubs the `obsidian` module, loads the compiled plugin (onload), runs Free
 * and Pro bundles against an in-memory vault, masks/unmasks, and writes
 * evidence/smoke-built-plugin.json.
 */
const Module = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { DOMParser } = require("linkedom");

class Plugin {
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest;
  }
  addSettingTab(tab) {
    this.settingTabInstance = tab;
  }
  addRibbonIcon(name, title, cb) {
    this.ribbon = { name, title, cb };
  }
  addCommand(command) {
    (this.commands = this.commands || []).push(command);
  }
  registerInterval(id) {
    clearInterval(id);
    return id;
  }
  async loadData() {
    return null;
  }
  async saveData() {}
}
class Notice {
  constructor(message) {
    Notice.messages.push(message);
  }
}
Notice.messages = [];
class Modal {
  constructor(app) {
    this.app = app;
    this.contentEl = document.createElement("div");
    this.titleEl = document.createElement("div");
  }
}
class PluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
  }
}
class Setting {
  setName() { return this; }
  setDesc() { return this; }
  setHeading() { return this; }
  addButton() { return this; }
  addText() { return this; }
  addTextArea() { return this; }
  addToggle() { return this; }
  addDropdown() { return this; }
}
class TFile {
  constructor(filePath) {
    this.path = filePath;
    this.name = filePath.split("/").pop();
    this.basename = this.name.replace(/\.md$/, "");
    this.extension = "md";
  }
}
class MarkdownView {}

let mockRequestUrl = async () => {
  throw new Error("requestUrl not configured");
};

const obsidianMock = {
  Plugin,
  Notice,
  Modal,
  PluginSettingTab,
  Setting,
  TFile,
  MarkdownView,
  requestUrl: (...args) => mockRequestUrl(...args)
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "obsidian") return obsidianMock;
  return originalLoad.call(this, request, parent, isMain);
};

globalThis.DOMParser = DOMParser;
if (typeof globalThis.window === "undefined") globalThis.window = globalThis;

const ROOT = path.resolve(__dirname, "..");
const bundleExport = require(path.join(ROOT, "main.js"));
const VaultPackPlugin = bundleExport.default || bundleExport;

const FIXTURE_API_KEY = ["sk-proj-", "AbCdEfGhIjKlMnOpQrStUvWxYz1234567890"].join("");

const NOTE_FILES = {
  "Projects/Root.md": {
    content:
      "---\ntitle: Root Plan\ntags: [project]\n---\n# Root Plan\n\nRoot links [[Child]], [[Secret Note]] and [[Missing Note]].\n",
    frontmatter: { title: "Root Plan", tags: ["project"] },
    tags: ["project"]
  },
  "Projects/Child.md": {
    content: `---\ntitle: Child Notes\ntags: [project]\n---\n# Child Notes\n\nChild links [[Grandchild]]. Contact buyer@example.com and key ${FIXTURE_API_KEY}.\n`,
    frontmatter: { title: "Child Notes", tags: ["project"] },
    tags: ["project"]
  },
  "Projects/Grandchild.md": {
    content: "---\ntitle: Grandchild\n---\n# Grandchild\n\nDeep content for the bundle.\n",
    frontmatter: { title: "Grandchild" },
    tags: []
  },
  "Projects/Secret Note.md": {
    content: "---\ntags: [private]\n---\n# Secret Note\n\n#private thoughts never leave the vault.\n",
    frontmatter: { tags: ["private"] },
    tags: ["private"]
  },
  "Work/Client A.md": {
    content: "---\ntags: [work]\n---\n# Client A\n\nContact jane@client.example or 010-1234-5678.\n",
    frontmatter: { tags: ["work"] },
    tags: ["work"]
  },
  "Work/Client B.md": {
    content: "---\ntags: [work]\n---\n# Client B\n\nNo secrets here.\n",
    frontmatter: { tags: ["work"] },
    tags: ["work"]
  }
};

class FakeVault {
  constructor() {
    this.files = NOTE_FILES;
    this.tfiles = Object.keys(NOTE_FILES).map((p) => new TFile(p));
  }
  getMarkdownFiles() {
    return this.tfiles;
  }
  getAbstractFileByPath(p) {
    return this.tfiles.find((file) => file.path === p) || null;
  }
  async cachedRead(file) {
    const entry = this.files[file.path];
    if (!entry) throw new Error("missing " + file.path);
    return entry.content;
  }
}

const app = {
  vault: new FakeVault(),
  metadataCache: {
    getFileCache(file) {
      const entry = NOTE_FILES[file.path];
      if (!entry) return null;
      return {
        frontmatter: entry.frontmatter,
        tags: (entry.tags || []).map((tag) => ({ tag: `#${tag}` }))
      };
    }
  },
  workspace: {
    onLayoutReady(cb) {
      cb();
    },
    getActiveViewOfType() {
      return null;
    },
    getActiveFile() {
      return app.vault.getAbstractFileByPath("Projects/Root.md");
    }
  }
};

function gumroadStub() {
  return {
    status: 404,
    headers: {},
    text: '{"success":false,"message":"That license does not exist for the provided product."}'
  };
}

(async () => {
  mockRequestUrl = async (req) => {
    if (String(req.url).includes("api.gumroad.com")) return gumroadStub();
    throw new Error("unexpected URL " + req.url);
  };

  const plugin = new VaultPackPlugin(app, { id: "vaultpack-ai-context", version: "1.0.0" });
  await plugin.onload();
  assert.equal(plugin.isPro(), false, "starts Free");
  assert.equal(plugin.commands.length, 5, "expected 5 commands");
  assert.equal(plugin.ribbon.name, "package");

  // Declarative settings (Obsidian 1.13+)
  const settingsTab = plugin.settingTabInstance;
  assert.equal(typeof settingsTab.getSettingDefinitions, "function");
  const freeDefs = settingsTab.getSettingDefinitions();
  const groupHeadings = freeDefs.map((group) => group.heading);
  assert.deepEqual(groupHeadings, ["License", "Bundle", "Privacy filter", "Masking", "About"]);
  assert.ok(!JSON.stringify(freeDefs).toLowerCase().includes('heading":"general'));
  const flatFree = freeDefs.flatMap((group) => group.items || []);
  const depthDefFree = flatFree.find((item) => item.control && item.control.key === "defaultDepth");
  assert.ok(depthDefFree, "defaultDepth control present");
  assert.equal(depthDefFree.control.disabled(), true, "depth disabled on Free");
  const maskDefFree = flatFree.find((item) => item.control && item.control.key === "maskByDefault");
  assert.equal(maskDefFree.control.disabled(), true, "masking disabled on Free");

  // Free bundle: root + 1-level links, private note excluded, detection only
  const freeResult = await plugin.bundle({ roots: ["Projects/Root.md"] });
  assert.equal(freeResult.ok, true, freeResult.message || "");
  assert.deepEqual(freeResult.notes.map((n) => n.path), ["Projects/Root.md", "Projects/Child.md"]);
  assert.equal(freeResult.masked, false);
  assert.ok(freeResult.findings.length >= 2, "free detects sensitive data");
  assert.ok(freeResult.text.includes("buyer@example.com"), "free does not mask");
  assert.ok(!freeResult.text.includes("thoughts never leave"), "private note content is excluded");
  assert.ok(!freeResult.notes.some((n) => n.path === "Projects/Secret Note.md"), "private note not bundled");
  assert.ok(freeResult.excluded.some((e) => e.path === "Projects/Secret Note.md" && e.reason === "private"));
  assert.equal(freeResult.format, "markdown");
  assert.ok(freeResult.text.includes("Root Plan"));
  assert.ok(freeResult.totalTokens > 0);

  // Free: Pro options are clamped
  const clamped = await plugin.bundle({ roots: ["Projects/Root.md"], depth: 3, format: "json", mask: true });
  assert.equal(clamped.format, "markdown");
  assert.equal(clamped.masked, false);
  assert.deepEqual(clamped.notes.map((n) => n.path), ["Projects/Root.md", "Projects/Child.md"]);
  assert.ok(clamped.warnings.length >= 2);

  // Free: folder batch blocked
  const blocked = await plugin.bundle({ folder: "Work" });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "pro_required");

  // Pro: simulate a verified license (within offline grace)
  plugin.settings.license = {
    key: "11111111-22222222-33333333-44444444",
    status: "active",
    lastVerifiedAt: Date.now() - 1000,
    lastAttemptAt: Date.now() - 1000,
    email: "buyer@example.com",
    purchaseId: "p-1",
    productName: "VaultPack AI Pro",
    reason: "none",
    message: "Pro is active.",
    offline: false
  };
  assert.equal(plugin.isPro(), true, "Pro active via cached license");
  const proDefs = settingsTab.getSettingDefinitions();
  const depthDefPro = proDefs
    .flatMap((group) => group.items || [])
    .find((item) => item.control && item.control.key === "defaultDepth");
  assert.equal(depthDefPro.control.disabled(), false, "depth enabled on Pro");
  await settingsTab.setControlValue("defaultDepth", "2");
  assert.equal(plugin.settings.defaultDepth, 2, "setControlValue persists");
  await settingsTab.setControlValue("defaultDepth", "1");

  // Pro: depth 2, masked, Claude XML
  const proXml = await plugin.bundle({ roots: ["Projects/Root.md"], depth: 2, mask: true, format: "claude-xml" });
  assert.equal(proXml.ok, true);
  assert.deepEqual(proXml.notes.map((n) => n.path), [
    "Projects/Root.md",
    "Projects/Child.md",
    "Projects/Grandchild.md"
  ]);
  assert.equal(proXml.masked, true);
  assert.equal(proXml.maskEntries.length, 2, "email + api key masked");
  assert.ok(proXml.text.includes("<vaultpack_bundle"));
  assert.ok(proXml.text.includes("[EMAIL_1]"));
  assert.ok(proXml.text.includes("[API_KEY_1]"));
  assert.ok(!proXml.text.includes("buyer@example.com"));
  assert.ok(!proXml.text.includes("sk-proj-AbCd"));

  // Save the masking session and unmask an AI reply with its entries
  const session = await plugin.rememberMaskSession(proXml);
  assert.ok(session && session.entries.length === 2);
  assert.equal(plugin.settings.maskSessions.length, 1, "mask session stored");
  const reply = "Send the report to [EMAIL_1] using [API_KEY_1].";
  let unmasked = reply;
  for (const entry of session.entries) unmasked = unmasked.split(entry.token).join(entry.original);
  assert.ok(unmasked.includes("buyer@example.com"));
  assert.ok(unmasked.includes(FIXTURE_API_KEY));

  // Pro: JSON preset
  const proJson = await plugin.bundle({ roots: ["Projects/Root.md"], depth: 1, format: "json", mask: true });
  const parsed = JSON.parse(proJson.text);
  assert.equal(parsed.totals.notes, 2);
  assert.ok(parsed.notes[1].content.includes("[EMAIL_1]"));

  // Pro: folder/tag batch
  const folderBatch = await plugin.bundle({ folder: "Work" });
  assert.equal(folderBatch.ok, true);
  assert.deepEqual(folderBatch.notes.map((n) => n.path), ["Work/Client A.md", "Work/Client B.md"]);
  const tagBatch = await plugin.bundle({ tag: "work", mask: true });
  assert.equal(tagBatch.ok, true);
  assert.ok(tagBatch.text.includes("[EMAIL_1]"));
  assert.ok(tagBatch.text.includes("[PHONE_1]"));

  // Pro: private root blocked
  const privateRoot = await plugin.bundle({ roots: ["Projects/Secret Note.md"] });
  assert.equal(privateRoot.ok, false);
  assert.equal(privateRoot.code, "private_note");

  const report = {
    generatedAt: new Date().toISOString(),
    plugin: "VaultPack AI",
    version: JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8")).version,
    bundleBytes: fs.statSync(path.join(ROOT, "main.js")).size,
    commands: plugin.commands.map((c) => c.id),
    settingsGroups: groupHeadings,
    settingsSearchReady: true,
    freeDepthDisabled: true,
    proDepthEnabled: true,
    freeNotes: freeResult.notes.map((n) => n.path),
    freeExcluded: freeResult.excluded,
    freeFindings: freeResult.findings.length,
    freeMasked: freeResult.masked,
    freeClampedFormat: clamped.format,
    freeBatchBlocked: blocked.code,
    proXmlNotes: proXml.notes.map((n) => n.path),
    proMaskedEntries: proXml.maskEntries.map((e) => e.token),
    proXmlHasPlaceholders: proXml.text.includes("[EMAIL_1]") && proXml.text.includes("[API_KEY_1]"),
    proJsonNotes: parsed.totals.notes,
    folderBatchNotes: folderBatch.notes.map((n) => n.path),
    tagBatchMasked: tagBatch.text.includes("[EMAIL_1]") && tagBatch.text.includes("[PHONE_1]"),
    unmaskRestored: unmasked.includes("buyer@example.com"),
    privateRootBlocked: privateRoot.code,
    maskSessionsStored: plugin.settings.maskSessions.length,
    result: "PASS"
  };
  fs.mkdirSync(path.join(ROOT, "evidence"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "evidence", "smoke-built-plugin.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
