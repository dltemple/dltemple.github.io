---
preview:
  image: double-pendulum.png
  alt: Two double pendulums that started a tenth of a degree apart.
layout: post
last_modified_at: 2026-12-08
demo: double_pendulum
title: Chaos in a double pendulum
description: Release two double pendulums a tenth of a degree apart and see how long it takes for their paths to diverge.
feed:
  excerpt_only: true
date: 2023-04-08
---

I ran the same double pendulum simulation twice, changing the starting angle of the lower rod by 0.1°. At release, the tips were 1.75 millimeters apart. Eight seconds later, they were 2.62 meters apart. Press play to see the full swing, or drag across the graph to pick a time.

{% include double_pendulum_simulation.html %}

## When the tips come close again

Drag slowly through the dip in the graph at 6.43 seconds. The tips are just 16 centimeters apart again. Watch the upper rods, though. They’re swinging in opposite directions.

I plotted the straight-line distance between the tips at each instant. To predict where either tip goes next, I need the angle and angular velocity of **both** rods. The faint trails show where each tip has been over the last three seconds.

## Changing the release angle

Both pendulums start at rest. I measure each rod’s angle from straight down. At 90°, it points right. At 180°, it points straight up. The dashed pendulum gets the extra 0.1° on its lower rod. Set that offset to zero, and the paths coincide for the entire swing.

Suppose I want the two predictions to agree within a meter. With **Large swing**, I release the upper rod at 130°. I get about 5.1 seconds before the tips first reach a meter apart. With **Small swing**, I release it at 12°. The graph switches to millimeters, and the distance stays below 2.1 mm for all ten seconds.

That’s the same uncertainty in the starting angle in both cases. How long I can predict the tip’s position depends on where I release the pendulum as well as how precisely I measure the angle.

The upper rod moves the pivot of the lower rod. The lower mass pulls on that pivot, changing how the upper rod swings. The effect depends on the angle between the rods and how fast each is turning.

For small swings, I can approximate the motion by adding two regular oscillations. In one, the rods swing together. In the other, they swing in opposite directions. For a large swing, a small difference in timing can determine whether the lower rod turns back or goes all the way around. The equations are deterministic, but the two runs can start the next swing with very different angles and velocities.

## Checking the simulation

I used two rigid, massless rods, each one meter long. There’s a point mass at the hinge and another at the free tip. Both presets use one kilogram per mass, gravity of 9.81 m/s², and zero drag. With drag, each mass feels a force proportional to its speed and opposite its motion.

I solve for both angular accelerations together, then advance the angles and velocities using fourth-order Runge–Kutta at 480 steps per second. I save 60 positions per second for playback, so you can pause or scrub through the same run. [Simulation code](/assets/js/double_pendulum.js)

A chaotic swing amplifies rounding and integration errors too. I reran the large swing with half the time step to check the 2.62 m gap at eight seconds. It changed by less than 0.1 mm. I’d repeat that check for a different release or a longer prediction.

<details>
  <summary>Equations of motion</summary>
  <p>Write <i>a</i> for the angle of the upper rod and <i>b</i> for the lower. One prime denotes angular velocity and two denote acceleration. For one-meter rods and zero drag, the equations in SI units are</p>
  <p><i>a</i>″ + <i>r</i> cos(Δ) <i>b</i>″ = −<i>g</i> sin(<i>a</i>) − <i>r</i> sin(Δ) (<i>b</i>′)²<br />
  <i>b</i>″ + cos(Δ) <i>a</i>″ = −<i>g</i> sin(<i>b</i>) + sin(Δ) (<i>a</i>′)²</p>
  <p>Here Δ = <i>a</i> − <i>b</i>, <i>g</i> is gravity, and <i>r</i> is the lower mass divided by the total mass. The cosine terms couple the accelerations. Once the code solves for both, it subtracts the drag rate times each rod’s angular velocity from that rod’s acceleration.</p>
</details>

In an earlier simulation, I plotted both angular velocities every time the upper rod crossed vertical. In another, I plotted the tip’s final position for many different starting states. Each plot is about 9 MB. [Poincaré section](/assets/html/double_pendulum_poincare.html) · [End-position map](/assets/html/double_pendulum_heatmap.html)
