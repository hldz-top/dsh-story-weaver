---
description: "Tiered long-form continuity memory: permanent contracts, a verbatim recent window and a bounded distant archive."
---
# Tiered continuity memory

## Scope and authorities

[`src/memory-budget.ts`](../../src/memory-budget.ts) assembles the continuity context a late chapter outline or body stage reads. A novel in its eighties would otherwise repeat every earlier snapshot verbatim. `assembleTieredMemory(snapshots, options)` keeps the same facts in three tiers and is deterministic: it starts no model call, no tool call and no storage write. Values come from already reviewed `continuity-snapshot` artifacts; this module never derives a new story fact from prose.

`ContinuitySnapshotProjection` and `projectContinuitySnapshot` in [`src/continuity-snapshot.ts`](../../src/continuity-snapshot.ts) own how one chapter's snapshot is copied from admitted continuity. This page owns what the assembled memory contains.

## Tiers

| Tier | Contents | Eviction |
| --- | --- | --- |
| L0 `l0Contracts` | Every unresolved foreshadowing note from every snapshot, every provided hard contract, and every character status that states a death or exit, an identity or realm milestone, or an active pledge. | None. A chapter-1 contract is still rendered at chapter 100; no budget truncates or drops it. |
| L1 `l1Recent` | The last `recentChapters` chapters (default 3) as their full character status, completed plot bridges and active hooks. | Only by moving out of the recent window. Values are rendered verbatim. |
| L2 `l2Distant` | Every older chapter compressed to one milestone line. | Ranked by relevance, then packed strictly inside `maxChars` (default 1400). |

L0 classification uses the exported `isHardContract` vocabulary: Chinese and English markers for death or exit (`阵亡`, `身亡`, `退场`, `death`, `died`), identity or realm milestones (`身份`, `觉醒`, `登基`, `identity`, `breakthrough`) and pledges (`誓言`, `承诺`, `vow`, `oath`). It is a deterministic text rule, not a model judgement, so the same snapshot always produces the same contracts. A status outside that vocabulary stays in L1 while recent and in L2 after that.

## Archive ranking and bounds

Each distant chapter becomes one line, `第N章 里程碑：…`, built from that chapter's completed plot bridges, or from its character statuses when it recorded no bridge. A line is clipped to `MAX_ARCHIVE_LINE_CHARS` (240) so one long chapter cannot consume the whole archive. Lines are ordered by how many current cast names and keywords they mention (`options.cast` defaults to the most recent snapshot's character names; `options.keywords` may carry the current chapter's obligations), newest chapter first on a tie. Lines are then added in that order while the joined length stays inside `maxChars`; a line that does not fit is skipped rather than ending the pack, so a shorter relevant line can still fill the budget.

The archive budget is a strict Unicode code-point bound. L0 and L1 are outside it: they are the permanent and verbatim tiers. `maxChars: 0` therefore keeps the full contract and recent tiers and renders no archive section.

## Result

`assembleTieredMemory` returns `{ l0Contracts, l1Recent, l2Distant, renderedBrief, stats }`. `renderedBrief` prints only the nonempty tiers, in order, with their chapter ranges:

```text
【不可违逆契约】
- 第1章 契约：林澜 — 林澜的师父已阵亡，凶手仍在雾港。
- 第1章 悬念：失踪船队的真相尚未查明。
【近期承接 第23–25章】
- 第25章 人物：林澜 — 林澜守灯到第25夜。
- 第25章 承接：查明第25处航标。
【远景档案 第1–22章 · 压缩】
- 第5章 里程碑：航标图的缺页得到处理。
```

`stats.rawChars` is the code-point size of every carried snapshot field before compaction. `stats.compactChars` is the rendered brief's own size, and `stats.savedRatio` is the removed share rounded to four decimals, `0` when there was nothing to carry.

## Runner integration

On prompt version 21 and later, a chapter-outline or body stage with earlier snapshots receives the rendered brief as `task.memoryBrief`. The body prose channel serves the same text as one `跨章长期记忆` reference material. The declared `continuity-snapshot` artifact references are unchanged: the brief compresses what those inputs repeat, and a reviewer still validates the exact snapshots. Versions before 21 keep their prompt bytes and receive no brief.

## Verification

[`tests/memory-budget.spec.ts`](../../tests/memory-budget.spec.ts) covers a 25-chapter history: chapter-1 contracts and unresolved hooks survive, L1 keeps the last three chapters verbatim, the archive stays inside the default budget, relevance ranking is deterministic, invalid bounds are refused, and `savedRatio` is positive. The runner cases cover the input-only research fast-path and the preserved external research execution.
