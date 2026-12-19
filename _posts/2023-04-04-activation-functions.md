---
preview:
  image: activation-functions.png
  alt: Two activation functions plotted on the same grid.
layout: post
last_modified_at: 2026-12-08
title: Activation functions and their slopes
description: Tune JaSIN, FINER, Snake, and HTAF alongside six familiar activations. See how the shape of each curve changes the gradient it passes backward.
demo: activation-functions
feed:
  excerpt_only: true
categories:
  - deep learning
tags:
  - machine learning
  - deep learning
  - activation function
author: Dwight Temple
date: 2023-04-04
---

Let’s say that we are training a neural network to predict the color of a pixel given its coordinates. In order to draw fine stripes, the output has to change quickly over a short distance. JaSIN and FINER are two activation functions that can do this. However, at <i>x</i> = 3 with these settings, the gradient through JaSIN is zero, while FINER multiplies it by about 2.56.

<div class="experiment activations" hidden>
  <div class="activation-controls">
    <div class="activation-slot">
      <label class="activation-first"><select aria-label="First function, solid line"></select></label>
      <label class="activation-parameter"><span>Cycles n</span><input type="range"><span>2</span></label>
    </div>
    <div class="activation-slot">
      <label class="activation-second"><select aria-label="Second function, dashed line"></select></label>
      <label class="activation-parameter"><span>Scale ω</span><input type="range"><span>0.6</span></label>
    </div>
    <label class="activation-input" for="activation-x">
      Input <i>x</i>
      <input id="activation-x" type="range" min="-5" max="5" step="0.01" value="3" aria-label="Input x">
      <span>3</span>
    </label>
  </div>
  <div class="activation-charts">
    <div>
      <div class="activation-metric">
        <strong>Output <i>f(x)</i></strong>
        <span class="activation-first">0</span>
        <span class="activation-second">0.7937</span>
      </div>
      <canvas aria-hidden="true"></canvas>
    </div>
    <div>
      <div class="activation-metric">
        <strong>Slope <i>f′(x)</i></strong>
        <span class="activation-first">0</span>
        <span class="activation-second">2.5551</span>
      </div>
      <canvas aria-hidden="true"></canvas>
    </div>
  </div>
  <div class="activation-hint">Drag across either plot to set <i>x</i>. The vertical scales adjust to fit both curves.</div>
</div>

<noscript>Enable JavaScript to plot the curves.</noscript>

## Reading the slope plot

A neuron takes a weighted sum <i>x</i> and outputs <i>f(x)</i>. During backpropagation, the gradient of the loss at the output is multiplied by <i>f′(x)</i> in order to get the gradient at the input. This is just the chain rule. The slope plot shows what that multiplier is for each input.

<a data-first="JaSIN" data-second="FINER" data-input="3">JaSIN and FINER</a> behave very differently away from zero. All of the triangular waves in JaSIN are contained within a fixed interval, and the slope is zero outside of it. If the number of cycles is doubled, each segment becomes twice as steep. For FINER, the waves get closer together as the input moves away from zero. The output is always between −1 and 1, but the slope oscillates over a wider and wider range.

To understand what a parameter does, select the same function in both menus and adjust only one of the sliders. The original curve will remain on the plot as a reference.

<a data-first="Snake" data-second="Swish" data-input="0.39">Compare Snake and Swish near 0.4</a> and increase the scale <i>a</i> for Snake. Snake is a straight line with an oscillation added to it, and as _a_ increases, the oscillation becomes smaller and more frequent. The output looks more and more like a straight line, yet the slope still varies from 0 to 2. It never becomes negative.

<a data-first="HTAF" data-second="Sigmoid" data-input="0">HTAF and sigmoid</a> both have an output of 0.5 at zero. HTAF is a sigmoid applied to a scaled tanh, and with the default gain of 6, its slope at zero is 2.25 (nine times larger than the sigmoid). A larger gain results in a steeper transition. On the other hand, almost none of the gradient makes it through at an input of 3.

## Which inputs does the neuron actually see?

For a hidden layer, it is a good idea to plot the distribution of <i>x</i> across your examples before choosing an activation function. A tanh unit that usually has inputs near zero will behave very differently than one that usually has inputs near 4.

For example, let’s use an incoming gradient of 2. At an input of zero, the gradient is 2 after tanh and 0.5 after sigmoid. <a data-first="Tanh" data-second="Sigmoid" data-input="3">At 3, sigmoid passes back more than tanh</a>, with approximately 0.090 for sigmoid and 0.020 for tanh. Both of these curves flatten out as the input increases, but tanh does so much faster.

For ReLU, it is important to check how often each unit has a positive input. <a data-first="ReLU" data-second="Leaky ReLU" data-input="-2">Compare ReLU and leaky ReLU at −2</a>. For any negative input, the output and the slope of ReLU are both zero, so that example does not contribute any gradient through the unit. Leaky ReLU addresses this by having a slope of 0.01. Both of these have a corner at zero where the derivative is undefined, so the training code has to choose a value. The slopes on either side are marked with open circles.

<a data-first="ELU" data-second="Swish" data-input="-2">ELU and Swish at −2</a> both have negative outputs, but their slopes have opposite signs. ELU is always increasing. Swish has a minimum near −1.28, and to the left of it, the sign of the gradient is reversed.

The activation for the output layer should be chosen along with the loss function. For binary classification, we use a sigmoid to convert a score into a probability. If the loss is binary cross-entropy, then the gradient of the loss with respect to the score is just predicted probability − target. This is useful because a prediction that is confidently wrong can still have a large gradient, even in the region where the sigmoid is flat.

<details class="activation-formulas">
  <summary>Formulas and original papers</summary>
  <dl>
    <dt>JaSIN</dt>
    <dd>I set b = 1.2. For |x| &lt; 2b, the output is b T(nx/b), where T is the triangle wave that joins (−2, 0), (−1, −1), (0, 0), (1, 1), and (2, 0) and repeats every 4 units. The slope is +n or −n on each segment. The output and slope are zero outside that interval. Open circles mark the one-sided slopes at each corner and window edge, where the derivative is undefined. <a href="https://arxiv.org/abs/2611.31666">Hekal et al., November 2026 preprint, Eq. 1</a>.</dd>
    <dt>FINER</dt>
    <dd>Let u = ω(1 + |x|)x. The output is sin(u) and the slope is ω(1 + 2|x|) cos(u). The plot shows the scalar activation used in the FINER coordinate network. <a href="https://arxiv.org/abs/2312.02434">Liu et al., CVPR 2024</a>.</dd>
    <dt>Snake</dt>
    <dd>The output is x + sin²(ax)/a. Its slope is 1 + sin(2ax). <a href="https://proceedings.neurips.cc/paper/2020/hash/1160453108d3e537255e9f7b931f4e90-Abstract.html">Ziyin et al., NeurIPS 2020</a>.</dd>
    <dt>Heavy-Tailed Activation Function (HTAF)</dt>
    <dd>I fix α₀ at 1.5. Let t = tanh(α₀x) and y = σ(α₁t). The output is y and the slope is α₀α₁(1 − t²)y(1 − y). The two limiting outputs are σ(−α₁) and σ(α₁). <a href="https://arxiv.org/abs/2605.11558">Park et al., May 2026 preprint, Eq. 1</a>.</dd>
    <dt>Sigmoid</dt>
    <dd>σ(x) = 1 / (1 + e<sup>−x</sup>). Its slope is σ(x)(1 − σ(x)).</dd>
    <dt>Tanh</dt>
    <dd>tanh(x) = 2σ(2x) − 1. Its slope is 1 − tanh²(x).</dd>
    <dt>ReLU and leaky ReLU</dt>
    <dd>For x &gt; 0, both return x with slope 1. For x &lt; 0, ReLU returns 0 with slope 0, and leaky ReLU returns 0.01x with slope 0.01. Both return 0 at x = 0, where the derivative is undefined.</dd>
    <dt>ELU (α = 1)</dt>
    <dd>For x ≥ 0, the output is x and the slope is 1. For x &lt; 0, the output is e<sup>x</sup> − 1 and the slope is e<sup>x</sup>.</dd>
    <dt>Swish (β = 1, also called SiLU)</dt>
    <dd>The output is xσ(x). Its slope is σ(x) + xσ(x)(1 − σ(x)).</dd>
  </dl>
</details>
