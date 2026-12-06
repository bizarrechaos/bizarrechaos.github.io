---
layout: default
---
<div class="terminal-card">
  <p><span class="prompt">$</span> pinky <span class="reserved">-l</span> <span class="string">{{ site.nick }}</span></p>
  <p>Login name: {{ site.nick }} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; In real life: Brandon Carter</p>
  <p>Directory: /home/{{ site.nick }} &nbsp;&nbsp; Shell: /bin/bash</p>
  <p>Plan:</p>
  <p>I am a GCIA, GNFA, GREM, GCFA certified Security Analyst.</p>
  <p>I am interested in security, linux, python and other tech things.</p>
  <p>This is a place for me to share and store stuff.</p>
</div>

<section style="margin-top: 1.75rem;">
  <p style="font-family: var(--font-mono); font-size: 0.88rem; margin-bottom: 0.5rem;">
    <span class="prompt">$</span> ls <span class="reserved">-lt</span> <span class="string">posts</span> | head <span class="reserved">-n</span> <span class="number">5</span>
  </p>
  <ul class="term-list">
    {% for post in site.posts limit:5 %}
    <li>
      <span class="term-meta">{{ post.date | date: "%Y-%m-%d" }}</span>
      <a class="term-title" href="{{ site.baseurl }}{{ post.url }}">{{ post.title }}</a>
    </li>
    {% endfor %}
  </ul>
  <p style="font-family: var(--font-mono); font-size: 0.84rem;">
    <a href="{{ site.baseurl }}/posts/">View all {{ site.posts | size }} posts &rarr;</a>
  </p>
</section>
