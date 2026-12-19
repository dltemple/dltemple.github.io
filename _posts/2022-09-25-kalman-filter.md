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
styles: [localization]
---

I put a beacon 39 m north of the line between stations A and B. A beacon 39 m south would give me the same two distances. Watch where each filter puts it as you drag station C up and down. [Go to the weather balloon experiment](#balloon)

{% include localization.html %}

## Two possible locations, one mean

Each circle shows the range measured by that station. With A and B, the circles cross twice. With the initial guess on the dashed line, the grid puts half the probability on each side. The mean (×) falls right on the line, where the probability is close to zero.

Select each map to see what happens to the two bright spots.

- The **Bayes grid** assigns a probability to each square meter. It can keep both peaks.
- The **extended Kalman filter** linearizes the range function at its current estimate. This is a problem on the line, since the slope in the north–south direction is zero.
- The **unscented Kalman filter** evaluates the range at five points around its estimate in order to account for the curvature. Both of these filters represent the beacon with a single Gaussian, so there can only be one peak.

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
    <label class="radar-time" for="radar-second">Inspect time <span aria-hidden="true" id="radar-time-value">45 s</span></label>
    <input type="range" id="radar-second" min="0" max="80" value="45">
    <div id="radar-step" aria-live="polite" aria-atomic="true">The filter predicts 216.7 m. Radar reads 195.8 m. A gain of 19.2% gives an estimate of 212.6 m. The true range is 205.0 m.</div>
  </div>
  <div class="radar-settings">
    <div>
      <label for="radar-noise">Radar noise <span aria-hidden="true" id="radar-noise-value">14 m</span></label>
      <input type="range" id="radar-noise" min="2" max="25" value="14" aria-describedby="radar-noise-help">
      <div id="radar-noise-help">I use this standard deviation to simulate the readings and to weight them in the filter.</div>
    </div>
    <div>
      <label for="radar-accel">Acceleration uncertainty <span aria-hidden="true" id="radar-accel-value">0.32 m/s²</span></label>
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
          <tr><th scope="row">Radar</th><td id="radar-raw-error">13.9 m</td><td class="radar-gap">N/A</td></tr>
          <tr class="radar-estimate"><th scope="row">Filter</th><td id="radar-filter-error">6.2 m</td><td class="radar-gap" id="radar-filter-gap"></td></tr>
          <tr class="radar-smoothed"><th scope="row">Smoother</th><td id="radar-smooth-error">5.9 m</td><td class="radar-gap" id="radar-smooth-gap"></td></tr>
        </tbody>
      </table>
    </div>
    <button type="button">Reset</button>
  </div>
</section>
<noscript>Enable JavaScript to adjust the filter and inspect individual readings.</noscript>

## Estimating range during the turn

With the readings from 35 through 45 s missing, the filter keeps projecting the velocity it estimated at 34 s. By the time the next reading comes in at 46 s, the balloon is on its way back.

Turn on **Smooth with later readings**. With 14 m of radar noise, the smoother rounds off the peak and the error during the gap increases from **8.9 m to 22.1 m**. With 2 m of noise, smoothing reduces the error from **14.8 m to 6.5 m**. The flight and the random draws are the same in both cases.

The range is scored once per second for a total of 81 points in time. Of those, 70 have readings and 11 do not, so I calculate the root mean square error (in meters) separately for each group.

The filter’s estimate represents what was known at the time. The Rauch–Tung–Striebel smoother starts at 80 s and works backward. At each second, it compares the revised range and velocity to what the filter had predicted, and the correlation between successive states dictates how much the preceding estimate should be revised. [Original smoothing paper](https://doi.org/10.2514/3.3166)

I also tried the same idea on video by giving the model one frame after a bounce. [KVAE replay](/kvae/)

## How much to trust each reading

One of the difficulties with effectively using a Kalman filter is the need to define the process noise and the observation noise. These parameters dictate how confident one is in the underlying system’s dynamics as well as the sensor’s noise characteristics. To see this, reset the controls and move **Acceleration uncertainty** all the way to the left. The estimated range continues to climb for several seconds after the turn. If you move it all the way to the right, the filter follows the turn sooner, but it also gets pulled off course by individual noisy readings.

We’re going to be using a radar that only measures range, but our state also includes the radial velocity (the rate at which the range is changing). Every second, the filter uses the previous velocity estimate to predict the next range. The difference between the observation and the prediction is called the innovation.

For example, let’s say that the predicted range is 200 m and the radar observes 180 m. The innovation is −20 m. With a range gain of ¼, the estimate moves 5 m toward the observation, which results in 195 m. There is a second gain that determines how much to adjust the velocity.

The range gain is **P / (P + R)**, where _P_ is the variance of the predicted range error and _R_ is the variance of the radar error. If they are equal, we end up halfway between the prediction and the observation. Allowing for more acceleration increases _P_, and as a result more weight is given to the new observation.

<details>
<summary>How I simulated the flight</summary>

<p>The balloon starts at a range of 100 m with a radial velocity of +3 m/s. At 35 s, the velocity begins to decrease steadily until it reaches −3 m/s at 45 s, and it stays there for the rest of the flight. The filter is initialized at 100 m and 0 m/s with independent standard deviations of 15 m and 4 m/s.</p>

<p>Independent Gaussian noise is added to the true range once per second. The radar noise slider changes the standard deviation of that noise, and the filter is given the same value. The true path is only used to simulate the readings and to score the predictions.</p>

<p>The filter assumes that the acceleration for each second is independent with a mean of zero, and the acceleration slider sets its standard deviation on a logarithmic scale. Over a time step Δt, an acceleration error <i>a</i> changes the range by <i>a</i>Δt²/2 and the velocity by <i>a</i>Δt. These errors are correlated since they both come from the same acceleration. Their covariance matrix is the process noise matrix <i>Q</i>. <a href="/assets/js/radar-core.mjs">Simulation code</a></p>
</details>

## My original 12-state tracker

In 3D, the range by itself only tells us that the balloon is somewhere on a sphere. A radar that also measures azimuth and elevation can locate it on that sphere. For radar tracking, we have excellent range information and noisy(er) azimuth and elevation measurements. As a result, we can be very confident in range, but are less confident in angular space. For optical tracking, we only have observations in azimuth and elevation, but no range information. As a result, we are very certain of position in angular space, but have high uncertainty in range.

An elevation error of 0.0015 radians is about 1.5 m at a distance of 1 km and 15 m at a distance of 10 km. We are also taking measurements in range and angles, yet our system state is in Cartesian coordinates. We’ve got to address this by converting between the two, but this can introduce both bias and correlated errors. Long story short, [“A Robust Converted Measurement Kalman Filter for Target Tracking”](https://hal.science/hal-01081009) derives a method to account for these uncertainties in the coordinate conversion.

My original application was a 12-state Kalman filter for the position, velocity, acceleration, and jerk of a 3D body. Jerk is the rate of change of acceleration, and the estimated jerk decays over time. [The jerk model](https://doi.org/10.1109/7.624345)

To find out if all of those states are needed, I would compare it to a tracker with only position and velocity on each axis, using the same 3D readings for both. The turns should be scored separately from the steady drift. Otherwise, a long straight section could hide how poorly the tracker does during a turn.
