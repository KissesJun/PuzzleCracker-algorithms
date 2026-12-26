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

test('the three rectangular samples retain all RGB pixels and their original centers', () => {
  for (const [key, x, y] of [
    ['tower', 760, 280],
    ['city', 416, 467],
    ['moon', 164, 89],
  ]) {
    const png = read(samplePath(key));
    assert.equal(png.readUInt32BE(16), 168);
    assert.equal(png.readUInt32BE(20), 168);
    assert.equal(png[25], 2, 'PNG truecolor without alpha');
    const crop = solve('locate', 'board', key);
    assert.equal(crop.status, 'found');
    assert.deepEqual(crop.center, [x, y]);
    assert.equal(crop.segment, null);
    assert.equal(crop.outline.length, 4);
  }
});

test('a rotated camera photo has a genuine background and can be segmented', () => {
  const camera = solve('locate', 'board', 'windows');
  assert.equal(camera.status, 'found');
  assert.ok(camera.segment.length > 12);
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

test('homepage links and sample requests stay under the GitHub Pages project path', () => {
  const base = 'https://example.github.io/PuzzleCracker-algorithms/';
  const html = read('index.html').toString();
  const links = [...html.matchAll(/(?:src|href)="([^"]*)"/g)].map(([, path]) => path);
  assert.ok(links.includes('./app.js'));
  for (const path of [...links, samplePath('board'), samplePath('moon')]) {
    const url = new URL(path, base).href;
    assert.ok(url.startsWith(base), path);
    assert.ok(read(url.slice(base.length) || 'index.html').length > 0, path);
  }
});

test('offline manifest includes the engine and checks every asset against its build digest', () => {
  const source = read('service-worker.js').toString();
  const manifest = JSON.parse(source.match(/const FILES = (\{[^;]+\});/)[1]);
  for (const key of [
    'index.html',
    'theme.js',
    'classic.css',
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
