# ADR-007: Theme Architecture — Family × Mode × Variant Token Tables

**Date:** 2026-06-13
**Status:** Accepted (owner ratified 2026-06-13, see `DECISIONS.md`; shipped in the zennotes-polish track; status line corrected 2026-12-23)

---

## Context

Theming today is a single binary `dark: boolean`. It toggles a `.dark` class on
`<html>` against ~10 flat HSL tokens defined twice in `index.css` (`:root` /
`.dark`) and mapped in `tailwind.config.ts`. There is one sun/moon button and no
notion of a named palette.

The owner wants ZenNotes-level polish, specifically its **GitHub Dark Dimmed**
look. Analysis of ZenNotes showed the polish is architectural: themes are
**Family × Mode × Variant** (e.g. GitHub × Dark × Dimmed) feeding one consistent
token set across every surface, plus a 3-tier background layering
(canvas → subtle → inset) that the current flat tokens cannot express.

A decision is needed before any theming code: how themes are modelled,
selected, and persisted, without breaking the existing `.dark` Tailwind
utilities or the CodeMirror 6 editor theme that keys off the dark class.

The working tree has already moved the *persistence* half of this decision into
place (a user-level `docs-workbench.theme-mode.v1` key with light/dark/**auto**,
replacing the per-vault `dark` boolean); this ADR records the full target and
the remaining token-architecture work.

---

## Decision

Model themes as **Family × Mode × Variant** driven by data attributes on
`<html>`:

- `data-theme="<family>"` (e.g. `github`, `warm`) selects the palette table.
- `data-variant="<variant>"` (e.g. `default`, `dimmed`) selects a sub-table.
- The existing `.dark` class is **kept in sync** with the resolved mode so
  Tailwind `dark:` utilities and the CM6 editor theme keep working unchanged.
- Token tables live in a typed registry (`features/theme/themes.ts`): each
  family maps mode/variant to a token set — backgrounds (**canvas → subtle →
  inset**), border, foreground, muted, accent/link, warning, **plus syntax
  token vars** consumed by ADR-008.
- `ThemeProvider` holds `{ family, mode, variant }`, writes the data attributes
  and CSS variables, and keeps `toggleTheme` flipping light/dark *within* the
  current family.
- **Persistence is user-level** (own localStorage key, like reading typography),
  not the per-vault `StoredWorkspaceState` snapshot. The legacy `dark` boolean
  is migrated on first load and dropped from the snapshot type.

**Families v1 (ratified 2026-06-13):** GitHub (Light, Dark, Dark-Dimmed) **plus
the existing Warm (Light, Dark)** so nothing is lost. Additional families (Nord,
Catppuccin, Solarized, Tokyo Night, One, Gruvbox) are parked to a later phase.

---

## Reasons

- Data attributes + CSS-variable tables add families/variants by data, not by
  new code paths, and degrade cleanly to today's `.dark` behaviour.
- Keeping `.dark` in sync means zero churn for the many existing `dark:`
  utilities and the CM6 theme — the change is additive, not a rewrite.
- A 3-tier background scale is required to reproduce GitHub's surface depth;
  flat tokens cannot.
- User-level persistence matches ZenNotes' "saves on this device" and matches
  how reading typography is already stored here.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Keep the binary `dark` flag, add a second "GitHub" stylesheet | Does not scale to families/variants and duplicates token definitions per theme |
| Class-per-theme (`.theme-github-dark`) instead of data attributes | Combinatorial class explosion across family × mode × variant; harder to keep `.dark` in sync |
| Per-vault theme persistence (status quo) | A theme is a device preference, not workspace state; vault switches would surprise the user |
| Runtime theming library (e.g. a CSS-in-JS theme provider) | New dependency and runtime cost for what plain CSS variables already do |

---

## Consequences

**Positive:**
- One token contract drives every surface and the syntax highlighter; new
  families are data-only additions.
- GitHub Dark Dimmed (the owner's preference) ships in v1.

**Negative / Trade-offs:**
- Token tables must be audited across all surfaces (sidebar, panels, reader,
  popovers, lightbox, editor) per variant — a real verification cost.
- A one-time migration of the legacy `dark` boolean.

**Risks:**
- `.dark`-only assumptions elsewhere in the CSS could render wrong under a
  light variant of a dark-leaning family; full-surface browser verification is
  the mitigation.
- Token drift between the CSS tables and the highlighter palette (ADR-008) if
  they are defined in two places; keep syntax vars in the same registry.
