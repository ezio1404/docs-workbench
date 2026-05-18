# GitHub Flavored Markdown Fixture

This fixture covers common GFM authoring patterns while remaining a normal
Markdown document for the reader.

## Task List

- [x] Link back to the [vanilla README](./README.md).
- [x] Link to the [Obsidian fixture](./test1.md).
- [ ] Confirm task checkboxes render clearly.

## Table

| Flavor | File | Expected renderer |
|---|---|---|
| Vanilla Markdown | `README.md` | `markdown` |
| Obsidian Markdown | `test1.md` | `obsidian` |
| Docusaurus-style metadata | `docusaurus-style.md` | `markdown` |

## Inline Style

GFM commonly includes ~~strikethrough~~, task lists, and tables. This file keeps
those examples separate from Obsidian-only syntax.
