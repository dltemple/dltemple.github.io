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

In this simulation, there are two double pendulums that are identical except for the starting angle of the lower rod, which is different by 0.1°. When they are released, the tips are 1.75 millimeters apart. Eight seconds later, they are 2.62 meters apart! Press play to see the full swing, or drag across the graph to pick a time.

{% include double_pendulum_simulation.html %}

## When the tips come close again

There is an interesting dip in the graph at 6.43 seconds, where the tips are only 16 centimeters apart again. It looks like the pendulums are back in sync, but if you drag through it slowly and watch the upper rods, they are swinging in opposite directions.

The graph is the straight-line distance between the tips at each point in time. This is not enough information to predict where either of the tips will go next. For that, we need the angle and the angular velocity of **both** rods. The faint trails show the path of each tip over the last three seconds.

## Changing the release angle

Both pendulums start at rest, and the angle of each rod is measured from straight down. An angle of 90° points to the right and 180° points straight up. The dashed pendulum has the additional 0.1° on its lower rod. If this offset is set to zero, the two paths are the same for the entire swing.

Let’s say that we need the two predictions to be within one meter of each other. With **Large swing**, the upper rod is released at 130°, and it takes about 5.1 seconds for the tips to be a meter apart. With **Small swing**, it is released at 12°. In this case, the graph has to switch to millimeters since the distance stays below 2.1 mm for all ten seconds.

The uncertainty in our starting angle is the same in both cases. How far ahead we can predict the position of the tip depends on where we release the pendulum as well as how precisely we measure the angle.

The lower rod is attached to the end of the upper rod, so its pivot is always moving. At the same time, the lower mass is pulling on that pivot, which changes how the upper rod swings. This effect depends on the angle between the rods as well as how fast each of them is rotating.

If the swings are small, we can approximate the motion by adding together two regular oscillations: one with the rods swinging together, and one with the rods swinging in opposite directions. Unfortunately, we can’t do this for a large swing. A small difference in timing can determine if the lower rod turns back or goes all the way around. The equations are deterministic, but our two pendulums can start the next swing with very different angles and velocities.

## Checking the simulation

Each pendulum consists of two rigid, massless rods that are one meter long, with a point mass at the hinge and another one at the free tip. For both of the presets, each mass is one kilogram, gravity is 9.81 m/s², and there is no drag. If drag is added, each mass experiences a force that is proportional to its speed and in the opposite direction of its motion.

The two angular accelerations are solved for together, and then the angles and velocities are integrated using fourth-order Runge–Kutta with 480 steps per second. For the playback, 60 positions per second are saved, which is what allows you to pause or scrub through the same simulation. [Simulation code](/assets/js/double_pendulum.js)

This is cool, but it introduces a problem. If the system is chaotic, then it’s also going to amplify our rounding and integration errors. How do we know that the 2.62 m at eight seconds is right? I ran the large swing again with half of the time step, and it changed by less than 0.1 mm. GREAT! We’d still want to repeat that for a different release or a longer prediction.

<details>
  <summary>Equations of motion</summary>
  <p>Let <i>a</i> be the angle of the upper rod and <i>b</i> be the angle of the lower rod. One prime is the angular velocity and two primes is the angular acceleration. For rods that are one meter long and no drag, the equations in SI units are</p>
  <p><i>a</i>″ + <i>r</i> cos(Δ) <i>b</i>″ = −<i>g</i> sin(<i>a</i>) − <i>r</i> sin(Δ) (<i>b</i>′)²<br />
  <i>b</i>″ + cos(Δ) <i>a</i>″ = −<i>g</i> sin(<i>b</i>) + sin(Δ) (<i>a</i>′)²</p>
  <p>where Δ = <i>a</i> − <i>b</i>, <i>g</i> is gravity, and <i>r</i> is the lower mass divided by the total mass. The accelerations are coupled through the cosine terms. Once the code solves for both of them, it subtracts the drag rate multiplied by the angular velocity of each rod from the acceleration of that rod.</p>
</details>

In an earlier version of this simulation, I plotted both of the angular velocities every time the upper rod crossed vertical. I also plotted the final position of the tip for many different starting states. Keep in mind that each of these plots is about 9 MB. [Poincaré section](/assets/html/double_pendulum_poincare.html) · [End-position map](/assets/html/double_pendulum_heatmap.html)
