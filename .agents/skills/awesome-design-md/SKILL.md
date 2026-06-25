---
name: awesome-design-md
description: Use the VoltAgent awesome-design-md catalog of DESIGN.md design-system references when creating or restyling frontend UI, choosing a brand-inspired visual direction, importing a DESIGN.md file, or answering questions about design-md references. Use when the user mentions awesome-design-md, DESIGN.md, getdesign.md, a catalog brand or slug, brand-inspired UI, reader styling, editor styling, dashboard styling, or asks an agent to make a UI look like a known product or design system.
---

# Awesome DESIGN.md

## Overview

Use VoltAgent/awesome-design-md as an external catalog of `DESIGN.md` style
references for UI work. Treat it as source material for visual direction, not as
permission to clone a brand exactly or replace this repo's existing product
patterns.

Source repository: `https://github.com/VoltAgent/awesome-design-md`

## Workflow

1. Inspect the local app first: current components, CSS variables, Tailwind
   setup, fonts, layout density, and existing screenshots if available.
2. Select one primary `DESIGN.md` reference. Use a second reference only for a
   narrow trait such as documentation readability, workbench density, or
   desktop application behavior.
3. Fetch only the selected upstream design document when needed. Do not vendor
   the whole upstream repository unless the user explicitly asks.
4. Translate the reference into project-native tokens, components, and layouts.
   Keep the app's reader, editor, search, compare, and Ask workflows recognizable.
5. Verify responsive behavior and visual fit with the repo's normal frontend
   checks. For browser inspection in this workspace, use the
   `local-browser-verification` skill when triggered.

## Fetch A Reference

Use the helper script for deterministic fetching:

```bash
python .agents/skills/awesome-design-md/scripts/fetch_design_md.py --list
python .agents/skills/awesome-design-md/scripts/fetch_design_md.py linear --dest /tmp/linear-DESIGN.md
python .agents/skills/awesome-design-md/scripts/fetch_design_md.py mintlify --dest DESIGN.md
```

The script accepts upstream slugs such as `linear.app`, `mintlify`, `notion`,
`vercel`, `supabase`, `apple`, and `stripe`. It also maps common aliases such as
`linear` to `linear.app` and `together-ai` to `together.ai`.

If network access is unavailable, use `references/catalog.md` to choose a likely
slug and ask the user for the desired `DESIGN.md` content or continue from a
locally supplied design file.

## Selection Guidance

- For documentation readers and knowledge tools, consider restrained references
  such as `mintlify`, `notion`, `linear.app`, `vercel`, `intercom`, or
  `supabase`.
- For developer tools and technical workbenches, consider `vercel`, `supabase`,
  `clickhouse`, `sentry`, `hashicorp`, `cursor`, `warp`, or `voltagent`.
- For landing pages, pick a reference whose composition matches the requested
  offer. Do not choose a dramatic, cinematic reference for a dense reader or
  editing workflow.
- For the existing app, preserve product semantics, workspace navigation,
  reading comfort, accessibility, and local-first behavior. Let the reference
  shape spacing, color roles, typography, and interaction feel.

## Guardrails

- Avoid exact brand cloning. Do not use protected logos, names, trademarked
  assets, or copywriting from the referenced brand unless the user owns the
  brand or explicitly provides those assets.
- Do not copy large upstream text into chat. Summarize the design direction and
  cite the source URL when discussing the reference.
- When copying a full upstream `DESIGN.md` into this repository, preserve a
  source and license note near the copied content.
- Do not let the reference override this workspace's frontend guidance: build
  the actual usable screen, use responsive constraints, avoid text overlap, and
  verify real browser rendering when visual confirmation is requested.
- Keep generated UI appropriate to a local documentation workbench. Long-form
  reading, document navigation, editing, search, and comparison should remain
  clear and scannable even when the inspiration comes from a marketing site.

## Resources

- `scripts/fetch_design_md.py`: list available slugs or fetch one upstream
  `DESIGN.md`.
- `references/catalog.md`: source, license, URL pattern, and common slug guide.
