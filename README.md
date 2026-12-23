# VaultPack AI - Context Bundler and Secret Masker

VaultPack AI turns a note — and the notes it links to through `[[wiki links]]` — into one clean, token-counted context bundle that you can paste into ChatGPT, Claude or any other AI chat. Before you paste, it detects emails, API keys, phone numbers, card numbers and other secrets, and on Pro it replaces them with reversible placeholders like `[EMAIL_1]` or `[API_KEY_1]`. When the AI answers, **Unmask AI reply** swaps the real values back.

- **Free**: current note + 1-level `[[wiki links]]` (up to 5 notes), Markdown bundle copy, real-time token estimate, sensitive-data detection warning, and a built-in `#private` filter. Works on desktop and mobile (`isDesktopOnly: false`).
- **Pro ($19 one-time lifetime license)**: automatic masking (`[EMAIL_1]`, `[API_KEY_1]`, ...) + AI reply unmasking, link depth up to 5 and up to 200 notes per bundle, folder and tag batch bundles, Claude XML / ChatGPT Markdown / JSON output presets, custom privacy filter rules and custom instructions.

## Payment required for full access

VaultPack AI is **freemium**. The core plugin is free and open source (MIT). **Payment is required for full access to the Pro features.**

| | Free | Pro — $19 one-time lifetime license |
| --- | --- | --- |
| Bundle current note + 1-level `[[wiki links]]` | Up to 5 notes | Up to 200 notes, depth 0–5 |
| ChatGPT Markdown output | ✓ | ✓ |
| Claude XML and JSON output presets | — | ✓ |
| Real-time token estimate | ✓ | ✓ |
| Sensitive-data detection warning | ✓ | ✓ |
| One-click automatic masking (`[EMAIL_1]`, `[API_KEY_1]`, ...) | — | ✓ |
| Unmask AI replies (restore original values) | — | ✓ |
| Folder and tag batch bundles | — | ✓ |
| Custom privacy filter tags / frontmatter keys | — | ✓ |
| Custom instructions header | — | ✓ |
| Built-in `#private` / `private: true` filter | ✓ | ✓ |
| License re-check with 7-day offline grace cache | — | ✓ |

**Buy VaultPack AI Pro ($19 one-time):** https://gaiceson.gumroad.com/l/vaultpack-pro

After purchase, Gumroad shows a license key on the receipt. Open **Settings → VaultPack AI**, paste the key into **License key**, and select **Verify**. Pro features unlock immediately.

- License verification uses Gumroad's public License API (`https://api.gumroad.com/v2/licenses/verify`) with `increment_uses_count=false`, so periodic checks never inflate your usage count.
- A verified Pro license is cached for **7 days offline**. If Gumroad cannot be reached (network or server error), Pro stays active during that grace period. Refunded, disputed or charged-back purchases lock immediately.
- VaultPack checks the stored license at most once every 24 hours in the background.

## Network use

VaultPack AI processes your notes entirely on this device. It does **not** include client-side telemetry, analytics, dynamic ads, or self-updaters, and it never uploads your vault or note contents.

The only network request is **Gumroad license verification**: when you save a license key, the plugin sends the key and its Gumroad product ID to `https://api.gumroad.com/v2/licenses/verify` using Obsidian's `requestUrl` (at most once every 24 hours) to confirm your Pro license. No account is required to use the Free features.

## Usage

1. Open a note and run the command **VaultPack AI: Bundle current note for AI** (or select the ribbon icon, **package**).
2. Review the preview: note count, token estimate, linked notes, missing links and any sensitive-data warning.
3. Select **Copy bundle** and paste it into your AI chat.
4. On Pro, turn on **Mask sensitive data** in the same dialog (or set it as the default in settings). Copy the bundle — the masking map is saved locally.
5. After the AI replies, run **VaultPack AI: Unmask AI reply**, paste the reply and select **Unmask**. Placeholders like `[EMAIL_1]` are replaced with the original values.

Other commands:

- **VaultPack AI: Bundle all notes in a folder** — Pro: batch bundle every note in a folder.
- **VaultPack AI: Bundle all notes with a tag** — Pro: batch bundle every note carrying a tag.
- **VaultPack AI: Verify Pro license** — re-checks your saved license key with Gumroad.

### What gets bundled

- The root note, then its wiki links level by level (breadth-first, document order) up to the chosen depth.
- `[[Note]]`, `[[Note|Alias]]`, `[[Note#Heading]]`, `![[Note]]` embeds and alias-based links are resolved; attachment embeds such as `![[diagram.png]]` become `[attached file: diagram.png]` placeholders. Links inside fenced code blocks and inline code are ignored.
- Wiki links in the bundled text are rewritten to readable plain text (e.g. `the Gamma note`, `Alpha Project > Overview`) so AI models do not get confused by `[[...]]` syntax.
- Notes tagged `#private` or with `private: true`, `private_note: true`, `ai_exclude: true`, `exclude_from_ai: true`, `ai: false` or `exclude: true` in frontmatter are **never** bundled, on Free and Pro. A private note is also not traversed through. On Pro you can add your own exclusion tags and frontmatter keys in settings.

### What gets masked (Pro)

The masking engine detects and replaces, with stable `[TYPE_n]` tokens:

- Email addresses — `[EMAIL_1]`
- API keys (OpenAI, Anthropic, GitHub, Stripe, Slack, AWS, Google, SendGrid) — `[API_KEY_1]`
- JWTs — `[JWT_1]`, Bearer tokens — `[BEARER_1]`
- PEM private key blocks — `[PRIVATE_KEY_1]`
- URL credentials (`https://user:pass@host`) — `[URL_CREDENTIAL_1]`
- `password: ...`, `api_key = ...`, `client_secret: ...` style assignments — `[SECRET_1]`
- Korean resident registration numbers (checksum-validated) — `[RRN_1]`
- Card numbers (Luhn-validated) — `[CARD_1]`
- Korean mobile / landline and international phone numbers — `[PHONE_1]`

The same value always receives the same token, so the AI's reply stays coherent. Unmasking tolerates small formatting variations models produce (`[email_1]`, `[ EMAIL_1 ]`, `[EMAIL\_1]`, backtick-wrapped tokens).

## Installation

### From the Obsidian Community directory (after review)

Open **Settings → Community plugins → Browse**, search for **VaultPack AI**, and select **Install**, then **Enable**.

### Manual / beta install (BRAT or manual)

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release: https://github.com/gaiceson/vaultpack-obsidian/releases/latest
2. Copy them into `<your-vault>/.obsidian/plugins/vaultpack-ai-context/`.
3. In Obsidian, enable **VaultPack AI - Context Bundler and Secret Masker** under **Settings → Community plugins**.

With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `gaiceson/vaultpack-obsidian`.

## Privacy

VaultPack AI runs locally in Obsidian. Masking happens in memory and in the preview text; stored settings (including an optional license key) and masking history (token → value maps, capped at 5 most recent sessions) live in `.obsidian/plugins/vaultpack-ai-context/data.json` inside your vault. Use **Clear masking history** in settings to delete them at any time. The only third-party request is the Gumroad license verification listed under **Network use** above.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Ohtoson.

"VaultPack AI" is not affiliated with or endorsed by Obsidian. Obsidian is a trademark of Dynalist Inc.

## Development

```bash
npm install
npm run typecheck
npm test          # Vitest unit/integration suite
npm run smoke     # loads the built main.js with a mocked Obsidian module and bundles fixtures end-to-end
npm run build     # esbuild -> main.js (not minified, not obfuscated)
```

Source is TypeScript under `src/`; tests are under `tests/`. The production bundle `main.js` is generated by `esbuild` with no minification or obfuscation, so it can be reviewed directly.
