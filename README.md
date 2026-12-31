# Dwight Temple

[www.dwght.com](https://www.dwght.com) is a Jekyll site. GitHub Pages serves the built files in `master/docs`.

## Preview and publish

Use the Ruby version in `.ruby-version`. Run `bundle install`, then `bundle exec jekyll serve`.

Run `python3 _scripts/snapshot.py` to build the site, check page links, and refresh `docs/`. This folder is generated. Commit the source changes and the updated snapshot together.

## Editing

- `_pages/about.html` is the homepage. `_includes/finding.html` is the photo card at its top, and `_includes/lead.html` is the wide one on Experiments.
- Every post ends with `_includes/byline.html`. A post's `share_title` replaces its title in browser tabs, link previews, and search results.
- Add articles and experiments to `_posts`. They show up in Writing, the RSS feed, and the sitemap. The `experiments` list in `_pages/about.html` selects and orders the homepage links. A post with `demo: name` loads `assets/css/name.css` and `assets/js/name.js`. List any other stylesheets under `styles`, so they load before the page shows. To feature it, add a matching entry to `_pages/experiments.html` and a thumbnail in `assets/img/name.webp`.
- A demo that a script fills in starts as `<section class="experiment" hidden>` with its starting text already in the page. It keeps its space until the script shows it, so the page doesn't jump. [PERF.md](PERF.md) has the speed scores and how I got them.
- `_data/running.json` has this year's monthly running totals, and `_data/running_history.json` has earlier years. `_scripts/running.py` reads new runs from Strava, and `.github/workflows/running.yml` runs it twice a day. The spring 2027 block also saves weekly distances. Edit Sunday targets in miles directly in `docs/running/targets.json`, the one hand-maintained file in the snapshot. Strava can change the sign-in key at any time, so the job keeps the current one in `.github/strava-token.gpg`, encrypted with the `STRAVA_TOKEN_KEY` secret.
- `_data/clips.json` holds four simulated video replays for the KVAE article.
- `_data/photos.yml` lists the photos. To add one, list it there and run `python3 _scripts/photos.py` with the folder that has the originals. It makes four sizes in `assets/photos` and leaves out camera and location data.
- To keep an old address working, add a page in `_pages/moved`.
- `_includes/tracking.html` features the satellite and radar studies on the Experiments page.
- For a link preview, set `preview.image` and `preview.alt` in the page’s front matter. Put the 1200 × 630 image in `assets/share`.

## Reproduce the experiments

The orbit and radar runners use the same simulations as the site. The photo runner repeats the satellite search from saved measurements, and the second-rocket script fits its orbit again from the 49 sightings. The other two recompute statistics from saved model outputs.

```sh
node _scripts/milky-way-streak.mjs
python3 _scripts/second-rocket.py
node _scripts/maneuvers.mjs
node _scripts/radar-study.mjs
node _scripts/one-more-look.mjs
python3 _scripts/kvae-summary.py
```

The [LSQ_IOD study](https://www.dwght.com/lsq-iod/) shows how to pool the daily errors in `assets/data/lsq-iod.csv` and credits the orbit and laser data providers.

Adapted from [al-folio](https://github.com/alshedivat/al-folio). See [LICENSE](LICENSE).
