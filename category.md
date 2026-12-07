---
layout: default
title: Categories
permalink: /category/
---
<p class="term-cmd">
  <span class="prompt">$</span> ls <span class="reserved">-l</span> <span class="string">categories</span>
  <span class="comment">total {{ site.tags | size }}</span>
</p>

<div class="tag-cloud">
  {% assign sorted_tags = site.tags | sort %}
  {% for category in sorted_tags %}
  <a class="tag-pill" href="#{{ category[0] | slugify }}">{{ category[0] }} ({{ category[1].size }})</a>
  {% endfor %}
</div>

{% for category in sorted_tags %}
<section id="{{ category[0] | slugify }}" class="category-section">
  <p class="term-cmd">
    <span class="prompt">$</span> cat <span class="string">{{ category[0] }}</span>
  </p>
  <ul class="term-list">
    {% for post in category[1] %}
    <li>
      <span class="term-meta">{{ post.date | date: "%Y-%m-%d" }}</span>
      <a class="term-title" href="{{ site.baseurl }}{{ post.url }}">{{ post.title }}</a>
    </li>
    {% endfor %}
  </ul>
</section>
{% endfor %}
