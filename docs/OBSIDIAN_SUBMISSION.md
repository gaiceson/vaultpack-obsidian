# Obsidian Community directory submission record

## Release requirements (official docs, checked 2026-12-23)

- Repository root: `README.md`, `LICENSE` (MIT), `manifest.json`, `main.js`, `styles.css`, `versions.json`.
- `manifest.json`: `id` unique across all published plugins (`vaultpack-ai-context` — the plain id `vaultpack` is already taken by an unrelated plugin by another author, and plugin names must also be unique, hence the distinctive name "VaultPack AI - Context Bundler and Secret Masker"); lowercase letters/hyphens only; does not contain `obsidian`; does not end with `plugin`; description ≤ 250 chars ending with `.`; `minAppVersion` set; `isDesktopOnly: false` (browser/WebView APIs + `requestUrl` only).
- `fundingUrl` is omitted on purpose: the official submission requirements state that `fundingUrl` is only for donation services (Buy Me a Coffee, GitHub Sponsors). A paid Pro upgrade is disclosed in README under "Payment required for full access" instead (same as 1호기 ClipMark, which passed review without `fundingUrl`).
- GitHub Release tag must exactly match `manifest.json` version **without a `v` prefix** (`1.0.0`, `1.0.1`). The `v1.0.0` release requested in the brief is kept alongside the directory-compatible `1.0.0` release.
- Developer policies: no obfuscation (esbuild output is unminified), no client-side telemetry, no dynamic ads, no self-updater. README discloses **Payment required for full access** (Free vs Pro $19 one-time via Gumroad) and **Network use** (Gumroad license verification only).

## Submission route — important note (re-verified 2026-12-23)

The brief describes the older process of forking `obsidianmd/obsidian-releases` and opening a PR that appends the plugin to `community-plugins.json`.

As of 2026-12-23 the official "Submit your plugin" documentation (https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin) submits plugins through the **Obsidian Community directory** at https://community.obsidian.md. The `obsidianmd/obsidian-releases` REST pulls endpoint returns HTTP 404 (pull requests disabled), and `community-plugins.json` is generated from community.obsidian.md (it already lists `clipmark-web-clipper` after publication there). No PR can be opened on `obsidianmd/obsidian-releases`; the directory route below is the official one.

## Completed steps (2026-12-23 KST)

| Step | Result |
| --- | --- |
| Obsidian account | Existing account `gaiceson@gmail.com` (username `ohtoson`, GitHub `gaiceson` connected), reused from 1호기 ClipMark |
| Directory entry | https://community.obsidian.md/account/plugins/vaultpack-ai-context (id `vaultpack-ai-context`) |
| GitHub repo | https://github.com/gaiceson/vaultpack-obsidian (Public, `main`, topics `obsidian`, `obsidian-plugin`, `ai`, `privacy`, `secret-masking`, `claude`, `chatgpt`, `context-engineering`, homepage → Gumroad) |
| GitHub Release `v1.0.0` (brief) | https://github.com/gaiceson/vaultpack-obsidian/releases/tag/v1.0.0 — `main.js`, `manifest.json`, `styles.css` |
| GitHub Release `1.0.0` (directory tag) | https://github.com/gaiceson/vaultpack-obsidian/releases/tag/1.0.0 — same assets |
| GitHub Release `1.0.1` (current, review fixes) | https://github.com/gaiceson/vaultpack-obsidian/releases/tag/1.0.1 — review warnings fixed + `package-lock.json` added for build verification |

## Automated review history

1. **`1.0.0` (commit `b24be89`) — Completed, no Errors.** Results:
   - Releases: Pass except Recommendation (missing GitHub artifact attestations — optional).
   - Network requests: Pass (no suspicious network patterns).
   - Behavior: Vault Read Pass; Recommendations for Vault Enumeration and Clipboard Access (expected for a bundler that copies to the clipboard).
   - Source code: **2 Warnings** — unnecessary type assertion at `src/main.ts:186`; Promise returned in listener where a void return was expected at `src/ui/modals.ts:439`; Recommendation: legacy `display()` fallback kept for Obsidian < 1.13.
   - CSS lint: **1 Warning** — duplicate `background-color` at `styles.css:23`.
   - Dependencies: Pass (no vulnerable dependencies). Code obfuscation: Pass.
   - Build verification: Recommendation — could not run because no JavaScript lockfile was found (`package-lock.json` missing).
2. **Fixes in `1.0.1` (commit `29e3491`, release `1.0.1`):** removed the unnecessary assertion, moved the clipboard copy handler into a non-async method (`copyUnmasked`), removed the duplicate CSS declaration, and added `package-lock.json` (lockfileVersion 3) so the directory can reproduce `main.js` byte-for-byte.
3. **Preview scan of `main` (`29e3491`)** — see "Final status" below.

## Validation evidence

- `evidence/test-report-2026-12-23.json` — Vitest JSON report: **10 test files, 244/244 tests passed** (tokens, frontmatter/tags/private filter, wikilink parsing/resolution, masking detectors + unmask, formatters XML/JSON/Markdown, Free/Pro gating, bundler graph/batches/masking, settings, Gumroad license verification + 7-day offline grace, package/manifest policy checks).
- `evidence/smoke-built-plugin.json` — built `main.js` (108,527 B) loaded with a mocked Obsidian module: Free bundle (2 notes, private note excluded, detection only), Free clamping, folder batch blocked `pro_required`, Pro depth-2 masked Claude XML bundle (`[EMAIL_1]`, `[API_KEY_1]`), mask session stored + unmask, JSON preset, folder/tag batch, private root blocked — **PASS**.
- `evidence/gumroad-product-page-2026-12-23.png` — Gumroad $19 public product page.
- `evidence/github-release-v1.0.0-2026-12-23.png`, `evidence/github-release-v1.0.0-assets-2026-12-23.png` — GitHub release and its assets.
- `evidence/obsidian-community-entry-2026-12-23.png` — public Obsidian Community listing (see below).

## Final status (2026-12-23 16:33 KST)

- **1.0.1 release scan (commit `29e3491`): Completed. No Errors, no Warnings.**
  - Releases: Recommendation only (missing GitHub artifact attestations — optional).
  - Network requests: Pass — no suspicious network patterns found.
  - Behavior: Vault Read Pass; Recommendations for Vault Enumeration and Clipboard Access (expected for a bundler that copies to the clipboard).
  - Source code: Recommendation only (`display()` kept as a legacy fallback for Obsidian < 1.13; `getSettingDefinitions()` is implemented for 1.13+).
  - Dependencies: Pass — no vulnerable dependencies found.
  - Code obfuscation: Pass — no obfuscation detected.
  - Build verification: **Pass — "Build reproduced the release main.js byte-for-byte"** (after adding `package-lock.json`).
- Listing edited: 914-char English long description, short description 169/200 chars, **Payments: Optional payment**, paid-feature description 233/300 chars, category AI.
- **Published** and public listing verified: https://community.obsidian.md/plugins/vaultpack-ai-context
  - Shows **Add to Obsidian**, **Health: Excellent**, **Review: Passed**, Current version **1.0.1**, Payments **Optional**, Platforms **Desktop, Mobile**, Compatible with **Obsidian 1.5.0+**, License **MIT**, 3 releases.
- Evidence screenshot of the public listing: `evidence/obsidian-community-entry-2026-12-23.png`.
- The generated `community-plugins.json` feed in `obsidianmd/obsidian-releases` refreshes periodically; the listing itself is live now.
