---
layout: post
title: Why I paid for MacroFactor
date: 2022-09-23 01:00:00
description: I could track my weight in a spreadsheet. What I liked about MacroFactor was how little I worried about any one weigh-in.
categories: ramblings
---

If there’s one thing people know about me, it’s that I’m frugal to the point of being _slightly_ off-putting.

Appetizers, clothes I don’t need, random gadgets, and just about anything anyone deems a “must-have” completely pass me by.

Apps (applications, like the kind on your phone) are by far the easiest for me to pass up. Why would I pay for an app to do something I can do myself, figure out how to do myself, or probably don’t need to do in the first place?

I’ve been a fitness and diet junkie for as long as I can remember. I’m the guy who’s had streaks of over three years on MyFitnessPal. You don’t want to compete against me in a close-your-rings challenge on the Apple Watch. I have notebooks, spreadsheets, and Evernote files full of years of workouts, progression plans, and aspirations.

I’m especially skeptical of paid fitness apps. Too many prey on people’s insecurities. They promise faster and better results and, to be honest, deliver pretty lackluster ones.

## Stronger by Science

Greg Nuckols and Eric Trexler, two guest co-hosts of a [globally distributed podcast](https://www.strongerbyscience.com/podcast/), had their own frustrations with fitness apps. They helped put together a team to build one.

A year after [MacroFactor](https://macrofactor.com/macrofactor/) launched, and after listening to well over 200 episodes of their podcast, I finally paid for it to see what all the hubbub was about.

Working in machine learning and data science, I can’t help but be a little overly scrupulous about the math behind an app like this. Greg and Eric are smart guys, and they’re every bit as scrupulous.

## How much do I actually burn in a day?

Total daily energy expenditure (TDEE) sounds simple and is awfully easy to get wrong.

On many online calculators, you can get a range of estimates by parametrizing your age, weight, sex, body composition, and activity level. You’ll quickly discover that these estimates vary wildly from (for example) 1,750 to 2,500 calories per day required for weight maintenance. Of course, that range is unwieldy and can create confusion about how much and what to consume for optimal body-composition results.

To complicate the picture further, non-exercise activity thermogenesis (NEAT), basically how much fidgeting and wiggling and non-planned output you perform, can range from 200 to 1,000 calories per day.

MacroFactor works backward from how much you eat and how your weight changes over time. I’m obsessed.

## What happens when my weight changes?

If I’m consistent (and honest) about what I eat and weigh myself daily under the same conditions, it’s the best estimate of my expenditure I’ve come across.

Say I’m eating what I think are my maintenance calories, logging my food consistently, and weighing myself under similar conditions each morning. My weight trends up half a pound a week. Using the rough estimate of 3,500 calories per pound, that works out to a daily surplus of about 250 calories. I probably overestimated my expenditure, and now I have some idea by how much.

Fine. You can do that with a pencil, paper, and a calculator. Why pay for it?

Because it’s **COOL** and it’s **PRETTY**.

Also, there’s the soy sauce problem.

You’re targeting weight maintenance, and you’ve been holding steady, but one night you decide to have most of a bottle of soy sauce (please don’t do this). Because of physiological necessity to balance your blood-ion and intracellular ratios, you retain significantly more water. As a result, your weight increases 5 pounds overnight.

This is the beauty in using some exponential smoothing method. There is a time-weighted decay factor that “remembers” and “forgets” recent and foregone events (fluctuations in weight). The app won’t see a 5-pound overnight gain and assume you were in a 17,500 (5 × 3,500) calorie surplus and gained that much body tissue. Most likely, your weight will adjust down to baseline over the course of two days as your body sheds the excess water. The smoothing model captures the [weight trend](https://help.macrofactorapp.com/en/articles/21-weight-trend); as a result, your TDEE estimate remains on track for the maintenance calories you’ve been consuming.

<details class="weight-math" open>
<summary>How much should one weigh-in count?</summary>

<p>Say I’ve been holding steady at 180 lb and I wake up at 185 lb. If I give today’s reading 20% of the weight, my estimate goes up by a pound. If I keep weighing in at 185, I want the estimate to catch up.</p>

<p>Here’s how I’d do that in a spreadsheet with <a href="https://otexts.com/fpp3/holt.html">Holt’s method</a>. I don’t know MacroFactor’s exact formula.</p>

<p>On day <var>t</var>, <var>y</var> is my scale weight, <var>S</var> is my smoothed weight, and <var>b</var> is my estimated change in pounds per day. The subscript <var>t</var> − 1 means yesterday.</p>

<dl>
  <dt>Smoothed weight</dt>
  <dd><span>S<sub>t</sub> = αy<sub>t</sub></span> <span>+ (1 − α)(S<sub>t−1</sub> + b<sub>t−1</sub>)</span></dd>
  <dt>Daily change</dt>
  <dd><span>b<sub>t</sub> = γ(S<sub>t</sub> − S<sub>t−1</sub>)</span> <span>+ (1 − γ)b<sub>t−1</sub></span></dd>
</dl>

<p>Both α and γ range from 0 to 1. I used α = 0.2 above. A larger α makes the weight estimate respond faster to today’s reading. A larger γ makes the daily change respond faster to the latest change in smoothed weight.</p>

<p>I’d start with four daily weigh-ins. I’d set the initial weight to the fourth reading and the daily change to the difference between the fourth and first readings divided by three. Then I’d use the two equations starting on day five.</p>
</details>

## Why does it matter?

Mental health. It’s all about mental health.

If you’ve been through periods of restriction, body recomposition, or intentional weight gain, you know how wild it can be. Unless you have a Spock-like demeanor, emotions happen, and you overreact.

You spend days restricting what you eat to compensate for your soy sauce mistake, go a little too hard on the donuts trying to gain weight, or just second-guess what to do every day.

I like that MacroFactor doesn’t berate me for going over my target or suggest some wild swing in calories to make up for it. If you’ve ever seen _Matilda_, MacroFactor is Miss Honey, and every other app is the Trunchbull.

I’m a lifelong skeptic, and I think it’s worth a try. Being able to look at the trend and go on with my day has been a relief. And you’re in the good hands of two guest co-hosts of a globally distributed podcast.
