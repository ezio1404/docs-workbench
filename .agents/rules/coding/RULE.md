# Must
IMPORTANT: SAFETY FIRST

## General
- No magic numbers
  - When using constant create new file and put under constant folder
- 1 method = 1 function
- Practice code Readability and optimal syntax
- Domain Driven / Spec driven development when using AI for coding
- close loose ends
- Add docs on major methods
- If similar method is being reused, put in helper folder
- Each session/ what is new create a documentation for the day
- Apply the best GOF
- Practice principles, discipline, methodologies and philosophy


## No god files (added 2026-12-23)
- No god files: one file has one job. A file that mixes routing, state,
  data access, and rendering (or controller, service, and repository) must be split.
- Modularize: build features from small composable units, and prefer
  composition (hooks, higher-order components, small components, small
  services) over growing an existing file.
- Do not raise a line cap to fit a file. `tools/check-web-file-lines.cjs`
  enforces the caps; when a file reaches its cap, split it.
- New code must not add to a file that is already over its cap; extract first.

## Fe 
- States must have proper UI
  - loading, empty, and waiting
- Create components, practice higher order components
- Limit page lines for readability
- Separate API calling, consuming, and actions
- Practice Async await
- Error handling

### BE
- Practice lite scaling, means utilize the backend language scaling capabilities
  - Chunking, polling, queues, jobs
- Utilize DB features
- Optimize, readability
- use openapi or swagger, document each api
- Follow: controller -> service, repository -> model

# Good to have
- Refactor after smoke testing is approved

# Project specifics

Merged 2026-12-23 from `docs/3-dev/coding-standards.md`, which is now archived at
`ai_docs/_ARCHIVE/scaffold/docs/3-dev/coding-standards.md`. Only the parts that
describe this codebase were carried over.

## General
- Fail loudly: raise errors explicitly, do not swallow exceptions.
- No dead code: delete it, git history has it.
- No hardcoded secrets.
- Comment the why, not the what. A TODO states its reason.
- Return early to avoid deep nesting.

## Python
- Type hints on all functions.
- Use `uv` for package management.

## TypeScript
- Strict mode (`apps/web/tsconfig.json`).
- Prefer `const` over `let`, never `var`.

## React frontend
- Keep domain state in `apps/web/src/features/**/*Provider.tsx` with reducers
  or focused provider actions; components should render state and raise events.
- Do not add new top-level component `useEffect` blocks for cross-workspace
  state sync. Move sync behavior into the owning provider or a focused hook.
- Use `apps/web/src/lib/openapiClient.ts` for JSON API calls. Public endpoint
  helpers may stay in `apps/web/src/lib/api.ts`, but they should delegate to
  the generated OpenAPI client types instead of building raw `fetch()` URLs.
- Regenerate `apps/web/src/lib/generated/api-types.ts` from the running API
  with `pnpm --dir apps/web run typegen:api` when backend routes or schemas
  change.
