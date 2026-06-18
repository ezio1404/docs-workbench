# Feature Comparison — ZenNotes (full inventory) + Obsidian / Notion / Docusaurus / NotebookLM

Date: 2026-06-16 · Source for ZenNotes inventory:
`ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`
(verified against ZenNotes v2.2.0). Docs Workbench column grounded in
`apps/api/docs_workbench_api/`, `apps/web/src/`, NOW.md, BACKLOG.md, and the
implementation ledger.

Legend: ✅ shipped · 🟨 partial / behind a path · ❌ absent · ⛔ deliberate non-goal · ❓ needs verification

---

## A. ZenNotes — every area, mapped to Docs Workbench

### A.1 Editing
| ZenNotes feature | Workbench today | Notes |
|---|:--:|---|
| Plain Markdown vault, watched for changes | ✅ | Opt-in refresh; vault is on-disk truth. |
| Vim mode (full CM6 Vim) | ❌ | CM6 is in (ADR-010 editor); Vim layer not wired. |
| Live-preview editing (hide syntax off-line) | 🟨 | Editor / Split / Preview shipped; no syntax-hiding live mode. |
| Edit / Split / Preview modes | ✅ | Unified workspace (ADR-010). |
| Slash commands (`/` insert menu) | ❌ | — |
| `@` date shortcuts | ❌ | — |
| Markdown formatter | ❌ | — |
| Heading folding | ✅ | Reader fold icons (zennotes Phase 1). |
| Wiki links `[[ ]]` + follow-link | ✅ | Wiki syntax rendered + link graph. |
| Inline comments anchored in vault | ✅ | Annotations as `.airead` sidecars. |
| Templates (built-ins + custom + vars) | ❌ | — |
| Image paste/drop | ❌ | View-only image lightbox, no paste-in. |
| Code block highlight + copy | ✅ | highlight.js, theme-recoloring, Copy intact. |
| List ergonomics / renumbering | 🟨 | Basic CM6 only. |
| Per-note word count | ✅ | Reader status bar (words·chars·read-time). |

### A.2 Rendering
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| GFM + callouts + footnotes + tables | ✅ | |
| KaTeX math | ❌ | QA-confirmed absent — no KaTeX dep in `apps/web/package.json`. Real gap for technical/AI docs. |
| Diagrams: mermaid / tikz / jsxgraph / function-plot | 🟨 | Mermaid + Graphviz ✅; tikz/jsxgraph/function-plot ❌. |
| Local media in-app (img/svg/pdf/audio/video) | 🟨 | Images/PDF/office ✅; audio/video ❌. |
| PDF export | ❌ | Compare exports Markdown, not PDF. |

### A.3 Organization & lifecycle
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| System folders (Inbox/Archive/Trash) | ❌ | Reader has no lifecycle buckets. |
| Vault-root / Obsidian-compatible embeds | 🟨 | Reads vaults; `![[ ]]` embed parity unverified. |
| Note lifecycle ops (create/rename/move/trash) | ✅ | Full front-to-back: `file_ops.py` → routes → `useExplorerActions` → tree right-click menu (QA-confirmed). Delete is a hard delete; no Trash-bucket/restore. |
| Sidebar multi-select + bulk ops | ❌ | |
| Folder icons | ❌ | Count badges + sort instead. |
| Daily / weekly notes | ⛔ | Out of scope for a reader. |
| Calendar panel | ⛔ | |
| Tags + Tags view | ✅ | Tags view + tag index (frontmatter+sidecar union). |
| Backlinks / Connections + hover peek | ✅ | Connections panel + shared-tag edges; `DocumentHoverPreview` peek wired to the Connections panel (not yet to inline wiki links). |
| CSV databases (Table/Kanban over `.csv`) | ⛔ | CSV is view-only by design. |
| Quick Notes / global capture window | ⛔ | No authoring-capture model. |

### A.4 Tasks
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| Vault-wide task scan / inline metadata / 3 views / Kanban / keyboard loop | ⛔ | Entire tasks subsystem is out of scope. |

### A.5 Search & navigation
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| Fuzzy title/path palette | ✅ | Command palette (`Cmd/Ctrl+K`). |
| Vault text search (pluggable: built-in/ripgrep/fzf) | ✅ | **Stronger:** FTS5+bm25 *and* ripgrep/regex modes + scope chips. |
| Command palette (all actions, `:cmd`) | 🟨 | Palette exists; not every action is `:cmd`-addressable. |
| Outline (jump palette + persistent panel) | ✅ | Persistent outline + `Jump heading:` items in the Cmd/Ctrl+K palette (`useCommandItems.ts`, QA-confirmed). |
| Buffer switcher across panes | ❌ | Tab strip only. |
| Jump history (Ctrl-o/i) | ❌ | |
| Hint mode (Vimium labels) | ❌ | |
| Vault switcher | ✅ | Workspace/vault switcher. |
| Lazy hover previews | 🟨 | Planned (zennotes borrowable #5); verify shipped state. |

### A.6 Layout & windows
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| Tabs + splits + pane focus motions | 🟨 | Tabs ✅; arbitrary splits ❌ (Editor/Split is doc-level). |
| Pinned reference pane | ❌ | Pins exist (recents/pins), not a pinned reference pane. |
| Floating note windows | ❌ | |
| Zen mode (hide chrome) | ❌ | |
| Session restore (tabs/splits/bounds) | ✅ | Full workspace restore — a Workbench strength. |
| Which-key leader hints | ❌ | Has a `?` help sheet instead. |
| Built-in help manual | 🟨 | `?` keyboard sheet; no full manual. |
| Onboarding wizard / demo tour | ❌ | **Gap — see CPO doc.** |

### A.7 Theming & settings
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| Theme family + light/dark/auto + variant + sidebar tint | ✅ | GitHub family + Warm; variant control; chrome toggles. |
| Separate UI/text/mono fonts; size/line-height/width/align | 🟨 | Reading measure + width modes ✅; font-family pickers ❓. |
| Full keymap override UI + recorded sequences | ❌ | Fixed keyboard registry, no rebind UI. |
| Settings search | ✅ | QA-confirmed (`SettingsDialog.tsx`); font-family pickers still ❌. |

### A.8 Sync, deployment, integrations
| ZenNotes feature | Workbench | Notes |
|---|:--:|---|
| File-based sync (Git/iCloud/Dropbox) | ✅ | Files on disk; sync is the user's. |
| Signed desktop installers + auto-update | ❌ | Electron Stage B parked. **Distribution gap.** |
| Self-hosted web server (Go, Docker, token auth) | 🟨 | FastAPI localhost; no Docker/token-auth packaging. |
| Remote workspaces | ⛔ | Local-only by design. |
| `zen` CLI (json, pipe-friendly) | ✅ | `dw` CLI (list/read/search/tags/backlinks/append). |
| MCP server (`zen mcp`) | ❌ | **Highest-leverage missing integration — see CEO doc.** |
| Raycast extension | ❌ | |
| Deep links (`zennotes://`) | 🟨 | `docsworkbench://` stub in Electron shell. |

**ZenNotes summary:** ZenNotes is a more complete *authoring* product (Vim,
templates, tasks, CSV DBs, calendar, MCP, Raycast, signed installers). Docs
Workbench **wins on search depth, compare, provenance metadata/facets, AI
sidecars, and full session restore**, and deliberately skips the entire
tasks/calendar/quick-capture authoring half. They are different categories;
parity is not the goal.

---

## B. Positioning vs the broader field

| Capability | Workbench | Obsidian | Notion | Docusaurus | NotebookLM |
|---|:--:|:--:|:--:|:--:|:--:|
| Local-first, no upload | ✅ | ✅ | ❌ | ✅(build) | ❌ |
| Zero-config read of an arbitrary mixed folder | ✅ | 🟨 | ❌ | ❌ | 🟨 |
| View-only office formats (PDF/DOCX/XLSX/CSV/HTML) | ✅ | 🟨 plugins | 🟨 import | ❌ | 🟨 upload |
| Ranked FTS + regex/ripgrep search | ✅ | 🟨 | ✅ | 🟨 | ❌ |
| Compare sibling/same-name docs | ✅ | ❌ | ❌ | ❌ | ❌ |
| Source-grounded AI without upload | ✅ | 🟨 plugins (Copilot/Smart Connections/Local GPT via Ollama) | ✅(cloud) | ❌ | ✅(cloud) |
| Zero-setup, CLI-native, **exact-file** grounding (no embeddings/Ollama install) | ✅ | ❌ | ❌ | ❌ | ❌ |
| AI memory/annotations as **git-committed, diffable** sidecars | ✅ | ❌ | ❌ | ❌ | ❌ |
| Open provenance-tagged metadata + facets | ✅ | 🟨 Dataview | ✅ DB | 🟨 | ❌ |
| Publish a public docs site | ❌ | 🟨 | 🟨 | ✅ | ❌ |
| Collaboration / multi-user | ❌ | 🟨 | ✅ | ✅ | 🟨 |
| Mobile | ❌ | ✅ | ✅ | ✅(web) | ✅ |
| Plugin ecosystem / maturity | ❌ | ✅✅ | ✅✅ | ✅ | 🟨 |
| Installer + onboarding for non-builders | ❌ | ✅ | ✅ | ✅ | ✅ |

### Where Workbench uniquely wins (the defensible rows)
- **Git-native AI provenance** — annotations, AI sessions, and `.airead` memory
  land as *committed, diffable files* next to the source. Obsidian's AI plugins
  produce **ephemeral** chat. **This is the real headline moat** (per QA
  fact-check), and the review previously under-claimed it.
- **Compare sibling docs** — nobody else does this natively. Tailor-made for
  agent-generated v1/v2/variant drafts.
- **Zero-setup, CLI-native exact-file grounding** — uses the coding agent already
  on disk; no embedding index or Ollama to install. *Note (QA correction): "local
  source-grounded AI" is no longer category-unique — Obsidian + Copilot/Smart
  Connections/Local GPT already do on-device vault RAG via Ollama. Workbench's
  edge is the zero-config CLI path, not on-device-ness itself.*
- **Provenance-tagged open metadata over *machine-generated* frontmatter** (ADR-009
  source-union, distinct from Obsidian Dataview querying) — built for the AI-docs
  use case.

### Where Workbench loses, and shouldn't try to win
- Publishing (Docusaurus), collaboration/mobile (Notion), plugin ecosystem &
  authoring depth (Obsidian/ZenNotes), distribution & onboarding (all of them).

---

## C. `❓` items — RESOLVED by QA (`../qa/01-implementation-and-feature-verification.md`)

1. KaTeX / math rendering — **ABSENT** (no dep). Real gap.
2. Hover-preview cards on wiki links — **PARTIAL.** `DocumentHoverPreview` exists
   but is wired to the Connections panel, not inline wiki links.
3. Searchable heading-jump palette — **SHIPPED** (`useCommandItems.ts` emits
   `Jump heading:` items). Matrix corrected to ✅.
4. Settings search — **SHIPPED.** Font-family pickers — **absent.**
5. Lifecycle ops (rename/move/trash) — **SHIPPED front-to-back** with a tree
   right-click menu; only a Trash-bucket/restore semantic is missing. Matrix
   corrected to ✅.
6. `docsworkbench://` deep link — **STUB** (focuses the window only).

Also corrected from QA: API suite is **437 passing**, not 426; MCP server
confirmed **absent**.
