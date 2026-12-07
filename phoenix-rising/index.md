---
layout: default
title: "Atherien"
permalink: /phoenix-rising/
image: /assets/covers/atherien.webp
---

<section class="book-detail">
<div class="book-detail-art"><img src="{{ '/assets/covers/atherien.webp' | relative_url }}" alt="Atherien book cover featuring a golden celestial phoenix-dragon with purple and blue wings" width="1024" height="1536" decoding="async"></div>
<div class="book-detail-copy"><p class="eyebrow">Stellar Vail original fiction</p><h1>Atherien</h1>
<p class="eyebrow">Urban fantasy · Supernatural mystery · Work in progress</p>
<p>Stella’s ordinary college life begins to unravel when a scratch appears on her phoenix pendant. Emma’s reaction and her mother’s sudden concern leave Stella wondering what they know that she doesn't.</p>
{% assign chapters = site.pages | where: "book", "atherien" | sort: "chapter_number" %}
<div class="book-actions">
  {% assign first = chapters | first %}
  {% if first %}<a class="btn-primary" href="{{ first.url | relative_url }}">Begin Chapter One</a>{% endif %}
  <a id="continue-reading" hidden>Continue reading</a>
</div>
</div>
</section>

## Chapters

<div class="card-grid">
{% for chapter in chapters %}
  <a class="card" data-chapter="{{ chapter.chapter_number }}" href="{{ chapter.url | relative_url }}">
    <h3>{{ chapter.title | escape }}</h3>
    {% assign recording_path = '/assets/audio/atherien/chapter-' | append: chapter.chapter_number | append: '.mp3' %}{% assign recording = site.static_files | where: 'path', recording_path | first %}{% if recording %}<p class="eyebrow">Kokoro Heart audio edition</p>{% endif %}
    <p>{{ chapter.content | markdownify | strip_html | truncatewords: 27 | escape }}</p>
  </a>
{% endfor %}
</div>
<script>
try {
  const saved = localStorage.getItem('sv:book:atherien');
  const match = Array.from(document.querySelectorAll('[data-chapter]')).find(a => a.dataset.chapter === saved);
  const link = document.getElementById('continue-reading');
  if (match) { link.href = match.href; link.textContent = 'Continue Chapter ' + saved; link.hidden = false; }
} catch (_) {}
</script>
