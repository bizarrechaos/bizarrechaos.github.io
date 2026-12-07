---
layout: default
title: Posts
permalink: /posts/
---
<div class="posts-toolbar">
  <p class="term-cmd">
    <span class="prompt">$</span> ls <span class="reserved">-lt</span> <span class="string">posts</span>
    <span class="comment" id="post-count">total {{ site.posts | size }}</span>
  </p>
  <label class="grep-bar" for="post-filter">
    <span class="grep-prefix"><span class="prompt">$</span> grep <span class="reserved">-i</span></span>
    <input type="search" id="post-filter" class="grep-input" placeholder="filter by title or tag... (press /)" autocomplete="off" spellcheck="false">
  </label>
</div>

<ul class="term-list" id="posts-list">
  {% for post in site.posts %}
  {% assign words = post.content | number_of_words %}
  {% assign read_time = words | divided_by: 200 %}
  {% if read_time < 1 %}{% assign read_time = 1 %}{% endif %}
  <li class="term-row-post" data-search="{{ post.title | downcase | escape }} {{ post.tags | join: ' ' | downcase | escape }} {{ post.series | downcase | escape }}">
    <div class="term-row-head">
      <span class="term-meta">{{ post.date | date: "%Y-%m-%d" }}</span>
      <a class="term-title" href="{{ site.baseurl }}{{ post.url }}">{{ post.title }}</a>
      <span class="term-readtime">~{{ read_time }}m</span>
    </div>
    {% if post.tags.size > 0 %}
    <div class="term-tags">
      {% for tag in post.tags limit:4 %}
      <a href="{{ site.baseurl }}/category/#{{ tag | slugify }}" class="tag-pill">{{ tag }}</a>
      {% endfor %}
    </div>
    {% endif %}
  </li>
  {% endfor %}
</ul>

<p class="grep-empty" id="posts-empty" hidden>
  <span class="comment">grep: no matching posts found</span>
</p>
