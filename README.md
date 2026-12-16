# Books

This repo hosts the GitHub Pages version of the book collection.

## Structure

- `_layouts/` – shared HTML shells for regular pages (`default.html`) and chapters (`chapter.html`).
- `_config.yml` – site metadata plus GitHub Pages settings (`baseurl`, Markdown engine, etc.).
- `book/` – all book source folders, including Atherien, Blackwell, Still Operational, The Accidental Reaper, G++, The Mortal Game, and How to Become a Supervillain.
- `book/atherien/` – Atherien, published at its original address, with every chapter and its landing page.
- `book/blackwell/` – public Blackwell chapters plus private worldbuilding notes.
- `table-of-contents.md` – links to every project and auto-lists published chapters using their `book` front matter flags.
- `SCP-5437.md` – bonus lore rendered with the site layout.

When you add a new Atherien chapter, drop it inside `book/atherien/` with:

```yaml
---
layout: chapter
book: atherien
chapter_number: <next number>
title: "Chapter Title"
prev_url: /atherien/chapter-<prev>/
next_url: /atherien/chapter-<next>/   # omit for the last chapter
---
```

The shared chapter layout automatically discovers adjacent chapters by `book` and `chapter_number`. Explicit `prev_url` and `next_url` are supported as fallbacks. The Atherien landing page and collection contents update automatically. The reader stores text size and the last visited chapter/scroll position locally in the browser; no account or backend is required.

The public Atherien title is provisional. Keep the existing `/atherien/` URLs so bookmarks continue to work. The Google Docs lore bible is the manuscript source; only approved manuscript prose belongs on the public site, not the private outline or draft notes.

## Stellar Vail design

Shared styles live in `assets/site.css`, with a lightweight SVG identity in `assets/brand.svg`. The homepage uses the existing Stellar Vail music site artwork and includes local search and availability filters. Cosmic, Night and Paper themes are stored in the browser. All reading-studio chapters, including JSON-backed Still Operational chapters, use the shared recording player and notes scripts.

## Pre-generated Atherien narration

The Render Atherien audiobooks workflow discovers every `book/atherien/chapter-*.md` file and renders it with Kokoro's af_heart voice at 24 kHz, encoding one 96 kbps MP3 per chapter with paragraph timestamps. Adding a new numbered chapter automatically includes it on the next workflow run. When a chapter changes, its paragraph sequence is compared with the previous metadata; unchanged paragraphs are extracted and reused from the existing recording, while only new or changed paragraphs are sent to Heart for narration. The final chapter MP3 is then rebuilt so timestamps remain accurate. It commits the files to assets/audio/atherien and requests a Pages rebuild. Run the workflow manually if needed from Actions. If a token-based push does not trigger Pages, request a rebuild from the Pages settings or make a normal commit after the audio files are present. The website streams the published recordings on phones and desktops. Generated audio is not present until a successful render.


## Shared reading studio

Published chapter pages use `_layouts/chapter.html` with `book`, `chapter_number`, `title` and optionally `book_title`, `image`, `revision`, `source`, `storage_key`, and `audio_manifest` front matter. Every reading-studio chapter uses the shared `assets/reader-studio.js`, `assets/reader-studio.css`, and universal notes drawer. JSON-backed chapters use `source` while Markdown chapters render their content directly. Notes, bookmarks and narration positions are isolated by book and chapter; existing note keys are retained. Recorded audio is discovered through the chapter's own manifest. Only prerecorded af_heart audio is playable. Chapters without a recording stay text-only. Unpublished book landing pages remain summaries until manuscript chapters are added.

The reading studio checks the latest GitHub commit for the chapter source and shows the same change notification to every reader. The notification lists added and removed lines and includes a checked-by-default option to highlight matching added passages in the chapter text. Each browser remembers which commit it has dismissed locally, while the shared chapter version remains the GitHub commit itself; no additional Firebase data is needed. If GitHub does not provide a patch for a large change, the notification remains unavailable rather than showing an incomplete summary.
