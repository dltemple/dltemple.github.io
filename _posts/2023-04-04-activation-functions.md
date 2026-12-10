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

Suppose I’m training a network to take a pixel’s coordinates and predict its color. To draw fine stripes, the color has to change quickly over a short distance. Both JaSIN and FINER let me do that. But at <i>x</i> = 3 with these settings, JaSIN cuts the gradient to zero and FINER multiplies it by about 2.56.

<div class="experiment activations" hidden>
  <div class="activation-controls">
    <div class="activation-slot">
      <label class="activation-first"><select aria-label="First function, solid line"></select></label>
      <label class="activation-parameter"><span></span><input type="range"><span></span></label>
    </div>
    <div class="activation-slot">
      <label class="activation-second"><select aria-label="Second function, dashed line"></select></label>
      <label class="activation-parameter"><span></span><input type="range"><span></span></label>
    </div>
    <label class="activation-input" for="activation-x">
      Input <i>x</i>
      <input id="activation-x" type="range" min="-5" max="5" step="0.01" value="3" aria-label="Input x">
      <span></span>
    </label>
  </div>
  <div class="activation-charts">
    <div>
      <div class="activation-metric">
        <strong>Output <i>f(x)</i></strong>
        <span class="activation-first"></span>
        <span class="activation-second"></span>
      </div>
      <canvas aria-hidden="true"></canvas>
    </div>
    <div>
      <div class="activation-metric">
        <strong>Slope <i>f′(x)</i></strong>
        <span class="activation-first"></span>
        <span class="activation-second"></span>
      </div>
      <canvas aria-hidden="true"></canvas>
    </div>
  </div>
  <div class="activation-hint">Drag across either plot to set <i>x</i>. The vertical scales adjust to fit both curves.</div>
</div>

<noscript>Enable JavaScript to plot the curves.</noscript>

## Reading the slope plot

A neuron takes a weighted sum <i>x</i> and outputs <i>f(x)</i>. During backpropagation, I multiply the gradient of the loss at the output by <i>f′(x)</i> to get the gradient at the input. That’s the chain rule. The slope plot shows the multiplier at each input.

<a data-first="JaSIN" data-second="FINER" data-input="3">JaSIN and FINER</a> behave differently as you move away from zero. JaSIN fits all its triangular waves into a fixed interval. Double the cycle count and each segment gets twice as steep. Outside that interval, the slope is zero. FINER’s waves get closer together farther from zero. The output stays between −1 and 1, but the slope oscillates over a wider range.

To see what a parameter does, I’d pick the same function in both menus and adjust one slider. That leaves the original curve on the plot for comparison.

<a data-first="Snake" data-second="Swish" data-input="0.39">Compare Snake and Swish near 0.4</a>. Raise Snake’s scale <i>a</i>. The oscillation it adds to a straight line gets smaller and repeats more often. Even as the output gets closer to a straight line, the slope still varies from 0 to 2. Snake never slopes downward.

<a data-first="HTAF" data-second="Sigmoid" data-input="0">HTAF and sigmoid</a> both output 0.5 at zero. HTAF applies a sigmoid to a scaled tanh. At the default gain of 6, its slope there is 2.25, nine times sigmoid’s. Raising the gain makes the transition steeper. Move out to 3 and almost none of the gradient gets through.

## Which inputs does the neuron actually see?

For a hidden layer, I’d plot the distribution of <i>x</i> across examples before choosing between two curves. A tanh unit that usually sees inputs near zero behaves quite differently from one that usually sees inputs near 4.

Take an incoming gradient of 2. At zero, I get 2 back through tanh and 0.5 through sigmoid. <a data-first="Tanh" data-second="Sigmoid" data-input="3">At 3, sigmoid passes back more than tanh</a>. I get about 0.020 through tanh and 0.090 through sigmoid. Both curves flatten as the input grows, but tanh flattens faster.

For ReLU, I’d check how often each unit sees a positive input. <a data-first="ReLU" data-second="Leaky ReLU" data-input="-2">Compare ReLU and leaky ReLU at −2</a>. ReLU’s output and slope are both zero for any negative input. That example contributes no gradient through the unit. Leaky ReLU keeps a slope of 0.01. At zero, both curves have a corner. I’ve marked the slopes on either side with open circles. The derivative is undefined there, so the training code has to choose a value.

<a data-first="ELU" data-second="Swish" data-input="-2">ELU and Swish at −2</a> both give negative outputs, but their slopes have opposite signs. ELU increases as the input increases. Swish reaches a minimum near −1.28. To the left of that minimum, it reverses the sign of the gradient.

At the output layer, I’d look at the loss and the activation together. In binary classification, sigmoid turns a score into a probability. With binary cross-entropy, the gradient of the loss with respect to that score simplifies to _predicted probability − target_. A confidently wrong prediction can still produce a large gradient where the sigmoid curve looks flat.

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
