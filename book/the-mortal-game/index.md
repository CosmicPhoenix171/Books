---
layout: default
title: "The Mortal Game"
permalink: /the-mortal-game/
description: "When the gods discover Luna's forbidden love for a mortal, they force him into a deadly competition with godhood as its prize."
---

# The Mortal Game

Dark fantasy · Mythology · Romance · Trilogy in development

## About the story

Luna is a goddess who has fallen in love with Asher, an ordinary mortal unaware of her true nature. When the other gods discover their forbidden relationship, they punish her by choosing Asher as her champion in the Mortal Game.

Each god must be represented by a mortal champion in a deadly competition. The prize is the chance to become a god. For Asher, however, simply surviving may be impossible.

As Luna watches the person she loves face impossible odds, she must decide how far she is willing to go against the very gods she once called her own.

## The trilogy

1. **The Mortal Game** — Book One
2. **The Blood of Gods** — Book Two
3. **Godhood** — Book Three

All three titles are working series entries.

## Chapters

{% assign chapters = site.pages | where: "book", "the-mortal-game" | sort: "chapter_number" %}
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
