import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GUMROAD_PRODUCT_ID, GUMROAD_PRODUCT_URL } from "../src/config";

const ROOT = resolve(__dirname, "..");

function readJson(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(ROOT, file), "utf8")) as Record<string, unknown>;
}

function readText(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}

describe("Obsidian manifest and release metadata", () => {
  const manifest = readJson("manifest.json");
  const versions = readJson("versions.json");

  it("has a valid, unique plugin id", () => {
    const id = String(manifest.id);
    expect(id).toBe("vaultpack-ai-context");
    expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(id).not.toContain("obsidian");
    expect(id.endsWith("plugin")).toBe(false);
  });

  it("has a compliant name", () => {
    const name = String(manifest.name);
    expect(name.toLowerCase()).not.toContain("obsidian");
    expect(name.toLowerCase()).not.toContain("plugin");
    expect(name.length).toBeGreaterThan(3);
    expect(name.length).toBeLessThanOrEqual(50);
    expect(name).toMatch(/^[A-Za-z0-9 +()-]+$/);
  });

  it("has a compliant description (<=250 chars, ends with a period, no emoji)", () => {
    const description = String(manifest.description);
    expect(Array.from(description).length).toBeLessThanOrEqual(250);
    expect(description.endsWith(".")).toBe(true);
    expect(description).not.toMatch(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u);
    expect(description.toLowerCase()).not.toContain("this is a plugin");
  });

  it("declares version, minAppVersion, author, authorUrl, isDesktopOnly", () => {
    expect(manifest.version).toBe("1.0.1");
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.minAppVersion).toBe("1.5.0");
    expect(manifest.author).toBe("Ohtoson");
    expect(manifest.authorUrl).toBe("https://github.com/gaiceson");
    expect(manifest.isDesktopOnly).toBe(false);
    expect(manifest.fundingUrl).toBeUndefined();
  });

  it("versions.json maps the release version to minAppVersion", () => {
    expect(versions["1.0.0"]).toBe(manifest.minAppVersion);
    expect(versions["1.0.1"]).toBe(manifest.minAppVersion);
  });

  it("uses the live Gumroad product id", () => {
    expect(GUMROAD_PRODUCT_ID).not.toContain("REPLACE");
    expect(GUMROAD_PRODUCT_ID.length).toBeGreaterThan(10);
    expect(GUMROAD_PRODUCT_URL).toBe("https://gaiceson.gumroad.com/l/vaultpack-pro");
  });
});

describe("repository compliance files", () => {
  it("includes an MIT LICENSE", () => {
    const license = readText("LICENSE");
    expect(license.startsWith("MIT License")).toBe(true);
    expect(license).toContain("Copyright (c) 2026 Ohtoson");
    expect(license).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
  });

  it("README discloses payment, network use, license and the Gumroad URL", () => {
    const readme = readText("README.md");
    expect(readme).toContain("Payment required for full access");
    expect(readme).toContain("Network use");
    expect(readme).toContain(GUMROAD_PRODUCT_URL);
    expect(readme).toContain("api.gumroad.com/v2/licenses/verify");
    expect(readme).toContain("$19");
    expect(readme).toContain("MIT");
    expect(readme).toContain("7 days offline");
    expect(readme).toContain("increment_uses_count=false");
    expect(readme.toLowerCase()).toContain("trademark");
  });

  it("has a non-empty styles.css and built main.js", () => {
    expect(statSync(join(ROOT, "styles.css")).size).toBeGreaterThan(100);
    expect(existsSync(join(ROOT, "main.js"))).toBe(true);
    expect(statSync(join(ROOT, "main.js")).size).toBeGreaterThan(5000);
  });

  it("main.js is readable (not minified/obfuscated) and has no eval", () => {
    const main = readText("main.js");
    expect(main).toContain("VaultPack AI — Context Bundler & Secret Masker");
    expect(main).toContain("api.gumroad.com");
    expect(main).toContain(GUMROAD_PRODUCT_ID);
    expect(main).not.toContain("eval(");
    expect(main).not.toMatch(/atob\s*\(/);
    expect(main.split("\n").length).toBeGreaterThan(200);
    expect(main.length / main.split("\n").length).toBeLessThan(200);
  });

  it("includes the Gumroad product and Obsidian submission docs", () => {
    expect(existsSync(join(ROOT, "docs", "GUMROAD_PRODUCT.md"))).toBe(true);
    expect(existsSync(join(ROOT, "docs", "OBSIDIAN_SUBMISSION.md"))).toBe(true);
    expect(readText("docs/GUMROAD_PRODUCT.md")).toContain("vaultpack-pro");
  });
});

describe("source code policy checks", () => {
  function walk(dir: string): string[] {
    const files: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) files.push(...walk(full));
      else if (full.endsWith(".ts")) files.push(full);
    }
    return files;
  }

  const sourceFiles = walk(join(ROOT, "src"));

  it("has source files and no telemetry / analytics / ad SDK references", () => {
    expect(sourceFiles.length).toBeGreaterThanOrEqual(10);
    for (const file of sourceFiles) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/google-analytics|gtag\(|posthog|mixpanel|segment\.io|amplitude|sentry/i);
      expect(text).not.toMatch(/\bconsole\.(log|debug|info)\(/);
      expect(text).not.toContain("eval(");
    }
  });

  it("never imports Node.js APIs (mobile-compatible, isDesktopOnly=false)", () => {
    for (const file of sourceFiles) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/from\s+["'](node:)?(fs|path|crypto|os|child_process|http|https|net|tls)["']/);
      expect(text).not.toMatch(/require\(["'].*["']\)/);
    }
  });

  it("no raw innerHTML/outerHTML/insertAdjacentHTML usage", () => {
    for (const file of sourceFiles) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toContain("innerHTML");
      expect(text).not.toContain("outerHTML");
      expect(text).not.toContain("insertAdjacentHTML");
    }
  });

  it("does not use regex lookbehind (unsupported on older mobile WebViews)", () => {
    for (const file of sourceFiles) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/\(\?<[=!]/);
    }
  });
});
