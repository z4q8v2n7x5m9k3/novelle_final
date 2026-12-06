# Decisions log

Ambiguities resolved under the SCOPE GUARD rule in `CLAUDE.md`. Newest at the bottom.

| # | Date | Prompt | Decision | Why |
|---|---|---|---|---|
| 1 | 2026-12-06 | P0 | All SOW work is built fresh on `feature/sow-build`. No code from the existing branches is reused yet. | The branch audit found no prior Supabase/CMS work. `codex/premium-refinement` and `update/complimentary-refinements` are already merged into `main`. |
| 2 | 2026-12-06 | P0 | Commits stay local and the branch is not pushed until the owner asks. | Owner instruction. |
| 3 | 2026-12-06 | P0 | The client handover PDF (course renames, CIBTAC Levels 1–3, Short Courses, removing the Founders section) is tracked as an **open client input** in `docs/PLAN.md`, not as a requirement. The Founders section stays. | Owner instruction. The DESIGN rule says to preserve every existing section, and course naming is content that the course CMS (P4) handles. |
| 4 | 2026-12-06 | P0 | Visual baseline snapshots are captured on macOS (darwin) Chromium only. | Snapshots depend on the OS's font rendering. A Linux CI would need its own baseline captured from the same commit. |
| 5 | 2026-12-06 | P0 | The baseline is taken from a production build (`next build && next start`) with reduced motion, CSS animations and transitions disabled, and the loading screen skipped. No masks are used (see #11). | Animation-heavy pages would otherwise produce flaky diffs. |
| 6 | 2026-12-06 | P0 | The `next@16.5.0` security upgrade (critical advisory; also fixes postcss and sharp) is deferred to P6, with a visual re-check against the baseline. | Prompt 0 builds no features and records audit results only. Upgrading before the baseline is captured would hide any visual change the upgrade causes. |
| 7 | 2026-12-06 | P0 | `.env.example` lists the final variable names (`ENQUIRY_TO_EMAIL`, `ENQUIRY_FROM_EMAIL`). The current enquiry route still reads `CONTACT_TO_EMAIL` and `CONTACT_FROM_EMAIL` until it is rewritten in P5. | Prompt 0 doesn't change app code. |
| 8 | 2026-12-06 | P0 | Article scheduling (B-05) and sitemap freshness (S-04) use dynamic rendering or time-based revalidation (at most 300s), not a cron job. | This is the simplest way to make a post go live with no redeploy and no extra infrastructure. |
| 9 | 2026-12-06 | P0 | Added D-04 (zero runtime filesystem writes) and D-06 (quality gate and audit) to the spec. | Both follow directly from the STACK and QUALITY GATE rules, so they need testable criteria. |
| 10 | 2026-12-06 | P0 | The Playwright web server port is configurable with `TEST_PORT` (default 3000, as specified). An existing server is reused only when `TEST_REUSE_SERVER=1`. | On the owner's machine, port 3000 is used by another local app, and Playwright silently tested that app instead. Local runs here use `TEST_PORT=3100`. |
| 11 | 2026-12-06 | P0 | The baseline helper disables `setInterval` calls of 3s or longer during screenshots, instead of masking the Founders switcher. | FoundersSection auto-rotates every 6.5s and ignores reduced motion. Disabling the timer keeps the doctor cards covered by the visual check. |
| 12 | 2026-12-06 | P0 | `@types/node` was bumped from ^20 to ^22. | Vitest 5 needs Node types ≥ 22. The runtime is Node 22.22.2. |
