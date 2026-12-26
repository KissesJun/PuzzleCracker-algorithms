import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const prefs = new Map([['puzzle-locator.workspace', 'existing history']]);
globalThis.localStorage = {
  getItem: (key) => prefs.get(key) ?? null,
  setItem: (key, value) => prefs.set(key, value),
};
globalThis.document = Object.assign(new EventTarget(), { documentElement: {} });
const lang = await import('../puzzle_locator/static/i18n.js');
const { localMessage } = await import('../puzzle_locator/static/messages.js');
const { t: panel } = await import('../puzzle_locator/static/panel-text.js');
const { t: photo } = await import('../puzzle_locator/static/photo-text.js');
const { dtext } = await import('../puzzle_locator/static/dialog-text.js');
const { ui } = await import('../puzzle_locator/static/ui-text.js');
const { stats } = await import('../puzzle_locator/static/panels.js');

test('English by default, only valid preferences persist and history stays unchanged', async () => {
  assert.equal(lang.locale, 'en');
  let updates = 0;
  const changed = () => {
    updates++;
  };
  document.addEventListener('puzzle-language', changed);
  for (const value of ['ja', 'ja', null, 'constructor', 'hu', '__proto__']) lang.setLanguage(value);
  document.removeEventListener('puzzle-language', changed);
  assert.equal(updates, 1);
  assert.equal(lang.locale, 'ja');
  assert.equal(document.documentElement.lang, 'ja');
  assert.equal(prefs.get('puzzle-locator.workspace'), 'existing history');
  assert.equal(prefs.get('puzzle-locator.language'), 'ja');
  const restored = await import('../puzzle_locator/static/i18n.js?reload');
  assert.equal(restored.locale, 'ja');
  prefs.set('puzzle-locator.language', 'invalid');
  const reset = await import('../puzzle_locator/static/i18n.js?invalid');
  assert.equal(reset.locale, 'en');
  lang.setLanguage('en');
});

test('engine loading text and dynamic progress in all three languages', async () => {
  const engine = await readFile(new URL('../browser/engine.js', import.meta.url), 'utf8');
  assert.match(engine, /notify\('loading', '引擎加载中…'\)/);
  assert.doesNotMatch(engine, /下载|downloading/i);
  for (const [code, loading, progress] of [
    ['en', 'Loading engine…', 'Locating · 3 / 12'],
    ['ja', 'エンジンを読み込み中…', '位置を検索中 · 3 / 12'],
    ['zh-CN', '引擎加载中…', '正在定位 · 3 / 12'],
  ]) {
    lang.setLanguage(code);
    assert.equal(localMessage('引擎加载中…'), loading);
    const alignment = {
      en: 'Aligning photo…',
      ja: '追加写真の位置を調整中…',
      'zh-CN': '正在对齐补拍图…',
    };
    assert.equal(localMessage('正在对齐补拍图…'), alignment[code]);
    assert.equal(localMessage('正在定位 · 3 / 12'), progress);
    assert.equal(localMessage('photo #26'), 'photo #26');
  }
});

test('switching translates the sample, labels and actions but preserves user names', () => {
  const demo = { demo: true, name: '东京夜景' };
  for (const [code, name, brand, saved, add, camera, close, row, view] of [
    [
      'en',
      'Tokyo Night',
      'Puzzle Cracker',
      'Saved locally',
      'Add pieces',
      'Take a photo',
      'Close',
      'R11 · C31',
      'Photo 2',
    ],
    [
      'ja',
      '東京の夜景',
      'パズルクラッカー',
      '端末に保存済み',
      'ピースを追加',
      '写真を撮る',
      '閉じる',
      '11 行 · 31 列',
      '追加 2',
    ],
    [
      'zh-CN',
      '东京夜景',
      '拼图破解器',
      '本地保存完成',
      '上传拼片',
      '拍摄照片',
      '关闭',
      '11 行 · 31 列',
      '补拍 2',
    ],
  ]) {
    lang.setLanguage(code);
    assert.equal(lang.displayName(demo), name);
    assert.equal(lang.displayName({ demo: false, name: '东京夜景' }), '东京夜景');
    assert.equal(lang.displayName({ sampleKey: null, name: '东京铁塔' }, demo), '东京铁塔');
    assert.equal(ui('拼图破解器'), brand);
    assert.equal(ui('本地保存完成'), saved);
    assert.equal(panel('上传拼片'), add);
    assert.equal(photo('拍摄照片'), camera);
    assert.equal(dtext('关闭'), close);
    assert.equal(lang.cellName({ row: 11, col: 31 }), row);
    assert.equal(lang.viewName(2), view);
  }
});

test('view statistics keep their counts, percentages and order in every language', () => {
  const views = [{ id: 'board' }, { id: 'photo', alignment: { status: 'aligned' } }];
  const ws = { current: { views }, urls: new Map() };
  const reports = [
    { viewId: 'board', status: 'found' },
    { viewId: 'photo', status: 'unmatched' },
  ];
  const pieces = [{ result: { status: 'found', score: 90, reports } }];
  for (const [code, main, photo] of [
    ['en', 'Main', 'Photo 1'],
    ['ja', '全体', '追加 1'],
    ['zh-CN', '主图', '补拍 1'],
  ]) {
    lang.setLanguage(code);
    const html = stats(ws, pieces);
    const rows = [...html.matchAll(/<span>([^<]+)<\/span><small>([^<]+)<\/small><b>([^<]+)<\/b>/g)];
    assert.deepEqual(
      rows.map((row) => row.slice(1)),
      [
        [main, '1 / 1', '100%'],
        [photo, '0 / 1', '0%'],
      ],
    );
  }
});

test('storage errors do not disable language selection', async () => {
  const storage = globalThis.localStorage;
  try {
    const blocked = () => {
      throw new Error('unavailable');
    };
    globalThis.localStorage = { getItem: blocked, setItem: blocked };
    const limited = await import('../puzzle_locator/static/i18n.js?blocked');
    assert.equal(limited.locale, 'en');
    limited.setLanguage('zh-CN');
    assert.equal(limited.locale, 'zh-CN');
    assert.equal(document.documentElement.lang, 'zh-CN');
  } finally {
    globalThis.localStorage = storage;
  }
});
