# Design System

Visual language, component documentation, and UX assets for the project.

## Structure

```
design/
├── .storybook/     ← Storybook configuration
├── tokens/         ← Design tokens (colors, typography, spacing)
├── wireframes/     ← Wireframes and prototype links
└── README.md
```

## Storybook

Stories are co-located with components in `src/`:
```
src/
└── components/
    └── Button/
        ├── Button.tsx
        └── Button.stories.tsx   ← story lives here
```

**Run Storybook:**
```bash
npx storybook dev -p 6006
```

## Design Tools
- Wireframes: Figma / Excalidraw (links in `wireframes/README.md`)
- Icons: <!-- your icon library -->
- Fonts: <!-- your font choice -->
