---
layout: default
permalink: /
examples:
  kvae: I hid 15 frames. How well can two different models reconstruct a bounce?
  double_pendulum: Change the starting angle by 0.1° and watch the two paths diverge.
  activation-functions: Pick two of ten functions and compare the gradients they pass back.
  radar: Move a third station to tell two possible beacon locations apart.
---

<link rel="stylesheet" href="/assets/css/notebook.css" />
<section class="intro">
  <div>
    <h1>Dwight <i>Temple</i></h1>
    <p>I’m a staff machine learning engineer at <a href="https://ramp.com">Ramp</a>. I build models to catch fraud and match invoices to purchase orders. Before that, I worked on fraud at Apple and tracked satellites at ExoAnalytic.</p>
    <p>Outside work, I run, build furniture, photograph the night sky, and <a href="#experiments">play around with simulations</a>.</p>
    <div class="contact">
      <a class="email" href="mailto:{{ site.email }}"><span aria-hidden="true">✉︎</span> Email me</a>
      <a href="https://github.com/dltemple">GitHub <span aria-hidden="true">↗</span></a>
      <a href="https://www.linkedin.com/in/dtemp93/">LinkedIn <span aria-hidden="true">↗</span></a>
      <a href="https://x.com/dwight_temple_" aria-label="Dwight Temple on X">X <span aria-hidden="true">↗</span></a>
    </div>
    {% assign log = site.data.running %}
    {% assign meters = 0 %}
    {% assign runs = 0 %}
    {% for month in log.months %}
      {% assign meters = meters | plus: month.meters %}
      {% assign runs = runs | plus: month.runs %}
    {% endfor %}
    {% assign miles = meters | divided_by: 1609.344 | round %}
    {% assign peak = log.months | map: "meters" | sort | last | at_least: 1 %}
    <a class="run-preview" href="/running/">
      <div>
        <strong>Running <span aria-hidden="true">→</span></strong>
        <span>{% if miles >= 1000 %}{{ miles | divided_by: 1000 }},{{ miles | slice: -3, 3 }}{% else %}{{ miles }}{% endif %} miles · {{ runs }} runs</span>
        <small>Jan 1 – {{ log.through | date: "%b %-d, %Y" }}</small>
      </div>
      <div class="run-bars" aria-hidden="true">
        {% for month in log.months %}
          <i style="height: {{ month.meters | times: 100.0 | divided_by: peak | round: 2 }}%"></i>
        {% endfor %}
      </div>
    </a>
  </div>
  <div class="prints">
    <figure>
      {% for photo in site.data.photos limit:5 %}
      <a class="print" aria-label="See {{ photo[1] }} in Photos" href="/photos/#{{ photo[0] }}" {% unless forloop.first %}hidden{% endunless %}>
        <img src="/assets/photos/{{ photo[0] }}.webp" data-caption="{{ photo[1] }}" alt="{{ photo[2] | default: photo[1] }}" {% unless forloop.first %}loading="lazy"{% endunless %}>
      </a>
      {% endfor %}
      <figcaption>
        <span aria-live="polite">{{ site.data.photos.first[1] }}</span>
        <div hidden>
          <button aria-label="Previous photo">←</button><button aria-label="Next photo">→</button>
        </div>
      </figcaption>
    </figure>
  </div>
</section>
<section id="experiments">
  <div class="section-title"><h2>Experiments</h2><a href="/blog/">All writing <span aria-hidden="true">→</span></a></div>
  <ul class="notebook" role="list">
    <li>
      <a href="/running/#run-game">
        <span aria-hidden="true" style="display:grid;place-items:center;aspect-ratio:1;border-radius:10px;background:var(--teal);color:white;font:400 clamp(24px,5vw,44px) var(--display)">6:26?</span>
        <div>
          <h3>Can you predict my next three miles? <span aria-hidden="true">→</span></h3>
          <p>See my opening splits, take a look at the hills, and try to beat four predictions.</p>
        </div>
      </a>
    </li>
    {% for post in site.posts %}
      {% if post.demo and page.examples[post.demo] %}
        <li>
          <a href="{{ post.url }}">
            <img src="/assets/img/{{ post.demo }}.webp" alt="" width="112" height="112" loading="lazy" />
            <div>
              <h3>{{ post.short_title | default: post.title | escape }} <span aria-hidden="true">→</span></h3>
              <p>{{ page.examples[post.demo] | escape }}</p>
            </div>
          </a>
        </li>
      {% endif %}
    {% endfor %}
  </ul>
</section>
<section>
  <h2>Writing at Ramp</h2>
  {% include writing.html posts=site.data.ramp external=true %}
</section>
<script src="/assets/js/prints.js" defer></script>
