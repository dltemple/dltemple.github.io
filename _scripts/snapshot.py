"""Build the public snapshot, checking local links before copying any files."""

import os
import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

os.chdir(Path(__file__).resolve().parents[1])
subprocess.run(
    ["bundle", "exec", "jekyll", "build", "--strict_front_matter"],
    env={**os.environ, "JEKYLL_ENV": "production"},
    check=True,
)
root = Path("_site")
docs = Path("docs")
files = {root / name for name in ("CNAME", "LICENSE", "robots.txt", "feed.xml", "sitemap.xml")}
files.update((root / "assets/fonts").glob("*"))
files.update((root / "assets/js").glob("*.js"))
files.update((root / "assets/js").glob("*.mjs"))
files.update((root / "assets/orbit").glob("*"))


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if tag == "meta" and ("property", "og:image") in attrs:
            attrs = [("src", urlsplit(dict(attrs)["content"]).path)]
        links = [(key, value) for key, value in attrs if key in ("href", "src") and value]
        for copy in (dict(attrs).get("srcset") or "").split(","):
            if copy.strip():
                links.append(("src", copy.split()[0]))
        for key, value in links:
            url = urlsplit(urljoin("/" + page.relative_to(root).as_posix(), value))
            if url.scheme or url.netloc:
                continue
            target = root / unquote(url.path).lstrip("/")
            if target.is_dir():
                target /= "index.html"
            if not target.is_file():
                raise ValueError(f"{page} links to missing file {value}")
            if url.fragment and target.suffix == ".pdf":
                if not re.fullmatch(r"page=[1-9][0-9]*", url.fragment):
                    raise ValueError(f"{page} links to an invalid PDF page {value}")
            elif (
                url.fragment
                and f'id="{unquote(url.fragment)}"' not in target.read_text()
            ):
                raise ValueError(f"{page} links to missing anchor {value}")
            files.add(target)


for page in root.rglob("*.html"):
    if "assets" not in page.parts:
        files.add(page)
        Links().feed(page.read_text())

for source in sorted(files):
    dest = docs / source.relative_to(root)
    dest.parent.mkdir(parents=True, exist_ok=True)
    if source.suffix == ".html" and "assets" not in source.parts:
        lines = (line.rstrip() for line in source.read_text().splitlines())
        dest.write_text("\n".join(lines).strip() + "\n")
    else:
        shutil.copyfile(source, dest)

for old in docs.rglob("*"):
    if old == docs / "running/targets.json":
        continue  # Edited directly on GitHub, independently of the Strava snapshot.
    if old.is_file() and root / old.relative_to(docs) not in files:
        old.unlink()

print(f"{len(files)} files in {docs}/")
