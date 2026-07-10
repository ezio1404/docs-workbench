---
doc: _ONGOING/zennotes-evolution/PHASE-4-cli-and-ripgrep.md
doc_sha: "86045c9169a8c20c0fa598e1e66ae0dbfc0bd1d7c8dc65e49e502106af8eac99"
created: 2026-07-02T07:24:42Z
memory_schema: airead.v1
---

## 2026-07-02 07:24 - cc - current-section: Whole file

**User:** what cnayou say?

**Claude Code:** ## What this doc is

You're looking at the Phase 4 plan for the zennotes-evolution work: two additive tools that don't touch the core reader/editor:

1. **A ripgrep search backend** — a `mode=regex` option on `/api/search` that shells out to `rg --json`, alongside the existing FTS5 ranked search. FTS5 stays the default; `rg` covers exact/regex line matches.
2. **A `dw` CLI** — a pipe-friendly command-line surface (`dw list`, `dw read`, `dw search`, `dw append`, …) that talks HTTP to the running API, never the filesystem directly.

## What's well-reasoned here

- **"API-only, by decision"** is the load-bearing choice. One write path means indexing and vault logging can't drift out of sync with what's on disk. The doc even records the resolved open question (server down → clear error, not a fallback to direct file writes). That's a good pattern: when a plan closes a debate, write down *which side won and why*.
- **Graceful degradation** — `rg` absent → 501 and the UI hides the mode. That mirrors the AI-CLI-availability pattern already in the PRD, so it's reusing an established convention instead of inventing one.
- **The drift risk is named**: two search backends must share the scanner's ignore rules, not re-declare them. Duplicated config is exactly where these things rot.

## What to watch

- The timeout/result cap (2s / 500 matches) matters more than it looks — on your vault sitting on the slow `/mnt/c` mount, an unbounded `rg` sweep could genuinely hang a request.
- `dw append`'s read-modify-write with mtime check will hit the same `mtime_ns` precision issue the web client has — worth keeping in mind when the CLI round-trips it.

## Status and next step

It's marked **Not started**, size M, parallel-safe with Phase 3 — and the read-only commands (`list`, `read`, `search`, `tags`, `backlinks`) don't depend on Phase 2 at all. So if you wanted a low-risk entry point, the regex search endpoint plus the read-only half of `dw` is shippable against today's API.

## 2026-07-02 07:26 - codex - current-section: Whole file

**User:** can you spupplemnt? on claude coe said?

**Codex:** ## Supplement To Claude Code’s Take

Claude Code’s read is solid. I’d add one main framing: **Phase 4 is less about search and CLI features, and more about creating a stable automation boundary for the vault.**

That matters because future agents, Ask, canvas, and synthesis workflows should not learn the filesystem directly. They should learn one contract: the Docs Workbench API, surfaced through `dw`.

## What I’d Add

### 1. Split Phase 4 Into Safer Slices

The doc says Phase 4 is size M, but I’d mentally split it:

1. **4A: Regex search backend**
   - Add `mode=regex`.
   - Parse `rg --json`.
   - Return existing search result shape.
   - Add timeout, cap, missing-`rg`, and invalid-regex behavior.

2. **4B: Read-only `dw` CLI**
   - `list`, `read`, `search`, `tags`, `backlinks`.
   - This can ship before Phase 2 because it does not write.

3. **4C: `dw append`**
   - Wait for the Phase 2 write endpoint.
   - Use API-only write path with mtime protection.

That sequencing keeps the risky write behavior out of the first CLI pass.

## Important Implementation Detail

For `rg`, avoid shell-string execution. Use an argv list, something like conceptually:

```text
rg --json --line-number --column -- <query> <vault-root>
```

The pattern is: **user input becomes an argument, not part of a shell command**.

Also decide these behaviors explicitly:

- Invalid regex should probably return `400`, not a generic failure.
- Missing `rg` returns `501`.
- Timeout returns a clear partial/failure response.
- Result cap should cap matches, not just files.
- Ignore rules should come from the same source as the scanner.

## CLI Contract Is The Real Product

The strongest part of this plan is `--json`. That is what makes `dw` useful to agents and scripts.

I’d make the JSON envelope boring and stable:

```json
{
  "ok": true,
  "results": []
}
```

For errors:

```json
{
  "ok": false,
  "error": {
    "code": "api_unavailable",
    "message": "Start Docs Workbench before running write commands."
  }
}
```

That gives future agent workflows something reliable to parse instead of scraping terminal text.

## One Thing To Clarify Before Coding

The doc leaves this open:

```text
apps/cli/ or tools/dw/
```

Pick one before implementation. My lean would be:

- `apps/cli/` if this repo treats user-facing surfaces as apps.
- `tools/dw/` if it treats CLIs as developer tooling.

Either is fine, but leaving both in the plan creates unnecessary ambiguity.

## My Bottom Line

Claude Code correctly identified the good architecture choice: **API-only**. I’d supplement that by saying the best first implementation is:

1. Build regex search.
2. Build read-only `dw`.
3. Document JSON output and exit codes.
4. Delay `dw append` until the write endpoint is already proven.

That gives you value early without letting the CLI become a second, drifting write path.
