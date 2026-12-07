---
layout: default
---
<section class="home-posts">
  <p class="term-cmd">
    <span class="prompt">$</span> ls <span class="reserved">-lt</span> <span class="string">posts</span> | head <span class="reserved">-n</span> <span class="number">5</span>
  </p>
  <ul class="term-list term-list-rich">
    {% for post in site.posts limit:5 %}
    {% assign words = post.content | number_of_words %}
    {% assign read_time = words | divided_by: 200 %}
    {% if read_time < 1 %}{% assign read_time = 1 %}{% endif %}
    <li class="term-row-rich">
      <div class="term-row-head">
        <span class="term-meta">{{ post.date | date: "%Y-%m-%d" }}</span>
        <a class="term-title" href="{{ site.baseurl }}{{ post.url }}">{{ post.title }}</a>
        <span class="term-readtime">~{{ read_time }}m</span>
      </div>
      {% if post.excerpt %}
      <p class="term-excerpt">{{ post.excerpt | strip_html | strip_newlines | truncate: 150 }}</p>
      {% endif %}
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
  <p class="term-more">
    <a href="{{ site.baseurl }}/posts/">View all {{ site.posts | size }} posts &rarr;</a>
  </p>
</section>
