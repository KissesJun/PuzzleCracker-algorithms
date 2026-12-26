import { loadState, saveState, putPhoto, getPhotos, removePhotos } from './store.js';
import { estimateGrid, combine } from './analysis.mjs';
import { analyze, samplePath } from './engine.js';
import { prepare, searchImage } from './photos.js';

const id = () => crypto.randomUUID();
// Two early demo builds shipped these specific PNGs with a drawn alpha mask.
// Match by content so a user's upload with the same name is never replaced.
const oldSamples = new Map([
  ['abeee2a5af6fd8172f8772577149d2c2aa0b70d7278ea3b86c7d3dde32555c7d', 'tower'],
  ['b5a300a95c8ab021c1e404419f40b1778f8bdd55e92ad7acfbf68320042ce5f0', 'tower'],
  ['f796ec5eed1080de320f3c5a309d491e34cdfeac2241e0f3e1c4a4a598ed3c7b', 'city'],
  ['b56c1434de59532e1b14ab61b9768cfa09e6ca598ce9568915551ba108235004', 'city'],
]);
const demoNames = {
  board: '东京夜景',
  tower: '东京铁塔',
  city: '街区灯火',
  windows: '实拍窗格',
  single: '蓝色单片',
  corner: '左下街区',
  left: '左侧实拍',
  right: '右侧实拍',
  title: '不相关的标题',
};
export async function sample(key) {
  const res = await fetch(samplePath(key));
  if (!res.ok) throw new Error('样例载入失败，请检查服务。');
  return prepare(await res.blob(), demoNames[key]);
}

export class Workspace {
  data = { projects: [], active: null };
  blobs = new Map();
  urls = new Map();
  dirty = new Set();
  cache = new WeakMap();
  version = 0;
  queue = Promise.resolve();
  get current() {
    return this.data.projects.find((x) => x.id === this.data.active);
  }
  get board() {
    return this.current.views[0];
  }
  get selected() {
    return this.current.pieces.find((x) => x.id === this.current.selected);
  }
  constructor(update, notify, saved) {
    this.update = update;
    this.notify = notify;
    this.saved = saved;
  }
  async restore() {
    try {
      const state = await loadState();
      if (Array.isArray(state?.projects) && state.projects.some((p) => p.id === state.active)) {
        this.data = state;
        await this.activate(state.active);
        return;
      }
    } catch (e) {
      this.notify(e.message);
      this.locked = true;
    }
    await this.demo();
  }
  async demo() {
    await this.create(await sample('board'), '东京夜景', 1000, true);
    for (const key of ['tower', 'windows', 'city', 'corner', 'single']) {
      this.addPiece(await sample(key), key === 'tower', key);
    }
    this.update();
  }
  async addExampleViews(progress) {
    const project = this.current;
    if (!project.demo) return;
    for (const key of ['left', 'right']) {
      if (project.views.some((v) => v.name === demoNames[key])) continue;
      progress('正在对齐' + demoNames[key] + '底图…');
      await this.addView(await sample(key));
    }
    project.loadedViews = true;
    this.persist();
  }
  async create(image, name, total, demo = false) {
    const board = this.record(image);
    const grid = estimateGrid(total, board.width, board.height);
    const project = {
      id: id(),
      name,
      total,
      grid,
      demo,
      views: [board],
      pieces: [],
      selected: null,
      showGrid: true,
    };
    this.data.projects.unshift(project);
    this.data.active = project.id;
    this.persist();
    this.update();
  }
  async activate(key) {
    const target = this.data.projects.find((p) => p.id === key);
    const ids = [...target.views, ...target.pieces]
      .map((item) => item.id)
      .filter((key) => !this.blobs.has(key));
    const photos = ids.length ? await getPhotos(ids) : [];
    if (photos.some((blob) => !blob)) throw new Error('缺少本机照片，请检查浏览器站点数据。');
    photos.forEach((blob, i) => this.retain(ids[i], blob));
    this.data.active = target.id;
    this.saved(true);
    if (target.demo) await this.refreshSamples(target);
    // Outlines computed before the conservative background checks must be
    // rechecked against the original pixels. Keep the photo and manual bounds.
    for (const piece of target.pieces) {
      if (!('segment' in piece) || (piece.segment && !piece.checkedBackground)) {
        piece.segment = null;
        piece.matches = {};
      } else if (piece.segment) {
        // Old cutouts stored only the silhouette, not the four image corners.
        for (const [view, match] of Object.entries(piece.matches)) {
          if (match.status === 'found' && match.frame?.length !== 4) delete piece.matches[view];
        }
      }
    }
    this.update();
  }
  async refreshSamples(project) {
    const removed = [];
    for (const piece of project.pieces) {
      if (piece.sampleKey === null || piece.width !== 168 || piece.height !== 168) continue;
      const blob = this.blobs.get(piece.id);
      if (blob.type !== 'image/png') continue;
      try {
        const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), (x) =>
          x.toString(16).padStart(2, '0'),
        ).join('');
        const key = oldSamples.get(hash);
        if (!key || (piece.sampleKey !== key && piece.name !== demoNames[key])) continue;
        const next = this.record(await sample(key));
        removed.push(piece.id);
        if (project.selected === piece.id) project.selected = next.id;
        Object.assign(piece, next, { sampleKey: key, matches: {}, segment: null });
        this.cache.delete(piece);
      } catch {
        this.notify('旧示例照片更新失败，请刷新后重试。已保留原记录。');
      }
    }
    if (removed.length) await this.persist(removed);
  }
  retain(key, blob) {
    this.blobs.set(key, blob);
    this.urls.set(key, URL.createObjectURL(blob));
  }
  record({ blob, width, height, name }) {
    const key = id();
    this.retain(key, blob);
    this.dirty.add(key);
    return { id: key, width, height, name };
  }
  persist(removed = []) {
    const requested = ++this.version;
    this.queue = this.queue
      .then(async () => {
        if (this.locked) {
          this.saved(false);
          return;
        }
        if (requested !== this.version && !removed.length) return;
        const snapshot = structuredClone(this.data);
        const keys = snapshot.projects.flatMap((p) => [...p.pieces, ...p.views].map((v) => v.id));
        for (const key of keys) {
          if (!this.dirty.has(key)) continue;
          await putPhoto(key, this.blobs.get(key));
          this.dirty.delete(key);
        }
        await saveState(snapshot);
        this.saved(true);
        if (removed.length) {
          const obsolete = removed.filter((key) => !keys.includes(key));
          await removePhotos(obsolete);
          for (const key of obsolete) {
            URL.revokeObjectURL(this.urls.get(key));
            this.blobs.delete(key);
            this.urls.delete(key);
            this.dirty.delete(key);
          }
        }
      })
      .catch((e) => {
        this.saved(false);
        this.notify(e.message);
      });
    return this.queue;
  }
  result(piece) {
    const p = this.current;
    const old = this.cache.get(piece);
    if (
      old &&
      old.grid === p.grid &&
      old.views === p.views &&
      old.count === p.views.length &&
      old.matches === piece.matches &&
      old.processed === Object.keys(piece.matches).length
    )
      return old.result;
    const rows = p.views
      .filter((v, i) => !i || v.alignment?.status === 'aligned')
      .map((v) => ({
        viewId: v.id,
        alignment: v.alignment,
        match: piece.matches[v.id],
      }));
    const result = combine(
      rows.filter((r) => r.match),
      this.board,
      p.grid,
    );
    if (rows.some((r) => !r.match)) result.status = 'pending';
    this.cache.set(piece, {
      result,
      grid: p.grid,
      views: p.views,
      count: p.views.length,
      matches: piece.matches,
      processed: Object.keys(piece.matches).length,
    });
    return result;
  }
  addPiece(image, select = true, sampleKey = null) {
    const piece = { ...this.record(image), matches: {}, sampleKey };
    this.current.pieces.push(piece);
    if (select) this.current.selected = piece.id;
    this.persist();
  }
  async addView(image) {
    // Re-selecting the exact same file supplies no independent evidence.
    for (const item of this.current.views) {
      const original = this.blobs.get(item.id);
      if (original.size !== image.blob.size) continue;
      const a = new Uint8Array(await original.arrayBuffer());
      const b = new Uint8Array(await image.blob.arrayBuffer());
      if (a.every((byte, i) => byte === b[i]))
        throw new Error('已添加过这张底图，请换一张不同的照片。');
    }
    const alignment = await analyze('register', this.blobs.get(this.board.id), image.blob);
    const view = { ...this.record(image), alignment };
    this.current.views.push(view);
    this.persist();
    this.update();
    return view.alignment.status === 'aligned';
  }
  removeView(key) {
    const p = this.current;
    if (p.demo) p.loadedViews = true;
    p.views = p.views.filter((v) => v.id !== key);
    for (const piece of p.pieces) delete piece.matches[key];
    this.persist([key]);
    this.update();
  }
  async run(progress) {
    const p = this.current;
    if (p.demo && !p.loadedViews) {
      try {
        await this.addExampleViews(progress);
      } catch (error) {
        this.notify('示例补图未能载入。' + error.message);
      }
    }
    const queries = new Map();
    // Keep consecutive jobs on one reference so its SIFT index is reused.
    const jobs = p.views
      .filter((v, i) => !i || v.alignment?.status === 'aligned')
      .flatMap((v) => p.pieces.filter((piece) => !piece.matches[v.id]).map((piece) => [piece, v]));
    for (const [i, [piece, v]] of jobs.entries()) {
      progress(`正在定位 · ${i + 1} / ${jobs.length}`);
      try {
        let width = this.board.width / p.grid.cols;
        if (v.alignment) {
          const [[a, b], [c, d]] = v.alignment.matrix;
          width /= Math.sqrt(Math.abs(a * d - b * c)) || 1;
        }
        if (!queries.has(piece.id)) {
          const input = await searchImage(
            this.urls.get(piece.id),
            this.blobs.get(piece.id),
            piece.region,
          );
          queries.set(piece.id, input);
        }
        const query = queries.get(piece.id);
        const { segment, ...match } = await analyze(
          'locate',
          this.blobs.get(v.id),
          query.blob,
          Math.min(width, 16000),
          piece.useFrame,
        );
        piece.checkedBackground = true;
        piece.segment = query.mapOutline(segment) ?? null;
        piece.matches[v.id] = match;
      } catch (e) {
        piece.matches[v.id] = { status: 'error' };
        this.notify(e.message);
      }
      this.cache.delete(piece);
      this.persist();
      this.update();
    }
  }
}
