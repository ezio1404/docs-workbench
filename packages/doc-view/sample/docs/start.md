---
title: One document, any framework
---

# One document, any framework

You are looking at a `<doc-view>` element. It takes Markdown and shows it with the same renderer as Docs Workbench.
Use **Page built with** at the top to change who is hosting it. The document should not change.

![How a page and doc-view work together](layout.svg)

## Try it

1. Select some text, add a comment and press **Highlight**.
2. Switch to Svelte, Vue or React. Your highlight stays.
3. Open [the second document](more.md#code), or [[gfm|a wiki link]].
4. Press **Open a file** to read one of your own.

## Who does what

| Part | Does | Does not |
|---|---|---|
| `<doc-view>` | Shows the document, highlights, outline and links | Save, search or open files |
| The page around it | Loads files, keeps highlights, decides what a click does | Know how Markdown works |

- [x] Works without a server
- [x] Works without a framework
- [ ] Draws Mermaid diagrams (they show as code for now)

> A link to a file that isn't there is marked: [like this](nowhere.md).
