# Books

This repo hosts the GitHub Pages version of the book collection.

## Structure

- `_layouts/` – shared HTML shells for regular pages (`default.html`) and chapters (`chapter.html`).
- `_config.yml` – site metadata plus GitHub Pages settings (`baseurl`, Markdown engine, etc.).
- `phoenix-rising/` – Atherien, published at its original address, with every chapter (`chapter-1.md`, `chapter-2.md`, `chapter-3.md`, …) and a landing page (`index.md`).
- `table-of-contents.md` – auto-lists Atherien chapters using the `book: atherien` front matter flag.
- `SCP-5437.md` – bonus lore rendered with the site layout.

When you add a new chapter, drop it inside `phoenix-rising/` with:

```yaml
---
layout: chapter
book: atherien
chapter_number: <next number>
title: "Chapter Title"
prev_url: /phoenix-rising/chapter-<prev>/
next_url: /phoenix-rising/chapter-<next>/   # omit for the last chapter
---
```

The shared chapter layout automatically discovers adjacent chapters by `book` and `chapter_number`. Explicit `prev_url` and `next_url` are supported as fallbacks. The Atherien landing page and collection contents update automatically. The reader stores text size and the last visited chapter/scroll position locally in the browser; no account or backend is required.

The public Atherien title is provisional. Keep the existing `/phoenix-rising/` URLs so bookmarks continue to work. The Google Docs lore bible is the manuscript source; only approved manuscript prose belongs on the public site, not the private outline or draft notes.
