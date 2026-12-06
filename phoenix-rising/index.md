---
layout: default
title: "Atherien"
permalink: /phoenix-rising/
---

# Atherien

Stella can’t figure out why Emma sent her mom a picture of a scratch on her necklace. Then her mom asks to come over, and a bad morning at college starts to feel like something else.

[Begin Chapter One]({{ '/phoenix-rising/chapter-1/' | relative_url }}){: .btn-primary }

## Chapters

{% assign chapters = site.pages | where: "book", "atherien" | sort: "chapter_number" %}
{% for chapter in chapters %}
- [{{ chapter.title }}]({{ chapter.url | relative_url }})
{% endfor %}
