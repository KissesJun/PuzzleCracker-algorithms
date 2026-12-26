import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadState,
  saveState,
  putPhoto,
  getPhoto,
  getPhotos,
  removePhotos,
} from '../puzzle_locator/static/store.js';

// The fake starts with a version 1 photo store. Commit/abort happens after put().
function installStorage() {
  const quota = () => new DOMException('Full', 'QuotaExceededError');
  const db = { photos: new Map() };
  const control = { raw: null, transactions: 0, failLocal: false, failDB: false, db };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => control.raw,
      setItem(_, text) {
        if (control.failLocal) throw quota();
        control.raw = text;
      },
    },
  });
  globalThis.IDBKeyRange = { bound: (lo, hi) => ({ lo, hi }) };
  globalThis.indexedDB = {
    open() {
      const request = {
        result: {
          createObjectStore(name) {
            assert.ok(!db[name]);
            db[name] = new Map();
          },
          close() {},
          transaction(names, mode) {
            control.transactions++;
            const edits = [];
            const tx = {
              objectStore(name) {
                assert.ok(names.includes(name));
                const store = db[name];
                return {
                  get: (key) => ({ result: store.get(JSON.stringify(key)) }),
                  put: (value, key) => edits.push(() => store.set(JSON.stringify(key), value)),
                  delete: (key) =>
                    edits.push(() => {
                      if (!key.lo) return store.delete(JSON.stringify(key));
                      for (const item of store.keys()) {
                        const [id, rev] = JSON.parse(item);
                        if (
                          id === key.lo[0] &&
                          id === key.hi[0] &&
                          rev >= key.lo[1] &&
                          rev <= key.hi[1]
                        ) {
                          store.delete(item);
                        }
                      }
                    }),
                };
              },
            };
            queueMicrotask(() => {
              if (mode === 'readwrite' && control.failDB) {
                tx.error = quota();
                tx.onabort();
              } else {
                edits.forEach((fn) => fn());
                tx.oncomplete();
              }
            });
            return tx;
          },
        },
      };
      queueMicrotask(() => {
        if (!db.shapes) request.onupgradeneeded({ oldVersion: 1 });
        request.onsuccess();
      });
      return request;
    },
  };
  return control;
}

test('large contours migrate, changes commit atomically, and deletions are explicit', async () => {
  const storage = installStorage();
  const path = Array.from({ length: 400 }, (_, i) => [i, 2 * i]);
  const state = {
    active: 'one',
    projects: [
      {
        id: 'one',
        views: [
          {
            id: 'v',
            alignment: {
              outline: [
                [1, 2],
                [4, 3],
              ],
            },
          },
        ],
        pieces: [
          { id: 'a', segment: path, matches: { v: { status: 'found', center: [1, 2], outline: path } } },
          { id: 'ab', segment: null, matches: { v: { status: 'found', outline: path } } },
          { id: 'b', matches: { v: { status: 'unmatched' } } },
        ],
      },
    ],
  };
  storage.raw = JSON.stringify({ version: 1, state });
  const oldSize = storage.raw.length;
  assert.deepEqual(await loadState(), state);
  await saveState(state);
  assert.ok(storage.raw.length < oldSize / 10);
  const packed = JSON.parse(storage.raw);
  assert.equal(packed.version, 2);
  assert.deepEqual(packed.state.projects[0].views, state.projects[0].views);
  assert.equal(packed.state.projects[0].pieces[0].matches.v.outline, undefined);
  assert.deepEqual(packed.state.projects[0].pieces[0].matches.v.center, [1, 2]);
  const before = storage.transactions;
  const restored = await loadState();
  assert.deepEqual(restored, state);
  await saveState(restored);
  assert.equal(storage.transactions, before + 1);

  restored.projects[0].pieces[0].segment = [
    [1, 2],
    [3, 4],
  ];
  for (const mode of ['failLocal', 'failDB']) {
    storage[mode] = true;
    await assert.rejects(saveState(restored), /存储空间不足/);
    storage[mode] = false;
    assert.deepEqual(await loadState(), state);
    assert.equal(storage.db.shapes.size, 2);
  }
  await saveState(restored);
  assert.deepEqual(await loadState(), restored);
  assert.equal(storage.db.shapes.size, 2);
  assert.equal(JSON.parse(storage.raw).shapes.ab, packed.shapes.ab);
  for (const id of ['a', 'ab', 'other']) await putPhoto(id, new Blob([id]));
  const count = storage.transactions;
  const blobs = await getPhotos(['ab', 'missing', 'a']);
  assert.equal(storage.transactions, count + 1);
  assert.equal(await blobs[0].text(), 'ab');
  assert.equal(blobs[1], null);
  assert.equal(await blobs[2].text(), 'a');
  restored.projects[0].pieces.shift();
  await saveState(restored);
  await removePhotos(['a']);
  assert.equal(await getPhoto('a'), null);
  assert.equal(await (await getPhoto('other')).text(), 'other');
  assert.equal(await (await getPhoto('ab')).text(), 'ab');
  assert.equal(storage.db.shapes.size, 1);
  assert.deepEqual(await loadState(), restored);
  storage.raw += ' ';
  await assert.rejects(saveState(restored), /本地记录已变化/);
  await assert.rejects(removePhotos(['other']), /本地记录已变化/);
});
