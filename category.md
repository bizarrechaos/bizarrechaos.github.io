---
layout: default
title: Categories
permalink: /category/
---
<p style="font-family: var(--font-mono); font-size: 0.88rem; margin-bottom: 0.75rem;">
  <span class="prompt">$</span> ls <span class="reserved">-l</span> <span class="string">categories</span><br />
  <span class="comment">total {{ site.tags | size }}</span>
</p>

<div style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1.75rem;">
  {% assign sorted_tags = site.tags | sort %}
  {% for category in sorted_tags %}
  <a class="tag-pill" href="#{{ category[0] }}">{{ category[0] }} ({{ category[1].size }})</a>
  {% endfor %}
</div>

{% for category in sorted_tags %}
<section id="{{ category[0] }}" style="margin-bottom: 1.5rem;">
  <p style="font-family: var(--font-mono); font-size: 0.88rem; margin-bottom: 0.35rem;">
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
