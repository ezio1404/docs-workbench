# FE Phase 2 Scan Slice Closeout

Date: 2026-05-20 (Asia/Manila)
Status: Complete

## Scope

- Finished the remaining original low-risk Phase 2 endpoint by moving `/api/scan`
  behind TanStack Query ownership.
- Kept the existing scan lifecycle and restore workflow intact: `AppShell`
  still orchestrates reset, restored workspace state, fingerprint refresh,
  saved paths, reader open, compare restore, and URL restore.
- Used `queryClient.fetchQuery()` instead of a mounted `useQuery()` observer
  because scan is a user-triggered `POST /api/scan`, not continuously observed
  page data.

## Changed Files

- `apps/web/src/lib/queryKeys.ts` - added `qk.scan.result(path, preferAiDocs)`
  and marked `scan.result` as TanStack-owned.
- `apps/web/src/features/vault/VaultProvider.tsx` - added
  `VaultProvider.runScan()` as the Query-owned scan fetch runner.
- `apps/web/src/app/AppShell.tsx` - narrow call redirection from direct
  `scan()` to `runScan()` inside the existing `handleScan()` flow.
- `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` - updated FE-PLAN status and
  bundle evidence.
- `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX.md` - updated operational
  continuation state.
- `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` - updated the upgrade-plan
  workstream row.
- `docs/context/current.md` - updated current truth and verification row.
- `TODO.md` - marked the scan decision item complete and recorded the next FE
  continuation choice.

## Verification

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm run smoke` - passed.
- `rg -n "\bscan\(" apps/web/src` - passed; `scan()` appears only in
  `apps/web/src/lib/api.ts` and the `VaultProvider.runScan()` Query runner.

## Bundle Delta

Compared with Phase 2 slice 3 (`/api/search`):

| Asset | Slice 3 | Slice 4 | Delta |
|---|---:|---:|---:|
| Initial JS raw | 716,154 B | 716,543 B | +389 B |
| Initial JS gzip | 228,301 B | 228,335 B | +34 B |
| Initial JS brotli | 191,474 B | 191,603 B | +129 B |
| Initial load gzip | 238,700 B | 238,735 B | +35 B |

Full current initial load:

| Asset | Raw | Gzip | Brotli |
|---|---:|---:|---:|
| `index.html` | 399 B | 268 B | 159 B |
| `index-5qWXBDCu.js` | 716,543 B | 228,335 B | 191,603 B |
| `index-Bp6v7sU0.css` | 51,777 B | 10,132 B | 8,723 B |
| **Initial load total** | **768,719 B** | **238,735 B** | **200,485 B** |

Lazy viewer chunks stayed split:

| Chunk | Raw | Gzip | Brotli |
|---|---:|---:|---:|
| `DocxViewer-IKC5ldb2.js` | 174,908 B | 51,278 B | 45,558 B |
| `PdfViewer-DmISD5gt.js` | 462,482 B | 137,070 B | 114,285 B |
| `SpreadsheetViewer-Dc2n9vvN.js` | 336,061 B | 114,798 B | 95,823 B |
| `pdf.worker-B1D2UnXD.mjs` | 2,161,149 B | 458,789 B | 365,159 B |

## Source Of Truth

- `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
- `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX.md`
- `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`

## Remaining Risk

- Live duplicate-fetch verification for `/api/scan` is still deferred with the
  other Phase 2 endpoints because it needs a running app and representative
  vault.
- Phase 0/1 runtime metrics are still deferred and remain the gate before
  Phase 4 router work.
