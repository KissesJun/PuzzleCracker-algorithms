// Coordinates are in CSS pixels. Keep the caller's DPR transform and clip.
const layers = new WeakMap();
const cross = (ax, ay, bx, by) => ax * by - ay * bx;

function convex(points) {
  let direction = 0;
  for (const point of points) {
    if (
      !Array.isArray(point) ||
      point.length !== 2 ||
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1])
    )
      return false;
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = points[i];
    const [bx, by] = points[(i + 1) % 4];
    const [cx, cy] = points[(i + 2) % 4];
    const area = cross(bx - x, by - y, cx - x, cy - y);
    if (!Number.isFinite(area) || Math.abs(area) < 1e-5 || area * direction < 0) return false;
    direction = area;
  }
  return true;
}

// The grid uses normalized image coordinates. Each right triangle is mapped
// from the image's (u,v), (u+du,v) and (u,v+dv) to the three screen vertices.
function triangle(ctx, image, a, b, c, u, v, du, dv, bleed) {
  const x = b[0] - a[0],
    y = b[1] - a[1];
  const s = c[0] - a[0],
    t = c[1] - a[1];
  const area = Math.abs(cross(x, y, s, t));
  if (area < 1e-6) return;
  // Moving each edge outward by about one device pixel hides the tiny gaps
  // left by antialiasing adjacent clips. An outer clip limits the silhouette.
  const k = Math.min(
    0.25,
    (bleed * Math.max(Math.hypot(x, y), Math.hypot(s, t), Math.hypot(s - x, t - y))) / area,
  );
  const clip = new Path2D();
  clip.moveTo(a[0] - k * (x + s), a[1] - k * (y + t));
  clip.lineTo(b[0] + k * (2 * x - s), b[1] + k * (2 * y - t));
  clip.lineTo(c[0] + k * (2 * s - x), c[1] + k * (2 * t - y));
  clip.closePath();
  ctx.save();
  try {
    ctx.clip(clip);
    ctx.transform(
      x / du,
      y / du,
      s / dv,
      t / dv,
      a[0] - (x * u) / du - (s * v) / dv,
      a[1] - (y * u) / du - (t * v) / dv,
    );
    ctx.drawImage(image, 0, 0, 1, 1);
  } finally {
    ctx.restore();
  }
}

function drawMesh(ctx, image, corners, g, h, n, ratio, width, height) {
  const [a, b, , d] = corners;
  function row(v) {
    return Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      const weight = 1 + g * u + h * v;
      const x = ((1 + g) * u) / weight;
      const y = ((1 + h) * v) / weight;
      return [
        a[0] + (b[0] - a[0]) * x + (d[0] - a[0]) * y,
        a[1] + (b[1] - a[1]) * x + (d[1] - a[1]) * y,
      ];
    });
  }
  const step = 1 / n,
    bleed = 1.1 / ratio;
  let upper = row(0);
  for (let j = 0; j < n; j++) {
    const lower = row((j + 1) / n);
    for (let i = 0; i < n; i++) {
      const p = upper[i],
        q = upper[i + 1],
        r = lower[i + 1],
        s = lower[i];
      if (
        Math.max(p[0], q[0], r[0], s[0]) < 0 ||
        Math.min(p[0], q[0], r[0], s[0]) > width ||
        Math.max(p[1], q[1], r[1], s[1]) < 0 ||
        Math.min(p[1], q[1], r[1], s[1]) > height
      )
        continue;
      // Choose the diagonal along which the homogeneous depth varies least.
      const u = i / n,
        v = j / n;
      if (g * h >= 0) {
        triangle(ctx, image, p, q, s, u, v, step, step, bleed);
        triangle(ctx, image, r, s, q, u + step, v + step, -step, -step, bleed);
      } else {
        triangle(ctx, image, q, p, r, u + step, v, -step, step, bleed);
        triangle(ctx, image, s, r, p, u, v + step, step, -step, bleed);
      }
    }
    upper = lower;
  }
}

// Composite a translucent mesh once, so overlapping triangle edges do not
// accumulate opacity. Reuse one scratch surface per destination canvas.
function layerFor(ctx, ratio) {
  const { width, height } = ctx.canvas;
  let layer = layers.get(ctx);
  if (!layer) {
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : document.createElement('canvas');
    layer = canvas.getContext('2d');
    layers.set(ctx, layer);
  }
  if (layer.canvas.width !== width) layer.canvas.width = width;
  if (layer.canvas.height !== height) layer.canvas.height = height;
  layer.setTransform(ratio, 0, 0, ratio, 0, 0);
  layer.clearRect(0, 0, width / ratio, height / ratio);
  return layer;
}

/** Map an entire image to TL, TR, BR, BL. Return false for invalid or invisible projections. */
export function drawProjection(ctx, image, corners, opacity = 1) {
  if (
    !ctx?.canvas ||
    !image ||
    image.complete === false ||
    !Number.isFinite(opacity) ||
    opacity <= 0 ||
    !Array.isArray(corners) ||
    corners.length !== 4 ||
    !convex(corners)
  )
    return false;
  const sourceWidth = image.naturalWidth ?? image.videoWidth ?? image.width;
  const sourceHeight = image.naturalHeight ?? image.videoHeight ?? image.height;
  if (![sourceWidth, sourceHeight].every((value) => Number.isFinite(value) && value > 0))
    return false;
  const ratio = ctx.getTransform().a;
  if (!(ratio > 0) || !Number.isFinite(ratio)) return false;
  const width = ctx.canvas.width / ratio,
    height = ctx.canvas.height / ratio;
  const xs = corners.map((p) => p[0]),
    ys = corners.map((p) => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  if (x1 <= 0 || x0 >= width || y1 <= 0 || y0 >= height) return false;

  const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = corners;
  const rx = ax - bx + cx - dx,
    ry = ay - by + cy - dy;
  ctx.save();
  try {
    ctx.globalAlpha *= Math.min(1, opacity);
    ctx.imageSmoothingEnabled = true;
    if (Math.hypot(rx, ry) * ratio < 0.2) {
      ctx.transform(bx - ax, by - ay, dx - ax, dy - ay, ax, ay);
      ctx.drawImage(image, 0, 0, 1, 1);
      return true;
    }

    // Solve the projective denominator 1 + g*u + h*v for this quadrilateral.
    const det = cross(bx - cx, by - cy, dx - cx, dy - cy);
    const g = cross(rx, ry, dx - cx, dy - cy) / det;
    const h = cross(bx - cx, by - cy, rx, ry) / det;
    const near = Math.min(1, 1 + g, 1 + h, 1 + g + h);
    if (!Number.isFinite(near) || near < 1e-4) return false;
    const span = Math.max(x1 - x0, y1 - y0) * ratio;
    const error = (span * (Math.abs(g) + Math.abs(h))) / (3 * near);
    const n = Math.min(20, Math.max(2, Math.ceil(Math.sqrt(error))));
    const clip = new Path2D();
    clip.moveTo(ax, ay);
    clip.lineTo(bx, by);
    clip.lineTo(cx, cy);
    clip.lineTo(dx, dy);
    clip.closePath();
    ctx.clip(clip);
    const target = ctx.globalAlpha < 1 ? layerFor(ctx, ratio) : ctx;
    drawMesh(target, image, corners, g, h, n, ratio, width, height);
    if (target !== ctx) ctx.drawImage(target.canvas, 0, 0, width, height);
    return true;
  } finally {
    ctx.restore();
  }
}
