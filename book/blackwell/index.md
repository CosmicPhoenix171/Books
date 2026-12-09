---
layout: default
title: "Lilith Blackwell: First Blood"
permalink: /blackwell/
image: /assets/covers/blackwell.webp
description: "When angels order humanity to disarm, a woman with no faith exploits Aether and declares war on Heaven."
---

<section class="book-detail">
<div class="book-detail-art"><img src="{{ '/assets/covers/blackwell.webp' | relative_url }}" alt="Lilith Blackwell: First Blood cover showing Lilith in battle-worn military clothing holding an Aether-charged blade amid ruins" width="1024" height="1536" decoding="async"></div>
<div class="book-detail-copy">
<p class="eyebrow">Stellar Vail original fiction</p>
<h1>Lilith Blackwell: First Blood</h1>
<p class="eyebrow">Military dark fantasy · Magic-tech war epic · Divine psychological horror</p>
<p><em>They called her The Heretic. She preferred “Operative.”</em></p>
<h2>About the story</h2>
<p>The angels appeared without warning and demanded that humanity disarm, surrender and obey. Only nations experimenting with Aether, a fundamental force shaped by human consciousness, retained the ability to fight.</p>
<p>Lilith Rose Blackwell refuses to kneel. Armed with Aether and an understanding of divine law, she sets out to prove the divine can bleed.</p>
<p><strong>Content warnings:</strong> Villain protagonist, graphic violence, war crimes and psychological horror.</p>
<div class="book-actions"><a class="btn-primary" href="{{ '/blackwell/prologue/' | relative_url }}">Read the prologue</a></div>
</div>
</section>

## Book One · First Blood

{% assign chapters = site.pages | where: "book", "blackwell" | sort: "chapter_number" %}
<div class="card-grid">
{% for chapter in chapters %}
<a href="{{ chapter.url | relative_url }}" class="card"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>

[Back to the story collection]({{ '/' | relative_url }})
