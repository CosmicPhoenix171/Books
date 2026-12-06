---
layout: default
title: "Table of Contents"
permalink: /table-of-contents/
---

# Table of Contents

## [Atherien]({{ '/phoenix-rising/' | relative_url }})

{% assign atherien_chapters = site.pages | where: "book", "atherien" | sort: "chapter_number" %}
<div class="card-grid">
{% for chapter in atherien_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card">
    <h3>{{ chapter.title | escape }}</h3>
    <p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p>
  </a>
{% endfor %}
</div>

## [Still Operational]({{ '/still-operational/' | relative_url }})

[Chapter One — Reading studio]({{ '/still-operational/' | relative_url }})

## [The Accidental Reaper]({{ '/accidental-reaper/' | relative_url }})

{% assign reaper_chapters = site.pages | where: "book", "accidental-reaper" | sort: "chapter_number" %}
{% if reaper_chapters.size > 0 %}
<div class="card-grid">
{% for chapter in reaper_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>
{% else %}
No chapters published yet.
{% endif %}

## [SCP-5437]({{ '/scp-5437/' | relative_url }})

[Read the complete dossier]({{ '/scp-5437/' | relative_url }})
