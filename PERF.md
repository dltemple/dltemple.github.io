# Speed log

I wanted every page to score 100 for performance in [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview), on phones and on desktop, without changing how the site looks or works. This is the log.

## Before

The live site on December 19, 2026. Each score is the median of three runs with Lighthouse 13.8.0. Accessibility, best practices, and SEO were already 100 on every page. "Moved" is the layout shift score, or how much the page jumps while it loads. Under 0.1 is considered good.

| Page | Phone | Desktop | Moved, phone | Moved, desktop |
| --- | --- | --- | --- | --- |
| Home | 96 | 95 | 0.121 | 0.133 |
| About | 100 | 97 | 0.000 | 0.108 |
| Experiments | 99 | 97 | 0.000 | 0.005 |
| Writing | 100 | 100 | 0.000 | 0.001 |
| Papers | 100 | 99 | 0.036 | 0.057 |
| Running | 100 | 77 | 0.000 | 0.758 |
| Photos | 99 | 99 | 0.000 | 0.001 |
| Star or satellite | 100 | 94 | 0.056 | 0.148 |
| What flew through my photo | 96 | 100 | 0.000 | 0.014 |
| Fraud model rollback | 100 | 100 | 0.000 | 0.036 |
| When later readings hurt | 91 | 84 | 0.200 | 0.324 |
| Satellite simulator | 76 | 85 | 0.566 | 0.240 |
| One more look | 80 | 86 | 0.437 | 0.270 |
| Forecast errors | 100 | 86 | 0.000 | 0.279 |
| KVAE replay | 100 | 98 | 0.042 | 0.089 |
| Radar and Kalman filters | 79 | 90 | 0.494 | 0.213 |
| Double pendulum | 84 | 100 | 0.324 | 0.000 |
| Activation functions | 88 | 87 | 0.241 | 0.261 |
| MacroFactor | 100 | 98 | 0.000 | 0.100 |
| Podcasts | 99 | 100 | 0.074 | 0.010 |

## The stack

- [Jekyll](https://jekyllrb.com) 4.4.1 builds plain HTML, CSS, and JavaScript. Each page lists its stylesheets in its [front matter](https://jekyllrb.com/docs/front-matter/), so the layout can load them first.
- [GitHub Pages](https://docs.github.com/en/pages) serves the files with HTTP/2 and gzip, and it tells browsers to keep them for 10 minutes. I can't change any of that.
- The fonts already come from this site, so there's nothing to move.
- For the fixes, I used web.dev's guides to [layout shift](https://web.dev/articles/optimize-cls), [fonts](https://web.dev/articles/font-best-practices), [the largest image](https://web.dev/articles/optimize-lcp), and [long tasks](https://web.dev/articles/optimize-long-tasks), and Chrome's guide to [fallback fonts](https://developer.chrome.com/blog/font-fallbacks).

## How I checked that nothing changed

- **Looks:** 40 full-page screenshots, for 20 pages at two widths. At most 0.1% of the pixels in each can differ from the original.
- **Works:** 488 actions, using every button, slider, and menu I could reach on each page. What the page says and draws after each one has to match.
- **Without JavaScript, or when a demo's data won't load:** another 80 comparisons.

I froze time and randomness for the pages that draw moving scenes, so nothing had to be masked. The checks load the fonts before the charts draw. Otherwise, a chart's labels sometimes come out in Helvetica, on the original site too.

## What I changed

These scores are from right before and right after each change.

1. **Fallback fonts take up the same space as the real ones.** Text shows in a font your device already has until mine arrives. The two had different widths, so the text moved when they swapped. My first try failed the screenshot check, because it also redrew the arrows. Homepage on a phone: 96 to 100.
2. **Demos hold their place.** They were hidden until their scripts finished, and then they pushed the text down. Now the space is there from the start. The Running page's desktop shift went from 0.758 to 0.
3. **The Papers page starts with one paper showing.** It used to show all three and then hide two. Its phone shift went from 0.036 to 0.
4. **Every stylesheet loads before the page shows.** Some were in the middle of the page, so the top showed first and the rest arrived with a scrollbar that nudged everything. The balloon post on desktop: 84 to 100. (It started at 90, and step 2 had made it worse.)
5. **The three main fonts load right away.** Some paragraphs still wrapped differently until the fonts arrived. "One more look" on a phone: 96 to 100.
6. **The night-sky math runs in short steps.** It checks 226 objects in orbit for every second of 50 minutes, which blocked a slow phone for about 0.3 seconds. The results are the same. On a phone: 96 to 100.
7. **Phones get a smaller lead photo on Experiments**, 74 KB instead of 144 KB, and it's still sharp enough for the screen. The first four photos in the gallery load right away.
8. **The night-sky page does less math.** On Google's slower test machines, it still dropped as low as 91 on phones. The star fit now reuses work it had already done, and the satellite search skips objects that aren't up yet. The results are the same to the last digit. Google's median for that page on a phone: 99 to 100.

## What I tried and dropped

- Running the night-sky math for 10 ms at a time, instead of a fixed number of steps. Lighthouse measured more blocking, 98 ms instead of 47 ms.

## After

All 20 pages score 100 on phones and on desktop, on the finished build and again on the live site. Before, 9 of them did on phones and 5 on desktop, and the lowest score was 76. Accessibility, best practices, and SEO are still 100. Each score is the median of three runs, and nothing moves while the pages load.

Google's own [PageSpeed Insights](https://pagespeed.web.dev) agrees. I ran it once on phones and once on desktop for 19 of the pages, and all 38 reports show 100 in all four categories. The night-sky page does the most math, so I ran that one five times. Its median is 100 on both, with a low of 98 on phones and 99 on desktop. Google's test machines vary in speed, so a page can drop a point or two from one run to the next.

The 40 screenshots and 488 actions match the original in Chrome. The screenshots also match in Safari's engine and in Firefox. Nothing is masked, and there's nothing left to fix.
