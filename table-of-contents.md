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

- [Chapter One — Reading studio]({{ '/still-operational/' | relative_url }})
- [Chapter Two — Reading studio]({{ '/still-operational/chapter-2.html' | relative_url }})
- [Chapter Three — Reading studio]({{ '/still-operational/chapter-3.html' | relative_url }})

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

## [G++]({{ '/g-plus-plus/' | relative_url }})

{% include gpp-chapters.html %}

## [The Mortal Game]({{ '/the-mortal-game/' | relative_url }})

{% assign project_chapters = site.pages | where: "book", "the-mortal-game" | sort: "chapter_number" %}
{% if project_chapters.size > 0 %}
<div class="card-grid">
{% for chapter in project_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>
{% else %}
Planned trilogy: The Mortal Game, The Blood of Gods, and Godhood. No chapters published yet.
{% endif %}

## [How to Become a Supervillain]({{ '/how-to-become-a-supervillain/' | relative_url }})

{% assign project_chapters = site.pages | where: "book", "how-to-become-a-supervillain" | sort: "chapter_number" %}
{% if project_chapters.size > 0 %}
<div class="card-grid">
{% for chapter in project_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>
{% else %}
No chapters published yet.
{% endif %}

## [Lilith Blackwell: First Blood]({{ '/blackwell/' | relative_url }})

{% assign blackwell_chapters = site.pages | where: "book", "blackwell" | sort: "chapter_number" %}
<div class="card-grid">
{% for chapter in blackwell_chapters %}
  <a href="{{ chapter.url | relative_url }}" class="card"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>

## [SCP-5437]({{ '/scp-5437/' | relative_url }})

[Read the complete dossier]({{ '/scp-5437/' | relative_url }})
