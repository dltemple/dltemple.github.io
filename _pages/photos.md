---
layout: default
title: Photos
permalink: /photos/
---

<h1>Photos</h1>
<div class="gallery">
{% for photo in site.data.photos %}
  <a id="{{ photo[0] }}" href="/assets/img/{{ photo[0] }}.png">
    <img loading="lazy" src="/assets/photos/{{ photo[0] }}.webp" alt="{{ photo[2] | escape }}">
    {{ photo[1] }} <span aria-hidden="true">↗</span>
  </a>
{% endfor %}
</div>
