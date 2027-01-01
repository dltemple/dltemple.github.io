"""Fit an orbit to other people's sightings of object 38770, then see where it would have been in the Milky Way photo.

    python3 _scripts/second-rocket.py [inputs/]

Needs NumPy, SciPy, and Pillow. The fit uses only the sightings. Writes assets/data/second-rocket.json for the page.
With the inputs/ folder from milky-way-streak.py, it also checks other orbits for alignments over 24 hours.
"""

import json
import sys
from datetime import datetime, timezone
from importlib import import_module
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

import sgp4

photo = import_module("milky-way-streak")
STATIONS = {"4171": (52.8344, 6.3785, 0.010), "4172": (52.3713, 5.2580, -0.003)}
BRIGHT, FAINT = (2099.5, 3415.8), (2148.3, 3500.0)  # bright end and a point along the faint part, in pixels
AIR = 0.76


def read_sightings(path):
    lines = [line for line in path.read_text().splitlines() if not line.startswith("#")]
    times, stations, directions = [], [], []
    for line in lines[2:]:
        _, _, _, station, _, when, _, _, spot = line.split()[:9]
        moment = datetime.strptime(when[:14], "%Y%m%d%H%M%S").replace(tzinfo=timezone.utc)
        times.append((moment.timestamp() + int(when[14:17]) / 1000) / 86400 + 2440587.5)
        stations.append(station)
        ra = 15 * (int(spot[:2]) + int(spot[2:7]) / 60000)
        dec = int(spot[8:10]) + int(spot[10:14]) / 6000
        directions.append(photo.unit(ra, -dec if spot[7] == "-" else dec))
    return sgp4.read("38770", *lines[:2]), np.array(times), np.array(stations), photo.of_date(np.array(directions))


def sight(orbit, times, places):
    """Direction and distance from each place."""
    away = sgp4.position(orbit, times) - np.array([photo.observer(place, time) for place, time in zip(places, times)])
    distance = np.linalg.norm(away, axis=1)
    return away / distance[:, None], distance


def fit_orbit(start, times, stations, seen):
    """Six orbit numbers and drag that best put the object where it was seen."""
    places = [STATIONS[name] for name in stations]
    motion = start["motion"]
    size = (398600.8 / (motion / 60) ** 2) ** (1 / 3)
    turn = 1.5 * 0.00108263 * (6378.135 / size) ** 2 * motion * 1440 * (times.mean() - start["epoch"])
    node = start["node"] - turn * np.cos(start["inclination"])
    perigee = start["perigee"] + turn * (2 - 2.5 * np.sin(start["inclination"]) ** 2)

    def orbit(p):
        names = ("inclination", "node", "eccentricity", "perigee", "anomaly", "motion")
        return {**start, **dict(zip(names, p)), "drag": p[6] * 1e-4, "epoch": times.mean()}

    def gaps(p):
        return np.nan_to_num(np.degrees(sight(orbit(p), times, places)[0] - seen).ravel(), nan=50)

    # A year of drag loses the object's place along its orbit, so try every place and a range of speeds.
    guesses = [
        [start["inclination"], node, start["eccentricity"], perigee, anomaly, motion * (1 + faster), 0]
        for faster in np.linspace(-4e-4, 4e-4, 9)
        for anomaly in np.linspace(0, 2 * np.pi, 60, endpoint=False)
    ]
    with np.errstate(invalid="ignore"):
        best = min(guesses, key=lambda p: np.linalg.norm(gaps(p).reshape(-1, 3), axis=1).mean())
        for loss in ("soft_l1", "soft_l1", "linear"):
            best = least_squares(gaps, best, x_scale=[1e-3, 1e-3, 1e-3, 0.05, 0.05, 1e-7, 1], loss=loss, f_scale=0.1, max_nfev=6000).x
    return orbit(best), np.linalg.norm(gaps(best).reshape(-1, 3), axis=1)


def check_alignments(inputs, bright, faint, opened):
    """Count objects passing near the bright end with a path along the streak in the right direction."""
    orbits = photo.read_orbits(inputs)
    seconds = np.arange(-43200, 43201, 2)
    times = opened + seconds * photo.SECOND
    here = photo.observer(photo.SUMMIT, times)
    modeled = 0
    matches = {}
    above = set()
    for key, orbit in orbits.items():
        away = sgp4.position(orbit, times)
        if away is None or not np.isfinite(away).all():
            continue
        modeled += 1
        with np.errstate(invalid="ignore"):
            directions = (away - here) / np.linalg.norm(away - here, axis=1)[:, None]
            close = np.nonzero(np.nan_to_num(photo.apart(directions, bright), nan=180)[4:-4] < 0.25)[0] + 4
        for k in close:
            side = np.cross(directions[k - 4], directions[k + 4])
            aligned = abs(90 - photo.apart(side / np.linalg.norm(side), faint)) < 0.25
            if aligned and (directions[k] - directions[k - 4]) @ (bright - faint) > 0:
                offset = abs(seconds[k] - photo.EXPOSURE)
                matches[key] = min(offset, matches.get(key, offset))
                zenith = photo.unit(photo.sidereal(times[k]) + photo.SUMMIT[1], photo.SUMMIT[0])
                if directions[k] @ zenith > 0:
                    above.add(key)
    print(f"{len(matches)} of {modeled} public objects aligned in 24 hours ({len(orbits) - modeled} skipped)")
    print(f"  {len(above)} aligned above the horizon")
    if matches:
        print(f"  nearest sampled alignment: {min(matches.values())} s from estimated shutter close")


def main():
    root = photo.ROOT / "assets/data"
    saved = json.loads((root / "milky-way-streak.json").read_text())
    camera = np.r_[Rotation.from_matrix(np.reshape(saved["camera"]["turn"], (3, 3))).as_rotvec(), saved["camera"]["lens"]]
    opened = saved["shutter"]["photo"]
    zenith = photo.unit(photo.sidereal(opened + 10 * photo.SECOND) + photo.SUMMIT[1], photo.SUMMIT[0])
    bright, faint = (photo.unbend(photo.unproject(camera, np.array(end)), zenith, AIR) for end in (BRIGHT, FAINT))
    start, times, stations, seen = read_sightings(root / "second-rocket-sightings.txt")
    out = {"ends": [BRIGHT, FAINT]}
    for name, chosen in (("before", times < opened), ("all", times > 0)):
        orbit, off = fit_orbit(start, times[chosen], stations[chosen], seen[chosen])
        seconds = np.arange(-120, 141, 0.1)
        directions, distance = sight(orbit, opened + seconds * photo.SECOND, [photo.SUMMIT] * len(seconds))
        k = photo.apart(directions, bright).argmin()
        side = np.cross(directions[k - 50], directions[k + 50])
        beside = abs(90 - photo.apart(side / np.linalg.norm(side), faint))
        shutter = [np.abs(seconds - second).argmin() for second in range(21)]
        spots = photo.project(camera, photo.bend(directions[shutter], zenith, AIR)[0])
        height = np.degrees(np.arcsin(directions[shutter] @ zenith))
        nights = len(set(np.floor(times[chosen] - 0.2)))
        print(f"{name}: {chosen.sum()} sightings on {nights} nights, typically {np.median(off):.3f} degrees from the orbit")
        print(f"  {photo.apart(directions[shutter[-1]], bright):.3f} degrees from the bright end at estimated shutter close")
        print(f"  closest: {photo.apart(directions[k], bright):.3f} degrees, {seconds[k] - photo.EXPOSURE:+.1f} s from shutter close")
        up = np.linalg.norm(sgp4.position(orbit, np.array([opened]))[0]) - 6371
        print(f"  the faint point is {beside:.3f} degrees off the line of travel")
        print(f"  {distance[shutter[10]]:.0f} km away, {up:.0f} km above the ground, {height[10]:.1f} degrees above the horizon")
        out[name] = {"sightings": int(chosen.sum()), "nights": nights, "path": np.round(spots, 1).tolist(), "second": round(seconds[k], 1)}
        out[name] |= {"km": np.round(distance[shutter]).astype(int).tolist(), "height": np.round(height, 2).tolist()}
    (root / "second-rocket.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    if len(sys.argv) > 1:
        check_alignments(Path(sys.argv[1]), bright, faint, opened)


if __name__ == "__main__":
    main()
