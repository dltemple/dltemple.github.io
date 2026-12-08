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
    <p>Outside work, I <a href="/running/">run</a>, build furniture, photograph the night sky, and <a href="#experiments">play around with simulations</a>.</p>
    <div class="contact">
      <a class="email" href="mailto:{{ site.email }}"><span aria-hidden="true">✉︎</span> Email me</a>
      <a href="https://github.com/dltemple">GitHub <span aria-hidden="true">↗</span></a>
      <a href="https://www.linkedin.com/in/dtemp93/">LinkedIn <span aria-hidden="true">↗</span></a>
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
<section id="experiments">
  <div class="section-title"><h2>Experiments</h2><a href="/blog/">All writing <span aria-hidden="true">→</span></a></div>
  <ul class="notebook" role="list">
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
