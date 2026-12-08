# Dwight Temple

[www.dwght.com](https://www.dwght.com) is a Jekyll site. GitHub Pages serves the built files in `master/docs`.

## Preview and publish

Use the Ruby version in `.ruby-version`. Run `bundle install`, then `bundle exec jekyll serve`.

Run `python3 _scripts/snapshot.py` to build the site, check page links, and refresh `docs/`. This folder is generated. Commit the source changes and the updated snapshot together.

## Editing

- `_pages/about.md` contains the introduction. The homepage decision in `_includes/orbit-choice.html` uses test orbit 31 from the observation budget study.
- Add articles to `_posts`. A post with `demo: name` loads `assets/css/name.css` and `assets/js/name.js`. To feature it, add a matching entry to `_pages/experiments.html` and a thumbnail in `assets/img/name.webp`.
- `_data/clips.json` holds four simulated video replays for the KVAE article.
- The first five photos in `_data/photos.yml` appear on the homepage. WebP previews are in `assets/photos` and originals in `assets/img`.
- `_includes/tracking.html` features the satellite and radar studies on the Experiments and Papers pages.
- For a link preview, set `preview.image` and `preview.alt` in the page’s front matter. Put the 1200 × 630 image in `assets/share`.

## Reproduce the experiments

The orbit and radar runners use the same simulations as the site. The other two recompute statistics from saved model outputs.

```sh
node _scripts/maneuvers.mjs
node _scripts/radar-study.mjs
node _scripts/one-more-look.mjs
python3 _scripts/kvae-summary.py
```

The [LSQ_IOD study](https://www.dwght.com/lsq-iod/) shows how to pool the daily errors in `assets/data/lsq-iod.csv` and credits the orbit and laser data providers.

Adapted from [al-folio](https://github.com/alshedivat/al-folio). See [LICENSE](LICENSE).
