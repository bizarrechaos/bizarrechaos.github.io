---
layout: default
title: Posts
permalink: /posts/
---
<p style="font-family: var(--font-mono); font-size: 0.88rem; margin-bottom: 0.5rem;">
  <span class="prompt">$</span> ls <span class="reserved">-lt</span> <span class="string">posts</span><br />
  <span class="comment">total {{ site.posts | size }}</span>
</p>

<ul class="term-list">
  {% for post in site.posts %}
  <li>
    <span class="term-meta">-rw-r--r-- {{ post.date | date: "%Y-%m-%d" }}</span>
    <a class="term-title" href="{{ site.baseurl }}{{ post.url }}">{{ post.title }}</a>
  </li>
  {% endfor %}
</ul>
