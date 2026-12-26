import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateGrid,
  cellAt,
  combine,
  reviewKey,
  reviewStats,
} from '../puzzle_locator/static/analysis.mjs';

const board = { width: 1600, height: 1000 };
const grid = { cols: 40, rows: 25 };
const merge = (...results) => combine(results, board, grid);
const aligned = (matrix, quality = 1) => ({ status: 'aligned', matrix, quality });
const hit = (viewId, x, y, alignment = null, correlation = 0.9, inliers = 20) => ({
  viewId,
  alignment,
  match: {
    status: 'found',
    center: [x, y],
    angle: 0,
    correlation,
    inliers,
    outline: [
      [x - 10, y - 10],
      [x + 10, y - 10],
      [x + 10, y + 10],
      [x - 10, y + 10],
    ],
  },
});

test('estimate common layouts, exact factors, portrait and a near-prime layout', () => {
  assert.deepEqual(estimateGrid(1000, 1600, 1000), grid);
  assert.deepEqual(estimateGrid(500, 1250, 1000), { cols: 25, rows: 20 });
  assert.deepEqual(estimateGrid(500, 1000, 1250), { cols: 20, rows: 25 });
  assert.deepEqual(estimateGrid(216, 1200, 1800), { cols: 12, rows: 18 });
  assert.deepEqual(estimateGrid(997, 1600, 1000), grid);
  assert.throws(() => estimateGrid(0, 400, 300), RangeError);
});

test('coordinates use one-based cells and clamp both edges', () => {
  assert.deepEqual(cellAt([-1, 0], board, grid), { col: 1, row: 1 });
  assert.deepEqual(cellAt([40, 120], board, grid), { col: 2, row: 4 });
  assert.deepEqual(cellAt([1600, 1000], board, grid), { col: 40, row: 25 });
});

test('physical reviews exclude stale cells and the current item from its own estimate', () => {
  const result = merge(hit('main', 300, 200));
  const key = reviewKey(result, board, grid);
  const subject = { id: 1, result, review: { key, ok: true } };
  const all = [
    subject,
    { id: 2, result, review: { key, ok: false } },
    { id: 3, result, review: { key: 'old', ok: true } },
  ];
  assert.deepEqual(reviewStats(all, board, grid), { total: 2, correct: 1 });
  assert.deepEqual(reviewStats(all, board, grid, subject), { total: 1, correct: 0 });
  assert.equal(reviewStats(all, board, { cols: 25, rows: 20 }).total, 0);
});

test('project a rotated crop to the board, including outline and angle', () => {
  const crop = hit(
    'crop',
    100,
    200,
    aligned(
      [
        [0, 2, 30],
        [-2, 0, 500],
        [0, 0, 1],
      ],
      0.8,
    ),
  );
  const r = merge(crop);
  assert.deepEqual(r.center, [430, 300]);
  assert.deepEqual(r.outline[0], [410, 320]);
  assert.equal(r.angle, 90);
  assert.equal(r.score, 86);
  assert.equal(r.support, 1);
});

test('perspective division and off-board / invalid projections', () => {
  const matrix = [
    [1, 0, 20],
    [0, 1, 40],
    [0.01, 0, 1],
  ];
  const r = merge(hit('crop', 100, 200, aligned(matrix)));
  assert.deepEqual(r.center, [60, 120]);
  assert.ok(Math.abs(r.outline[0][0] - 110 / 1.9) < 1e-8);
  assert.equal(merge(hit('outside', 80, 1200)).status, 'unmatched');
  assert.equal(
    merge(
      hit(
        'bad',
        0,
        10,
        aligned([
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 0],
        ]),
      ),
    ).status,
    'unmatched',
  );
  assert.equal(merge(hit('unaligned', 200, 100, { status: 'unmatched' })).status, 'unmatched');
});

test('aligned views agree despite lighting and noise, weak outlier cannot move center', () => {
  const crop = hit(
    'crop',
    100,
    100,
    aligned([
      [1, 0, 211],
      [0, 1, 110],
      [0, 0, 1],
    ]),
    0.7,
  );
  const r = merge(hit('main', 300, 200), crop, hit('noise', 700, 810, null, 0.45, 5));
  assert.equal(r.status, 'found');
  assert.equal(r.score, 99);
  assert.equal(r.support, 2);
  assert.deepEqual(
    r.reports.map((v) => v.supports),
    [true, true, false],
  );
  assert.ok(r.center[0] > 300 && r.center[0] < 311);
  assert.equal(r.outline[0][0], r.center[0] - 10);
});

test('strong disagreements and near-ties withhold recommendation', () => {
  const r = merge(hit('a', 200, 200), hit('b', 240, 200));
  assert.equal(r.status, 'ambiguous');
  assert.equal(r.support, 0);
  assert.equal(r.center, undefined);
  assert.equal(
    merge(hit('a', 30, 60, null, 0.6, 10), hit('b', 250, 50, null, 0.55, 11)).status,
    'ambiguous',
  );
});

test('failed views do not cast votes or overwrite a successful view', () => {
  const error = { viewId: 'err', match: { status: 'error' } };
  const none = { viewId: 'other', match: { status: 'unmatched' } };
  const ambiguous = { viewId: 'amb', match: { status: 'ambiguous' } };
  assert.equal(merge(error).status, 'error');
  assert.equal(merge(error, none).status, 'unmatched');
  assert.equal(merge(error, none, ambiguous).status, 'ambiguous');
  assert.equal(merge(error, none, hit('ok', 500, 150, null, 1, 0)).score, 75);
});
