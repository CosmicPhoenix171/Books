---
layout: default
title: "G++"
permalink: /g-plus-plus/
description: "A hobby programmer searching for a multiplayer networking fix discovers a programming language capable of interacting with reality itself."
---

# G++

Urban fantasy · Science fiction · Adventure · Series in development

## About the story

In the quiet Illinois town of Ashton, a maintenance technician spends his free time developing a game. When a stubborn multiplayer synchronization bug sends him down a rabbit hole of old Reddit posts, he stumbles across a strange programming language called G++.

At first, it looks like an unusually powerful debugging tool. Then it begins returning information about the world around him. When the people who know about G++ come looking for him, his ordinary life is turned upside down.

A witty adventure through time, strange technology, unlikely friendships and the dangerous question of what happens when reality itself can be rewritten.

## Development status

A planned series of at least three books, with room for further installments.

## Chapters

{% assign chapters = site.pages | where: "book", "g-plus-plus" | sort: "chapter_number" %}
{% if chapters.size > 0 %}
<div class="card-grid">
{% for chapter in chapters %}
  <a class="card" href="{{ chapter.url | relative_url }}"><h3>{{ chapter.title | escape }}</h3><p>{{ chapter.content | markdownify | strip_html | truncatewords: 25 | escape }}</p></a>
{% endfor %}
</div>
{% else %}
_No chapters published yet. Approved chapters will appear here as the story develops._
{% endif %}

[Back to the story collection]({{ '/' | relative_url }})
