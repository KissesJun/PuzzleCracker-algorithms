import assert from 'node:assert/strict';
import test from 'node:test';
import { drawProjection } from '../puzzle_locator/static/projection.js';

const photo = { naturalWidth: 800, naturalHeight: 600 };
const rect = [
  [10, 10],
  [210, 10],
  [210, 160],
  [10, 160],
];

// Capture the normalized transform of each draw without a browser dependency.
class Context {
  canvas = { width: 800, height: 600 };
  globalAlpha = 1;
  stack = [];
  draws = [];
  getTransform() {
    return { a: 2 };
  }
  save() {
    this.stack.push([this.globalAlpha, this.matrix]);
  }
  restore() {
    [this.globalAlpha, this.matrix] = this.stack.pop();
  }
  transform(...values) {
    this.matrix = values;
  }
  clip() {}
  drawImage(image) {
    this.draws.push({ image, matrix: this.matrix, opacity: this.globalAlpha });
  }
}

function apply([a, b, c, d, e, f], u, v) {
  return [a * u + c * v + e, b * u + d * v + f];
}

function close(actual, expected) {
  assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < 1e-8);
}

test('invalid, unloaded, folded and off-screen projections are ignored', () => {
  const ctx = new Context();
  for (const corners of [
    null,
    [],
    rect.slice(1),
    [[NaN, 2], ...rect.slice(1)],
    [rect[0], rect[1], rect[3], rect[2]],
    [rect[0], ...rect.slice(0, 3)],
    rect.map(([x, y]) => [x + 500, y]),
  ]) {
    assert.equal(drawProjection(ctx, photo, corners), false);
  }
  assert.equal(drawProjection(ctx, { ...photo, complete: false }, rect), false);
  assert.equal(drawProjection(ctx, photo, rect, 0), false);
  assert.equal(ctx.draws.length, 0);
});

test('a rotated and sheared image uses a single draw and respects the caller opacity', () => {
  const ctx = new Context();
  ctx.globalAlpha = 0.8;
  const corners = [
    [60, 35],
    [270, 65],
    [240, 185],
    [30, 155],
  ];
  assert.ok(drawProjection(ctx, photo, corners, 0.5));
  assert.equal(ctx.draws.length, 1);
  const [{ matrix, opacity }] = ctx.draws;
  assert.equal(opacity, 0.4);
  assert.equal(ctx.globalAlpha, 0.8);
  assert.equal(ctx.stack.length, 0);
  close(apply(matrix, 0, 0), corners[0]);
  close(apply(matrix, 1, 1), corners[2]);
});

test('all mesh vertices follow the known homography for either diagonal', () => {
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
    closePath() {}
  };
  try {
    for (const h of [0.12, -0.12]) {
      const ctx = new Context();
      const point = (u, v) => {
        const depth = 1 + 0.2 * u + h * v;
        return [(20 + 300 * u + 24 * v) / depth, (30 + 21 * u + 192 * v) / depth];
      };
      const corners = [point(0, 0), point(1, 0), point(1, 1), point(0, 1)];
      assert.ok(drawProjection(ctx, photo, corners));
      const n = Math.sqrt(ctx.draws.length / 2);
      assert.ok(Number.isInteger(n) && n > 1 && n <= 20);
      let next = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const p = [i / n, j / n],
            q = [(i + 1) / n, j / n];
          const r = [(i + 1) / n, (j + 1) / n],
            s = [i / n, (j + 1) / n];
          const pair =
            h > 0
              ? [
                  [p, q, s],
                  [r, s, q],
                ]
              : [
                  [q, p, r],
                  [s, r, p],
                ];
          for (const tri of pair) {
            const { matrix } = ctx.draws[next++];
            for (const [u, v] of tri) close(apply(matrix, u, v), point(u, v));
          }
        }
      }
      assert.equal(ctx.stack.length, 0);
    }
  } finally {
    delete globalThis.Path2D;
  }
});
