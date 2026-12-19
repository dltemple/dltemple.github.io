---
layout: default
title: Writing
permalink: /blog/
description: Articles about my work at Ramp, experiments you can try, and a couple of essays.
---

<div class="section-title"><h1>Writing</h1><a href="/feed.xml">RSS ↗</a></div>
<h2>At Ramp</h2>
{% include writing.html posts=site.data.ramp external=true %}

<h2>Experiments and essays</h2>
<p><a href="/experiments/">All experiments →</a></p>
{% include writing.html posts=site.posts %}
