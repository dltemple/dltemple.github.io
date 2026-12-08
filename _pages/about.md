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
    <p>I’m a staff machine learning engineer at <a href="https://ramp.com">Ramp</a>. I build models to <a href="#ramp-work">catch fraud</a> and match invoices to purchase orders. Before that, I worked on fraud at Apple and tracked satellites at ExoAnalytic.</p>
    <p>I also run, lift, build furniture, and photograph the night sky. <a href="/cv/">A little more about me&nbsp;→</a></p>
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
    {% if site.data.running_history %}
      {% assign first_log = site.data.running_history | first %}
      <a class="history-link" href="/running/?year=all">Compare years since {{ first_log[0] }} <span aria-hidden="true">→</span></a>
    {% endif %}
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
    <li>
      <a href="/cv/#night-sky">
        <img src="/assets/photos/astro1.webp" alt="" width="112" height="112" loading="lazy" />
        <div>
          <h3>Star or satellite? <span aria-hidden="true">→</span></h3>
          <p>Leave the shutter open. Now move the camera with the stars and see what streaks.</p>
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
  <div class="section-title"><h2 id="ramp-work">My work at Ramp</h2><a href="/publications/">Research papers <span aria-hidden="true">→</span></a></div>
  <ul class="work-notes" role="list">
    {% for article in site.data.ramp %}
      <li>
        <a href="{{ article.url }}">
          <h3>{{ article.subject }} <span aria-hidden="true">↗</span></h3>
          <p>{{ article.note }}</p>
          <small>{{ article.date | date: '%b %Y' }}{% if article.coauthor %} · With {{ article.coauthor }}{% endif %}</small>
        </a>
      </li>
    {% endfor %}
  </ul>
</section>
<section>
  <div class="section-title"><h2>Outside work</h2><a href="/photos/">All photos <span aria-hidden="true">→</span></a></div>
  <div class="contact-sheet">
    {% for photo in site.data.photos %}
      {% if photo[0] == "volcano1" or photo[0] == "waterfall_long_exposure" or photo[0] == "yosemite" %}
      <a href="/photos/#{{ photo[0] }}"><img src="/assets/photos/{{ photo[0] }}.webp" alt="{{ photo[2] }}" loading="lazy"><span>{{ photo[1] }}</span></a>
      {% endif %}
    {% endfor %}
  </div>
  <p>I’ve written about <a href="/thoughts/2022/podcasts-ruined-my-life/">listening to podcasts on the walk to the mailbox</a> and <a href="/thoughts/2022/macro-factor-is-the-best/">how much a single weigh-in should count</a>. I got far enough into that second one to work out the math.</p>
</section>
<script src="/assets/js/prints.js" defer></script>
