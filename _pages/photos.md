---
layout: default
title: Photos
permalink: /photos/
---

<h1>Photos</h1>
<p>More photos on Instagram: <a href="https://www.instagram.com/dtemp93/">@dtemp93 <span aria-hidden="true">↗</span></a></p>
<div class="gallery">
{% for photo in site.data.photos %}
  {% if photo[3] %}<div>{% endif -%}
  <a id="{{ photo[0] }}" href="/assets/img/{{ photo[0] }}.png">
    <img loading="lazy" src="/assets/photos/{{ photo[0] }}.webp" alt="{{ photo[2] | escape }}">
    {{ photo[1] }} <span aria-hidden="true">↗</span>
  </a>
  {%- if photo[3] %}
    <a href="{{ photo[3] | escape }}" aria-label="View {{ photo[1] | escape }} on Instagram">View post <span aria-hidden="true">↗</span></a>
  </div>
  {%- endif %}
{% endfor %}
</div>
