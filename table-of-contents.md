---
layout: default
title: "Table of Contents"
permalink: /table-of-contents/
---

# Table of Contents

## Atherien

{% assign atherien_chapters = site.pages | where: "book", "atherien" | sort: "chapter_number" %}
{% if atherien_chapters.size > 0 %}
<div class="card-grid">
  {% for chapter in atherien_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card">
    <h3>Chapter {{ chapter.chapter_number }}</h3>
    <p><strong>{{ chapter.title }}</strong></p>
    <p style="color: var(--muted); font-size: 0.9rem; margin-top: 0.5rem;">{{ chapter.content | strip_html | truncatewords: 25 }}</p>
  </a>
  {% endfor %}
</div>
{% else %}
<p>No Atherien chapters published yet. As soon as you add files inside `phoenix-rising/` with `layout: chapter` and `book: atherien`, they'll appear here.</p>
{% endif %}

## The Accidental Reaper

{% assign reaper_chapters = site.pages | where: "book", "accidental-reaper" | sort: "chapter_number" %}
{% if reaper_chapters.size > 0 %}
<div class="card-grid">
  {% for chapter in reaper_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card">
    <h3>Chapter {{ chapter.chapter_number }}</h3>
    <p><strong>{{ chapter.title }}</strong></p>
    <p style="color: var(--muted); font-size: 0.9rem; margin-top: 0.5rem;">{{ chapter.content | strip_html | truncatewords: 25 }}</p>
  </a>
  {% endfor %}
</div>
{% else %}
<p>No <em>Accidental Reaper</em> chapters published yet. As soon as you add files inside `accidental-reaper/` with `layout: chapter` and `book: accidental-reaper`, they'll appear here.</p>
{% endif %}
