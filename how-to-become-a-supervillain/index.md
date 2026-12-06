---
layout: default
title: "How to Become a Supervillain"
permalink: /how-to-become-a-supervillain/
description: "A man who once had everything loses his family, career and faith in justice, beginning a descent into the very kind of villain society fears."
---

# How to Become a Supervillain

Dark superhero fiction · Psychological drama · Novel in development

## About the story

He had a family, a home, a career he loved and a life he thought he could count on. Then everything starts falling apart.

As loss follows loss, the man is pushed beyond the limits of what he can endure. When the people and institutions he trusted fail him, his belief in justice begins to give way to something much more dangerous.

A dark superhero story about grief, betrayal, vengeance and the thin line between heroism and villainy. It asks whether a villain is born, chooses that path, or is created by the world around him.

## Development status

A novel currently in development.

## Chapters

{% assign chapters = site.pages | where: "book", "how-to-become-a-supervillain" | sort: "chapter_number" %}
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
