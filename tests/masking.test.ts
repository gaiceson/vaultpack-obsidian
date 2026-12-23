import { describe, expect, it } from "vitest";
import {
  MASK_DETECTORS,
  detectSensitive,
  luhnValid,
  maskText,
  maskTypeLabel,
  redactedPreview,
  rrnValid,
  summarizeFindings,
  summarizeMaskEntries,
  unmaskText
} from "../src/masking";

// Test fixtures are assembled at runtime so secret scanners never see a literal token in the repo.
const join = (...parts: string[]): string => parts.join("");
const JWT_SAMPLE = join(
  "eyJhbGciOiJIUzI1NiJ9",
  ".",
  "eyJzdWIiOiIxMjM0NTY3ODkwIn0",
  ".",
  "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
);
const PEM_HEADER = join("-----BEGIN ", "RSA PRIVATE KEY-----");
const PEM_FOOTER = join("-----END ", "RSA PRIVATE KEY-----");
const PRIVATE_KEY_SAMPLE = PEM_HEADER + "\n" + join("MIIEow", "IBAAKCAQEAtestkeydata") + "\n" + PEM_FOOTER;
const OPENAI_KEY = join("sk-proj-", "AbCdEfGhIjKlMnOpQrStUvWxYz1234567890");
const ANTHROPIC_KEY = join("sk-ant-", "api03-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef0123456789");
const GITHUB_KEY = join("ghp", "_", "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
const GITHUB_PAT = join("github_pat", "_", "11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz");
const STRIPE_KEY = join("sk_live", "_", "51AbCdEfGhIjKlMnOpQrStUv");
const SLACK_KEY = join("xoxb", "-", "1234567890-ABCDEFGHIJKL");
const AWS_KEY = join("AKIA", "ABCDEFGHIJKLMNOP");
const GOOGLE_KEY = join("AIza", "SyA1234567890abcdefghijklmnopqrstuv");
const SENDGRID_KEY = join("SG.", "ABCDEFGHIJKLMNOPQRSTUV.", "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefg");
const BEARER_TOKEN = join("abcdefghijklmno", "pqrstuvwxyz123456");

describe("validators", () => {
  it("validates Luhn card numbers", () => {
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111 1111 1111 1111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(luhnValid("1234")).toBe(false);
  });

  it("validates Korean resident registration numbers", () => {
    expect(rrnValid("900101-1234568")).toBe(true);
    expect(rrnValid("9001011234568")).toBe(true);
    expect(rrnValid("900101-1234567")).toBe(false);
    expect(rrnValid("900101-9234560")).toBe(false);
  });
});

describe("maskText detectors", () => {
  it("leaves text without sensitive data untouched", () => {
    const text = "Just an ordinary sentence about projects and notes.";
    const result = maskText(text);
    expect(result.text).toBe(text);
    expect(result.found).toBe(false);
    expect(result.entries).toEqual([]);
    expect(result.findings).toEqual([]);
  });

  it("masks email addresses", () => {
    const result = maskText("Contact owner@example.com or jane.doe+tag@sub.domain.co.kr.");
    expect(result.text).toBe("Contact [EMAIL_1] or [EMAIL_2].");
    expect(result.counts.EMAIL).toBe(2);
    expect(result.entries.map((entry) => entry.original)).toEqual(["owner@example.com", "jane.doe+tag@sub.domain.co.kr"]);
  });

  it("ignores things that are not email addresses", () => {
    const text = "not-an-email@x and @handle and user@";
    expect(maskText(text).text).toBe(text);
  });

  it("masks OpenAI, Anthropic, GitHub, Stripe, Slack, AWS, Google and SendGrid keys as API_KEY", () => {
    const keys = [OPENAI_KEY, ANTHROPIC_KEY, GITHUB_KEY, GITHUB_PAT, STRIPE_KEY, SLACK_KEY, AWS_KEY, GOOGLE_KEY, SENDGRID_KEY];
    const result = maskText(keys.join("\n"));
    keys.forEach((key, index) => {
      expect(result.text, key).toContain(`[API_KEY_${index + 1}]`);
    });
    expect(result.counts.API_KEY).toBe(keys.length);
    expect(result.entries.map((entry) => entry.original)).toEqual(keys);
  });

  it("masks JWT tokens", () => {
    const result = maskText(`Authorization: ${JWT_SAMPLE}`);
    expect(result.text).toBe("Authorization: [JWT_1]");
    expect(result.entries[0].type).toBe("JWT");
  });

  it("masks PEM private key blocks including newlines", () => {
    const result = maskText(`before\n${PRIVATE_KEY_SAMPLE}\nafter`);
    expect(result.text).toBe("before\n[PRIVATE_KEY_1]\nafter");
  });

  it("masks only the token in a Bearer header", () => {
    const result = maskText(`Authorization: Bearer ${BEARER_TOKEN}`);
    expect(result.text).toBe("Authorization: Bearer [BEARER_1]");
    expect(result.entries[0].original).toBe(BEARER_TOKEN);
  });

  it("masks URL credentials as a whole", () => {
    const result = maskText("db at https://admin:s3cretpass@db.example.com/app ready");
    expect(result.text).toBe("db at [URL_CREDENTIAL_1] ready");
  });

  it("masks secret assignments in key=value, key: value and JSON forms", () => {
    expect(maskText('password = "hunter2hunter2"').text).toBe('password = "[SECRET_1]"');
    expect(maskText("client_secret: abcdef1234567890").text).toBe("client_secret: [SECRET_1]");
    expect(maskText('{"api_key": "zzzz1111yyyy2222"}').text).toBe('{"api_key": "[SECRET_1]"}');
  });

  it("prefers API_KEY over SECRET when a provider key is assigned to a secret-looking key", () => {
    const result = maskText(`api_key: ${OPENAI_KEY}`);
    expect(result.text).toBe("api_key: [API_KEY_1]");
  });

  it("skips placeholder-looking secret values", () => {
    expect(maskText("password = $PASSWORD").text).toBe("password = $PASSWORD");
    expect(maskText('api_key: "{{API_KEY}}"').text).toBe('api_key: "{{API_KEY}}"');
    expect(maskText("password: [REDACTED]").text).toBe("password: [REDACTED]");
    expect(maskText("password: xxxxxxxx").text).toBe("password: xxxxxxxx");
    expect(maskText("token: changeme123").text).toBe("token: changeme123");
  });

  it("does not treat short values as secrets", () => {
    expect(maskText("token: abc").text).toBe("token: abc");
  });

  it("masks Korean resident registration numbers only when the checksum passes", () => {
    expect(maskText("주민번호 900101-1234568 입니다").text).toBe("주민번호 [RRN_1] 입니다");
    expect(maskText("주민번호 900101-1234567 입니다").text).toBe("주민번호 900101-1234567 입니다");
  });

  it("masks card numbers that pass Luhn", () => {
    expect(maskText("card 4111 1111 1111 1111 exp").text).toBe("card [CARD_1] exp");
    expect(maskText("card 4111-1111-1111-1112 exp").text).toBe("card 4111-1111-1111-1112 exp");
  });

  it("masks Korean mobile, landline and international phone numbers", () => {
    expect(maskText("call 010-1234-5678 now").text).toBe("call [PHONE_1] now");
    expect(maskText("tel 02-123-4567 today").text).toBe("tel [PHONE_1] today");
    expect(maskText("intl +82 10-1234-5678 ok").text).toBe("intl [PHONE_1] ok");
    expect(maskText("with +1 415 555 0100 ok").text).toBe("with [PHONE_1] ok");
  });

  it("does not treat plain numbers or dates as phones", () => {
    const text = "Order 1234567890 shipped on 2026-12-23";
    expect(maskText(text).text).toBe(text);
  });

  it("does not start a phone match inside a longer number", () => {
    const text = "ID 901012345678";
    expect(maskText(text).text).toBe(text);
  });

  it("reuses the same token for repeated identical values", () => {
    const result = maskText("a@x.com wrote to a@x.com and b@x.com");
    expect(result.text).toBe("[EMAIL_1] wrote to [EMAIL_1] and [EMAIL_2]");
    expect(result.entries).toHaveLength(2);
    expect(result.findings).toHaveLength(3);
    expect(result.counts.EMAIL).toBe(3);
  });

  it("repairs an overlap in favour of the higher-priority detector", () => {
    const result = maskText("admin@example.com password: hunter2hunter2");
    expect(result.text).toBe("[EMAIL_1] password: [SECRET_1]");
  });

  it("can disable specific detectors", () => {
    const result = maskText("a@x.com and 010-1234-5678", { disabledTypes: ["email"] });
    expect(result.text).toBe("a@x.com and [PHONE_1]");
  });

  it("detectSensitive reports findings without exposing originals", () => {
    const result = detectSensitive("mail a@x.com");
    expect(result.found).toBe(true);
    expect(result.counts).toEqual({ EMAIL: 1 });
    expect(JSON.stringify(result)).not.toContain("a@x.com");
  });

  it("provides detector type labels", () => {
    expect(maskTypeLabel("EMAIL")).toBe("Email address");
    expect(maskTypeLabel("API_KEY")).toBe("API key");
    expect(maskTypeLabel("UNKNOWN_TYPE")).toBe("UNKNOWN_TYPE");
    expect(MASK_DETECTORS.length).toBeGreaterThanOrEqual(10);
  });

  it("redactedPreview hides the middle of a value", () => {
    const preview = redactedPreview("owner@example.com");
    expect(preview).toContain("ow");
    expect(preview).toContain("om");
    expect(preview).not.toContain("example");
    expect(preview).toContain("17 chars");
    expect(redactedPreview("abc")).toBe("••••");
  });

  it("summarizes entries and findings by type", () => {
    const result = maskText("a@x.com b@x.com 010-1234-5678");
    expect(summarizeMaskEntries(result.entries)).toEqual([
      { type: "EMAIL", count: 2 },
      { type: "PHONE", count: 1 }
    ]);
    expect(summarizeFindings(result.findings)).toEqual([
      { type: "EMAIL", count: 2 },
      { type: "PHONE", count: 1 }
    ]);
  });
});

describe("unmaskText", () => {
  const entries = [
    { token: "[EMAIL_1]", type: "EMAIL", original: "owner@example.com" },
    { token: "[API_KEY_1]", type: "API_KEY", original: OPENAI_KEY }
  ];

  it("restores exact placeholder tokens", () => {
    const result = unmaskText("Send it to [EMAIL_1] using [API_KEY_1].", entries);
    expect(result.text).toBe(`Send it to owner@example.com using ${OPENAI_KEY}.`);
    expect(result.replaced).toBe(2);
    expect(result.unmatched).toEqual([]);
  });

  it("tolerates lowercase, spaces and escaped underscores", () => {
    expect(unmaskText("Mail [email_1], [ EMAIL_1 ] and [EMAIL\\_1]", entries).text).toBe(
      "Mail owner@example.com, owner@example.com and owner@example.com"
    );
  });

  it("restores tokens wrapped in backticks or bold markers", () => {
    expect(unmaskText("Use `[EMAIL_1]` or **[EMAIL_1]**.", entries).text).toBe(
      "Use `owner@example.com` or **owner@example.com**."
    );
  });

  it("keeps unknown tokens and lists them as unmatched", () => {
    const result = unmaskText("Hi [EMAIL_1], see [EMAIL_9] and [PHONE_2].", entries);
    expect(result.text).toBe("Hi owner@example.com, see [EMAIL_9] and [PHONE_2].");
    expect(result.replaced).toBe(1);
    expect(result.unmatched).toEqual(["[EMAIL_9]", "[PHONE_2]"]);
  });

  it("returns the input unchanged when there are no tokens", () => {
    const result = unmaskText("No placeholders here.", entries);
    expect(result.text).toBe("No placeholders here.");
    expect(result.replaced).toBe(0);
  });

  it("is idempotent when applied twice", () => {
    const once = unmaskText("Hi [EMAIL_1]", entries);
    const twice = unmaskText(once.text, entries);
    expect(twice.text).toBe(once.text);
  });

  it("handles custom tokens in the literal pass", () => {
    const result = unmaskText("Value: <<SECRET>>", [{ token: "<<SECRET>>", type: "SECRET", original: "topsecret" }]);
    expect(result.text).toBe("Value: topsecret");
    expect(result.replaced).toBe(1);
  });
});
