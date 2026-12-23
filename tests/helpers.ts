import { describeNote } from "../src/bundler";
import { DEFAULT_SETTINGS, type VaultPackSettings } from "../src/settings";
import type { VaultNoteInfo, VaultSource } from "../src/types";

export function makeSettings(overrides: Partial<VaultPackSettings> = {}): VaultPackSettings {
  return {
    ...DEFAULT_SETTINGS,
    license: { ...DEFAULT_SETTINGS.license },
    maskSessions: [],
    ...overrides
  };
}

export interface FakeVault extends VaultSource {
  files: Map<string, string>;
  notes: VaultNoteInfo[];
}

/** In-memory vault source for bundler tests. */
export function makeVault(files: Record<string, string> | Map<string, string>): FakeVault {
  const map = files instanceof Map ? new Map(files) : new Map(Object.entries(files));
  const notes: VaultNoteInfo[] = [...map.entries()].map(([path, content]) => describeNote(path, content));
  return {
    files: map,
    notes,
    listNotes: () => notes,
    readNote: (path: string) => {
      const content = map.get(path);
      if (content === undefined) throw new Error(`Missing note ${path}`);
      return content;
    }
  };
}

const FIXTURE_API_KEY = ["sk-proj-", "AbCdEfGhIjKlMnOpQrStUvWxYz1234567890"].join("");

export function sampleVaultFiles(): Record<string, string> {
  return {
    "Projects/Alpha.md": `---
title: Alpha Project
tags:
  - project
  - ai
aliases:
  - Alpha
---
# Alpha Project

Root note about the Alpha project. See [[Beta]] and [[Gamma|the Gamma note]].

Outside code: \`[[Code Link]]\` should be ignored.

\`\`\`
[[Fenced Link]] should be ignored too.
\`\`\`

![[diagram.png]] and [[Missing Note]] and [[Alpha#Overview]].

## Overview
Some overview text.
`,
    "Projects/Beta.md": `---
title: Beta Notes
tags: [project, backend]
---
# Beta Notes

Connects to [[Delta]] and mentions owner@example.com and key ${FIXTURE_API_KEY}.
`,
    "Projects/Gamma.md": `---
tags: project
---
# Gamma Note

Links to [[Delta]] and to [[Private Diary]].
`,
    "Projects/Delta.md": `---
title: Delta Deep Note
---
# Delta

Deepest note with internal link back to [[Alpha]] (cycle).
`,
    "Projects/Private Diary.md": `---
tags: [personal, private]
---
# Private Diary

Secret thoughts, never bundle.
`,
    "Notes/Frontmatter Private.md": `---
title: Frontmatter Private
private: true
---
Should never appear.
`,
    "Notes/AI Off.md": `---
ai: false
---
Excluded from AI context.
`,
    "Work/Client A.md": `---
tags: [work, client]
---
# Client A

Contact: jane@client.example and phone 010-1234-5678.
`,
    "Work/Client B.md": `---
tags: [work]
---
# Client B

No sensitive items here.
`,
    "Inbox/Plain.md": `# Plain Note

Just a standalone note without links.
`
  };
}

export const validGumroadPayload = {
  success: true,
  purchase: {
    id: "purchase-123",
    product_id: "test-product-id==",
    product_name: "VaultPack Pro — Context Bundler & Secret Masker",
    email: "buyer@example.com",
    refunded: false,
    disputed: false,
    chargebacked: false,
    subscription_ended_at: null,
    subscription_failed_at: null,
    subscription_cancelled_at: null
  }
};
