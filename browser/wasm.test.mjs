// Build first, then run node --test browser/wasm.test.mjs. No npm install or server needed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { samplePath } from '../dist/engine.js';
import { initialize } from '../dist/worker.js';
import { combine } from '../dist/analysis.mjs';

const root = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, root));
let run;

before(async () => {
  const runtime = fileURLToPath(new URL('runtime/', root));
  run = await initialize(runtime, JSON.parse(read('solver.json')));
});
after(() => run?.destroy());

function solve(action, first, second) {
  const bytes = (key) => new Uint8Array(read(samplePath(key)));
  return JSON.parse(run(action, bytes(first), bytes(second), 1000));
}

test('the built solver finds a transparent cutout and a rotated camera photo', () => {
  const crop = solve('locate', 'board', 'tower');
  assert.equal(crop.status, 'found');
  assert.deepEqual(crop.center, [760, 280]);
  assert.ok(crop.outline.length > 12);
  const camera = solve('locate', 'board', 'windows');
  assert.equal(camera.status, 'found');
  assert.ok(Math.hypot(camera.center[0] - 221, camera.center[1] - 371) < 4);
  assert.ok(Math.abs(camera.angle - 89) < 3);
});

test('a small physical piece found via another view maps back to the main board', () => {
  const alignment = solve('register', 'board', 'right');
  assert.equal(alignment.status, 'aligned');
  const match = solve('locate', 'right', 'single');
  const combined = combine(
    [{ viewId: 'right', match, alignment }],
    { width: 1000, height: 684 },
    { cols: 40, rows: 25 },
  );
  assert.equal(combined.status, 'found');
  assert.ok(combined.center[0] > 850 && combined.center[0] < 975);
  assert.ok(combined.center[1] > 210 && combined.center[1] < 360);
});

test('unrelated images and invalid bytes do not yield coordinates', () => {
  assert.equal(solve('locate', 'board', 'title').status, 'unmatched');
  const result = JSON.parse(run('locate', new Uint8Array([1, 2]), new Uint8Array([3]), 1000));
  assert.ok(result.error);
  assert.equal(result.center, undefined);
});

test('offline manifest includes the engine and checks every asset against its build digest', () => {
  const source = read('service-worker.js').toString();
  const manifest = JSON.parse(source.match(/const FILES = (\{[^;]+\});/)[1]);
  for (const key of [
    'index.html',
    'engine.js',
    'worker.js',
    'solver.json',
    'runtime/pyodide.asm.wasm',
  ]) {
    assert.ok(manifest[key]);
  }
  for (const [file, integrity] of Object.entries(manifest)) {
    assert.equal(integrity, 'sha256-' + createHash('sha256').update(read(file)).digest('base64'), file);
  }
});
