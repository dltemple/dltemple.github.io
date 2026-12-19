---
preview:
  image: papers.png
  alt: Detections of a satellite and a debris plume, with and without tracking.
layout: default
title: Papers
permalink: /publications/
description: Explore the telescope images and orbit plots from my three AMOS conference papers.
---

<link rel="stylesheet" href="/assets/css/research.css" />
<script src="/assets/js/research.js" defer></script>
<div class="research">
  <h1>Papers</h1>
  <p>At ExoAnalytic, I spent a lot of time looking at satellites that were only a few pixels wide. Pick a paper to explore the images and orbit plots I published. You can also <a href="/experiments/#tracking">try my satellite and radar experiments&nbsp;→</a>.</p>
  <section aria-label="AMOS conference papers">
    <nav class="paper-list" aria-label="Choose an AMOS conference paper">
      {% for paper in site.data.amos %}
        <a href="#amos-{{ paper.year }}"><small>AMOS {{ paper.year }}</small>{{ paper.topic }}</a>
      {% endfor %}
    </nav>
    {% for paper in site.data.amos %}
      {% assign pdf = '/assets/pdf/amos_' | append: paper.year | append: '_temple.pdf' %}
      <article class="paper" id="amos-{{ paper.year }}" aria-labelledby="question-{{ paper.year }}"{% unless forloop.first %} hidden{% endunless %}>
        <h2 id="question-{{ paper.year }}">{{ paper.question }}</h2>
        <div class="paper-view">
          <div class="preview-controls" hidden>{{ paper.preview }}<button type="button">Pause</button></div>
          {% include {{ paper.viewer }} %}
          <div class="paper-credit">
            <a href="{{ pdf }}#page={{ paper.page }}">{{ paper.source }} · p. {{ paper.page }} ↗</a>
            <span>© {{ paper.year }} AMOS</span>
          </div>
        </div>
        <div class="paper-story">
          <p>{{ paper.method }}</p>
          <p>{{ paper.result }}</p>
        </div>
        <div class="paper-citation">
          <a href="{{ pdf }}">{{ paper.title }} <b>PDF ↗</b></a>
          <small>{{ paper.authors }} · Advanced Maui Optical and Space Surveillance Technologies Conference, {{ paper.year }}</small>
        </div>
      </article>
    {% endfor %}
  </section>
  <section>
    <h2>Where I went from here</h2>
    <p>In 2020, <i>The Journal of the Astronautical Sciences</i> published my <a href="https://doi.org/10.1007/s40295-020-00237-w">paper on detecting debris plumes</a>.</p>
    <p>In 2018, I cited <a href="https://papers.nips.cc/paper_files/paper/2017/hash/7b7a53e239400a13bd6be6c91c4f6c4e-Abstract.html">Marco Fraccaro, Simon Kamronn, Ulrich Paquet, and Ole Winther’s paper</a> on the Kalman variational autoencoder. I recently rebuilt their model in PyTorch. I hid 15 frames of a bouncing ball and compared it with a model that knows where the walls are. <a href="/kvae/">See where it lost the ball&nbsp;→</a></p>
  </section>
</div>
