@AGENTS.md

# Al Novelle Academy website: project rules

These rules apply to every task in this repository (SOW build, Prompts 0–7). The contract is `docs/SOW_SPEC.md`; the delivery map is `docs/PLAN.md`.

## DESIGN
- Preserve every existing page, layout, font, colour, animation, spacing, URL and navigation. No redesign.
- New UI (course template, admin) must reuse existing design tokens/classes so it looks native.
- Brand name in copy: "Al Novelle".

## STACK
- Next.js App Router + TypeScript strict; Supabase Postgres with RLS, Supabase Auth, Supabase Storage; Vercel.
- Zero runtime filesystem writes.
- Server Components by default; client components only where interactive.

## SECURITY
- Secrets only from env vars, never hardcoded, never logged, never sent to the client except NEXT_PUBLIC_*.
- Service-role client imported only in server files (use 'server-only').
- Every /api/admin route and admin server action calls requireRole() first. RLS is the second line of defence, never the only one.
- All user HTML is sanitised server-side before storage and before render.
- No anon INSERT on any table.

## QUALITY GATE (must pass before any commit)
- npm run build, npm run lint, npx tsc --noEmit, npm run test, npm run test:e2e (once e2e exists). `npm run verify` runs all of them in sequence.
- No `any` without a comment justifying it.
- No console.log left in app code.
- No TODOs left in delivered features.

## SCOPE GUARD
- Out of scope: LMS/student portals, classes, attendance, exams, certificates, drag-and-drop page builder, redirect/404 dashboards, extra pages, multi-stage approval workflows. Do not build them.
- If a requirement is ambiguous, choose the simplest option that satisfies docs/SOW_SPEC.md and log it in docs/DECISIONS.md.

## DOCS
- Update docs/PROGRESS.md after every task.
- Every manual step the owner must do (Supabase dashboard, env vars, Vercel, DNS, Resend) goes in docs/FINAL_RUNBOOK.md as numbered, copy-pasteable steps.

## NO-STOP MODE
- If a step needs owner action (keys, dashboard settings), do not stop: write it to FINAL_RUNBOOK.md, mock/skip only that dependency in tests, and continue.

## Working notes
- Branch: all SOW work happens on `feature/sow-build`. Never force-push.
- Visual baseline: `tests/visual/baseline.spec.ts`. Snapshots were captured on macOS (darwin). Update snapshots only when a change is intentional, and log why in docs/DECISIONS.md.
