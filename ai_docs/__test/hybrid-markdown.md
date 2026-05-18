---
title: Hybrid Markdown Fixture
sidebar_label: Hybrid Fixture
pagination_prev: docusaurus-style
pagination_next: gfm
aliases:
  - Mixed Flavor Fixture
tags:
  - docs-workbench/hybrid
---

# Hybrid Markdown Fixture

This file combines Docusaurus-style frontmatter fields with Obsidian-style body
links. It should be useful when testing that flavor handling is per file, not
per folder.

## Mixed Metadata

The frontmatter contains `title`, `sidebar_label`, and pagination fields for
Docusaurus-style navigation. It also contains Obsidian-style `aliases` and
`tags` metadata for local vault authoring.

## Obsidian Body Link

Use [[README|the vanilla README]] for the plain Markdown baseline, then compare
that behavior with [[test1|the Obsidian fixture]].

> [!tip] Hybrid Fixture
> This body callout should make the renderer select the Obsidian-aware path even
> though the file also contains Docusaurus-style frontmatter.
