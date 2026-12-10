---
layout: post
permalink: /kalman-filter/
preview:
  image: radar.png
  alt: Two circles cross at two equally likely locations for a beacon.
last_modified_at: 2026-12-08
demo: radar
title: Radar tracking with Kalman filters
date: 2022-09-25 01:00:00
description: Compare three ways to locate a beacon from distance readings. Then reconstruct a weather balloon’s flight through a radar blackout.
feed:
  excerpt_only: true
---

I put a beacon 39 m north of the line between stations A and B. A beacon 39 m south would give me the same two distances. Watch where each filter puts it as you drag station C up and down. [Go to the weather balloon experiment](#balloon)

{% include localization.html %}

## Two possible locations, one mean

Each circle shows the range measured by that station. With A and B, the circles cross twice. With the initial guess on the dashed line, the grid puts half the probability on each side. The mean (×) falls right on the line, where the probability is close to zero.

Select each map to see what happens to the two bright spots.

- The **Bayes grid** assigns a probability to each square meter. It can keep both peaks.
- The **extended Kalman filter** uses the slope of the range function at its current estimate. Right on the line, the slope in the north–south direction is zero.
- The **unscented Kalman filter** evaluates range at five points around its estimate to account for curvature. Both Kalman filters fit a single Gaussian, which has only one peak.

**North** is the probability that the beacon is north of the line. **Error** is the distance from the mean to the beacon (◇).

<a data-prior="0">Add station C</a>. Its reading favors the northern crossing. Drag C onto the dashed line, and the two locations fit all three readings equally well. Improving the accuracy of the stations wouldn’t help. I’d have to move one.

<a data-prior="-25">Start with a guess 25 m south</a>. Select **A + B**. The grid puts just 1.1% of the probability north of the line. Now select **A + B + C**. With the same three readings, the grid misses by 2.4 m, the extended filter by 34.4 m, and the unscented filter by 31.7 m. In this trial, the grid kept enough probability near the northern crossing to recover.

<details>
<summary>How I calculated the maps</summary>

<p>The beacon is 16 m east and 39 m north of the midpoint between A and B. I start all three methods with a Gaussian centered on the initial guess, with a standard deviation of 20 m along each axis.</p>

<p>All three assume independent Gaussian range errors. For a repeatable comparison, I add fixed errors to the true distances. For A, B, and C, the errors are +0.60, −0.90, and +0.35 times the range uncertainty, respectively.</p>

<p>At each grid cell, I multiply the previous probability by the likelihood of the new reading. I divide by the total to make the probabilities sum to one. For each Kalman filter, I plot the Gaussian given by its updated mean and covariance. It can extend beyond the map. I scale brightness relative to each map’s peak and use a square root to make the tails easier to see.</p>

<p>The 200 × 200 m grid takes 40,000 cells. With 200 values for each of 12 state variables, I’d need 200<sup>12</sup> cells. A Kalman filter stores a mean vector and a covariance matrix. <a href="/assets/js/range-localization.js">Model code</a> · <a href="https://users.aalto.fi/~ssarkka/pub/bfs_book_2023_online.pdf">Bayesian Filtering and Smoothing</a></p>
</details>

<h2 id="balloon">Tracking a balloon through a radar blackout</h2>

I simulated a weather balloon drifting away from a radar station and then back toward it. Try dropping the readings during the turn. With this set of noisy readings, using later readings to reconstruct the turn more than doubles the error. [How often does that happen? I tried 1,000 flights.](/radar-study/)

<section class="experiment radar" aria-label="Weather balloon simulation" hidden>
  <div class="radar-plot">
    <div class="radar-options">
      <label><input type="checkbox" id="radar-blackout"> Drop readings from 35 to 45 s</label>
      <label><input type="checkbox" id="radar-hindsight"> Smooth with later readings</label>
    </div>
    <div class="radar-legend">
      <span class="radar-truth">True range</span>
      <span class="radar-reading">Radar reading</span>
      <span class="radar-estimate">Filter</span>
      <span class="radar-smoothed">Smoother</span>
    </div>
    <canvas role="img" aria-label="Simulated range over time. The balloon moves away, turns during a wind shift from 35 to 45 seconds, then drifts back. Use the time slider to inspect each reading."></canvas>
    <label class="radar-time" for="radar-second">Inspect time <span aria-hidden="true" id="radar-time-value"></span></label>
    <input type="range" id="radar-second" min="0" max="80" value="45">
    <div id="radar-step" aria-live="polite" aria-atomic="true"></div>
  </div>
  <div class="radar-settings">
    <div>
      <label for="radar-noise">Radar noise <span aria-hidden="true" id="radar-noise-value"></span></label>
      <input type="range" id="radar-noise" min="2" max="25" value="14" aria-describedby="radar-noise-help">
      <div id="radar-noise-help">I use this standard deviation to simulate the readings and to weight them in the filter.</div>
    </div>
    <div>
      <label for="radar-accel">Acceleration uncertainty <span aria-hidden="true" id="radar-accel-value"></span></label>
      <input type="range" id="radar-accel" min="-2" max="1" step="0.05" value="-0.5" aria-describedby="radar-accel-help">
      <div id="radar-accel-help">Higher values let a new reading change the velocity estimate more.</div>
    </div>
    <div class="radar-scores" aria-live="polite" aria-atomic="true">
      <table>
        <caption>Root mean square error</caption>
        <thead>
          <tr><td></td><th scope="col">Observed</th><th scope="col" class="radar-gap">Gap</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">Radar</th><td id="radar-raw-error"></td><td class="radar-gap">N/A</td></tr>
          <tr class="radar-estimate"><th scope="row">Filter</th><td id="radar-filter-error"></td><td class="radar-gap" id="radar-filter-gap"></td></tr>
          <tr class="radar-smoothed"><th scope="row">Smoother</th><td id="radar-smooth-error"></td><td class="radar-gap" id="radar-smooth-gap"></td></tr>
        </tbody>
      </table>
    </div>
    <button type="button">Reset</button>
  </div>
</section>
<noscript>Enable JavaScript to adjust the filter and inspect individual readings.</noscript>

## Estimating range during the turn

With the readings from 35 through 45 s missing, the filter keeps projecting the velocity it estimated at 34 s. By the time the next reading comes in at 46 s, the balloon is on its way back.

Turn on **Smooth with later readings**. At 14 m of radar noise, the smoother rounds off the peak. Error during the gap goes from **8.9 m to 22.1 m**. Turn the noise down to 2 m, and smoothing cuts the error from **14.8 m to 6.5 m**. Both runs use the same flight and the same random draws.

I score range at 81 points in time, once a second. I separate the 70 with readings from the 11 without. For each group, I square the range errors, average them, and take the square root. That gives the root mean square error in meters.

The filter’s estimate is what I’d have had at the time. The Rauch–Tung–Striebel smoother works backward from 80 s. It compares the revised range and velocity at each second with the filter’s prediction for that second. The correlation between successive states determines how much to revise the preceding estimate. [Original smoothing paper](https://doi.org/10.2514/3.3166)

I tried the same idea on video by showing the model one frame after a bounce. [KVAE replay](/kvae/)

## How much to trust each reading

Reset the controls and move **Acceleration uncertainty** all the way left. The estimated range keeps climbing for several seconds after the turn. Move it all the way right. The filter follows the turn sooner, but individual noisy readings pull it off course.

The radar measures range. I also estimate radial velocity, the rate at which that range changes. Each second, the filter uses the last velocity estimate to predict the next range. The reading minus the prediction is the _innovation_.

Suppose I predict 200 m and the radar reads 180 m. The innovation is −20 m. With a _range gain_ of ¼, I move the estimate 5 m toward the reading, to 195 m. A second gain tells me how much to adjust velocity.

The range gain is **P / (P + R)**, where _P_ is the variance of the predicted range error and _R_ is the variance of the radar error. When they’re equal, I split the difference. Allowing for more acceleration increases _P_ and gives the new reading more weight.

<details>
<summary>How I simulated the flight</summary>

<p>The balloon starts 100 m away. Its radial velocity is +3 m/s until 35 s, falls steadily to −3 m/s over the next 10 s, then stays there. I initialize the filter at 100 m and 0 m/s, with independent standard deviations of 15 m and 4 m/s.</p>

<p>I add independent Gaussian noise to the true range once per second. The radar noise slider changes its standard deviation and gives the new value to the filter. I use the true path to simulate readings and score predictions.</p>

<p>The filter assumes an independent, zero-mean acceleration each second. The acceleration slider sets its standard deviation on a logarithmic scale. Over a time step Δt, an acceleration error <i>a</i> changes range by <i>a</i>Δt²/2 and velocity by <i>a</i>Δt. The errors are correlated because both come from the same acceleration. Their covariance matrix is the process noise matrix <i>Q</i>. <a href="/assets/js/radar-core.mjs">Simulation code</a></p>
</details>

## My original 12-state tracker

In 3D, range alone puts the balloon somewhere on a sphere. A radar that also measures azimuth and elevation can locate it on that sphere.

At 1 km, an elevation error of 0.0015 radians puts the balloon about 1.5 m off the line of sight. At 10 km, the same error costs 15 m. Converting independent range and angle measurements to Cartesian coordinates can introduce both bias and correlated errors. [How to convert radar measurements](https://hal.science/hal-01081009)

My original model estimated position, velocity, acceleration, and jerk on each of three axes. Jerk is the rate of change of acceleration. I let the estimated jerk decay over time. [The jerk model](https://doi.org/10.1109/7.624345)

I’d compare that tracker with one that estimates only position and velocity on each axis. I’d feed them identical 3D readings and score turns separately from steady drift. Otherwise, a long straight stretch could hide how badly I missed a turn.
