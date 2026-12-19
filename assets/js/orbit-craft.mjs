import { cross, unit } from "./vectors.mjs";

// Build the satellite from boxes, tubes, and a dish. Sizes are in meters. The engine fires toward -x,
// the solar wings reach out along y, and z points away from Earth.
const FOIL = 0;
const CELLS = 1;
const WHITE = 2;
const BLACK = 3;
const METAL = 4;
const NOZZLE = 5;

const tau = 2 * Math.PI;

// These block sunlight, so the body and wings can shade each other: center, then half the size.
export const SHADES = [
  [0, 0, 0, 1.15, 0.75, 0.8],
  [0, 4.25, 0, 0.8, 3.15, 0.02],
  [0, -4.25, 0, 0.8, 3.15, 0.02],
  [0.45, 0, -1.2, 0.5, 0.5, 0.12],
];

export function buildCraft() {
  const vertices = [];

  function corner(p, normal, uv, material, wing) {
    vertices.push(...p, ...normal, ...uv, material, wing);
  }

  function quad(points, normal, uvs, material, wing = 0) {
    for (const i of [0, 1, 2, 0, 2, 3]) corner(points[i], normal, uvs[i], material, wing);
  }

  function box([x, y, z], [w, d, h], material, wing = 0) {
    for (const axis of [0, 1, 2]) {
      for (const side of [-1, 1]) {
        const size = [w, d, h];
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        const normal = [0, 0, 0];
        normal[axis] = side;
        const points = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b]) => {
          const p = [x, y, z];
          p[axis] += (side * size[axis]) / 2;
          p[u] += (a * size[u]) / 2;
          p[v] += (b * size[v]) / 2;
          return p;
        });
        if (side < 0) points.reverse();
        quad(
          points,
          normal,
          points.map((p) => [p[u] - [x, y, z][u], p[v] - [x, y, z][v]]),
          material,
          wing
        );
      }
    }
  }

  // A round shape swept along a line. Each ring is [distance along it, radius].
  function turned(base, direction, rings, material, sides = 32) {
    const axis = unit(direction);
    const u = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const v = cross(axis, u);
    const at = (i, [along, radius]) => {
      const angle = (tau * i) / sides;
      return base.map((n, k) => n + axis[k] * along + radius * (Math.cos(angle) * u[k] + Math.sin(angle) * v[k]));
    };
    for (let r = 1; r < rings.length; r++) {
      const [before, after] = [rings[r - 1], rings[r]];
      const run = after[0] - before[0];
      const rise = after[1] - before[1];
      const out = (i) => {
        const angle = (tau * i) / sides;
        return unit(axis.map((n, k) => -n * rise + run * (Math.cos(angle) * u[k] + Math.sin(angle) * v[k])));
      };
      for (let i = 0; i < sides; i++) {
        const [a, b] = [i / sides, (i + 1) / sides];
        const points = [at(i, before), at(i + 1, before), at(i + 1, after), at(i, after)];
        const normals = [out(i), out(i + 1), out(i + 1), out(i)];
        const uvs = [
          [a, r - 1],
          [b, r - 1],
          [b, r],
          [a, r],
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) corner(points[k], normals[k], uvs[k], material, 0);
      }
    }
  }

  box([0, 0, 0], [2.3, 1.5, 1.6], FOIL);
  box([0, 0.765, 0.05], [1.5, 0.03, 1.1], WHITE);
  box([0, -0.765, 0.05], [1.5, 0.03, 1.1], WHITE);
  box([1.17, 0, 0], [0.05, 1.3, 1.4], BLACK);
  for (const y of [-0.74, 0.74]) for (const z of [-0.79, 0.79]) box([0, y, z], [2.36, 0.06, 0.06], METAL);

  // Camera, star trackers, and a whip antenna.
  turned(
    [1.15, -0.2, 0.2],
    [1, 0, 0],
    [
      [0, 0.36],
      [0.75, 0.36],
      [0.75, 0.31],
      [0.1, 0.31],
      [0.1, 0],
    ],
    BLACK
  );
  turned(
    [-0.5, 0.35, 0.78],
    [-0.3, 0.5, 1],
    [
      [0, 0.11],
      [0.36, 0.14],
      [0.36, 0.11],
      [0.1, 0.09],
    ],
    METAL,
    20
  );
  turned(
    [-0.5, -0.35, 0.78],
    [-0.3, -0.5, 1],
    [
      [0, 0.11],
      [0.36, 0.14],
      [0.36, 0.11],
      [0.1, 0.09],
    ],
    METAL,
    20
  );
  turned(
    [0.75, 0.5, 0.8],
    [0, 0, 1],
    [
      [0, 0.02],
      [1.3, 0.008],
    ],
    METAL,
    8
  );
  box([0.55, -0.35, 0.86], [0.5, 0.4, 0.12], WHITE);
  box([0.1, 0.1, 0.83], [0.35, 0.3, 0.07], METAL);

  // A dish that faces Earth, on a short mast.
  turned(
    [0.45, 0, -0.78],
    [0, 0, -1],
    [
      [0, 0.05],
      [0.3, 0.05],
    ],
    METAL,
    12
  );
  const bowl = Array.from({ length: 9 }, (_, i) => [0.28 + 0.3 * (i / 8) ** 2, 0.04 + 0.62 * (i / 8)]);
  turned([0.45, 0, -0.78], [0, 0, -1], bowl, WHITE, 40);
  turned([0.45, 0, -0.79], [0, 0, -1], bowl.toReversed(), WHITE, 40);
  turned(
    [0.45, 0, -0.78],
    [0, 0, -1],
    [
      [0.55, 0.012],
      [0.8, 0.012],
      [0.8, 0.07],
      [0.88, 0.07],
      [0.88, 0],
    ],
    METAL,
    12
  );

  // The main engine, with four small thrusters around it.
  turned(
    [-1.15, 0, 0],
    [-1, 0, 0],
    [
      [0, 0.2],
      [0.12, 0.2],
      [0.14, 0.1],
      [0.24, 0.1],
      [0.4, 0.2],
      [0.75, 0.36],
      [0.75, 0.34],
      [0.4, 0.18],
      [0.26, 0.06],
    ],
    NOZZLE,
    40
  );
  for (const y of [-0.6, 0.6])
    for (const z of [-0.62, 0.62])
      turned(
        [-1.15, y, z],
        [-1, 0, 0],
        [
          [0, 0.05],
          [0.06, 0.035],
          [0.2, 0.075],
          [0.2, 0.065],
          [0.07, 0.02],
        ],
        NOZZLE,
        16
      );

  // Two solar wings. Each has four panels on a yoke and turns about y to face the Sun.
  for (const side of [-1, 1]) {
    for (const x of [-0.35, 0.35]) box([x * 0.6, side * 1.0, 0], [0.05, 0.5, 0.05], METAL, 1);
    for (let i = 0; i < 4; i++) {
      const y = side * (2 + 1.5 * i);
      box([0, y, 0], [1.6, 1.46, 0.035], BLACK, 1);
      const [u, v] = [0.78, 0.71];
      const face = [
        [-u, y - v, 0.0185],
        [u, y - v, 0.0185],
        [u, y + v, 0.0185],
        [-u, y + v, 0.0185],
      ];
      quad(
        face,
        [0, 0, 1],
        face.map((p) => [p[0] + u, p[1] - y + v]),
        CELLS,
        1
      );
      if (i) for (const x of [-0.5, 0.5]) box([x, y - side * 0.75, 0], [0.12, 0.05, 0.05], METAL, 1);
    }
  }
  return new Float32Array(vertices);
}
