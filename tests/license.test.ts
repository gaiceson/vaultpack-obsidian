import { describe, expect, it, vi } from "vitest";
import {
  applyLicenseVerification,
  buildLicenseVerifyBody,
  createEmptyLicenseState,
  describeLicenseState,
  evaluateGumroadResponse,
  isLicenseActive,
  licenseGraceUntil,
  normalizeLicenseKey,
  shouldReverify,
  verifyGumroadLicense,
  type LicenseFetcher,
  type LicenseState,
  type LicenseVerificationResult
} from "../src/license";
import { OFFLINE_GRACE_MS, REVERIFY_INTERVAL_MS } from "../src/config";
import { validGumroadPayload } from "./helpers";

const PRODUCT_ID = "test-product-id==";
const KEY = "11111111-22222222-33333333-44444444";
const T0 = Date.parse("2026-12-01T00:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

function activeState(key: string = KEY, verifiedAt: number = T0): LicenseState {
  return {
    key,
    status: "active",
    lastVerifiedAt: verifiedAt,
    lastAttemptAt: verifiedAt,
    email: "buyer@example.com",
    purchaseId: "purchase-123",
    productName: "VaultPack Pro",
    reason: "none",
    message: "Pro is active.",
    offline: false
  };
}

describe("license request helpers", () => {
  it("normalizes keys and builds the form body with increment_uses_count=false", () => {
    expect(normalizeLicenseKey("  abc-def ")).toBe("ABC-DEF");
    expect(buildLicenseVerifyBody("ab c", "id==")).toBe(
      "product_id=id%3D%3D&license_key=AB%20C&increment_uses_count=false"
    );
  });
});

describe("evaluateGumroadResponse", () => {
  it("accepts a valid lifetime purchase", () => {
    const result = evaluateGumroadResponse(validGumroadPayload, 200, T0, PRODUCT_ID);
    expect(result.outcome).toBe("active");
    expect(result.reason).toBe("none");
    expect(result.email).toBe("buyer@example.com");
    expect(result.purchaseId).toBe("purchase-123");
    expect(result.productName).toContain("VaultPack Pro");
    expect(result.endsAt).toBeNull();
  });

  it("rejects a key for a different product id", () => {
    const payload = { ...validGumroadPayload, purchase: { ...validGumroadPayload.purchase, product_id: "other==" } };
    const result = evaluateGumroadResponse(payload, 200, T0, PRODUCT_ID);
    expect(result.outcome).toBe("invalid_key");
    expect(result.reason).toBe("product_mismatch");
  });

  it("revokes refunded, disputed and chargebacked purchases", () => {
    for (const [field, reason] of [
      ["refunded", "refunded"],
      ["disputed", "disputed"],
      ["chargebacked", "chargebacked"]
    ] as const) {
      const payload = { ...validGumroadPayload, purchase: { ...validGumroadPayload.purchase, [field]: true } };
      const result = evaluateGumroadResponse(payload, 200, T0, PRODUCT_ID);
      expect(result.outcome).toBe("revoked");
      expect(result.reason).toBe(reason);
    }
  });

  it("handles subscription end/fail/cancel dates (past = revoked, future = active until then)", () => {
    const past = new Date(T0 - DAY).toISOString();
    const future = new Date(T0 + 5 * DAY).toISOString();
    for (const [field, reason] of [
      ["subscription_ended_at", "subscription_ended"],
      ["subscription_failed_at", "subscription_failed"],
      ["subscription_cancelled_at", "subscription_cancelled"]
    ] as const) {
      const revoked = evaluateGumroadResponse(
        { ...validGumroadPayload, purchase: { ...validGumroadPayload.purchase, [field]: past } },
        200,
        T0,
        PRODUCT_ID
      );
      expect(revoked.outcome).toBe("revoked");
      expect(revoked.reason).toBe(reason);
    }
    const active = evaluateGumroadResponse(
      { ...validGumroadPayload, purchase: { ...validGumroadPayload.purchase, subscription_cancelled_at: future } },
      200,
      T0,
      PRODUCT_ID
    );
    expect(active.outcome).toBe("active");
    expect(active.endsAt).toBe(T0 + 5 * DAY);
  });

  it("treats 404, 400/422 and success=false as invalid keys", () => {
    expect(evaluateGumroadResponse({ message: "That license does not exist" }, 404, T0, PRODUCT_ID).outcome).toBe("invalid_key");
    expect(evaluateGumroadResponse({}, 422, T0, PRODUCT_ID).outcome).toBe("invalid_key");
    expect(evaluateGumroadResponse({ success: false, message: "That license does not exist for the provided product." }, 200, T0, PRODUCT_ID).outcome).toBe("invalid_key");
  });

  it("treats 5xx and 429 as server_error (temporary) and 0 as network_error", () => {
    expect(evaluateGumroadResponse({ message: "oops" }, 500, T0, PRODUCT_ID).outcome).toBe("server_error");
    expect(evaluateGumroadResponse({}, 503, T0, PRODUCT_ID).outcome).toBe("server_error");
    expect(evaluateGumroadResponse({}, 429, T0, PRODUCT_ID).outcome).toBe("server_error");
    expect(evaluateGumroadResponse(null, 0, T0, PRODUCT_ID).outcome).toBe("network_error");
  });

  it("treats malformed success responses as invalid_response", () => {
    expect(evaluateGumroadResponse(null, 200, T0, PRODUCT_ID).outcome).toBe("invalid_response");
    expect(evaluateGumroadResponse({ success: true }, 200, T0, PRODUCT_ID).outcome).toBe("invalid_response");
    expect(evaluateGumroadResponse({}, 200, T0, PRODUCT_ID).outcome).toBe("invalid_response");
  });
});

describe("verifyGumroadLicense", () => {
  it("does not call the network for an empty key", async () => {
    const fetcher = vi.fn<LicenseFetcher>();
    const result = await verifyGumroadLicense("   ", fetcher, T0, { productId: PRODUCT_ID });
    expect(result.outcome).toBe("missing_key");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends the expected POST request and returns active", async () => {
    const fetcher = vi.fn<LicenseFetcher>().mockResolvedValue({
      status: 200,
      json: validGumroadPayload
    });
    const result = await verifyGumroadLicense(KEY.toLowerCase(), fetcher, T0, {
      productId: PRODUCT_ID,
      verifyUrl: "https://api.gumroad.com/v2/licenses/verify"
    });
    expect(result.outcome).toBe("active");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const request = fetcher.mock.calls[0][0];
    expect(request.url).toBe("https://api.gumroad.com/v2/licenses/verify");
    expect(request.method).toBe("POST");
    expect(request.headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(request.body).toContain(`product_id=${encodeURIComponent(PRODUCT_ID)}`);
    expect(request.body).toContain(`license_key=${KEY}`);
    expect(request.body).toContain("increment_uses_count=false");
  });

  it("parses JSON text when response.json is absent", async () => {
    const fetcher = vi.fn<LicenseFetcher>().mockResolvedValue({
      status: 200,
      text: JSON.stringify(validGumroadPayload)
    });
    const result = await verifyGumroadLicense(KEY, fetcher, T0, { productId: PRODUCT_ID });
    expect(result.outcome).toBe("active");
  });

  it("maps thrown fetch errors and status 0 to network_error", async () => {
    const throwing = vi.fn<LicenseFetcher>().mockRejectedValue(new Error("offline"));
    expect((await verifyGumroadLicense(KEY, throwing, T0, { productId: PRODUCT_ID })).outcome).toBe("network_error");
    const zero = vi.fn<LicenseFetcher>().mockResolvedValue({ status: 0 });
    expect((await verifyGumroadLicense(KEY, zero, T0, { productId: PRODUCT_ID })).outcome).toBe("network_error");
  });

  it("maps an empty 200 body to invalid_response", async () => {
    const fetcher = vi.fn<LicenseFetcher>().mockResolvedValue({ status: 200, text: "" });
    expect((await verifyGumroadLicense(KEY, fetcher, T0, { productId: PRODUCT_ID })).outcome).toBe("invalid_response");
  });
});

describe("applyLicenseVerification and offline grace", () => {
  const activeResult: LicenseVerificationResult = {
    outcome: "active",
    reason: "none",
    checkedAt: T0,
    email: "buyer@example.com",
    purchaseId: "purchase-123",
    productName: "VaultPack Pro",
    message: "Pro is active.",
    endsAt: null,
    httpStatus: 200
  };
  const networkResult: LicenseVerificationResult = {
    outcome: "network_error",
    reason: "network_error",
    checkedAt: T0,
    email: "",
    purchaseId: "",
    productName: "",
    message: "offline",
    endsAt: null,
    httpStatus: 0
  };
  const serverResult: LicenseVerificationResult = {
    ...networkResult,
    outcome: "server_error",
    reason: "server_error",
    httpStatus: 503
  };
  const refundedResult: LicenseVerificationResult = {
    ...activeResult,
    outcome: "revoked",
    reason: "refunded",
    message: "This purchase was refunded, so Pro is no longer active."
  };

  it("stores active state with verification timestamp and buyer info", () => {
    const state = applyLicenseVerification(createEmptyLicenseState(), KEY.toLowerCase(), activeResult, T0);
    expect(state.status).toBe("active");
    expect(state.key).toBe(KEY);
    expect(state.lastVerifiedAt).toBe(T0);
    expect(state.lastAttemptAt).toBe(T0);
    expect(state.email).toBe("buyer@example.com");
    expect(state.reason).toBe("none");
    expect(state.offline).toBe(false);
  });

  it("keeps Pro active within the 7-day offline grace on network error", () => {
    const prev = activeState(KEY, T0);
    const within = applyLicenseVerification(prev, KEY, networkResult, T0 + 3 * DAY);
    expect(within.status).toBe("active");
    expect(within.offline).toBe(true);
    expect(within.reason).toBe("network_error");
    expect(within.lastVerifiedAt).toBe(T0);
    expect(within.lastAttemptAt).toBe(T0 + 3 * DAY);
    expect(isLicenseActive(within, T0 + 3 * DAY)).toBe(true);
  });

  it("keeps Pro active at exactly 7 days and locks just after", () => {
    const prev = activeState(KEY, T0);
    const exact = applyLicenseVerification(prev, KEY, networkResult, T0 + OFFLINE_GRACE_MS);
    expect(exact.status).toBe("active");
    expect(isLicenseActive(exact, T0 + OFFLINE_GRACE_MS)).toBe(true);

    const expired = applyLicenseVerification(prev, KEY, networkResult, T0 + OFFLINE_GRACE_MS + 1);
    expect(expired.status).toBe("free");
    expect(expired.offline).toBe(false);
    expect(expired.reason).toBe("offline_grace_expired");
    expect(isLicenseActive(expired, T0 + OFFLINE_GRACE_MS + 1)).toBe(false);
  });

  it("applies the same offline grace for server errors", () => {
    const prev = activeState(KEY, T0);
    const within = applyLicenseVerification(prev, KEY, serverResult, T0 + 2 * DAY);
    expect(within.status).toBe("active");
    expect(within.offline).toBe(true);
    expect(within.reason).toBe("server_error");
  });

  it("does not grant grace when the key changed or nothing was verified before", () => {
    const otherKey = "AAAAAAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD";
    const changed = applyLicenseVerification(activeState(KEY, T0), otherKey, networkResult, T0 + DAY);
    expect(changed.status).toBe("free");
    expect(changed.reason).toBe("network_error");
    const fresh = applyLicenseVerification(createEmptyLicenseState(), KEY, networkResult, T0);
    expect(fresh.status).toBe("free");
    expect(fresh.reason).toBe("network_error");
  });

  it("locks immediately on a refund even inside the grace window", () => {
    const state = applyLicenseVerification(activeState(KEY, T0), KEY, refundedResult, T0 + DAY);
    expect(state.status).toBe("free");
    expect(state.reason).toBe("refunded");
    expect(state.offline).toBe(false);
    expect(isLicenseActive(state, T0 + DAY)).toBe(false);
  });

  it("refreshes lastVerifiedAt and clears offline after a later successful check", () => {
    const offline = applyLicenseVerification(activeState(KEY, T0), KEY, networkResult, T0 + 3 * DAY);
    const later = T0 + 3 * DAY + 1000;
    const refreshed = applyLicenseVerification(offline, KEY, { ...activeResult, checkedAt: later }, later);
    expect(refreshed.status).toBe("active");
    expect(refreshed.offline).toBe(false);
    expect(refreshed.lastVerifiedAt).toBe(later);
  });

  it("clears state for a missing key and keeps lastVerifiedAt for an invalid same key", () => {
    const missing = applyLicenseVerification(activeState(KEY, T0), "   ", { ...activeResult, outcome: "missing_key", reason: "missing_key" }, T0);
    expect(missing.status).toBe("free");
    expect(missing.key).toBe("");
    const invalid = applyLicenseVerification(activeState(KEY, T0), KEY, { ...activeResult, outcome: "invalid_key", reason: "invalid_key" }, T0 + DAY);
    expect(invalid.status).toBe("free");
    expect(invalid.reason).toBe("invalid_key");
    expect(invalid.lastVerifiedAt).toBe(T0);
  });
});

describe("license state helpers", () => {
  it("isLicenseActive requires active status, verifiedAt and <= 7 days", () => {
    expect(isLicenseActive(null, T0)).toBe(false);
    expect(isLicenseActive(createEmptyLicenseState(), T0)).toBe(false);
    expect(isLicenseActive(activeState(KEY, T0), T0 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isLicenseActive(activeState(KEY, T0), T0 + OFFLINE_GRACE_MS + 1)).toBe(false);
    expect(isLicenseActive({ ...activeState(KEY, T0), status: "free" }, T0)).toBe(false);
    expect(isLicenseActive({ ...activeState(KEY, T0), lastVerifiedAt: 0 }, T0)).toBe(false);
  });

  it("licenseGraceUntil returns lastVerifiedAt + 7 days", () => {
    expect(licenseGraceUntil(activeState(KEY, T0))).toBe(T0 + OFFLINE_GRACE_MS);
    expect(licenseGraceUntil(createEmptyLicenseState())).toBe(0);
  });

  it("shouldReverify checks key presence and the 24-hour interval", () => {
    expect(shouldReverify(createEmptyLicenseState(), T0)).toBe(false);
    expect(shouldReverify({ ...createEmptyLicenseState(), key: KEY }, T0)).toBe(true);
    expect(shouldReverify(activeState(KEY, T0), T0 + REVERIFY_INTERVAL_MS - 1)).toBe(false);
    expect(shouldReverify(activeState(KEY, T0), T0 + REVERIFY_INTERVAL_MS)).toBe(true);
    expect(shouldReverify({ ...activeState(KEY, T0), status: "free" }, T0 + DAY)).toBe(true);
  });

  it("describes license states for the settings UI", () => {
    expect(describeLicenseState(createEmptyLicenseState(), T0)).toContain("Free");
    expect(describeLicenseState(activeState(KEY, T0), T0 + DAY)).toBe("Pro active (buyer@example.com). Lifetime license.");
    const offline = applyLicenseVerification(activeState(KEY, T0), KEY, {
      outcome: "network_error",
      reason: "network_error",
      checkedAt: T0,
      email: "",
      purchaseId: "",
      productName: "",
      message: "",
      endsAt: null,
      httpStatus: 0
    }, T0 + DAY);
    expect(describeLicenseState(offline, T0 + DAY)).toContain("offline grace until");
    const expired = describeLicenseState({ ...activeState(KEY, T0) }, T0 + OFFLINE_GRACE_MS + 1);
    expect(expired).toContain("offline grace expired");
    expect(describeLicenseState({ ...createEmptyLicenseState(), key: KEY, reason: "invalid_key", message: "bad key" }, T0)).toContain("bad key");
  });
});
