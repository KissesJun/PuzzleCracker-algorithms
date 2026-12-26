// localStorage holds the inspectable history and pointers to immutable geometry.
const KEY = 'puzzle-locator.workspace';
const PHOTOS = 'photos';
const SHAPES = 'shapes';
let lastSnapshot;
let shapes = new Map();

function storageError(cause) {
  const message =
    cause?.name === 'QuotaExceededError'
      ? '本地存储空间不足，请清理浏览器空间后重试。'
      : '无法访问本地存储，请检查浏览器的站点数据权限。';
  return new Error(message, { cause });
}

function snapshot() {
  try {
    return localStorage.getItem(KEY);
  } catch (error) {
    throw storageError(error);
  }
}

export async function loadState() {
  const raw = snapshot();
  if (raw === null) {
    lastSnapshot = null;
    shapes.clear();
    return null;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (cause) {
    throw new Error('本地历史记录已损坏，无法读取。', { cause });
  }
  if (![1, 2].includes(data?.version) || !data.state || typeof data.state !== 'object') {
    throw new Error('本地历史记录格式不兼容，请检查应用版本。');
  }
  // Version 1 kept all coordinates inline. Migrate on the next successful save.
  const refs = data.version === 2 ? Object.entries(data.shapes) : [];
  const values = await readMany(SHAPES, refs);
  const loaded = new Map();
  refs.forEach(([id, version], i) => {
    if (!values[i]) throw new Error('缺少本机拼片轮廓，请检查浏览器站点数据。');
    loaded.set(id, { version, text: values[i] });
  });
  for (const project of data.state.projects ?? []) {
    for (const piece of project.pieces) {
      const record = loaded.get(piece.id);
      if (!record) continue;
      const payload = JSON.parse(record.text);
      if ('segment' in payload) piece.segment = payload.segment;
      for (const [view, outline] of payload.outlines) piece.matches[view].outline = outline;
    }
  }
  shapes = loaded;
  lastSnapshot = raw;
  return data.state;
}

function checkSnapshot() {
  if (snapshot() !== (lastSnapshot ?? null)) {
    throw new Error('本地记录已变化，请刷新页面后再操作。');
  }
}

function pack(piece, next, writes, obsolete) {
  const summary = { ...piece };
  const outlines = [];
  let segment;
  if (Array.isArray(piece.segment)) {
    segment = piece.segment;
    delete summary.segment;
  }
  for (const [view, match] of Object.entries(piece.matches ?? {})) {
    if (!Array.isArray(match?.outline)) continue;
    if (!outlines.length) summary.matches = { ...piece.matches };
    const { outline, ...rest } = match;
    summary.matches[view] = rest;
    outlines.push([view, outline]);
  }
  const old = shapes.get(piece.id);
  if (segment || outlines.length) {
    const text = JSON.stringify({ segment, outlines });
    if (old?.text === text) {
      next.set(piece.id, old);
      return summary;
    }
    const version = crypto.randomUUID();
    writes.push([[piece.id, version], text]);
    next.set(piece.id, { version, text });
  }
  if (old) obsolete.push([piece.id, old.version]);
  return summary;
}

async function discard(keys) {
  if (!keys.length) return;
  // A cleanup failure must not invalidate an already committed snapshot.
  await transaction([SHAPES], 'readwrite', (store) => {
    for (const key of keys) store.delete(key);
  }).catch(() => {});
}

export async function saveState(state) {
  checkSnapshot();
  const next = new Map(),
    writes = [],
    obsolete = [];
  const summary = { ...state };
  if (state.projects)
    summary.projects = state.projects.map((project) => ({
      ...project,
      pieces: project.pieces.map((piece) => pack(piece, next, writes, obsolete)),
    }));
  const refs = Object.fromEntries(Array.from(next, ([id, record]) => [id, record.version]));
  const raw = JSON.stringify({ version: 2, state: summary, shapes: refs });
  if (raw === lastSnapshot) return;
  // Stage new versions before switching pointers. A quota failure on either
  // side leaves every record referenced by the previous snapshot intact.
  if (writes.length)
    await transaction([SHAPES], 'readwrite', (store) => {
      for (const [key, text] of writes) store.put(text, key);
    });
  try {
    checkSnapshot();
    try {
      localStorage.setItem(KEY, raw);
    } catch (error) {
      throw storageError(error);
    }
  } catch (error) {
    await discard(writes.map(([key]) => key));
    throw error;
  }
  lastSnapshot = raw;
  shapes = next;
  await discard(obsolete);
}

// Wait for the transaction to commit: even a successful put may later abort.
async function transaction(names, mode, run) {
  try {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(KEY, 2);
      request.onupgradeneeded = (event) => {
        if (event.oldVersion < 1) request.result.createObjectStore(PHOTOS);
        request.result.createObjectStore(SHAPES);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(names, mode);
        tx.onabort = () => reject(tx.error);
        try {
          const result = run(...names.map((name) => tx.objectStore(name)));
          tx.oncomplete = () => resolve(result?.());
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
    } finally {
      db.close();
    }
  } catch (error) {
    throw storageError(error);
  }
}

async function readMany(name, keys) {
  if (!keys.length) return [];
  return transaction([name], 'readonly', (store) => {
    const requests = keys.map((key) => store.get(key));
    return () => requests.map((request) => request.result ?? null);
  });
}

export async function putPhoto(id, blob) {
  await transaction([PHOTOS], 'readwrite', (photos) => {
    photos.put(blob, id);
  });
}

export async function getPhoto(id) {
  return (await getPhotos([id]))[0];
}

export async function getPhotos(keys) {
  return readMany(PHOTOS, keys);
}

// Run after saving removal. Never sweep unlisted IDs from another project/tab.
export async function removePhotos(removedIds) {
  checkSnapshot();
  await transaction([PHOTOS, SHAPES], 'readwrite', (photos, geometry) => {
    for (const id of removedIds) {
      photos.delete(id);
      geometry.delete(IDBKeyRange.bound([id, ''], [id, '\uffff']));
    }
  });
}
