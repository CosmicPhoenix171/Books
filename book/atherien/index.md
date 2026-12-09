---
layout: default
title: "Atherien"
permalink: /atherien/
image: /assets/covers/atherien.webp
---

<section class="book-detail">
<div class="book-detail-art"><img src="{{ '/assets/covers/atherien.webp' | relative_url }}" alt="Atherien book cover featuring a golden celestial phoenix-dragon with purple and blue wings" width="1024" height="1536" decoding="async"></div>
<div class="book-detail-copy"><p class="eyebrow">Stellar Vail original fiction</p><h1>Atherien</h1>
<p class="eyebrow">Urban fantasy · Supernatural mystery · Work in progress</p>
<p>Have you ever had an instinct you couldn't explain? Like a sudden urge to hoard shiny things, or a heat under your skin that flares every time someone threatens the people you love? I always figured I was just weird. One botched mugging and a broken silver pendant later, my quiet college life goes up in flames—literally. Suddenly, I’m thrust into the Under Realm, a hidden society of monsters, magic, and bounties that pay in real gold. I didn't ask for any of this, and I certainly don't know the rules. Between dodging supernatural predators, surviving classes, and working alongside a U.S. Marshal who knows way too much, I’ve got two goals: keep my best friend and our nerdy neighbor alive, and figure out what I am before my own powers get us all killed.</p>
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
