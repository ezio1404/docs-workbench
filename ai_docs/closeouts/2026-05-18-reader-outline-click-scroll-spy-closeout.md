# Reader Outline Click Scroll Spy Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Fixed the reader outline click behavior where the clicked heading briefly
  became active, then the scroll spy restored the previously visible heading
  before smooth scrolling reached the target.
- Kept the existing outline active-section styling, right-rail layout, and
  reader scroll-spy threshold unchanged.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - tracks pending programmatic heading
  scrolls so scroll-spy updates do not overwrite the clicked outline item until
  the reader reaches the target heading or the short guard expires.

## Verification

- `pnpm --dir apps/web run test` - passed; TypeScript check completed.
- `pnpm --dir apps/web run lint:lines` - passed; component file line-limit
  check completed.
- `curl -fsS http://127.0.0.1:5173` - passed; web dev server is reachable.
- `curl -fsS http://127.0.0.1:8787/docs` - passed; API docs endpoint is
  reachable.
- Playwright MCP browser navigation - blocked because `chrome-for-testing` is
  not installed in the MCP browser runtime.

## Source Of Truth

- `apps/web/src/app/AppShell.tsx` owns reader heading scroll-spy state and
  outline heading navigation.
- `docs/3-dev/ai-documentation-policy.md` remains the closeout policy.

## Remaining Risk

- Interactive browser click smoke still needs a working Playwright MCP browser
  runtime or a separate manual pass.
