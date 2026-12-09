---
layout: default
title: Dwight Temple
preview:
  image: dwight-temple.png
  alt: Dwight Temple on the black sand beach in Vík, Iceland.
permalink: /
---

<link rel="stylesheet" href="/assets/css/notebook.css" />
<section class="intro">
  <h1>Dwight <i>Temple</i></h1>
  <div class="bio">
    <p>I’m a staff machine learning engineer at <a href="#ramp-work">Ramp</a>. I train models, build the systems they run on, and test whether coding agents can fix real bugs.</p>
    <p>At ExoAnalytic, I used a camera to <a href="/publications/">track satellites</a>. These days I point one at <a href="/photos/#astro1">the Milky Way</a>. <a href="/cv/">More about me&nbsp;→</a></p>
    <div class="contact">
      <a class="email" href="mailto:{{ site.email }}"><span aria-hidden="true">✉︎</span> Email me</a>
      <a href="https://github.com/dltemple">GitHub <span aria-hidden="true">↗</span></a>
      <a href="https://www.linkedin.com/in/dtemp93/">LinkedIn <span aria-hidden="true">↗</span></a>
      <a href="https://www.instagram.com/dtemp93/">Instagram <span aria-hidden="true">↗</span></a>
      <a href="https://x.com/dwight_temple_" aria-label="Dwight Temple on X">X <span aria-hidden="true">↗</span></a>
    </div>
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
<div class="features">
  <section class="txn-feature">
    <h2><a href="/transaction-transformer/">A Transformer at checkout</a></h2>
    <p>Does a $1,400 laptop look odd on your card? We trained a model to predict your next purchase. Adding recent transaction history improved our fraud model’s average precision by 12%.</p>
    <p>Our first launch took too long at checkout. We rolled it back. More than half the time went into predicting the merchant.</p>
    <a href="/transaction-transformer/">Compare the three models&nbsp;→</a>
  </section>
  {% include mileage.html %}
</div>
<section>
  <div class="section-title"><h2 id="ramp-work">My work at Ramp</h2><a href="/blog/">All writing <span aria-hidden="true">→</span></a></div>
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
<section id="experiments" aria-label="Featured experiment">
  <div id="tracking">{% include orbit-choice.html %}</div>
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
