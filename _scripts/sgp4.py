"""Predict a satellite's position from a two-line element set.

This is the near-Earth half of SGP4 with WGS-72 constants, following Vallado et al. (2006),
"Revisiting Spacetrack Report #3". Run the file to check it against their test cases.
"""

import numpy as np

RADIUS = 6378.135
XKE = 60 / np.sqrt(RADIUS**3 / 398600.8)
J2, J3, J4 = 0.001082616, -0.00000253881, -0.00000165597
DAY = 1440


def read(name, line1, line2):
    year = int(line1[18:20])
    year += 2000 if year < 57 else 1900
    drag = line1[53:61].strip()
    sign = -1 if drag.startswith("-") else 1
    digits = drag.lstrip("+-")
    january = 367 * year - 7 * year // 4 + 30 + 1721013.5
    return {
        "name": name.strip(),
        "id": int(line1[2:7]),
        "epoch": january + float(line1[20:32]),
        "drag": sign * float("." + digits[:-2]) * 10 ** int(digits[-2:]),
        "inclination": np.radians(float(line2[8:16])),
        "node": np.radians(float(line2[17:25])),
        "eccentricity": float("." + line2[26:33]),
        "perigee": np.radians(float(line2[34:42])),
        "anomaly": np.radians(float(line2[43:51])),
        "motion": float(line2[52:63]) * 2 * np.pi / DAY,
    }


def position(orbit, julian_date):
    """Kilometers from Earth's center, or None for orbits slower than 225 minutes."""
    t = (np.atleast_1d(julian_date) - orbit["epoch"]) * DAY
    e, i, drag = orbit["eccentricity"], orbit["inclination"], orbit["drag"]
    cos_i, sin_i = np.cos(i), np.sin(i)
    c2 = cos_i**2
    c4 = c2**2
    con41, con42, con7 = 3 * c2 - 1, 1 - c2, 7 * c2 - 1
    beta2 = 1 - e**2
    beta = np.sqrt(beta2)

    # Recover the mean motion and semi-major axis that the elements were fitted with.
    a = (XKE / orbit["motion"]) ** (2 / 3)
    d = 0.75 * J2 * con41 / (beta * beta2)
    delta = d / a**2
    a *= 1 - delta * (1 / 3 + delta * (1 + 134 / 81 * delta))
    n = orbit["motion"] / (1 + d / a**2)
    a = (XKE / n) ** (2 / 3)
    if 2 * np.pi / n >= 225:
        return None

    # Atmospheric drag. Low perigees use a different reference height.
    low = (a * (1 - e) - 1) * RADIUS
    height = 78 if low >= 156 else max(20, low - 78)
    q4 = ((120 - height) / RADIUS) ** 4
    s = height / RADIUS + 1
    xi = 1 / (a - s)
    eta = a * e * xi
    eta2, e_eta = eta**2, e * eta
    psi = abs(1 - eta2)
    k = q4 * xi**4
    k1 = k / psi**3.5
    cc2 = k1 * n * (a * (1 + 1.5 * eta2 + e_eta * (4 + eta2)) + 0.375 * J2 * xi / psi * con41 * (8 + 3 * eta2 * (8 + eta2)))
    cc1 = drag * cc2
    cc3 = -2 * k * xi * (J3 / J2) * n * sin_i / e if e > 1e-4 else 0
    cc4 = eta * (2 + 0.5 * eta2) + e * (0.5 + 2 * eta2)
    wave = 0.75 * con42 * (2 * eta2 - e_eta * (1 + eta2)) * np.cos(2 * orbit["perigee"])
    cc4 -= J2 * xi / (a * psi) * (-3 * con41 * (1 - 2 * e_eta + eta2 * (1.5 - 0.5 * e_eta)) + wave)
    cc4 *= 2 * n * k1 * a * beta2
    cc5 = 2 * k1 * a * beta2 * (1 + 2.75 * (eta2 + e_eta) + e_eta * eta2)

    # Earth's bulge turns the orbit and its plane.
    p2 = 1 / (a * beta2) ** 2
    g1 = 1.5 * J2 * p2 * n
    g2 = 0.5 * g1 * J2 * p2
    g3 = -0.46875 * J4 * p2**2 * n
    anomaly_rate = n + 0.5 * g1 * beta * con41 + 0.0625 * g2 * beta * (13 - 78 * c2 + 137 * c4)
    perigee_rate = -0.5 * g1 * (1 - 5 * c2) + 0.0625 * g2 * (7 - 114 * c2 + 395 * c4) + g3 * (3 - 36 * c2 + 49 * c4)
    node_rate = cos_i * (-g1 + 0.5 * g2 * (4 - 19 * c2) + 2 * g3 * (3 - 7 * c2))

    mean = orbit["anomaly"] + anomaly_rate * t
    perigee = orbit["perigee"] + perigee_rate * t
    node = orbit["node"] + node_rate * t - 3.5 * beta2 * g1 * cos_i * cc1 * t**2
    shrink = 1 - cc1 * t
    e_drop = drag * cc4 * t
    ahead = 1.5 * cc1 * t**2
    if low >= 220:
        start = (1 + eta * np.cos(orbit["anomaly"])) ** 3
        shift = drag * cc3 * np.cos(orbit["perigee"]) * t
        if e > 1e-4:
            shift -= 2 / 3 * k * drag / e_eta * ((1 + eta * np.cos(mean)) ** 3 - start)
        mean = mean + shift
        perigee = perigee - shift
        d2 = 4 * a * xi * cc1**2
        d3 = (17 * a + s) * d2 * xi * cc1 / 3
        d4 = 0.5 * d2 * xi * cc1 / 3 * a * xi * (221 * a + 31 * s) * cc1
        shrink = shrink - d2 * t**2 - d3 * t**3 - d4 * t**4
        e_drop = e_drop + drag * cc5 * (np.sin(mean) - np.sin(orbit["anomaly"]))
        t4 = 0.25 * (3 * d3 + cc1 * (12 * d2 + 10 * cc1**2))
        t5 = 0.2 * (3 * d4 + 12 * cc1 * d3 + 6 * d2**2 + 15 * cc1**2 * (2 * d2 + cc1**2))
        ahead = ahead + (d2 + 2 * cc1**2) * t**3 + t4 * t**4 + t5 * t**5
    a = a * shrink**2
    e = np.maximum(e - e_drop, 1e-6)
    mean = mean + n * ahead

    # Add the long-period wobble, then solve Kepler's equation.
    p = a * (1 - e**2)
    ax = e * np.cos(perigee)
    ay = e * np.sin(perigee) - 0.5 * (J3 / J2) * sin_i / p
    u = mean + perigee - 0.25 * (J3 / J2) * sin_i * (3 + 5 * cos_i) / (1 + cos_i) * ax / p
    angle = u.copy()
    for _ in range(12):
        sin, cos = np.sin(angle), np.cos(angle)
        angle += np.clip((u - ay * cos + ax * sin - angle) / (1 - cos * ax - sin * ay), -0.95, 0.95)
    sin, cos = np.sin(angle), np.cos(angle)
    r = a * (1 - ax * cos - ay * sin)
    fold = (ax * sin - ay * cos) / (1 + np.sqrt(1 - ax**2 - ay**2))
    p = a * (1 - ax**2 - ay**2)
    u = np.arctan2(a / r * (sin - ay - ax * fold), a / r * (cos - ax + ay * fold))

    # Add the short-period wobble and rotate into Earth-centered axes.
    h = 0.5 * J2 / p
    r = r * (1 - 1.5 * h / p * np.sqrt(1 - ax**2 - ay**2) * con41) + 0.5 * h * con42 * np.cos(2 * u)
    tilt = i + 1.5 * h / p * cos_i * sin_i * np.cos(2 * u)
    node = node + 1.5 * h / p * cos_i * np.sin(2 * u)
    u = u - 0.25 * h / p * con7 * np.sin(2 * u)
    x = np.cos(node) * np.cos(u) - np.sin(node) * np.cos(tilt) * np.sin(u)
    y = np.sin(node) * np.cos(u) + np.cos(node) * np.cos(tilt) * np.sin(u)
    return RADIUS * r[:, None] * np.stack([x, y, np.sin(tilt) * np.sin(u)], axis=1)


if __name__ == "__main__":
    cases = [
        (
            "1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753",
            "2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667",
            {0: [7022.46529, -1400.08297, 0.03995], 360: [-7154.0312, -3783.17683, -3536.19412]},
        ),
        (
            "1 06251U 62025E   06176.82412014  .00008885  00000-0  12808-3 0  3985",
            "2 06251  58.0579  54.0425 0030035 139.1568 221.1854 15.56387291  6774",
            {0: [3988.31023, 5498.96657, 0.90056], 120: [-3935.698, 409.10981, 5471.33577]},
        ),
    ]
    for line1, line2, expected in cases:
        orbit = read("test", line1, line2)
        for minutes, published in expected.items():
            miss = np.linalg.norm(position(orbit, orbit["epoch"] + minutes / DAY)[0] - published)
            print(f"{orbit['id']:05d} after {minutes:3d} min: {1000 * miss:.2f} m from the published position")
