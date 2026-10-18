# Theme Generation

How to add a new theme to the web app. Two files, no more.

Colors are **HSL channels only** — `H S% L%`, no `hsl()` wrapper. Syntax tokens
are hex. Themes are keyed by an `id` set on `<html>` as `data-theme`; `.dark`
(and optional `data-variant`) select dark tables. Token VALUES live in
`index.css`; the registry in `themes.ts` just lists what exists.

## Step 1 — register — `apps/web/src/features/theme/themes.ts`

Add to `THEME_FAMILIES`:

```ts
{
  id: "my-theme",                                   // also add to the ThemeFamily union in workspaceStorage.ts
  label: "My Theme",
  description: "One-line pitch.",
  swatch: { light: "#f7f4ee", dark: "#1a1d24" },    // hex; picker preview only
  darkVariants: [{ id: "default", label: "Dark" }], // extra dark tables only
},
```

## Step 2 — colors — `apps/web/src/index.css`

Light block `[data-theme="my-theme"]`, dark block `[data-theme="my-theme"].dark`.
Fill every token below in both (values shown are the Warm default as a template).

```css
[data-theme="my-theme"] {
  --background: 42 28% 97%;
  --foreground: 224 16% 17%;
  --muted: 210 18% 93%;
  --muted-foreground: 215 12% 42%;
  --border: 210 16% 84%;
  --primary: 194 73% 29%;
  --primary-foreground: 0 0% 100%;
  --accent: 139 29% 90%;
  --accent-foreground: 160 52% 20%;
  --agent-accent: var(--primary);
  --warning: 38 92% 88%;
  --warning-foreground: 24 65% 24%;
  --canvas-inset: 40 26% 95%;      /* slightly off --background for insets */
  --syntax-comment: #6e7781;
  --syntax-keyword: #cf222e;
  --syntax-entity: #8250df;
  --syntax-constant: #0550ae;
  --syntax-string: #0a3069;
  --syntax-variable: #953800;
  --syntax-tag: #116329;
  --syntax-addition-fg: #1a7f37;
  --syntax-addition-bg: #dafbe1;
  --syntax-deletion-fg: #82071e;
  --syntax-deletion-bg: #ffebe9;
}

[data-theme="my-theme"].dark {
  /* same 23 tokens, dark values */
}
```

Extra dark sub-palette (like GitHub "dimmed"): add
`[data-theme="my-theme"].dark[data-variant="dimmed"] { ... }` and list
`{ id: "dimmed", label: "Dark Dimmed" }` in `darkVariants`.

Don't redefine `--reading-*` — they inherit.

## Token reference

| Token | Use |
|---|---|
| `--background` / `--foreground` | canvas + body text |
| `--muted` / `--muted-foreground` | chrome surfaces, secondary text |
| `--border` | dividers, outlines |
| `--primary` / `--primary-foreground` | buttons, links, active state |
| `--accent` / `--accent-foreground` | highlights, selected rows |
| `--agent-accent` | AI/agent UI (usually `var(--primary)`) |
| `--warning` / `--warning-foreground` | warnings, callouts |
| `--canvas-inset` | inset panels a touch off `--background` |
| `--syntax-*` | code block token colors (hex) |
