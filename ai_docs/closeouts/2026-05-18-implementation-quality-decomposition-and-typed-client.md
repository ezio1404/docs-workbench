# Implementation Quality Decomposition And Typed Client Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted Quality-1, Quality-2, and Quality-4 from the dimension roadmap.
- Kept Quality-3 open because the line gate exists, but the effect audit is not
  fully classified and accepted yet.
- Regenerated OpenAPI types from the running FastAPI app so the generated
  contract includes `/api/fingerprint` and `/api/files/open`.
- Migrated JSON endpoint helpers in `apps/web/src/lib/api.ts` onto a typed
  OpenAPI client while preserving the public helper names used by components
  and providers.
- Documented the frontend provider/API rules in coding standards.

## Changed Files

- `apps/web/src/lib/openapiClient.ts` - new generated-type-aware JSON client,
  conditional request helper, and URL builder.
- `apps/web/src/lib/api.ts` - public API helper layer now delegates JSON
  calls to the typed OpenAPI client; the AI SSE stream keeps direct `fetch`
  only for streaming, with typed URL/body construction.
- `apps/web/src/lib/generated/api-types.ts` - regenerated from
  `http://127.0.0.1:8787/openapi.json`.
- `docs/3-dev/coding-standards.md` - documented provider ownership and typed
  API-client rules.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - marked Quality-1,
  Quality-2, and Quality-4 complete with closeout evidence.

## Verification

- `pnpm --dir apps/web run typegen:api` - passed against the already-running
  API on `127.0.0.1:8787`.
- `pnpm --dir apps/web run lint` - passed; includes component line gate and
  `tsc --noEmit`.
- `pnpm --dir apps/web run build` - passed; existing Vite large-chunk warning
  remains.
- `rg -n "fetch\\(|request<|conditionalRequest|withVault\\(" apps/web/src/lib/api.ts apps/web/src/lib/openapiClient.ts`
  - confirmed normal JSON helpers use the typed client; only
  `openapiClient.ts` and the AI SSE stream own direct `fetch`.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the dimension
  roadmap and phase tracker.
- `docs/3-dev/coding-standards.md` now records the frontend provider and typed
  API-client rules.

## Remaining Risk

- Quality-3 remains open: component effects still need a classified audit and
  any state-sync effects should move to providers/hooks.
- The AI SSE stream still uses direct `fetch` because it consumes a streaming
  response rather than a JSON response.
- Browser smoke was not run in this pass.
