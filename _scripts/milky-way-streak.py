"""Work out when and where the Milky Way photo was taken, then name the streak in it.

    python3 _scripts/milky-way-streak.py photo.jpg inputs/

Needs NumPy, SciPy and Pillow. photo.jpg is the 6000 x 4000 original. inputs/ holds the Yale Bright Star Catalog (bsc5.dat.gz), JPL
Horizons tables for the two planets (jupiter.txt, saturn.txt), archived CelesTrak files (*_2019*.txt) and
the Census Bureau's state outlines (states.zip, from cb_2018_us_state_5m). Writes three close-ups and
assets/data/milky-way-streak.json, which the page and _scripts/milky-way-streak.mjs both read.
"""

import gzip
import json
import struct
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

import sgp4

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 6000, 4000
EXPOSURE = 20
CAMERA_CLOCK = datetime(2019, 9, 23, 6, 16, 38, tzinfo=timezone.utc).timestamp() / 86400 + 2440587.5
SUMMIT = (20.708, -156.257, 3.05)  # Haleakalā: latitude, longitude, kilometers up
SECOND = 1 / 86400

SCORPIUS = [5984, 5953, 5944, 5953, 6084, 6134, 6165, 6241, 6247, 6271, 6380, 6553, 6615, 6580, 6527, 6508]
TEAPOT = [6746, 6859, 6913, 7039, 6859, 6879, 6746, 6879, 7194, 7039, 7121, 7234, 7194]
NAMES = {6134: "Antares", 6527: "Shaula", 6879: "Kaus Australis", 7121: "Nunki", 7790: "Peacock"}


def unit(ra, dec):
    ra, dec = np.broadcast_arrays(np.radians(ra), np.radians(dec))
    return np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], axis=-1)


def angles(v):
    return np.stack([np.degrees(np.arctan2(v[:, 1], v[:, 0])) % 360, np.degrees(np.arcsin(v[:, 2]))], axis=1)


def apart(a, b):
    return np.degrees(np.arccos(np.clip(a @ b, -1, 1)))


def sidereal(julian_date):
    """Greenwich sidereal time in degrees."""
    days = julian_date - 2451545
    return (280.46061837 + 360.98564736629 * days + 0.000387933 * (days / 36525) ** 2) % 360


def observer(place, julian_date):
    latitude, longitude, height = place
    sin = np.sin(np.radians(latitude))
    normal = 6378.137 / np.sqrt(1 - 0.00669438 * sin**2)
    out = unit(sidereal(julian_date) + longitude, latitude)
    return out * np.stack([normal + height, normal + height, normal * (1 - 0.00669438) + height])


def of_date(directions):
    """Earth's axis drifts. Turn year-2000 directions into directions for the night of the photo."""
    century = (CAMERA_CLOCK - 2451545) / 36525
    zeta, z, theta = century * np.array([2306.2181, 2306.2181, 2004.3109]) / 3600
    return Rotation.from_euler("zyz", [zeta, -theta, z], degrees=True).apply(directions)


def read_stars(path):
    rows = []
    with gzip.open(path, "rt", encoding="latin1") as file:
        for line in file:
            if line[75:77].strip() and line[102:107].strip():
                ra = 15 * (int(line[75:77]) + int(line[77:79]) / 60 + float(line[79:83]) / 3600)
                dec = int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600
                rows.append((int(line[:4]), ra, -dec if line[83] == "-" else dec, float(line[102:107])))
    number, ra, dec, magnitude = np.array(rows).T
    return number.astype(int), of_date(unit(ra, dec)), magnitude


def find_dots(gray):
    background = ndimage.uniform_filter(gray, 61)
    smooth = ndimage.gaussian_filter(gray - background, 1.2)
    y, x = np.nonzero((smooth == ndimage.maximum_filter(smooth, 11)) & (smooth > 10))
    dots = []
    for px, py in zip(x, y):
        top, left = max(0, py - 4), max(0, px - 4)
        light = np.clip(gray[top : py + 5, left : px + 5] - background[py, px], 0, None)
        rows, columns = np.mgrid[: light.shape[0], : light.shape[1]]
        total = light.sum() + 1e-9
        dots.append((left + (light * columns).sum() / total, top + (light * rows).sum() / total, total))
    return np.array(sorted(dots, key=lambda dot: -dot[2]))


# The camera has ten numbers: a rotation (3), focal length, two radial distortion terms, an offset (2), and two terms for a lens
# that sits slightly off center or tilted.
def distort(camera, x, y):
    r2 = x**2 + y**2
    scale = 1 + camera[4] * r2 + camera[5] * r2**2
    p, q = camera[8:]
    return x * scale + 2 * p * x * y + q * (r2 + 2 * x**2), y * scale + p * (r2 + 2 * y**2) + 2 * q * x * y


def project(camera, directions):
    v = Rotation.from_rotvec(camera[:3]).apply(directions)
    depth = np.where(v[:, 2] > 0.05, v[:, 2], np.nan)
    x, y = distort(camera, v[:, 0] / depth, v[:, 1] / depth)
    return np.stack([(WIDTH - 1) / 2 + camera[6] + camera[3] * x, (HEIGHT - 1) / 2 + camera[7] + camera[3] * y], axis=1)


def unproject(camera, pixel):
    x0 = (pixel[0] - (WIDTH - 1) / 2 - camera[6]) / camera[3]
    y0 = (pixel[1] - (HEIGHT - 1) / 2 - camera[7]) / camera[3]
    x, y = x0, y0
    for _ in range(40):
        x1, y1 = distort(camera, x, y)
        x, y = x + x0 - x1, y + y0 - y1
    ray = np.array([x, y, 1]) / np.sqrt(x**2 + y**2 + 1)
    return Rotation.from_rotvec(camera[:3]).inv().apply(ray)


def bend(directions, zenith, air):
    """Lift each direction toward the zenith, as air does (Saemundsson 1986). air = 1 at sea level."""
    height = np.degrees(np.arcsin(np.clip(directions @ zenith, -1, 1)))
    h = np.maximum(height, -1.9)
    lift = np.radians(air * 1.02 / np.tan(np.radians(h + 10.3 / (h + 5.11))) / 60)[:, None]
    up = zenith - directions * (directions @ zenith)[:, None]
    up /= np.linalg.norm(up, axis=1)[:, None]
    return directions * np.cos(lift) + up * np.sin(lift), height


def unbend(direction, zenith, air):
    guess = direction
    for _ in range(5):
        guess = guess + direction - bend(guess[None], zenith, air)[0][0]
        guess /= np.linalg.norm(guess)
    return guess


def in_frame(pixels, margin=4):
    x, y = np.nan_to_num(pixels, nan=-1e6).T
    return (x > margin) & (x < WIDTH - margin) & (y > margin) & (y < HEIGHT - margin)


def first_guess(dots, stars, magnitude):
    """Match pairs of bright dots to pairs of catalog stars the same angle apart, and keep the best rotation."""
    center = np.array([(WIDTH - 1) / 2, (HEIGHT - 1) / 2])
    radius = np.hypot(*(dots[:, :2] - center).T)
    central = dots[radius < 1300][:26, :2]
    tree = cKDTree(dots[radius < 2300][:160, :2])
    bright = stars[magnitude < 4.2]
    first, second = np.triu_indices(len(bright), 1)
    gaps = np.arccos(np.clip((bright[first] * bright[second]).sum(axis=1), -1, 1))
    order = np.argsort(gaps)
    first, second, gaps = first[order], second[order], gaps[order]

    def frames(a, b):
        normal = np.cross(a, b)
        normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
        return np.stack([a, normal, np.cross(a, normal)], axis=-1)

    best = (0, None)
    for focal in 14 / 23.5 * WIDTH * np.array([0.985, 1, 1.015]):
        rays = np.c_[(central - center) / focal, np.ones(len(central))]
        rays /= np.linalg.norm(rays, axis=1)[:, None]
        for i in range(len(rays)):
            for j in range(i + 1, len(rays)):
                gap = np.arccos(rays[i] @ rays[j])
                if gap < np.radians(6):
                    continue
                span = slice(*np.searchsorted(gaps, [gap * 0.9965, gap * 1.0035]))
                for a, b in ((first[span], second[span]), (second[span], first[span])):
                    turns = np.einsum("ab,ncb->nac", frames(rays[i], rays[j]), frames(bright[a], bright[b]))
                    seen = np.einsum("nac,mc->nma", turns, bright)
                    depth = np.where(seen[..., 2] > 0.6, seen[..., 2], np.nan)
                    spots = center + focal * seen[..., :2] / depth[..., None]
                    near = np.nan_to_num(np.hypot(*(spots - center).T).T, nan=9e9) < 1500
                    gap_px = tree.query(np.where(near[..., None], spots, -9e5).reshape(-1, 2))[0].reshape(near.shape)
                    score = ((gap_px < 22) & near).sum(axis=1) - 0.25 * near.sum(axis=1)
                    if len(score) and score.max() > best[0]:
                        turn = Rotation.from_matrix(turns[score.argmax()]).as_rotvec()
                        best = (score.max(), np.r_[turn, focal, 0, 0, 0, 0, 0, 0])
    return best[1]


def refine(camera, dots, stars, magnitude):
    """Fit the camera without air, adding fainter stars as the fit tightens."""
    for limit, count, tolerance in ((4.2, 250, 22), (4.8, 600, 18), (5.3, 1400, 12), (5.8, 3000, 8)):
        tree = cKDTree(dots[:count, :2])
        for _ in range(4):
            spots = project(camera, stars[magnitude < limit])
            inside = in_frame(spots) & (np.nan_to_num(spots[:, 1], nan=9e9) < 3400)
            gap, index = tree.query(spots[inside])
            close = gap < tolerance
            chosen, seen = stars[magnitude < limit][inside][close], dots[index[close], :2]
            camera = least_squares(lambda c: (project(c, chosen) - seen).ravel(), camera, loss="soft_l1", x_scale=CAMERA_SCALE).x
    return camera


CAMERA_SCALE = np.array([1e-3, 1e-3, 1e-3, 10, 0.01, 0.01, 5, 5, 1e-3, 1e-3])


def fit_sky(camera, dots, stars, magnitude, start):
    """Fit the camera, the zenith and the air together. Returns the fit and the stars it used."""
    tree = cKDTree(dots[:, :2])
    fit = np.r_[camera, start, 0.75]
    scale = np.r_[CAMERA_SCALE, 0.5, 0.5, 0.1]

    def predict(f, directions):
        return project(f[:10], bend(directions, unit(f[11], f[10]), f[12])[0])

    for limit, tolerance in ((5, 20), (5.4, 10), (5.8, 5), (6, 4), (6, 3.5)):
        catalog = np.nonzero(magnitude < limit)[0]
        for _ in range(6):
            spots = predict(fit, stars[catalog])
            up = stars[catalog] @ unit(fit[11], fit[10]) > np.sin(np.radians(-1.5))
            inside = in_frame(spots) & up
            gap, index = tree.query(spots[inside])
            close = gap < tolerance
            chosen, seen = catalog[inside][close], dots[index[close], :2]
            fit = least_squares(lambda f: (predict(f, stars[chosen]) - seen).ravel(), fit, loss="soft_l1", x_scale=scale).x
    final = least_squares(lambda f: (predict(f, stars[chosen]) - seen).ravel(), fit, x_scale=scale)
    spread = np.sqrt(np.diag(np.linalg.inv(final.jac.T @ final.jac)) * (final.fun**2).mean())
    miss = np.sqrt((final.fun.reshape(-1, 2) ** 2).sum(axis=1).mean())
    return final.x, spread, miss, chosen, seen


def measure_streak(gray):
    """Return the streak's two ends in pixels and its brightness at 120 points along the way."""
    patch = gray[:1500, 1000:2400]
    patch = patch - ndimage.median_filter(patch, 41)
    a, b = np.array([1774.0, 349.0]), np.array([1594.0, 774.0])

    def sample(a, b, beyond, half):
        length = np.hypot(*(b - a))
        along = (b - a) / length
        across = np.array([-along[1], along[0]])
        t, w = np.arange(-beyond, length + beyond), np.arange(-half, half + 0.1, 0.5)
        x = a[0] + t[:, None] * along[0] + w * across[0] - 1000
        y = a[1] + t[:, None] * along[1] + w * across[1]
        return t, w, ndimage.map_coordinates(patch, [y, x], order=1), along, across, length

    for _ in range(4):
        t, w, light, along, across, length = sample(a, b, 0, 8)
        light = np.clip(ndimage.uniform_filter1d(light, 25, axis=0), 0, None)
        slope = np.polyfit(t[15:-15], ((light * w).sum(axis=1) / light.sum(axis=1))[15:-15], 1)
        a, b = a + across * np.polyval(slope, 0), b + across * np.polyval(slope, length)
    t, _, light, along, *_ = sample(a, b, 90, 3)
    level = ndimage.gaussian_filter1d(light.mean(axis=1), 3)
    core = np.median(level[(t > length * 0.2) & (t < length * 0.8)])
    lit = t[level > core / 2]
    ends = a + along * lit[0], a + along * lit[-1]
    seconds = np.linspace(-3, 23, 131)
    profile = np.interp(lit[0] + seconds / EXPOSURE * (lit[-1] - lit[0]), t, level / core)
    return ends, seconds, profile


def read_planet(path):
    table = path.read_text().split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()
    return np.array([[float(value) for value in line.split()[-2:]] for line in table])


def read_orbits(folder, pattern="*_2019*.txt"):
    """Keep the element set closest to the photo for each object."""
    orbits = {}
    for path in sorted(folder.glob(pattern)):
        lines = [line.rstrip() for line in path.read_text(encoding="latin1").splitlines()]
        for name, line1, line2 in zip(lines, lines[1:], lines[2:]):
            if line1.startswith("1 ") and line2.startswith("2 "):
                orbit = sgp4.read(name, line1, line2)
                rival = orbits.get(orbit["id"])
                if rival is None or abs(orbit["epoch"] - CAMERA_CLOCK) < abs(rival["epoch"] - CAMERA_CLOCK):
                    orbits[orbit["id"]] = orbit
    return orbits


def closest(orbit, streak, start, span, place=SUMMIT, step=0.5):
    """Smallest miss in degrees, and when the shutter would have opened, over start +/- span seconds."""
    offsets = np.arange(-span, span + EXPOSURE + step / 2, step)
    times = start + offsets * SECOND
    where = sgp4.position(orbit, times)
    if where is None:
        return 999, 0
    with np.errstate(invalid="ignore"):
        sight = where - observer(place, times)
        sight /= np.linalg.norm(sight, axis=1)[:, None]
        n = int(EXPOSURE / step)
        miss = np.minimum(
            np.hypot(apart(sight[:-n], streak[0]), apart(sight[n:], streak[1])),
            np.hypot(apart(sight[:-n], streak[1]), apart(sight[n:], streak[0])),
        ) / np.sqrt(2)
    miss = np.nan_to_num(miss, nan=999)
    return miss.min(), times[miss.argmin()]


def read_islands(path):
    """Outlines of the main Hawaiian islands as longitude and latitude, thinned to about a kilometer."""
    with zipfile.ZipFile(path) as archive:
        shapes = archive.read(next(name for name in archive.namelist() if name.endswith(".shp")))
    islands, at = [], 100
    while at < len(shapes):
        words = struct.unpack(">2i", shapes[at : at + 8])[1]
        record = shapes[at + 8 : at + 8 + 2 * words]
        at += 8 + 2 * words
        parts, points = struct.unpack("<2i", record[36:44])
        starts = [*struct.unpack(f"<{parts}i", record[44 : 44 + 4 * parts]), points]
        outline = np.frombuffer(record, "<f8", 2 * points, 44 + 4 * parts).reshape(-1, 2)
        for first, last in zip(starts, starts[1:]):
            ring = outline[first:last]
            if ring[:, 0].min() > -160.6 and ring[:, 0].max() < -154.7 and ring[:, 1].max() < 22.6 and np.ptp(ring[:, 0]) > 0.1:
                kept = [ring[0]]
                for point in ring[1:]:
                    if np.hypot(*(point - kept[-1])) > 0.012:
                        kept.append(point)
                islands.append(np.round(kept, 3).ravel().tolist())
    return islands


def save_closeups(photo, ends):
    """Straighten the line into a strip, and crop the low stars and the second, fainter line."""
    color = np.asarray(photo, dtype=np.float32)
    along = (ends[1] - ends[0]) / EXPOSURE
    across = np.array([-along[1], along[0]]) / np.hypot(*along)
    seconds, offset = np.meshgrid(np.linspace(-3, 23, 1190), np.linspace(-30, 30, 120))
    x = ends[0][0] + seconds * along[0] + offset * across[0]
    y = ends[0][1] + seconds * along[1] + offset * across[1]
    strip = np.stack([ndimage.map_coordinates(color[..., c], [y, x], order=1) for c in range(3)], axis=-1)
    out = ROOT / "assets/img"
    Image.fromarray(strip.astype(np.uint8)).save(out / "milky-way-line.webp", quality=82, method=6)
    photo.crop((3600, 2450, 6000, 3950)).resize((1600, 1000), Image.Resampling.LANCZOS).save(out / "milky-way-low.webp", quality=78, method=6)
    both = photo.crop((900, 60, 3350, 3760))
    for wide in (720, 1080):
        both.resize((wide, round(wide * both.height / both.width)), Image.Resampling.LANCZOS).save(
            out / f"two-rockets-{wide}.webp", quality=76, method=6
        )
    photo.crop((1960, 3310, 2290, 3560)).resize((990, 750), Image.Resampling.LANCZOS).save(out / "milky-way-second.webp", quality=82, method=6)


def clock(julian_date):
    seconds = round((julian_date + 0.5 - 10 / 24) % 1 * 86400)
    return f"{seconds // 3600:02d}:{seconds // 60 % 60:02d}:{seconds % 60:02d} in Hawaii"


def main(path, inputs):
    photo = Image.open(path).convert("RGB")
    gray = np.asarray(photo.convert("L"), dtype=np.float32)
    dots = find_dots(gray)
    number, stars, magnitude = read_stars(inputs / "bsc5.dat.gz")
    camera = refine(first_guess(dots, stars, magnitude), dots, stars, magnitude)
    middle = CAMERA_CLOCK + EXPOSURE / 2 * SECOND
    guess = [20.5, (sidereal(middle) - 156) % 360]
    fit, spread, miss, chosen, seen = fit_sky(camera, dots, stars, magnitude, guess)
    camera, latitude, local, air = fit[:10], fit[10], fit[11], fit[12]
    late = ((local - sidereal(middle) - SUMMIT[1] + 180) % 360 - 180) / 360.98564736629
    star_start = CAMERA_CLOCK + late
    print(f"{len(chosen)} stars fit to {miss:.2f} px")
    print(f"latitude {latitude:.2f} +/- {spread[10]:.2f}, air {air:.2f} +/- {spread[12]:.2f} of sea level")
    print(f"stars put the shutter at {clock(star_start)} +/- {spread[11] * 239:.0f} s, camera says {clock(CAMERA_CLOCK)}")

    zenith = unit(local, latitude)
    ends, seconds, profile = measure_streak(gray)
    streak = [unbend(unproject(camera, end), zenith, air) for end in ends]
    tenths = profile[15:115].reshape(10, 10).mean(axis=1)
    print(f"streak covers {apart(*streak):.3f} degrees, each tenth within {100 * np.abs(tenths[1:-1] - 1).max():.0f}% of its usual brightness")

    orbits = read_orbits(inputs)
    window = sorted((*closest(orbit, streak, star_start, 180), orbit["name"], key) for key, orbit in orbits.items())
    checked = sum(1 for gap, *_ in window if gap < 999)
    print(f"{checked} of {len(orbits)} orbits checked within 3 minutes of the star time")
    for gap, when, name, key in window[:3]:
        print(f"  {name} #{key} misses by {gap:.2f} degrees at {clock(when)}")
    stage = orbits[window[0][3]]
    _, start = closest(stage, streak, window[0][1], 2, step=0.05)
    trusting = min((*closest(orbit, streak, CAMERA_CLOCK, 180), orbit["name"]) for orbit in orbits.values())
    print(f"within 3 minutes of the camera's clock the best is {trusting[2]}, {trusting[0]:.1f} degrees off")
    for pattern in ("visual_20190918*.txt", "visual_20190926*.txt"):
        other = read_orbits(inputs, pattern)[stage["id"]]
        gap, when = closest(other, streak, start, 20, step=0.05)
        print(f"  elements from {other['epoch'] - start:+.1f} days: {gap:.3f} degrees at {clock(when)}")
    hours = [min(closest(orbit, streak, star_start + hour / 24, 180)[0] for orbit in orbits.values()) for hour in (-3, -2, -1, 1, 2, 3)]
    print("best miss in six other windows:", " ".join(f"{gap:.2f}" for gap in hours))
    where = sgp4.position(stage, start + 10 * SECOND)[0]
    distance = np.linalg.norm(where - observer(SUMMIT, start + 10 * SECOND))
    print(f"shutter opened {clock(start)}, stage {np.linalg.norm(where) - 6371:.0f} km up and {distance:.0f} km away")

    save_closeups(photo, ends)

    def rounded(values, digits):
        return np.round(np.asarray(values, dtype=float), digits).tolist()

    line_stars = sorted(set(SCORPIUS + TEAPOT))
    center = unproject(camera, (WIDTH / 2, HEIGHT / 2))
    wide = [i for i in range(len(stars)) if (magnitude[i] < 4.2 or number[i] in line_stars) and stars[i] @ center > 0.2]
    place = {int(number[i]): k for k, i in enumerate(wide)}

    # A 20-second track needs three consecutive samples in or near the photo.
    first = CAMERA_CLOCK - 46.63 / 1440
    times = first + np.arange(0, 3061, 10) * SECOND
    traffic = []
    for key, orbit in orbits.items():
        path = sgp4.position(orbit, times)
        if path is None or not np.isfinite(path).all():
            continue
        sight = path - np.array([observer(SUMMIT, time) for time in times])
        sight /= np.linalg.norm(sight, axis=1)[:, None]
        for k, time in enumerate(times):
            up = unit(sidereal(time) + SUMMIT[1], SUMMIT[0])
            sight[k] = bend(sight[k][None], up, air)[0][0] if sight[k] @ up > 0 else [np.nan] * 3
        spots = project(camera, sight)
        inside = in_frame(spots, -300)
        index = np.nonzero(inside)[0]
        for run in np.split(index, np.nonzero(np.diff(index) > 1)[0] + 1):
            if len(run) > 2:
                traffic.append([orbit["name"], int(key), int(run[0]), np.round(spots[run]).astype(int).ravel().tolist()])

    data = {
        "shutter": {"photo": round(start, 7), "stars": round(star_start, 7), "camera": round(CAMERA_CLOCK, 7)},
        "latitude": round(latitude, 2),
        "camera": {"turn": rounded(Rotation.from_rotvec(camera[:3]).as_matrix().ravel(), 8), "lens": rounded(camera[3:], 5)},
        "stars": [[*rounded(spot, 2), *rounded(angle, 4)] for spot, angle in zip(seen, angles(stars[chosen]))],
        "catalog": [[*rounded(angles(stars[i][None])[0], 3), float(magnitude[i])] for i in wide],
        "figures": [[place[key] for key in figure] for figure in (SCORPIUS, TEAPOT)],
        "names": {str(place[key]): name for key, name in NAMES.items() if key in place},
        "dots": rounded(dots[:500, :2], 0),
        "streak": {
            "ends": rounded(ends, 1),
            "sky": rounded(angles(np.array(streak)), 4),
            "seconds": rounded(seconds, 1),
            "light": rounded(profile, 3),
        },
        "planets": {
            "from": "2019-06-01",
            "jupiter": {"seen": [4004.3, 1384.4], "path": rounded(read_planet(inputs / "jupiter.txt"), 3)},
            "saturn": {"seen": [2331.8, 793.0], "path": rounded(read_planet(inputs / "saturn.txt"), 3)},
        },
        "traffic": {"from": round(first, 7), "step": 10, "listed": len(orbits), "checked": checked, "objects": traffic},
        "stage": {"from": round(start - 360 * SECOND, 7), "step": 4, "km": rounded(sgp4.position(stage, start + np.arange(-360, 381, 4) * SECOND), 2)},
    }
    data["islands"] = read_islands(inputs / "states.zip")
    out = ROOT / "assets/data/milky-way-streak.json"
    out.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"{len(traffic)} crossings, {out.stat().st_size / 1000:.0f} KB in {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
