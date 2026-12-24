# ZenNotes vs Docs Workbench — Feature Inventory and UX Comparison

Date: 2026-06-11
Status: Research / discussion (no implementation started)
Method: Two subagents (researcher on the ZenNotes repo via shallow clone +
docs; product analyst on this repo) plus main-agent synthesis. Telemetry at
the bottom.

## 1. What ZenNotes is

- Repo: <https://github.com/ZenNotes/zennotes> (~605 stars, MIT, TypeScript ~87% + Go; v2.2.0 released 2026-06-10)
- Tagline: "Keyboard-first local Markdown notes with Vim motions, diagrams, and MCP integration"
- Stack: Turbo monorepo — Electron desktop (`apps/desktop`), Vite/PWA web (`apps/web`), Go self-hosted server (`apps/server`), shared React core (`packages/app-core`), CodeMirror 6 editor. Site: <https://zennotes.org>, Docker `adibhanna/zennotes`.
- Storage model: every note is a plain `.md` file in a vault on disk; comments, templates, CSV databases, and tasks are all ordinary diffable files. No proprietary sync (Git/iCloud/Dropbox).

Category note up front: ZenNotes is a **local Markdown editor**; Docs
Workbench is a **local read-only documentation reader** (editing is an
explicit Won't-Have in `docs/1-product/prd.md`). The comparison below is
about which UX patterns are worth borrowing, not about feature parity.

## 2. ZenNotes feature inventory

Sources: ZenNotes `README.md`, `guide.md`, `packages/app-core/src/lib/help.ts`
(in-app manual), `docs/reference/settings-reference.md`,
`docs/reference/tasks-reference.md`, components in
`packages/app-core/src/components/`.

### 2.1 Editing

| Title | Description | Usage / Where |
|---|---|---|
| Plain Markdown vault | Every note is a real `.md` file on disk; no hidden database; vault watched for external changes. | Core model; vault picker on first launch |
| Vim mode | Full CodeMirror Vim: hjkl, operators (`diw`, `ci"`), registers, marks, macros, folds, ex prompt. Toggleable. | Editor; Settings → Editor behavior |
| Live preview editing | Hides Markdown syntax on lines you are not editing. | Editor; toggle in Settings → Editor |
| Edit / Split / Preview modes | Per-pane switching between raw source, side-by-side, and rendered-only. | Pane toolbar; `:view edit\|split\|preview` |
| Slash commands | `/` at line start opens an insert menu: headings, lists, to-dos, callouts, code blocks, tables, math, links, images, new page. | Inline in editor, type `/` |
| `@` date shortcuts | `@` suggests Today/Yesterday/Tomorrow and inserts ISO dates. | Inline in editor |
| Markdown formatting | `:format` or leader `Space l f` formats the note. | Ex line / leader key |
| Heading folding | `zc`/`zo`, `zM`/`zR`, `:fold`/`:foldall`; works in preview too. | Editor and preview |
| Wiki links + follow-link | `[[wikilinks]]`; `gd` follows links, creates missing notes, pins PDFs to the reference pane. | Editor normal mode |
| Inline comments | Select text → `m` menu → comment; stored in vault metadata beside the note, anchored text highlighted. | Text selection menu; comments side panel |
| Templates | Built-ins (ADR, RFC, Bug Report, Postmortem, Meeting Notes, 1:1, Daily/Weekly, Reading Notes, Journal, Kickoff, To-do) plus custom `.md` templates with `{{title}}`, `{{date:FORMAT}}`, `{{cursor}}` variables; save-current-note-as-template. | `Space t`, `:template`, command palette, folder right-click, Settings → Templates |
| Image paste/drop | Paste or drop images/files into notes; kept as ordinary vault files. | Editor clipboard and drag/drop |
| Code blocks | Syntax highlighting plus a copy button. | Editor and preview |
| List ergonomics | Indent handling and ordered-list renumbering. | Editor |
| Word count | Per-note word count. | Status bar; calendar dots |

### 2.2 Rendering

| Title | Description | Usage / Where |
|---|---|---|
| GFM + callouts + footnotes + tables | GitHub-flavored Markdown rendering. | Preview/split |
| KaTeX math | Inline `$…$` and block `$$…$$`. | Preview/split |
| Diagrams | `mermaid`, `tikz` (on-device TeX, no network), `jsxgraph`, `function-plot` fenced blocks render live with pan/zoom. | Fenced code blocks in preview |
| Local media in-app | Images, SVGs, PDFs, audio, video open inside tabs or the reference pane instead of the OS. | Vault tree, tabs, reference pane |
| PDF export | `Shift+Mod+E`; native save dialog on desktop, print view in browser. | Keymap / command palette |

### 2.3 Organization and lifecycle

| Title | Description | Usage / Where |
|---|---|---|
| System folders | Inbox / Quick Notes / Archive / Trash lifecycle buckets; UI labels renamable without renaming disk folders. | Sidebar; Settings → Vault |
| Vault-root mode | Obsidian-compatible flat vaults; `![[image.png]]` embeds resolve Obsidian-style. | Settings → Vault |
| Note lifecycle ops | Create, rename, duplicate, move, archive, trash/restore, permanent delete, reveal in file manager. | Sidebar context menu, palette, `:move` with path autocompletion |
| Sidebar multi-select | Cmd/Ctrl-click and Shift-click ranges; bulk open/move/archive/trash/copy-paths/drag. | Sidebar + context menu |
| Folder icons | Custom theme-aware sidebar folder icons (`currentColor`). | Folder context menu |
| Daily / weekly notes | ISO-date and `YYYY-Www` titled notes in configurable directories with assignable templates. | `Space d` / `Space w`, `:daily` / `:weekly` |
| Calendar panel | Right-side date navigator with word-count dots, unfinished-task marks, hover preview, right-click open/create/trash. | Right panel; auto-opens on daily/weekly notes |
| Tags | `#tag` anywhere; Tags view browses notes by selected tag set. | Tags view; `:tag foo bar` |
| Backlinks / Connections | Panel shows backlinks and unresolved links; `p` peeks a hover preview. | `Mod+2` per pane |
| CSV databases | Notion-style Table and Kanban Board views over plain `.csv` files; multiple named views, add fields/rows. | Database tabs in main pane |
| Quick Notes + quick capture | Fast-capture bucket (`Shift+Mod+N`) plus a system-wide always-on-top capture window (`CommandOrControl+Shift+Space`). | Global hotkey, works over any app (desktop) |

### 2.4 Tasks

| Title | Description | Usage / Where |
|---|---|---|
| Vault-wide task scan | Finds `- [ ]` checkboxes outside code fences. | Tasks view |
| Inline metadata | `due:YYYY-MM-DD`, `!high/!med/!low`, `@waiting`, `#tag`; frontmatter defaults. | Task lines |
| Three task views | List, Calendar (by due date), Kanban; drag rewrites the source line (drop on Today sets `due:`; Done checks the box). | Tasks tab mode switcher |
| Editable Kanban columns | Rename columns as display labels. | Kanban headers |
| Task keyboard loop | `j/k` move, `Space`/`x` toggle, `Enter` opens the source note at the exact line. | Tasks view |

### 2.5 Search and navigation

| Title | Description | Usage / Where |
|---|---|---|
| Note search palette | Fuzzy title/path search. | `Mod+P` / `Space f` |
| Vault text search | Full-text line search; pluggable backend (built-in, ripgrep, fzf) with auto-detect. | `Space s t`; Settings → Editor |
| Command palette | All actions including tab actions; `:cmd query` fuzzy-runs. | `Shift+Mod+P` |
| Outline | Searchable heading jump palette plus persistent outline panel. | `Space p`, `Mod+3` |
| Buffer switcher | Searchable open-buffer list across panes; `[b`/`]b` cycle. | `Space o` |
| Jump history | `Ctrl-o` back / `Ctrl-i` forward. | Editor |
| Hint mode | `f` shows Vimium-style jump labels on clickable targets. | Normal mode |
| Vault switcher | Switch vaults from the palette. | `Space v` |
| Note hover previews | Lazy hover preview of linked/backlinked notes. | Connections panel, calendar, links |

### 2.6 Layout and windows

| Title | Description | Usage / Where |
|---|---|---|
| Tabs + splits | Multi-tab panes; `Ctrl-w v`/`Ctrl-w s` splits, `Ctrl-w h/j/k/l` focus motions; pin tab, close others/right. | Tab strip, ex line, palette |
| Pinned reference pane | Pin a note or PDF beside the writing context. | Tab menu "Pin as Reference"; `gd` on PDFs |
| Floating note windows | Detached OS windows for notes (desktop). | Tab menu, Raycast, `zennotes://open-window` |
| Zen mode | Hides chrome: title bar, sidebar, list, tabs, panels, status bar. | `Mod+.`, `:zen` |
| Session restore | Per-vault restore of tabs, splits, views, sidebar layout, window bounds. | Automatic on relaunch |
| Which-key leader hints | Pressing leader (`Space`) shows next available actions; timed or sticky. | Settings → Editor |
| Built-in Help manual | Quick start, how-tos, full shortcut tables, ex-command list. | Sidebar footer, `:help` |
| Onboarding | Wizard plus a seedable demo tour (`:demo_generate`). | First run |

### 2.7 Theming and settings

- Theme family + light/dark/auto + variant/contrast; dark-sidebar tint (Settings → Appearance).
- Separate interface / text / monospace fonts; size, line height, reading width, alignment; line numbers off/absolute/relative (Settings → Typography).
- Full keymap override UI including recorded multi-step sequences, with per-binding and full reset (Settings → Keymaps).
- Settings search; all pickers support `Ctrl+N/P` and arrows.

### 2.8 Sync, deployment, integrations

| Title | Description | Usage / Where |
|---|---|---|
| File-based sync | Works with Git, iCloud, Dropbox; no proprietary sync. | Vault folder |
| Desktop apps | Signed macOS dmg, Windows exe, Linux deb/AUR/AppImage; auto-updater. | GitHub Releases |
| Self-hosted web | Go server + browser UI; Docker, secure-by-default (localhost bind, bootstrap token → HttpOnly cookie, read-only rootfs, browse-root scoping). | `docker run adibhanna/zennotes` |
| Remote workspaces | Desktop connects to remote servers; saved profiles. | Settings → Vault |
| `zen` CLI | List/read/create/capture/search/append/move/tags/tasks with `--json`; pipe-friendly. | Settings → CLI installer |
| MCP server | `zen mcp` (stdio); one-click install for Claude Code/Desktop, Codex; read/create/move/search notes, toggle tasks. | Settings → MCP |
| Raycast extension | Locally built; search and act on notes from Raycast (macOS). | Settings → CLI → Raycast |
| Deep links | `zennotes://open`, `zennotes://open-window`. | OS URL scheme |

## 3. Docs Workbench today (for contrast)

Grounded in `README.md`, `docs/1-product/prd.md`, `apps/api/docs_workbench_api/`,
`apps/web/src/`, and `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`.

Shipped: vault scan + folder picker; Reader workspace (Markdown/wiki syntax,
tabs, outline, pagination, metadata); view-only PDF/DOCX/XLSX/CSV/HTML
viewers; Search workspace (SQLite FTS5, scope chips, search→reader handoff
with highlight); Compare workspace with Markdown export; Ask workspace
(local CLI agents, streaming, prompt packs); annotations/highlights with
tags and cross-document views; bookmarks; `.airead/` AI memory sidecars with
promote; document tree; command palette (`Cmd/Ctrl+K`); recents and pins;
host-editor handoff; image lightbox; Mermaid + Graphviz rendering; dark-mode
toggle; full workspace restore (tabs, scroll, compare selection, sessions).

Backend-shipped but **no UI yet**: tags (`/api/tags`), backlinks
(`/api/backlinks`), link resolution, git history/blame, file
move/rename/delete (all in `apps/api/docs_workbench_api/main.py`; no
frontend callers found in `apps/web/src`).

Explicit non-goals / parked: in-app editing, sync, auth, cloud; Visual
Source Board, local RAG/Docling/OCR, versioning (roadmap or Parking Lot in
the ledger).

## 4. Comparison — where the gaps are

| Dimension | ZenNotes | Docs Workbench | Gap assessment |
|---|---|---|---|
| Editing | Full CodeMirror editor, Vim, slash commands, templates | None (by design) | Category difference, not a gap — keep the non-goal |
| Search | Fuzzy title + pluggable text search | FTS5 ranked/snippeted/scoped search | **Workbench is stronger**; ZenNotes' pluggable ripgrep backend is a nice option, not a need |
| Tags / backlinks | Tags view, Connections panel with hover peek | Backend endpoints only, no UI | **Biggest borrowable gap** — UI for `/api/tags` and `/api/backlinks` already has a server |
| Keyboard model | Keyboard loop on every surface, which-key hints, hint mode, full keymap editor | One palette shortcut (`Cmd/Ctrl+K`) | Large gap; even a small shortcut map + help sheet would move UX a tier |
| Layout | Tabs, splits, pinned reference pane, floating windows, Zen mode | Tabs + side panels | Pinned reference pane and a reading-focus mode map naturally onto a reader |
| Session restore | Per-vault tabs/splits/window bounds | Tabs/scroll/compare/sessions restore | Parity — already a Workbench strength |
| Theming | Theme families, fonts, line height, reading width | Dark toggle only | Reading-width / typography controls are cheap wins for a *reader* |
| Outline | Jump palette + persistent panel | Outline panel in Reader | Near parity; a searchable heading jump palette is the missing half |
| Hover previews | Lazy previews on links/backlinks | None | Good fit for wiki-link-heavy `ai_docs` vaults |
| Help / onboarding | Built-in manual, which-key, demo tour | None found | Low-cost polish gap |
| AI integration | MCP server exposing the vault to agents | Agents drive the app via local CLI (Ask) | Different directions; complementary patterns |
| Tasks / calendar / CSV databases | Full subsystems | None | Out of scope for a reader; skip |

## 5. UX patterns worth borrowing (CPO view, no commitment)

Ranked by fit with the existing PRD and already-shipped backend:

1. **Tags and backlinks UI** — the servers exist (`apps/api/docs_workbench_api/main.py`); ZenNotes' Tags view + Connections panel with hover peek is a proven shape for the frontend.
2. **Keyboard surface** — a small global shortcut map plus a `?`/help sheet; ZenNotes shows that discoverability (which-key, in-app manual) matters as much as the bindings themselves.
3. **Reading typography settings** — reading width, font size, line height; uniquely valuable in a reader and currently absent (theme is one boolean in `features/theme/ThemeProvider.tsx`).
4. **Pinned reference pane** — pin a doc/PDF beside the active reader tab; pairs well with Compare.
5. **Note hover previews on wiki links** — lazy preview cards, matching the existing wiki-syntax rendering.
6. **Searchable heading jump palette** — extend the existing command palette with outline entries.

Each of these would need a CPO pass (PRD + acceptance criteria) before any
CTO/implementation step, per `.agent/rules/cpo-cto/RULE.md`.

## 6. Telemetry

| Item | Researcher subagent (ZenNotes) | Product analyst subagent (this repo) | Main agent |
|---|---|---|---|
| Tokens used | 68,052 | 52,777 | not separately metered (this session) |
| Tool calls | 16 | 18 | ~6 (2 Agent spawns, 1 Skill, 2 Bash, 1 Write) |
| Duration | ~199 s | ~131 s | — |
| Notes | 2 web fetches, 1 web search, shallow clone to `/tmp/zennotes-research` | 7 full file reads, ~25+ files via grep/ls, no edits | Model: Fable 5, medium effort |

**Combined subagent tokens (harness-reported): ~120,829.**

### Subagent token breakdown (measured from subagent transcripts)

Source: `~/.claude/projects/<project>/317bdfd7-…/subagents/agent-*.jsonl`.

| Metric | Researcher (ZenNotes) | Product analyst (docs-workbench) |
|---|---|---|
| API calls | 24 | 25 |
| Input tokens (uncached) | 27,266 | 12,493 |
| Output tokens | 9,470 | 8,354 |
| Cache write tokens | 141,885 | 104,138 |
| Cache read tokens | 546,368 | 703,543 |
| Wall clock | 03:22–03:26 UTC (~3.3 min) | 03:22–03:25 UTC (~2.2 min) |
| Tool mix | 7 Bash, 5 Read, 2 WebFetch, 1 WebSearch, 1 ToolSearch | 12 Bash, 6 Read |

The harness-reported `subagent_tokens` (68,052 / 52,777) is a billing-style
aggregate; the rows above are raw per-call usage summed from each subagent's
transcript.

### Session cost (`/cost`-equivalent, measured from the session transcript)

Source: `~/.claude/projects/-home-ejanton-personal-projects-docs-workbench/317bdfd7-…jsonl`,
summed at 2026-06-11 03:34 UTC (covers the main agent through report
creation; subagent tokens are itemized above).

| Metric | Value |
|---|---|
| Model | `claude-fable-5` (medium effort) |
| Assistant API calls | 20 |
| Input tokens (uncached) | 33,218 |
| Output tokens | 33,354 |
| Cache write tokens | 100,503 |
| Cache read tokens | 514,869 |
| Wall clock | 03:14–03:34 UTC (~19 min) |
| Main agent + subagents, total new tokens | ~187,400 (33.2k in + 33.4k out + 120.8k subagent) |

Dollar cost depends on the active plan; the CLI `/cost` command shows the
authoritative figure for this session.
