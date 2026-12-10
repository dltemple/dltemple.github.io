export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
export const unit = (v) => v.map((n) => n / Math.hypot(...v));

// Add up vectors, each with its own weight: blend([2, east], [-1, north]).
export const blend = (...parts) => [0, 1, 2].map((i) => parts.reduce((sum, [weight, v]) => sum + weight * v[i], 0));
