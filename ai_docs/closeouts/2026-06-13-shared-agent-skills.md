# Shared Agent Skills Closeout

Date: 2026-06-13 (Asia/Manila)
Status: Complete

## Scope

- Ported three reusable shared-agent skills from `finance-suite` into the
  canonical `.agent/skills/` layer.
- Adapted finance and OCR-specific guidance to Docs Workbench reader, editor,
  search, compare, Ask, connections, and desktop workflows.
- Preserved the existing project-specific browser verification and grounded
  documentation skills instead of replacing them.
- Left unrelated application and documentation changes untouched.

## Changed Files

- `.agent/skills/awesome-design-md/` - external `DESIGN.md` reference workflow,
  catalog, metadata, and fetch helper.
- `.agent/skills/karpathy-guidelines/` - minimal, surgical, verifiable coding
  guidance and skill metadata.
- `.agent/skills/ux-function-designer/` - function-first UX workflow and
  Docs Workbench-specific product patterns.
- `AGENTS.md` - registered the three skills in shared agent discovery.
- `.agent/specs/SPEC.md` - added the three skill packages to the specification
  index.
- `ai_docs/closeouts/2026-06-13-shared-agent-skills.md` - this closeout.

## Verification

- `quick_validate.py` for `awesome-design-md`, `karpathy-guidelines`, and
  `ux-function-designer` - passed with `Skill is valid!`.
- `generate_openai_yaml.py` for all three skills - completed successfully.
- `python -m py_compile
  .agent/skills/awesome-design-md/scripts/fetch_design_md.py` - passed.
- `python .agent/skills/awesome-design-md/scripts/fetch_design_md.py --help` -
  passed.
- Linked discovery check through `.codex/skills/` - all three skills visible.
- Scoped `git diff --check` - passed before closeout creation.

## Source Of Truth

- Shared skill packages: `.agent/skills/`.
- Skill discovery: `AGENTS.md`.
- Skill index: `.agent/specs/SPEC.md`.

## Remaining Risk

- The external DESIGN.md fetch workflow was syntax and CLI tested without a
  live network fetch; upstream availability and catalog slugs can change.
