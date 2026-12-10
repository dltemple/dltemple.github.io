"""Make web copies of the photos listed in _data/photos.yml.

    python3 _scripts/photos.py ~/Pictures/originals

Finds each original by name and writes it to assets/photos at four sizes, leaving out camera and location
data. Records each photo's shape in _data/photo_sizes.json.
"""

import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
QUALITY = {640: 78, 1200: 78, 2048: 76, 3840: 74}

originals = {path.stem: path for path in Path(sys.argv[1]).iterdir() if path.is_file()}
names = re.findall(r"^- \[(\w+),", (ROOT / "_data/photos.yml").read_text(), re.MULTILINE)
sizes_file = ROOT / "_data/photo_sizes.json"
sizes = json.loads(sizes_file.read_text()) if sizes_file.exists() else {}
for name in names:
    if name not in originals:
        print(f"No original for {name}. Keeping the copies it has.")
        continue
    photo = ImageOps.exif_transpose(Image.open(originals[name])).convert("RGB")
    for longest, quality in QUALITY.items():
        copy = photo.copy()
        copy.thumbnail((longest, longest), Image.Resampling.LANCZOS)
        copy.save(ROOT / f"assets/photos/{name}-{longest}.webp", quality=quality, method=6)
        if longest == 2048:
            sizes[name] = copy.size
sizes_file.write_text(json.dumps({name: sizes[name] for name in names}, indent=2) + "\n")
