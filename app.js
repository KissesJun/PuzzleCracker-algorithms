import { Workspace } from './workspace.js';
import { BoardMap } from './canvas.js';
import { bindPreview } from './preview.js';
import { prepare, takePhoto } from './photos.js';
import { icon } from './icons.js';
import { estimateGrid, reviewKey, footprint } from './analysis.mjs';
import { esc, piecePanel, viewsPanel, history, stats, detail, percent, camera } from './panels.js';

const $ = (id) => document.getElementById(id);
const dialog = $('dialog');
const accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
$('pieces').accept = $('extras').accept = accept;

let timer,
  busy = false,
  showViews = false,
  all = false,
  overlay = true,
  activeView = null,
  pieces = [],
  selected;
const map = new BoardMap($('map'), select);
function notify(message) {
  clearTimeout(timer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 5500);
}
function saved(ok) {
  $('saved').innerHTML = icon('save') + (ok ? '已保存在本机' : '仅本次会话可用');
  $('saved').classList.toggle('warning', !ok);
}
function progress(text) {
  $('progress').hidden = !text;
  $('progress').textContent = text;
}
const ws = new Workspace(render, notify, saved);
window.addEventListener('puzzle-engine', ({ detail: { phase, message } }) => {
  if (phase === 'loading' || phase === 'ready') progress(message);
  if (phase === 'online-only') notify(message);
});

async function work(action) {
  if (busy) {
    notify('正在处理图片，请稍后再试。');
    return;
  }
  busy = true;
  try {
    await action();
    if (ws.current) await ws.run(progress);
  } catch (e) {
    notify(e.message);
  } finally {
    await ws.queue;
    progress('');
    busy = false;
    if (ws.current) render();
  }
}
function render() {
  const p = ws.current;
  if (!p) return;
  $('projects').innerHTML =
    `<b>${esc(p.name)}</b> ${p.demo ? '<span class="sample">示例</span>' : ''}${icon('down')}`;
  $('locate').classList.toggle('active', !showViews);
  $('views').classList.toggle('active', showViews);
  $('viewCount').textContent = p.views.length;
  $('gridConfig').innerHTML =
    `<strong>${p.grid.cols * p.grid.rows} 片</strong><span>${p.grid.cols} × ${p.grid.rows}</span>${icon('down')}`;
  $('grid').setAttribute('aria-pressed', String(p.showGrid));
  $('all').innerHTML = icon('pin') + (all ? '单片位置' : '全部位置');
  $('all').hidden = showViews;
  $('all').setAttribute('aria-pressed', String(all));
  pieces = p.pieces.map((piece) => ({ ...piece, result: ws.result(piece) }));
  const index = pieces.findIndex((x) => x.id === p.selected);
  selected = pieces[index];
  const found = !showViews && !all && selected?.result.status === 'found';
  const support = new Map(
    (found ? selected.result.reports : [])
      .filter((r) => r.supports)
      .map((r) => [r.viewId, r.score]),
  );
  const layers = p.views
    .map((v, index) => ({ ...v, index, src: ws.urls.get(v.id) }))
    .filter((v) => v.index && v.alignment?.status === 'aligned')
    .filter((v) => (showViews ? !activeView || v.id === activeView : all || support.has(v.id)))
    .map((v) => ({ ...v, ...footprint(v.alignment.outline, ws.board) }));
  if (found) layers.sort((a, b) => support.get(a.id) - support.get(b.id));
  const label = layers.length === 1 ? layers[0].name : layers.length + ' 张补图';
  const overlayInfo = $('overlayInfo');
  overlayInfo.hidden = !found && !layers.length;
  overlayInfo.setAttribute('aria-pressed', String(overlay));
  const detail = layers.length ? label : '主图';
  const title = overlay
    ? found
      ? detail + ' · 拼片 ' + String(index + 1).padStart(2, '0')
      : '已叠加 ' + label
    : '仅主图';
  overlayInfo.innerHTML =
    icon('layers') +
    '<span>' +
    esc(title) +
    '</span><b>' +
    (overlay ? '仅看主图' : '恢复叠加') +
    '</b>';
  overlayInfo.title = title;
  map.update({
    board: ws.board,
    grid: p.grid,
    showGrid: p.showGrid,
    selection: selected?.result,
    all,
    pieces,
    views: showViews,
    layers: overlay ? layers : [],
    patch: found && overlay ? { src: ws.urls.get(selected.id), region: selected.region } : null,
    src: ws.urls.get(ws.board.id),
  });
  $('sidebar').innerHTML = showViews ? viewsPanel(ws, activeView) : piecePanel(ws, selected, index);
  if (selected && !showViews) {
    bindPreview($('sidebar').querySelector('.preview'), {
      ...selected,
      outline: selected.segment,
      onOriginal: () => picture(selected),
      onTap: () => {
        if (selected.result.status !== 'found') return notify('尚无可靠位置，请补拍或重新匹配。');
        if (all) {
          all = false;
          render();
        }
        map.mark();
        if (matchMedia('(max-width:900px)').matches)
          $('stage').scrollIntoView({ block: 'nearest' });
      },
    });
  }
  $('pieceCount').textContent = pieces.length;
  const n = pieces.filter((x) => x.result.status === 'found').length;
  const total = pieces.filter((x) => !['pending', 'error'].includes(x.result.status)).length;
  $('rates').textContent = total ? `已定位 ${n} / ${total}　命中率 ${percent(n, total)}` : '';
  $('history').innerHTML = history(ws, pieces);
}

function select(key) {
  ws.current.selected = key;
  overlay = true;
  showViews = all = false;
  map.zoom(1);
  render();
  ws.persist();
  $('history').querySelector('.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (matchMedia('(max-width:900px)').matches) $('stage').scrollIntoView({ block: 'nearest' });
}
function mode(views) {
  showViews = views;
  overlay = true;
  activeView = null;
  all = false;
  map.zoom(1);
  render();
}
function modal(title, body) {
  dialog.innerHTML = `<div class="modalHead"><h2>${esc(title)}</h2><button data-do="close" aria-label="关闭" class="icon">${icon('close')}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}
function picture(item) {
  modal(
    item.name,
    `<img class="full" src="${ws.urls.get(item.id)}" alt="${esc(item.name)}"><p>${item.width} × ${item.height} px</p>`,
  );
}
function confirmAction(title, text, fn) {
  modal(
    title,
    `<p>${esc(text)}</p><div class="actions"><button class="outline" data-do="close">取消</button><button class="danger" id="confirm">确认移除</button></div>`,
  );
  $('confirm').onclick = () => {
    dialog.close();
    work(fn);
  };
}
function createModal() {
  modal(
    '新建拼图',
    `<form id="createForm">
    <div class="pick"><input id="boardInput" hidden type="file" accept="${accept}">
    <button class="pickMain" id="pickBoard" type="button">${icon('photo')}<strong>选择整张拼图</strong><small>JPG、PNG 或 WebP · 单张最多 20 MB</small></button>
    <button type="button" id="captureBoard" class="link">${camera} 拍摄整图</button></div>
    <label>拼图名称<input id="name" maxlength="48" placeholder="例如，冬日街景"></label>
    <label>拼图总片数<input id="total" type="number" min="1" max="40000" required step="1" value="1000"></label>
    <div class="presets">${[300, 500, 1000, 1500].map((n) => `<button data-total="${n}" type="button">${n} 片</button>`).join('')}</div>
    <p id="estimate">按整图比例估算行列，创建后可以手动调整。</p>
    <p id="formError" class="warning" role="alert"></p>
    <button class="primary wide" type="submit">开始定位</button></form>`,
  );
  let image, previewUrl;
  dialog.onclose = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    dialog.onclose = null;
  };
  const estimate = () => {
    const total = Number($('total').value);
    if (!image || !$('total').checkValidity()) return;
    const { rows, cols } = estimateGrid(total, image.width, image.height);
    $('estimate').textContent =
      `估算为 ${cols} 列 × ${rows} 行，共 ${cols * rows} 格。可手动调整。`;
  };
  async function choose(get) {
    try {
      const file = await get();
      if (!file) return;
      image = await prepare(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(image.blob);
      $('pickBoard').innerHTML = `<img src="${previewUrl}" alt=""><b>更换整图</b>`;
      if (!$('name').value) $('name').value = image.name.replace(/\.[^.]+$/, '').slice(0, 48);
      $('formError').textContent = '';
      estimate();
    } catch (e) {
      $('formError').textContent = e.message;
    }
  }
  $('pickBoard').onclick = () => $('boardInput').click();
  $('boardInput').onchange = (e) => choose(() => e.target.files[0]);
  $('captureBoard').onclick = () => choose(takePhoto);
  $('total').oninput = estimate;
  for (const el of dialog.querySelectorAll('[data-total]'))
    el.onclick = () => {
      $('total').value = el.dataset.total;
      estimate();
    };
  $('createForm').onsubmit = (e) => {
    e.preventDefault();
    if (!image) {
      $('formError').textContent = '请先选择整图。';
      return;
    }
    const name = $('name').value.trim() || '我的拼图';
    const total = Number($('total').value);
    dialog.close();
    work(async () => {
      showViews = all = false;
      overlay = true;
      await ws.create(image, name, total);
    });
  };
}
function gridModal() {
  const p = ws.current;
  modal(
    '片数与网格',
    `<form id="gridForm">
    <label>拼图总片数<input id="total" type="number" required min="1" max="40000" value="${p.total}"></label>
    <div class="pair"><label>列数 · 横向<input id="cols" type="number" required min="1" max="1000" value="${p.grid.cols}"></label>
    <label>行数 · 纵向<input id="rows" type="number" required min="1" max="1000" value="${p.grid.rows}"></label></div>
    <p id="gridInfo"></p><p>修改总片数会重新估算行列。不同品牌的网格可能不同，请以实物为准。行列从整图左上角开始，按拼片中心定位。</p>
    <button class="primary wide" type="submit">应用网格</button></form>`,
  );
  const info = () => {
    const n = Number($('cols').value) * Number($('rows').value);
    $('gridInfo').textContent =
      `当前共 ${n} 格${n === $('total').valueAsNumber ? '。' : '，与输入片数不同，将采用实际行列。'}`;
  };
  $('total').oninput = () => {
    if (!$('total').checkValidity()) return;
    const g = estimateGrid($('total').valueAsNumber, ws.board.width, ws.board.height);
    $('cols').value = g.cols;
    $('rows').value = g.rows;
    info();
  };
  $('cols').oninput = $('rows').oninput = info;
  info();
  $('gridForm').onsubmit = (e) => {
    e.preventDefault();
    p.grid = { rows: $('rows').valueAsNumber, cols: $('cols').valueAsNumber };
    p.total = $('total').valueAsNumber;
    p.showGrid = true;
    dialog.close();
    for (const piece of p.pieces) {
      for (const [key, match] of Object.entries(piece.matches)) {
        if (match.status !== 'found' || !match.inliers) delete piece.matches[key];
      }
    }
    ws.persist();
    render();
    work(() => {});
  };
}
function projects() {
  modal(
    '我的拼图',
    ws.data.projects
      .map(
        (
          p,
        ) => `<div class="row project"><button data-project="${p.id}">${p.id === ws.data.active ? icon('check') : icon('photo')}<strong>${esc(p.name)}</strong> <small>${p.pieces.length} 条记录</small></button>
    ${ws.data.projects.length > 1 ? `<button data-delete="${p.id}" class="icon" aria-label="移除拼图">${icon('trash')}</button>` : ''}</div>`,
      )
      .join('') +
      `<div class="actions"><button class="outline" data-do="demo">载入新示例</button><button class="primary" data-do="new">新建拼图</button></div>`,
  );
}
async function upload(files, views) {
  const list = Array.from(files);
  if (!list.length) return;
  mode(views);
  let added = 0;
  for (const file of list) {
    try {
      const image = await prepare(file);
      if (views) {
        progress('正在对齐补拍图…');
        if (!(await ws.addView(image))) notify('补图未能对齐，请多保留一些重叠区域。');
      } else ws.addPiece(image, added === 0);
      added++;
      render();
    } catch (e) {
      notify(e.message);
    }
  }
  if (added && !views)
    $('history').querySelector('.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function options() {
  modal(
    selected.name,
    `<div class="menu">
    <button data-do="retry">${icon('rotate')}重新匹配</button>
    <button data-do="photo">${icon('expand')}查看原图</button>
    <button class="warning" data-do="remove">${icon('trash')}移除这条记录</button>
    </div>`,
  );
}
function changeSearch(item, changes) {
  Object.assign(item, changes, { matches: {}, segment: null, review: null });
  all = false;
  map.zoom(1);
  ws.persist();
  render();
}
const actions = {
  close: () => dialog.close(),
  new: createModal,
  projects,
  gridConfig: gridModal,
  options,
  region: () =>
    work(async () => {
      const { chooseRegion } = await import('./region.js');
      const item = ws.selected;
      const region = await chooseRegion({ ...item, src: ws.urls.get(item.id) });
      if (region === undefined) return;
      changeSearch(item, { region });
    }),
  cutout: () => work(() => changeSearch(ws.selected, { useFrame: !ws.selected.useFrame })),
  views: () => mode(true),
  goViews: () => mode(true),
  locate: () => mode(false),
  overlayInfo: () => {
    overlay = !overlay;
    render();
  },
  grid: () => {
    ws.current.showGrid = !ws.current.showGrid;
    ws.persist();
    render();
  },
  all: () => {
    all = !all;
    map.zoom(1);
    render();
  },
  more: () => map.zoom(map.scale * 1.4),
  less: () => map.zoom(map.scale / 1.4),
  fit: () => map.zoom(1),
  zoom: () => map.zoom(1),
  upload: () => $(showViews ? 'extras' : 'pieces').click(),
  pieceUpload: () => $('pieces').click(),
  camera: () =>
    work(async () => {
      const file = await takePhoto();
      if (file) await upload([file], showViews);
    }),
  focus: () => map.focus(selected.result.center),
  photo: () => picture(selected),
  stats: () => modal('匹配统计', stats(ws, pieces)),
  detail: () => modal('匹配详情', detail(ws, selected, pieces)),
  retry: () => {
    dialog.close();
    work(() => {
      ws.selected.matches = {};
      render();
    });
  },
  remove: () =>
    confirmAction('移除拼片', '同时移除本机的这张照片与匹配记录。', () => {
      const p = ws.current;
      const removed = p.selected;
      p.pieces = p.pieces.filter((x) => x.id !== removed);
      p.selected = p.pieces[0]?.id || null;
      ws.persist([removed]);
      render();
    }),
  supplement: () =>
    work(async () => {
      await ws.addExampleViews(progress);
      mode(false);
      const blue = pieces.find((p) => p.name === '蓝色单片');
      if (blue) select(blue.id);
    }),
  demo: () => {
    dialog.close();
    work(async () => {
      showViews = all = false;
      overlay = true;
      await ws.demo();
    });
  },
  help: () =>
    modal(
      '使用帮助',
      `<h3>1. 选择整图</h3><p>点“新建拼图”，尽量只保留完整画面，裁去包装、桌面和白边。输入片数，点击片数可校正行列。</p>
    <h3>2. 上传或拍摄拼片</h3><p>用纯色背景，留一圈空隙并避开反光。支持一次选多张，每张一块。长按对比原图，轻点标记位置。背景不明确时使用整张照片。识别的边界有误时点“取消抠图”，可按原图或整个选框重新搜索。点“框选范围”可限制取图区域，框外内容不参与搜索。</p>
    <h3>3. 查看底图</h3><p>示例包含一张主图和左右两张补图。彩色边框和连线标明每张补图的覆盖范围。选择历史拼片会叠加支持本次定位的补图及拼片原像素。点“仅看主图”可对照。自己补拍时请保持足够的重叠区域，系统会自动对齐并重新检查历史。</p>
    <h3>本机保存</h3><p>历史与图片仅保存在当前浏览器的站点数据中。清除数据、更换浏览器、设备或网址后不会自动同步。</p>`,
    ),
};
const unlocked = [
  'appearance',
  'close',
  'focus',
  'more',
  'less',
  'fit',
  'zoom',
  'help',
  'stats',
  'detail',
  'photo',
  'views',
  'locate',
  'all',
  'overlayInfo',
  'grid',
  'goViews',
];
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || button.closest('.photo-preview')) return;
  const d = button.dataset;
  const action = d.do || button.id;
  if (busy && !unlocked.includes(action) && !d.key && !d.view && !d.inspect) {
    notify('正在处理图片，请稍候再试。');
    e.preventDefault();
    return;
  }
  if (d.review) {
    const key = reviewKey(selected.result, ws.board, ws.current.grid);
    if (!key) return;
    const ok = d.review === 'yes';
    const prior = ws.selected.review;
    ws.selected.review = prior?.key === key && prior.ok === ok ? null : { key, ok };
    ws.persist();
    render();
    actions.detail();
  } else if (d.key) select(d.key);
  else if (d.project) {
    dialog.close();
    work(async () => {
      showViews = all = false;
      overlay = true;
      await ws.activate(d.project);
      ws.persist();
    });
  } else if (d.delete) {
    confirmAction('移除整个拼图', '该拼图的所有照片和记录将从当前浏览器移除。', async () => {
      if (ws.data.active === d.delete)
        await ws.activate(ws.data.projects.find((p) => p.id !== d.delete).id);
      const removed = ws.data.projects.find((p) => p.id === d.delete);
      ws.data.projects = ws.data.projects.filter((p) => p.id !== d.delete);
      ws.persist([...removed.views, ...removed.pieces].map((item) => item.id));
      mode(false);
    });
  } else if (d.inspect) picture(ws.current.views.find((v) => v.id === d.inspect));
  else if (d.view) {
    overlay = true;
    activeView = d.view === ws.board.id ? null : d.view;
    map.zoom(1);
    render();
    if (matchMedia('(max-width:900px)').matches) $('stage').scrollIntoView({ block: 'nearest' });
  } else if (d.remove)
    confirmAction('移除补拍图', '将使用其余底图重新计算推荐位置。', () => {
      activeView = null;
      ws.removeView(d.remove);
    });
  else if (actions[action]) actions[action]();
});
for (const input of [$('pieces'), $('extras')])
  input.onchange = () => {
    const files = Array.from(input.files);
    input.value = '';
    work(() => upload(files, input.id === 'extras'));
  };
const stage = $('stage');
stage.ondragover = (e) => {
  e.preventDefault();
  $('dragHint').textContent = showViews ? '松开以添加补拍图' : '松开以上传拼片';
  stage.classList.add('drag');
};
stage.ondragleave = () => stage.classList.remove('drag');
stage.ondrop = (e) => {
  e.preventDefault();
  stage.classList.remove('drag');
  const files = Array.from(e.dataTransfer.files);
  work(() => upload(files, showViews));
};
work(() => ws.restore());
