# Dwight Temple

[www.dwght.com](https://www.dwght.com) is a Jekyll site. GitHub Pages serves the built files in `master/docs`.

## Preview and publish

Use the Ruby version in `.ruby-version`. Run `bundle install`, then `bundle exec jekyll serve`.

Run `python3 _scripts/snapshot.py` to build the site, check page links, and refresh `docs/`. This folder is generated. Commit the source changes and the updated snapshot together.

## Editing

- `_pages/about.md` contains the introduction and the four homepage experiment descriptions.
- Add articles to `_posts`. A post with `demo: name` loads `assets/css/name.css` and `assets/js/name.js`. To feature it, add a matching entry to the homepage and a thumbnail in `assets/img/name.webp`.
- `_data/clips.json` holds four simulated video replays for the KVAE article.
- The first five photos in `_data/photos.yml` appear on the homepage. WebP previews are in `assets/photos` and originals in `assets/img`.

Adapted from [al-folio](https://github.com/alshedivat/al-folio). See [LICENSE](LICENSE).
