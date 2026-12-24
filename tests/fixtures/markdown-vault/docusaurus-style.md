---
title: Docusaurus-Style Fixture
sidebar_label: Docusaurus Fixture
pagination_label: Docusaurus Metadata
pagination_prev: README
pagination_next: test1
toc_min_heading_level: 2
toc_max_heading_level: 4
---

# Docusaurus-Style Frontmatter

This file is still a `.md` file, but it includes Docusaurus-style metadata in
YAML frontmatter. The reader should split the frontmatter from the body and keep
the body on the normal Markdown renderer path.

## Reader Fields

- `title` can provide a readable title.
- `sidebar_label` can provide a shorter sidebar label.
- `pagination_label` can label reader pagination controls.
- `pagination_prev` and `pagination_next` can point at neighboring documents.

## Links

- [Vanilla README](./README.md)
- [Obsidian fixture](./test1.md)
- [Hybrid Markdown fixture](./hybrid-markdown.md)
