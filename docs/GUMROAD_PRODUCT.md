# VaultPack AI Pro — Gumroad product (created 2026-12-23 KST)

Created in the Gumroad account `gaiceson@gmail.com` (profile `마이더스손`). Existing products were not changed.

| Field | Value |
| --- | --- |
| Product name | VaultPack AI Pro — Context Bundler & Secret Masker |
| Product type | Digital product (one-time purchase) |
| Price | **$19 one-time lifetime license** (USD) |
| Gumroad editor id | `qbivhm` — https://gumroad.com/products/qbivhm/edit |
| URL slug | `vaultpack-pro` |
| **Gumroad product_id** | `i8ZGnVuc_gMkD0ajm6jEzA==` |
| Public page / checkout URL | https://gaiceson.gumroad.com/l/vaultpack-pro |
| License keys | **Enabled** — Content → Insert → License key block (unique key per sale; sample key shown on the editor page: `6F0E4C97-B72A4E69-A11BF6C4-AF6517E7`) |
| Status | **Published** (2026-12-23 16:17 KST) |
| Cover | `assets/vaultpack-pro-cover-1280x720.png` (uploaded as the product cover) |
| Thumbnail | `assets/vaultpack-pro-thumbnail-600x600.png` (uploaded) |
| Included file | `assets/VaultPack-AI-Pro-Quickstart.pdf` (5.8 KB) uploaded to Content |
| Summary | "Lifetime Pro license for VaultPack AI: bundle a note and its linked notes for ChatGPT or Claude, estimate tokens, auto-mask secrets as [EMAIL_1] placeholders, and unmask AI replies." |
| Description | 1,564-char English description (Pro feature list, activation steps, privacy note) |
| Evidence screenshot | `evidence/gumroad-product-page-2026-12-23.png` |

## License verification wiring in the plugin (`src/config.ts`, `src/license.ts`)

- Endpoint: `POST https://api.gumroad.com/v2/licenses/verify`
- Body: `product_id=i8ZGnVuc_gMkD0ajm6jEzA==`, `license_key=<user key>`, `increment_uses_count=false`
- Valid when `success=true` and purchase not refunded / disputed / chargebacked and no ended/failed/cancelled subscription.
- Re-checked at most once every 24 h (plugin hourly tick + settings "Verify now").
- **Offline grace:** if Gumroad cannot be reached (network / server error), a previously valid Pro license stays active for up to **7 days** from the last successful verification (`OFFLINE_GRACE_MS`), then locks until the next successful verification. Refund / dispute / chargeback lock immediately.
- Checkout button in modal and settings opens `https://gaiceson.gumroad.com/l/vaultpack-pro`.

## Live API check (2026-12-23 KST)

```
curl -X POST https://api.gumroad.com/v2/licenses/verify \
  -d 'product_id=i8ZGnVuc_gMkD0ajm6jEzA==' -d 'license_key=00000000-00000000-00000000-00000000' \
  -d 'increment_uses_count=false'
→ HTTP 404 {"success":false,"message":"That license does not exist for the provided product."}
```

The public page `https://gaiceson.gumroad.com/l/vaultpack-pro` returned HTTP 200 and shows `$19`, the cover image, the description, the license-key block, the included Quick Start PDF (1 file · PDF · 5.8 KB) and the “I want this!” checkout button, and embeds the same `product_id` in its product payload.

## Not verified

- A real paid purchase + activation with a real license key was not executed (no live purchase was made). The same `product_id` is exercised with mocked valid/invalid responses in `tests/license.test.ts` (25+ cases: active, product mismatch, refunded/disputed/chargebacked, subscription dates, 404/4xx/5xx/429, network error, malformed responses, offline grace 7-day boundary, re-verify interval, state transitions) plus the live fake-key API call returning 404 above and the built-bundle smoke test.
