---
preview:
  image: photos.jpg
  alt: A volcano, a bamboo forest, the Milky Way, and Yosemite Valley.
layout: default
title: Photos
permalink: /photos/
description: The Milky Way, Iceland, Yosemite, a raven, and other places I’ve pointed a camera.
---

<h1>Photos</h1>
<p>More photos on Instagram: <a href="https://www.instagram.com/dtemp93/">@dtemp93 <span aria-hidden="true">↗</span></a></p>
<div class="gallery">
{% for photo in site.data.photos %}
  {% assign id = photo[0] %}
  {% assign alt = photo[2] %}
  {% assign size = site.data.photo_sizes[id] %}
  {% assign ratio = size[0] | times: 1.0 | divided_by: size[1] | round: 3 %}
  {% capture sizes %}(max-width: 760px) min(92vw, {{ ratio | times: 280 | round }}px), {{ ratio | times: 290 | round }}px{% endcapture %}
  <div style="--ratio: {{ ratio }}">
    <a id="{{ photo[0] }}" href="/assets/photos/{{ photo[0] }}-3840.webp">
      {% assign eager = false %}
      {% if forloop.index <= 4 %}{% assign eager = true %}{% endif %}
      {% include photo.liquid id=id alt=alt sizes=sizes eager=eager first=forloop.first %}
      {{ photo[1] }}
    </a>
    {% if photo[0] == 'astro1' %}<a href="/milky-way-streak/">What flew through it? →</a>{% endif %}
    {% if photo[3] %}<a href="{{ photo[3] | escape }}" aria-label="View {{ photo[1] | escape }} on Instagram">View post <span aria-hidden="true">↗</span></a>{% endif %}
  </div>
{% endfor %}
</div>
